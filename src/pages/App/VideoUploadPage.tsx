import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clapperboard,
  Eye,
  Film,
  Hash,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  Scissors,
  Square,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  categoryService,
  DEFAULT_UPLOAD_LIMITS,
  videoService,
  type UploadLimitsConfig,
  type VideoFeedItem,
  type VideoKind,
  type VideoUploadProgress,
} from '@/services';
import type { ProblemVisibilityDb } from '@/types/database';
import { useAuth } from '@/hooks/useAuth';
import { captureVideoFrameAt, extractVideoMetadataAndThumbnail } from '@/lib/media/compression';
import { validateFileSignature } from '@/lib/media/signatureCheck';
import { Alert, Badge, Button, Card, Input, Textarea, useToast } from '@/components/ui';
import { cn } from '@/lib/utilities';

export interface VideoUploadPageProps {
  defaultKind?: VideoKind;
}

type PipelineState = 'IDLE' | 'UPLOADING' | 'PROCESSING' | 'READY' | 'FAILED';

interface CategoryOption {
  id: string | null;
  slug: string;
  name: string;
}

const FALLBACK_CATEGORIES: readonly CategoryOption[] = [
  { id: null, slug: 'educational', name: 'Educational' },
  { id: null, slug: 'technology', name: 'Technology' },
  { id: null, slug: 'business', name: 'Business' },
  { id: null, slug: 'entertainment', name: 'Entertainment' },
  { id: null, slug: 'gaming', name: 'Gaming' },
  { id: null, slug: 'creativity', name: 'Creativity' },
  { id: null, slug: 'problems-solutions', name: 'Problems & Solutions' },
] as const;

const VISIBILITY_OPTIONS: readonly { value: ProblemVisibilityDb; label: string; desc: string }[] = [
  { value: 'public', label: 'Public', desc: 'Everyone on CrowdSolve can watch' },
  { value: 'unlisted', label: 'Unlisted', desc: 'Only people with the direct link' },
  { value: 'followers', label: 'Followers', desc: 'Visible only to your followers' },
  { value: 'private', label: 'Private', desc: 'Only visible to you' },
] as const;

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatDuration(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mins = Math.floor(safe / 60);
  const rem = Math.floor(safe % 60);
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function parseHashtags(raw: string): string[] {
  const tokens = raw.split(/[\s,#]+/).filter(Boolean);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const token of tokens) {
    const clean = token.toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (clean && clean.length <= 40 && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
      if (out.length >= 20) break;
    }
  }
  return out;
}

function pickSupportedRecorderMime(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];
  return candidates.find((c) => MediaRecorder.isTypeSupported(c));
}

export function VideoUploadPage({ defaultKind = 'video' }: VideoUploadPageProps) {
  const { user } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();

  const [kind, setKind] = useState<VideoKind>(defaultKind);
  const [limits, setLimits] = useState<UploadLimitsConfig>(DEFAULT_UPLOAD_LIMITS);
  const [categories, setCategories] = useState<CategoryOption[]>([...FALLBACK_CATEGORIES]);

  // Selected video state
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoMeta, setVideoMeta] = useState<{ width: number; height: number; durationSec: number } | null>(null);
  const [validatingFile, setValidatingFile] = useState(false);

  // Trim controls
  const [trimStartSec, setTrimStartSec] = useState(0);
  const [trimEndSec, setTrimEndSec] = useState(0);

  // Cover / thumbnail state
  const [coverBlob, setCoverBlob] = useState<Blob | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);
  const [frameScrubSec, setFrameScrubSec] = useState(0);
  const [capturingFrame, setCapturingFrame] = useState(false);

  // Metadata form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [hashtagsRaw, setHashtagsRaw] = useState('');
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>('problems-solutions');
  const [visibility, setVisibility] = useState<ProblemVisibilityDb>('public');
  const [showPreviewCard, setShowPreviewCard] = useState(false);

  // Camera recording state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordElapsedSec, setRecordElapsedSec] = useState(0);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  // Upload pipeline state
  const [pipelineState, setPipelineState] = useState<PipelineState>('IDLE');
  const [uploadProgress, setUploadProgress] = useState<VideoUploadProgress | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [publishedItem, setPublishedItem] = useState<VideoFeedItem | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const submittingRef = useRef(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const [prevDefaultKind, setPrevDefaultKind] = useState<VideoKind>(defaultKind);
  if (prevDefaultKind !== defaultKind) {
    setPrevDefaultKind(defaultKind);
    setKind(defaultKind);
  }

  // Load real platform upload limits & active categories
  useEffect(() => {
    let active = true;
    const loadConfig = async () => {
      const [limitsRes, catRes] = await Promise.all([
        videoService.getUploadLimits(),
        categoryService.listActive(),
      ]);
      if (!active) return;
      if (limitsRes.ok) {
        setLimits(limitsRes.data);
      }
      if (catRes.ok && catRes.data.length > 0) {
        const loaded = catRes.data.map((c) => ({ id: c.id, slug: c.slug, name: c.name }));
        setCategories(loaded);
        const first = loaded[0];
        if (first) {
          setSelectedCategorySlug((curr) =>
            loaded.some((c) => c.slug === curr) ? curr : first.slug,
          );
        }
      }
    };
    const t = window.setTimeout(() => {
      void loadConfig();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, []);

  // Object URL cleanup
  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  useEffect(() => {
    return () => {
      if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    };
  }, [coverPreviewUrl]);

  const stopCameraTracks = useCallback(() => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
    recorderRef.current = null;
    setIsRecording(false);
    setCameraOpen(false);
  }, []);

  // Cleanup camera & abort controller on unmount
  useEffect(() => {
    return () => {
      stopCameraTracks();
      abortRef.current?.abort();
    };
  }, [stopCameraTracks]);

  const maxDurationSec =
    kind === 'reel' ? limits.max_reel_duration_sec : limits.max_video_duration_sec;

  const parsedHashtags = useMemo(() => parseHashtags(hashtagsRaw), [hashtagsRaw]);

  const applySelectedVideoFile = useCallback(
    async (file: File) => {
      setUploadError(null);
      setPipelineState('IDLE');
      setPublishedItem(null);
      setValidatingFile(true);

      const sig = await validateFileSignature(file);
      if (!sig.valid || !sig.detectedMime?.startsWith('video/')) {
        setValidatingFile(false);
        setUploadError(
          sig.reason ?? 'Please choose a valid MP4, MOV, or WebM video file.',
        );
        return;
      }

      const maxBytes = limits.max_video_mb * 1024 * 1024;
      if (file.size > maxBytes) {
        setValidatingFile(false);
        setUploadError(
          `File size (${formatBytes(file.size)}) exceeds the ${limits.max_video_mb} MB limit.`,
        );
        return;
      }

      const normalizedAllowed = limits.allowed_video_formats.map((f) => f.toLowerCase());
      if (!normalizedAllowed.includes(sig.detectedMime.toLowerCase())) {
        setValidatingFile(false);
        setUploadError(`Format ${sig.detectedMime} is currently disabled by platform limits.`);
        return;
      }

      const meta = await extractVideoMetadataAndThumbnail(file);
      const nextUrl = URL.createObjectURL(file);

      setVideoFile(file);
      setVideoUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setVideoMeta({
        width: meta.width,
        height: meta.height,
        durationSec: meta.durationSec,
      });

      const dur = meta.durationSec > 0 ? meta.durationSec : 0;
      setTrimStartSec(0);
      setTrimEndSec(dur > 0 ? Math.min(dur, maxDurationSec) : 0);
      setFrameScrubSec(dur > 0 ? Math.min(0.5, dur / 4) : 0);

      if (meta.thumbnailBlob) {
        const thumbUrl = URL.createObjectURL(meta.thumbnailBlob);
        setCoverBlob(meta.thumbnailBlob);
        setCoverPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return thumbUrl;
        });
      } else {
        setCoverBlob(null);
        setCoverPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
      }

      if (!title.trim()) {
        const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        if (cleanName && cleanName.length <= 120) {
          setTitle(cleanName);
        }
      }

      setValidatingFile(false);
    },
    [limits, maxDurationSec, title],
  );

  const handleGalleryChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void applySelectedVideoFile(file);
    }
    e.target.value = '';
  };

  const handleOpenCamera = async () => {
    setCameraError(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setCameraError(
        'Camera recording is not supported in this browser. Please select a video from your device gallery instead.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: kind === 'reel' ? 'user' : 'environment',
          width: { ideal: kind === 'reel' ? 720 : 1280 },
          height: { ideal: kind === 'reel' ? 1280 : 720 },
        },
        audio: true,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setRecordElapsedSec(0);
      window.setTimeout(() => {
        if (liveVideoRef.current) {
          liveVideoRef.current.srcObject = stream;
          void liveVideoRef.current.play().catch(() => undefined);
        }
      }, 40);
    } catch (err) {
      const message =
        err instanceof Error && /denied|permission/i.test(err.message)
          ? 'Camera or microphone permission was denied. Allow access in browser settings or upload from your gallery.'
          : 'Unable to access your camera right now. You can upload a video from your gallery instead.';
      setCameraError(message);
    }
  };

  const handleStartRecording = () => {
    const stream = streamRef.current;
    if (!stream || isRecording) return;
    setCameraError(null);
    recordedChunksRef.current = [];

    const mimeType = pickSupportedRecorderMime();
    try {
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalType = recorder.mimeType || mimeType || 'video/webm';
        const baseMime = finalType.split(';')[0] || 'video/webm';
        const ext = baseMime.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(recordedChunksRef.current, { type: baseMime });
        recordedChunksRef.current = [];
        stopCameraTracks();
        if (blob.size > 0) {
          const recordedFile = new File(
            [blob],
            `crowdsolve_${kind}_${Date.now()}.${ext}`,
            { type: baseMime },
          );
          void applySelectedVideoFile(recordedFile);
        }
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setRecordElapsedSec(0);

      recordTimerRef.current = window.setInterval(() => {
        setRecordElapsedSec((prev) => {
          const next = prev + 1;
          if (next >= maxDurationSec) {
            recorderRef.current?.stop();
          }
          return next;
        });
      }, 1000);
    } catch {
      setCameraError('Could not start recording with this browser codec. Try gallery upload instead.');
    }
  };

  const handleStopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      stopCameraTracks();
    }
  };

  const handleCaptureFrame = async () => {
    if (!videoFile || capturingFrame) return;
    setCapturingFrame(true);
    const blob = await captureVideoFrameAt(videoFile, frameScrubSec);
    setCapturingFrame(false);
    if (!blob) {
      push({ variant: 'error', title: 'Could not capture frame at that timestamp' });
      return;
    }
    const nextUrl = URL.createObjectURL(blob);
    setCoverBlob(blob);
    setCoverPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
    push({ variant: 'success', title: `Cover frame captured at ${formatDuration(frameScrubSec)}` });
  };

  const handleCustomCoverUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const sig = await validateFileSignature(file);
    if (!sig.valid || !sig.detectedMime?.startsWith('image/')) {
      push({
        variant: 'error',
        title: sig.reason ?? 'Cover image must be a valid JPEG, PNG, or WebP image.',
      });
      return;
    }
    const nextUrl = URL.createObjectURL(file);
    setCoverBlob(file);
    setCoverPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
  };

  const handleClearVideo = () => {
    abortRef.current?.abort();
    setVideoFile(null);
    setVideoUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setVideoMeta(null);
    setCoverBlob(null);
    setCoverPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setTrimStartSec(0);
    setTrimEndSec(0);
    setFrameScrubSec(0);
    setPipelineState('IDLE');
    setUploadProgress(null);
    setUploadError(null);
    setPublishedItem(null);
  };

  // Bounded live trim preview
  const handlePreviewTimeUpdate = () => {
    const el = previewVideoRef.current;
    if (!el || !videoMeta || videoMeta.durationSec <= 0) return;
    if (trimEndSec > trimStartSec && el.currentTime >= trimEndSec) {
      el.currentTime = trimStartSec;
      void el.play().catch(() => undefined);
    } else if (el.currentTime < trimStartSec) {
      el.currentTime = trimStartSec;
    }
  };

  const handleCancelUpload = () => {
    abortRef.current?.abort();
    submittingRef.current = false;
    setPipelineState('FAILED');
    setUploadError('Upload cancelled. You can retry when ready.');
  };

  const runUpload = async () => {
    if (submittingRef.current || !videoFile || !user) return;
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setUploadError('Please enter a title before publishing.');
      return;
    }

    const effectiveTrimEnd =
      videoMeta && videoMeta.durationSec > 0 && trimEndSec > trimStartSec
        ? trimEndSec
        : null;
    const effectiveDuration =
      effectiveTrimEnd !== null
        ? effectiveTrimEnd - trimStartSec
        : videoMeta?.durationSec ?? 0;

    if (effectiveDuration > maxDurationSec + 1) {
      setUploadError(
        `${kind === 'reel' ? 'Reels' : 'Videos'} must be ${maxDurationSec}s or shorter. Trim the clip to continue.`,
      );
      return;
    }

    // Re-verify magic-byte signature right before upload
    const sig = await validateFileSignature(videoFile);
    if (!sig.valid || !sig.detectedMime?.startsWith('video/')) {
      setUploadError(sig.reason ?? 'File failed security signature verification.');
      setPipelineState('FAILED');
      return;
    }

    submittingRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;

    setUploadError(null);
    setPublishedItem(null);
    setPipelineState('UPLOADING');
    setUploadProgress({ stage: 'validating', percent: 2, message: 'Preparing upload...' });

    const matchedCategory = categories.find((c) => c.slug === selectedCategorySlug) ?? null;

    const res = await videoService.createAndUploadVideo(
      {
        file: videoFile,
        kind,
        title: trimmedTitle,
        description: description.trim(),
        categoryId: matchedCategory?.id ?? null,
        categorySlug: matchedCategory?.slug ?? selectedCategorySlug,
        hashtags: parsedHashtags,
        visibility,
        customThumbnailBlob: coverBlob,
        trimStartSec,
        trimEndSec: effectiveTrimEnd,
      },
      {
        signal: controller.signal,
        onProgress: (progress) => {
          setUploadProgress(progress);
          if (
            progress.stage === 'uploading_thumbnail' ||
            progress.stage === 'finalizing'
          ) {
            setPipelineState('PROCESSING');
          } else if (progress.stage === 'ready') {
            setPipelineState('READY');
          } else if (progress.stage === 'failed') {
            setPipelineState('FAILED');
          } else {
            setPipelineState('UPLOADING');
          }
        },
      },
    );

    submittingRef.current = false;
    abortRef.current = null;

    if (!res.ok) {
      setPipelineState('FAILED');
      setUploadError(res.error.message);
      return;
    }

    setPipelineState('READY');
    setPublishedItem(res.data);
    push({
      variant: 'success',
      title: kind === 'reel' ? 'Reel published!' : 'Video published!',
    });

    const destination =
      res.data.kind === 'reel' ? `/reels?id=${res.data.id}` : `/video/${res.data.id}`;
    window.setTimeout(() => {
      navigate(destination);
    }, 900);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runUpload();
  };

  const isBusy = pipelineState === 'UPLOADING' || pipelineState === 'PROCESSING';
  const durationTotal = videoMeta?.durationSec ?? 0;
  const trimmedDuration =
    durationTotal > 0 ? Math.max(0, (trimEndSec || durationTotal) - trimStartSec) : 0;

  if (!user) {
    return (
      <Card className="mx-auto max-w-xl p-6 text-center sm:p-8">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]">
          <Video className="h-7 w-7" aria-hidden="true" />
        </div>
        <h1 className="text-xl font-bold text-[var(--color-text-primary)]">
          Sign in to upload {kind === 'reel' ? 'a Reel' : 'a Video'}
        </h1>
        <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
          Share walkthroughs, demos, and short vertical tips directly with the CrowdSolve community.
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Link
            to="/login"
            className="cs-btn-primary inline-flex min-h-[44px] items-center rounded-full px-6 text-sm font-semibold"
          >
            Sign in
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[780px] flex-col gap-5 pb-8">
      {/* Header & Kind Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--color-text-primary)] sm:text-2xl">
            {kind === 'reel' ? 'Create Reel' : 'Upload Video'}
          </h1>
          <p className="mt-0.5 text-sm text-[var(--color-text-secondary)]">
            {kind === 'reel'
              ? 'Vertical 9:16 short videos optimized for fast mobile playback.'
              : 'Share tutorials, demos, or problem breakdowns in any aspect ratio.'}
          </p>
        </div>

        <div
          role="group"
          aria-label="Choose upload type"
          className="inline-flex rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-1"
        >
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setKind('video')}
            className={cn(
              'inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors disabled:opacity-50',
              kind === 'video'
                ? 'bg-[var(--color-bg-surface)] text-[var(--color-accent-blue)] shadow-[var(--shadow-xs)]'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]',
            )}
          >
            <Film className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Video</span>
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setKind('reel')}
            className={cn(
              'inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors disabled:opacity-50',
              kind === 'reel'
                ? 'bg-[var(--color-bg-surface)] text-[var(--color-accent-rose)] shadow-[var(--shadow-xs)]'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]',
            )}
          >
            <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reel</span>
          </button>
        </div>
      </div>

      {/* Real configurable platform limits strip */}
      <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)] px-3.5 py-2.5 text-xs text-[var(--color-text-secondary)]">
        <Badge tone="blue">Max {limits.max_video_mb} MB</Badge>
        <Badge tone="teal">
          Max {formatDuration(maxDurationSec)} ({kind === 'reel' ? 'Reel' : 'Video'})
        </Badge>
        <Badge tone="neutral">Up to {limits.max_video_resolution}p</Badge>
        <span className="truncate text-[11px] text-[var(--color-text-muted)]">
          Formats:{' '}
          {limits.allowed_video_formats
            .map((m) => m.replace('video/', '').toUpperCase())
            .join(', ')}
        </span>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        {/* Source Selection / Camera / Video Preview */}
        <Card className="p-4 sm:p-5">
          {!videoFile && !cameraOpen && (
            <div className="flex flex-col items-center justify-center rounded-[var(--radius-lg)] border-2 border-dashed border-[var(--color-border-default)] bg-[var(--color-bg-ice)] px-4 py-8 text-center sm:py-10">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]">
                {validatingFile ? (
                  <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-6 w-6" aria-hidden="true" />
                )}
              </div>
              <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
                {validatingFile ? 'Validating video signature...' : `Choose your ${kind}`}
              </h2>
              <p className="mt-1 max-w-sm text-xs text-[var(--color-text-secondary)]">
                Files are checked with magic-byte verification before upload to keep the community safe.
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/mp4,video/quicktime,video/webm"
                  onChange={handleGalleryChange}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  disabled={validatingFile}
                  onClick={() => fileInputRef.current?.click()}
                  leftIcon={<Upload className="h-4 w-4" />}
                  className="rounded-full"
                >
                  Select from Gallery
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  disabled={validatingFile}
                  onClick={() => void handleOpenCamera()}
                  leftIcon={<Camera className="h-4 w-4" />}
                  className="rounded-full"
                >
                  Record with Camera
                </Button>
              </div>

              {cameraError && (
                <div className="mt-4 w-full max-w-md text-left">
                  <Alert tone="warning">{cameraError}</Alert>
                </div>
              )}
            </div>
          )}

          {/* Camera Recorder Panel */}
          {cameraOpen && !videoFile && (
            <div className="flex flex-col gap-3">
              <div className="relative overflow-hidden rounded-[var(--radius-lg)] bg-black">
                <video
                  ref={liveVideoRef}
                  muted
                  playsInline
                  autoPlay
                  className={cn(
                    'mx-auto max-h-[60dvh] w-full object-cover',
                    kind === 'reel' ? 'aspect-[9/16] max-w-[320px]' : 'aspect-video',
                  )}
                />
                {isRecording && (
                  <div className="absolute left-3 top-3 inline-flex items-center gap-2 rounded-full bg-rose-600/90 px-3 py-1 text-xs font-semibold text-white">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
                    <span>REC {formatDuration(recordElapsedSec)}</span>
                  </div>
                )}
              </div>
              {cameraError && <Alert tone="warning">{cameraError}</Alert>}
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {!isRecording ? (
                  <Button
                    type="button"
                    variant="danger"
                    size="lg"
                    onClick={handleStartRecording}
                    leftIcon={<Camera className="h-4 w-4" />}
                    className="rounded-full"
                  >
                    Start Recording
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    onClick={handleStopRecording}
                    leftIcon={<Square className="h-4 w-4 fill-current" />}
                    className="rounded-full"
                  >
                    Stop &amp; Use Clip
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="lg"
                  onClick={stopCameraTracks}
                  className="rounded-full"
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}

          {/* Selected Video Preview + Trim + Cover Selector */}
          {videoFile && videoUrl && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
                    {videoFile.name}
                  </p>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    {formatBytes(videoFile.size)}
                    {videoMeta && videoMeta.width > 0 && videoMeta.height > 0
                      ? ` • ${videoMeta.width}×${videoMeta.height}`
                      : ''}
                    {durationTotal > 0 ? ` • ${formatDuration(durationTotal)}` : ''}
                  </p>
                </div>
                {!isBusy && pipelineState !== 'READY' && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleClearVideo}
                    leftIcon={<X className="h-4 w-4" />}
                  >
                    Replace
                  </Button>
                )}
              </div>

              <div className="overflow-hidden rounded-[var(--radius-lg)] bg-black">
                <video
                  ref={previewVideoRef}
                  src={videoUrl}
                  poster={coverPreviewUrl ?? undefined}
                  controls
                  playsInline
                  onTimeUpdate={handlePreviewTimeUpdate}
                  className={cn(
                    'mx-auto max-h-[55dvh] w-full object-contain',
                    kind === 'reel' ? 'max-w-[340px]' : '',
                  )}
                />
              </div>

              {/* Trim Controls */}
              {durationTotal > 1 && (
                <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-primary)]">
                      <Scissors className="h-3.5 w-3.5 text-[var(--color-accent-blue)]" aria-hidden="true" />
                      <span>Trim clip</span>
                    </span>
                    <span
                      className={cn(
                        'text-xs font-medium',
                        trimmedDuration > maxDurationSec
                          ? 'text-[var(--color-accent-rose)]'
                          : 'text-[var(--color-text-secondary)]',
                      )}
                    >
                      {formatDuration(trimStartSec)} → {formatDuration(trimEndSec)} ({formatDuration(trimmedDuration)})
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="flex flex-col gap-1 text-xs text-[var(--color-text-secondary)]">
                      <span>Start: {formatDuration(trimStartSec)}</span>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0, durationTotal - 0.5)}
                        step={0.1}
                        disabled={isBusy}
                        value={trimStartSec}
                        onChange={(e) => {
                          const next = Number(e.target.value);
                          setTrimStartSec(Math.min(next, Math.max(0, trimEndSec - 0.5)));
                          if (previewVideoRef.current) {
                            previewVideoRef.current.currentTime = next;
                          }
                        }}
                        className="h-8 w-full accent-[var(--color-accent-blue)]"
                      />
                    </label>

                    <label className="flex flex-col gap-1 text-xs text-[var(--color-text-secondary)]">
                      <span>End: {formatDuration(trimEndSec)}</span>
                      <input
                        type="range"
                        min={0.5}
                        max={durationTotal}
                        step={0.1}
                        disabled={isBusy}
                        value={trimEndSec || durationTotal}
                        onChange={(e) => {
                          const next = Number(e.target.value);
                          setTrimEndSec(Math.max(next, trimStartSec + 0.5));
                        }}
                        className="h-8 w-full accent-[var(--color-accent-blue)]"
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* Cover / Thumbnail Picker */}
              <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-primary)]">
                    <ImageIcon className="h-3.5 w-3.5 text-[var(--color-accent-teal)]" aria-hidden="true" />
                    <span>Cover Thumbnail</span>
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <input
                      ref={coverInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => void handleCustomCoverUpload(e)}
                      className="hidden"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => coverInputRef.current?.click()}
                      className="min-h-[38px]"
                    >
                      Upload Image
                    </Button>
                  </div>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="h-24 w-20 shrink-0 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-black/10">
                    {coverPreviewUrl ? (
                      <img
                        src={coverPreviewUrl}
                        alt="Selected cover thumbnail"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[10px] text-[var(--color-text-muted)]">
                        Auto
                      </div>
                    )}
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <label className="flex flex-col gap-1 text-xs text-[var(--color-text-secondary)]">
                      <span>Capture frame at {formatDuration(frameScrubSec)}</span>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0.1, durationTotal)}
                        step={0.1}
                        disabled={isBusy || durationTotal <= 0}
                        value={Math.min(frameScrubSec, Math.max(0.1, durationTotal))}
                        onChange={(e) => {
                          const sec = Number(e.target.value);
                          setFrameScrubSec(sec);
                          if (previewVideoRef.current) {
                            previewVideoRef.current.currentTime = sec;
                          }
                        }}
                        className="h-8 w-full accent-[var(--color-accent-blue)]"
                      />
                    </label>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={capturingFrame}
                      disabled={isBusy || durationTotal <= 0}
                      onClick={() => void handleCaptureFrame()}
                      className="w-fit min-h-[38px]"
                    >
                      Capture Frame
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </Card>

        {/* Metadata Details */}
        <Card className="flex flex-col gap-4 p-4 sm:p-5">
          <Input
            label="Title"
            required
            maxLength={200}
            disabled={isBusy}
            placeholder={
              kind === 'reel'
                ? 'e.g. Quick tip to debug React hydration in 30s'
                : 'e.g. How we solved local water drainage with IoT sensors'
            }
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          <Textarea
            label="Description"
            rows={3}
            disabled={isBusy}
            placeholder="Share context, steps, or what viewers should try..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={2000}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-sm font-medium text-[var(--color-text-primary)]">
              <span>Category</span>
              <select
                disabled={isBusy}
                value={selectedCategorySlug}
                onChange={(e) => setSelectedCategorySlug(e.target.value)}
                className="h-11 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-sm font-normal text-[var(--color-text-primary)] focus:border-[var(--color-accent-blue)] focus:outline-none"
              >
                {categories.map((cat) => (
                  <option key={cat.slug} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5 text-sm font-medium text-[var(--color-text-primary)]">
              <span>Visibility</span>
              <select
                disabled={isBusy}
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as ProblemVisibilityDb)}
                className="h-11 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-sm font-normal text-[var(--color-text-primary)] focus:border-[var(--color-accent-blue)] focus:outline-none"
              >
                {VISIBILITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} — {opt.desc}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-col gap-2">
            <Input
              label="Hashtags"
              disabled={isBusy}
              placeholder="e.g. productivity coding india (space or comma separated)"
              value={hashtagsRaw}
              onChange={(e) => setHashtagsRaw(e.target.value)}
            />
            {parsedHashtags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {parsedHashtags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-0.5 rounded-full bg-[var(--color-accent-blue-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-accent-blue)]"
                  >
                    <Hash className="h-3 w-3" aria-hidden="true" />
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        </Card>

        {/* Publish Preview toggle */}
        {videoFile && title.trim() && (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setShowPreviewCard((v) => !v)}
              className="inline-flex w-fit cursor-pointer items-center gap-1.5 text-xs font-semibold text-[var(--color-accent-blue)] hover:underline"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showPreviewCard ? 'Hide feed preview' : 'Preview before publish'}</span>
            </button>
            {showPreviewCard && (
              <Card className="flex items-center gap-3 p-3.5">
                <div className="h-20 w-16 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-black">
                  {coverPreviewUrl ? (
                    <img
                      src={coverPreviewUrl}
                      alt="Preview poster"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-white/60">
                      <Video className="h-5 w-5" aria-hidden="true" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={kind === 'reel' ? 'rose' : 'blue'}>
                      {kind === 'reel' ? 'Reel' : 'Video'}
                    </Badge>
                    <Badge tone="neutral">{visibility}</Badge>
                  </div>
                  <p className="mt-1 truncate text-sm font-semibold text-[var(--color-text-primary)]">
                    {title.trim()}
                  </p>
                  {description.trim() && (
                    <p className="line-clamp-2 text-xs text-[var(--color-text-secondary)]">
                      {description.trim()}
                    </p>
                  )}
                </div>
              </Card>
            )}
          </div>
        )}

        {/* Pipeline Status Bar */}
        {pipelineState !== 'IDLE' && (
          <Card className="flex flex-col gap-3 p-4 sm:p-5" aria-live="polite">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {pipelineState === 'READY' ? (
                  <CheckCircle2 className="h-5 w-5 text-[var(--color-accent-green)]" aria-hidden="true" />
                ) : pipelineState === 'FAILED' ? (
                  <AlertCircle className="h-5 w-5 text-[var(--color-accent-rose)]" aria-hidden="true" />
                ) : (
                  <Loader2 className="h-5 w-5 animate-spin text-[var(--color-accent-blue)]" aria-hidden="true" />
                )}
                <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                  {pipelineState === 'UPLOADING' && 'UPLOADING'}
                  {pipelineState === 'PROCESSING' && 'PROCESSING'}
                  {pipelineState === 'READY' && 'READY — Published!'}
                  {pipelineState === 'FAILED' && 'FAILED'}
                </span>
              </div>
              <span className="text-xs font-semibold tabular-nums text-[var(--color-text-secondary)]">
                {Math.round(uploadProgress?.percent ?? (pipelineState === 'READY' ? 100 : 0))}%
              </span>
            </div>

            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--color-bg-ice)]">
              <div
                className={cn(
                  'h-full rounded-full transition-[width] duration-200',
                  pipelineState === 'FAILED'
                    ? 'bg-[var(--color-accent-rose)]'
                    : pipelineState === 'READY'
                      ? 'bg-[var(--color-accent-green-solid)]'
                      : 'bg-[var(--color-accent-blue)]',
                )}
                style={{
                  width: `${Math.min(100, Math.max(2, uploadProgress?.percent ?? (pipelineState === 'READY' ? 100 : 4)))}%`,
                }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-text-secondary)]">
              <span>{uploadProgress?.message ?? ''}</span>
              <div className="flex items-center gap-1.5">
                {(['UPLOADING', 'PROCESSING', 'READY'] as const).map((step) => {
                  const done =
                    pipelineState === 'READY' ||
                    (step === 'UPLOADING' && pipelineState === 'PROCESSING');
                  const active = step === pipelineState;
                  return (
                    <span
                      key={step}
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                        active
                          ? 'bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]'
                          : done
                            ? 'bg-[var(--color-accent-green-soft)] text-[var(--color-accent-green)]'
                            : 'bg-[var(--color-bg-ice)] text-[var(--color-text-muted)]',
                      )}
                    >
                      {step}
                    </span>
                  );
                })}
              </div>
            </div>

            {isBusy && (
              <div>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={handleCancelUpload}
                  className="min-h-[40px]"
                >
                  Cancel Upload
                </Button>
              </div>
            )}

            {pipelineState === 'READY' && publishedItem && (
              <div className="flex flex-wrap gap-2 pt-1">
                <Link
                  to={
                    publishedItem.kind === 'reel'
                      ? `/reels?id=${publishedItem.id}`
                      : `/video/${publishedItem.id}`
                  }
                  className="cs-btn-primary inline-flex min-h-[44px] items-center rounded-full px-5 text-sm font-semibold"
                >
                  {publishedItem.kind === 'reel' ? 'Open in Reels' : 'Watch Video'}
                </Link>
              </div>
            )}
          </Card>
        )}

        {uploadError && (
          <Alert tone="error">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{uploadError}</span>
              {videoFile && pipelineState === 'FAILED' && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void runUpload()}
                  leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                >
                  Retry Upload
                </Button>
              )}
            </div>
          </Alert>
        )}

        {/* Submit Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <Link
            to={kind === 'reel' ? '/reels' : '/home'}
            className="inline-flex min-h-[44px] items-center rounded-full px-4 text-sm font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)]"
          >
            Cancel
          </Link>
          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={isBusy}
            disabled={!videoFile || !title.trim() || isBusy || pipelineState === 'READY'}
            className="min-h-[44px] rounded-full px-6"
          >
            {kind === 'reel' ? 'Publish Reel' : 'Publish Video'}
          </Button>
        </div>
      </form>
    </div>
  );
}
