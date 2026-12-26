import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  BarChart3,
  Bookmark,
  CheckCircle2,
  Eye,
  Heart,
  ImagePlus,
  MessageCircle,
  Pencil,
  Plus,
  Send,
  Share2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ROUTES } from '@/constants';
import {
  attachmentService,
  categoryService,
  engagementService,
  getPublicMediaUrl,
  pollService,
  problemService,
  recommendationService,
  savedService,
  solutionService,
  storyService,
  tagService,
  type FeedItem,
  type FeedMode,
  type PollData,
  type PostMediaRecord,
} from '@/services';
import { getSupabaseClient } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { LiveFeedCard, RealCommentsSection } from '@/components/domain';
import { MediaLightbox, PollWidget, VerifiedBadge } from '@/components/social';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Dialog,
  EmptyState,
  Input,
  Skeleton,
  Tabs,
  Textarea,
  useToast,
} from '@/components/ui';
import { cn, formatRelativeTime } from '@/lib/utilities';

const PROBLEM_TABS: Array<{ value: FeedMode; label: string }> = [
  { value: 'latest', label: 'Latest' },
  { value: 'trending', label: 'Trending' },
  { value: 'unanswered', label: 'Unanswered' },
  { value: 'most_helpful', label: 'Most Helpful' },
  { value: 'following', label: 'Following' },
];

export function ProblemsPage() {
  const [tab, setTab] = useState<FeedMode>('latest');
  const [items, setItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      const res = await recommendationService.getFeed({ mode: tab, limit: 24 });
      if (!active) return;
      if (res.ok) {
        setItems(res.data);
      } else {
        setItems([]);
        setError(res.error.message);
      }
      setLoading(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, [tab]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">Problems</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Browse open questions and community-solved problems.
          </p>
        </div>
        <Link to={ROUTES.PROBLEMS_CREATE}>
          <Button>
            <Plus className="h-4 w-4" aria-hidden="true" /> Create Post
          </Button>
        </Link>
      </div>

      <Tabs
        items={PROBLEM_TABS.map((t) => ({ value: t.value, label: t.label }))}
        value={tab}
        onChange={(v) => setTab(v as FeedMode)}
      />

      {error && (
        <Alert variant="warning" title="Feed unavailable">
          {error}
        </Alert>
      )}

      {loading ? (
        <div className="flex flex-col gap-3.5">
          <Skeleton className="h-48 w-full rounded-[24px]" />
          <Skeleton className="h-48 w-full rounded-[24px]" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="No problems here yet"
          description="Be the first to share a real problem for the community to help solve."
          action={
            <Link to={ROUTES.PROBLEMS_CREATE}>
              <Button>Create Post</Button>
            </Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          {items.map((item) => (
            <LiveFeedCard
              key={item.id}
              item={item}
              onDismiss={(id) => setItems((prev) => prev.filter((x) => x.id !== id))}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface LocalMediaItem {
  id: string;
  file: File;
  previewUrl: string;
  isVideo: boolean;
  progress: number;
}

export function CreateProblemPage() {
  const { user } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();

  const [composerMode, setComposerMode] = useState<'post' | 'story'>('post');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categories, setCategories] = useState<Array<{ id: string; name: string; slug: string }>>([]);
  const [categoryId, setCategoryId] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'unlisted'>('public');
  const [mediaItems, setMediaItems] = useState<LocalMediaItem[]>([]);
  const [enablePoll, setEnablePoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  const [storyFile, setStoryFile] = useState<File | null>(null);
  const [storyPreview, setStoryPreview] = useState<string | null>(null);
  const [storyCaption, setStoryCaption] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const storyInputRef = useRef<HTMLInputElement>(null);
  const urlsRef = useRef<string[]>([]);

  useEffect(() => {
    let active = true;
    void categoryService.listActive().then((res) => {
      if (!active || !res.ok) return;
      setCategories(res.data.map((c) => ({ id: c.id, name: c.name, slug: c.slug })));
      if (res.data[0]) setCategoryId(res.data[0].id);
    });
    return () => {
      active = false;
      for (const u of urlsRef.current) URL.revokeObjectURL(u);
    };
  }, []);

  const handleAddMedia = (files: FileList | null) => {
    if (!files) return;
    const next: LocalMediaItem[] = [];
    for (const file of Array.from(files).slice(0, 6 - mediaItems.length)) {
      if (
        !file.type.startsWith('image/') &&
        !file.type.startsWith('video/') &&
        file.type !== 'application/pdf'
      ) {
        push({ variant: 'error', title: 'Unsupported file', description: `${file.name} is not an image, video, or PDF.` });
        continue;
      }
      const previewUrl = URL.createObjectURL(file);
      urlsRef.current.push(previewUrl);
      next.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl,
        isVideo: file.type.startsWith('video/'),
        progress: 0,
      });
    }
    setMediaItems((prev) => [...prev, ...next]);
  };

  const handleRemoveMedia = (id: string) => {
    setMediaItems((prev) => {
      const target = prev.find((m) => m.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((m) => m.id !== id);
    });
  };

  const handleSubmitPost = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Please log in to publish.' });
      navigate(ROUTES.LOGIN);
      return;
    }
    if (title.trim().length < 5) {
      push({ variant: 'error', title: 'Title too short', description: 'Write at least 5 characters.' });
      return;
    }
    if (description.trim().length < 15) {
      push({ variant: 'error', title: 'Description too short', description: 'Provide a bit more context (15+ characters).' });
      return;
    }
    if (!categoryId) {
      push({ variant: 'error', title: 'Choose a topic', description: 'Select a category for your post.' });
      return;
    }

    setSubmitting(true);
    setUploadStatus('Creating post...');

    const created = await problemService.createProblem({
      title: title.trim(),
      description: description.trim(),
      categoryId,
      status: 'open',
      visibility,
    });

    if (!created.ok) {
      setSubmitting(false);
      setUploadStatus(null);
      push({ variant: 'error', title: 'Could not publish', description: created.error.message });
      return;
    }

    const problemId = created.data.id;

    // Persist real post_type metadata when M007 column is available
    const client = getSupabaseClient();
    if (client) {
      const derivedType = enablePoll && pollQuestion.trim()
        ? 'poll'
        : mediaItems.some((m) => m.isVideo)
          ? 'video'
          : mediaItems.length > 1
            ? 'multi_image'
            : mediaItems.length === 1
              ? 'image'
              : 'problem';
      await (client as unknown as {
        from: (t: string) => {
          update: (p: Record<string, unknown>) => { eq: (c: string, v: string) => Promise<unknown> };
        };
      })
        .from('problems')
        .update({ post_type: derivedType })
        .eq('id', problemId);
    }

    // Persist tags to tags + problem_tags
    const parsedTags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    if (parsedTags.length > 0) {
      await tagService.attachTags(problemId, parsedTags);
    }

    // Upload real compressed images / videos to post-media bucket
    if (mediaItems.length > 0) {
      for (let i = 0; i < mediaItems.length; i++) {
        const m = mediaItems[i];
        if (!m) continue;
        setUploadStatus(`Uploading media ${i + 1} of ${mediaItems.length}...`);
        const upRes = await attachmentService.uploadPostMedia(problemId, m.file, i, (pct) => {
          setMediaItems((prev) => prev.map((x) => (x.id === m.id ? { ...x, progress: pct } : x)));
        });
        if (!upRes.ok) {
          push({ variant: 'error', title: `Upload failed for ${m.file.name}`, description: upRes.error.message });
        }
      }
    }

    // Persist real poll if enabled
    if (enablePoll && pollQuestion.trim()) {
      setUploadStatus('Saving poll...');
      const pollRes = await pollService.createPoll(problemId, pollQuestion, pollOptions);
      if (!pollRes.ok) {
        push({ variant: 'error', title: 'Poll could not be saved', description: pollRes.error.message });
      }
    }

    setSubmitting(false);
    setUploadStatus(null);
    push({ variant: 'success', title: 'Published!', description: 'Your post is now live.' });
    navigate(`/problem/${problemId}`);
  };

  const handlePublishStory = async () => {
    if (!user) {
      navigate(ROUTES.LOGIN);
      return;
    }
    if (!storyFile) return;
    setSubmitting(true);
    const res = await storyService.createStory(storyFile, storyCaption);
    setSubmitting(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Story failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: 'Story published', description: 'Visible to followers for 24 hours.' });
    navigate(ROUTES.HOME);
  };

  const selectedCategoryName = categories.find((c) => c.id === categoryId)?.name ?? 'Topic';

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">Create</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Share a real problem, photos, video, poll, or 24-hour story.
          </p>
        </div>

        <Tabs
          items={[
            { value: 'post', label: 'Problem / Post' },
            { value: 'story', label: '24h Story' },
          ]}
          value={composerMode}
          onChange={(v) => setComposerMode(v as 'post' | 'story')}
        />
      </div>

      {!user && (
        <Alert variant="warning" title="Sign in required">
          Please{' '}
          <Link to={ROUTES.LOGIN} className="font-semibold underline">
            sign in
          </Link>{' '}
          to publish posts or stories.
        </Alert>
      )}

      {composerMode === 'story' ? (
        <div className="rounded-[24px] border border-white/85 bg-white/90 p-5 shadow-[0_8px_28px_rgba(15,35,75,0.06)]">
          <input
            ref={storyInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              if (storyPreview) URL.revokeObjectURL(storyPreview);
              const u = URL.createObjectURL(f);
              urlsRef.current.push(u);
              setStoryFile(f);
              setStoryPreview(u);
            }}
          />

          {!storyPreview ? (
            <button
              type="button"
              onClick={() => storyInputRef.current?.click()}
              className="flex h-64 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-ice)]/60 hover:border-[#1D6BFF] hover:bg-[#EEF4FF]"
            >
              <Upload className="h-7 w-7 text-[#1D6BFF]" />
              <span className="text-sm font-semibold text-[#0F1E33]">Upload photo or video story</span>
              <span className="text-xs text-[var(--color-text-muted)]">JPEG, PNG, WebP, MP4, WebM • max 25 MB</span>
            </button>
          ) : (
            <div className="relative overflow-hidden rounded-2xl bg-black">
              {storyFile?.type.startsWith('video/') ? (
                <video src={storyPreview} controls className="max-h-96 w-full object-contain" />
              ) : (
                <img src={storyPreview} alt="Story preview" className="max-h-96 w-full object-contain" />
              )}
              <button
                type="button"
                aria-label="Remove story media"
                onClick={() => {
                  setStoryFile(null);
                  setStoryPreview(null);
                }}
                className="absolute right-3 top-3 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="mt-4">
            <Input
              label="Caption (optional)"
              value={storyCaption}
              onChange={(e) => setStoryCaption(e.target.value)}
              maxLength={280}
              placeholder="Add context to your story..."
            />
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => navigate(ROUTES.HOME)}>
              Cancel
            </Button>
            <Button loading={submitting} disabled={!storyFile || !user} onClick={() => void handlePublishStory()}>
              Publish Story
            </Button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(e) => void handleSubmitPost(e)}
          className="flex flex-col gap-4 rounded-[24px] border border-white/85 bg-white/90 p-5 shadow-[0_8px_28px_rgba(15,35,75,0.06)]"
        >
          <Input
            label="Title / Question"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Best approach to cut CI build times on a monorepo?"
            maxLength={160}
            required
          />

          <Textarea
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Explain the problem, constraints, what you tried, and what outcome you need..."
            rows={5}
            required
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-sm font-medium text-[#0F1E33]">
              Category
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                required
                className="h-10 rounded-xl border border-[var(--color-border-subtle)] bg-white px-3 text-sm text-[var(--color-text-primary)] focus:border-[#1D6BFF] focus:outline-none"
              >
                {categories.length === 0 && <option value="">Loading categories...</option>}
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.slug === 'programming' ? 'Coding (Programming)' : c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5 text-sm font-medium text-[#0F1E33]">
              Visibility
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as 'public' | 'unlisted')}
                className="h-10 rounded-xl border border-[var(--color-border-subtle)] bg-white px-3 text-sm text-[var(--color-text-primary)] focus:border-[#1D6BFF] focus:outline-none"
              >
                <option value="public">Public (visible in feed)</option>
                <option value="unlisted">Unlisted (link only)</option>
              </select>
            </label>
          </div>

          <Input
            label="Tags (comma separated)"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="e.g. react, performance, coding"
          />

          {/* Real Media Upload Area */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[#0F1E33]">Images & Video (optional)</span>
              <span className="text-xs text-[var(--color-text-muted)]">{mediaItems.length}/6 files • Auto-compressed</span>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,application/pdf"
              multiple
              className="sr-only"
              onChange={(e) => handleAddMedia(e.target.files)}
            />
            {mediaItems.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {mediaItems.map((m) => (
                  <div key={m.id} className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-[var(--color-bg-ice)]">
                    {m.isVideo ? (
                      <video src={m.previewUrl} className="h-full w-full object-cover" />
                    ) : (
                      <img src={m.previewUrl} alt={m.file.name} className="h-full w-full object-cover" />
                    )}
                    {m.progress > 0 && m.progress < 100 && (
                      <div className="absolute inset-x-0 bottom-0 bg-black/60 p-1">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/30">
                          <div className="h-full bg-[#38BDF8]" style={{ width: `${m.progress}%` }} />
                        </div>
                      </div>
                    )}
                    <button
                      type="button"
                      aria-label={`Remove ${m.file.name}`}
                      onClick={() => handleRemoveMedia(m.id)}
                      className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-black/65 text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={mediaItems.length >= 6}
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" /> Add Photo / Video
              </Button>
              <Button
                type="button"
                variant={enablePoll ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setEnablePoll((p) => !p)}
              >
                <BarChart3 className="h-4 w-4" aria-hidden="true" /> {enablePoll ? 'Remove Poll' : 'Add Poll'}
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setPreviewOpen(true)}>
                <Eye className="h-4 w-4" aria-hidden="true" /> Preview
              </Button>
            </div>
          </div>

          {/* Real Poll Builder */}
          {enablePoll && (
            <div className="flex flex-col gap-2.5 rounded-2xl border border-[#DCE8F8] bg-[#F5F9FF] p-4">
              <Input
                label="Poll question"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder="e.g. Which approach do you prefer?"
                maxLength={240}
              />
              {pollOptions.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={opt}
                    onChange={(e) =>
                      setPollOptions((prev) => prev.map((o, i) => (i === idx ? e.target.value : o)))
                    }
                    placeholder={`Option ${idx + 1}`}
                    maxLength={120}
                    className="h-9 flex-1 rounded-xl border border-[var(--color-border-subtle)] bg-white px-3 text-sm focus:border-[#1D6BFF] focus:outline-none"
                  />
                  {pollOptions.length > 2 && (
                    <button
                      type="button"
                      aria-label="Remove option"
                      onClick={() => setPollOptions((prev) => prev.filter((_, i) => i !== idx))}
                      className="cursor-pointer text-rose-500 hover:text-rose-700"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
              {pollOptions.length < 6 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setPollOptions((prev) => [...prev, ''])}
                >
                  <Plus className="h-3.5 w-3.5" /> Add option
                </Button>
              )}
            </div>
          )}

          {uploadStatus && (
            <p className="text-xs font-medium text-[#1D6BFF]">{uploadStatus}</p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" disabled={submitting} onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting} disabled={!user}>
              Publish Post
            </Button>
          </div>
        </form>
      )}

      <Dialog open={previewOpen} onClose={() => setPreviewOpen(false)} title="Post Preview" className="max-w-lg">
        <div className="flex flex-col gap-3">
          <p className="text-xs font-semibold text-[#1D6BFF]">In {selectedCategoryName}</p>
          <h3 className="text-lg font-bold text-[#0F1E33]">{title || 'Untitled post'}</h3>
          <p className="whitespace-pre-wrap text-sm text-[var(--color-text-secondary)]">
            {description || 'Your description will appear here.'}
          </p>
          {enablePoll && pollQuestion && (
            <div className="rounded-xl bg-[#F5F9FF] p-3 text-sm">
              <p className="font-semibold text-[#0F1E33]">{pollQuestion}</p>
              <ul className="mt-1 list-disc pl-5 text-xs text-[var(--color-text-secondary)]">
                {pollOptions.filter(Boolean).map((o, i) => (
                  <li key={i}>{o}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </Dialog>
    </div>
  );
}

interface DetailProblem {
  id: string;
  author_id: string;
  category_id: string;
  title: string;
  description: string;
  status: string;
  visibility: string;
  accepted_solution_id: string | null;
  created_at: string;
  profiles?: { username: string; display_name: string; avatar_url: string | null; is_verified?: boolean } | null;
  categories?: { name: string; slug: string } | null;
}

interface SolutionRow {
  id: string;
  problem_id: string;
  author_id: string;
  title: string;
  content: string;
  votes_score: number;
  created_at: string;
  profiles?: { username: string; display_name: string; avatar_url: string | null } | null;
}

export function ProblemDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();

  const [problem, setProblem] = useState<DetailProblem | null>(null);
  const [media, setMedia] = useState<PostMediaRecord[]>([]);
  const [poll, setPoll] = useState<PollData | null>(null);
  const [solutions, setSolutions] = useState<SolutionRow[]>([]);
  const [liked, setLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(0);
  const [saved, setSaved] = useState(false);
  const [sharesCount, setSharesCount] = useState(0);
  const [following, setFollowing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const [solTitle, setSolTitle] = useState('');
  const [solContent, setSolContent] = useState('');
  const [solSubmitting, setSolSubmitting] = useState(false);

  useEffect(() => {
    if (!id) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      const client = getSupabaseClient();
      if (!client) {
        setLoading(false);
        return;
      }

      const [probRes, solRes, engRes, mediaRes, pollRes] = await Promise.all([
        client
          .from('problems')
          .select('id, author_id, category_id, title, description, status, visibility, accepted_solution_id, created_at, profiles:author_id(username, display_name, avatar_url), categories:category_id(name, slug)')
          .eq('id', id)
          .is('deleted_at', null)
          .maybeSingle(),
        solutionService.listByProblem(id),
        engagementService.getEngagement([id]),
        (client as unknown as {
          from: (t: string) => {
            select: (c: string) => {
              eq: (k: string, v: string) => {
                order: (col: string, o: { ascending: boolean }) => Promise<{ data: PostMediaRecord[] | null }>;
              };
            };
          };
        })
          .from('post_media')
          .select('*')
          .eq('problem_id', id)
          .order('sort_order', { ascending: true }),
        (client as unknown as {
          from: (t: string) => {
            select: (c: string) => {
              eq: (k: string, v: string) => {
                maybeSingle: () => Promise<{
                  data: {
                    id: string;
                    question: string;
                    expires_at: string | null;
                    poll_options?: Array<{ id: string; label: string; votes_count: number; sort_order: number }>;
                  } | null;
                }>;
              };
            };
          };
        })
          .from('polls')
          .select('id, question, expires_at, poll_options(id, label, votes_count, sort_order)')
          .eq('problem_id', id)
          .maybeSingle(),
      ]);

      if (!active) return;

      const p = probRes.data as unknown as DetailProblem | null;
      setProblem(p);
      if (solRes.ok) setSolutions(solRes.data as unknown as SolutionRow[]);
      if (engRes.ok && engRes.data[0]) {
        setLiked(engRes.data[0].liked_by_me);
        setLikesCount(engRes.data[0].likes_count);
        setSaved(engRes.data[0].saved_by_me);
        setSharesCount(engRes.data[0].shares_count);
      }
      if (Array.isArray(mediaRes?.data)) setMedia(mediaRes.data);
      if (pollRes?.data) {
        const opts = (pollRes.data.poll_options ?? []).sort((a, b) => a.sort_order - b.sort_order);
        setPoll({
          id: pollRes.data.id,
          question: pollRes.data.question,
          expires_at: pollRes.data.expires_at,
          total_votes: opts.reduce((s, o) => s + Number(o.votes_count ?? 0), 0),
          my_vote_option_id: null,
          options: opts,
        });
      }

      if (p && user) {
        void engagementService.recordEvent(p.id, 'view');
        if (p.author_id !== user.id) {
          const followingIds = await engagementService.listFollowingIds();
          if (active && followingIds.ok) setFollowing(followingIds.data.includes(p.author_id));
        }
      }

      setLoading(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, [id, user]);

  const handleToggleLike = async () => {
    if (!problem || !user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to like this post.' });
      return;
    }
    const prevLiked = liked;
    const prevCount = likesCount;
    setLiked(!prevLiked);
    setLikesCount(Math.max(0, prevCount + (prevLiked ? -1 : 1)));
    const res = await engagementService.togglePostLike(problem.id);
    if (!res.ok) {
      setLiked(prevLiked);
      setLikesCount(prevCount);
      push({ variant: 'error', title: 'Like failed', description: res.error.message });
      return;
    }
    setLiked(res.data.liked);
    setLikesCount(res.data.count);
  };

  const handleToggleSave = async () => {
    if (!problem || !user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to save posts.' });
      return;
    }
    const prev = saved;
    setSaved(!prev);
    const res = prev
      ? await savedService.unsaveProblem(problem.id)
      : await savedService.saveProblem(problem.id);
    if (!res.ok) {
      setSaved(prev);
      push({ variant: 'error', title: 'Bookmark failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: !prev ? 'Saved to bookmarks' : 'Removed from bookmarks' });
  };

  const handleShare = async () => {
    if (!problem) return;
    const url = `${window.location.origin}/problem/${problem.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: problem.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        push({ variant: 'success', title: 'Link copied' });
      }
      if (user) {
        const res = await engagementService.recordEvent(problem.id, 'share');
        if (res.ok) setSharesCount((c) => c + 1);
      }
    } catch {
      // cancelled
    }
  };

  const handleToggleFollow = async () => {
    if (!problem || !user) {
      push({ variant: 'error', title: 'Sign in required' });
      return;
    }
    const prev = following;
    setFollowing(!prev);
    const res = await engagementService.toggleFollowUser(problem.author_id);
    if (!res.ok) {
      setFollowing(prev);
      return;
    }
    setFollowing(res.data.following);
  };

  const handleSubmitSolution = async (e: FormEvent) => {
    e.preventDefault();
    if (!problem || !user) return;
    if (solTitle.trim().length < 3 || solContent.trim().length < 15) {
      push({ variant: 'error', title: 'Add more detail', description: 'Include a short title and 15+ character solution.' });
      return;
    }
    setSolSubmitting(true);
    const res = await solutionService.submitSolution({
      problemId: problem.id,
      title: solTitle.trim(),
      content: solContent.trim(),
    });
    setSolSubmitting(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Could not submit solution', description: res.error.message });
      return;
    }
    setSolTitle('');
    setSolContent('');
    const refreshed = await solutionService.listByProblem(problem.id);
    if (refreshed.ok) setSolutions(refreshed.data as unknown as SolutionRow[]);
    push({ variant: 'success', title: 'Solution submitted!' });
  };

  const handleAccept = async (solutionId: string) => {
    if (!problem) return;
    const res = await solutionService.acceptSolution(problem.id, solutionId);
    if (!res.ok) {
      push({ variant: 'error', title: 'Could not accept solution', description: res.error.message });
      return;
    }
    setProblem((prev) => (prev ? { ...prev, accepted_solution_id: solutionId, status: 'solved' } : prev));
    push({ variant: 'success', title: 'Solution accepted!' });
  };

  const handleDeletePost = async () => {
    if (!problem) return;
    const res = await problemService.softDeleteProblem(problem.id);
    if (!res.ok) {
      push({ variant: 'error', title: 'Delete failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: 'Post deleted' });
    navigate(ROUTES.HOME);
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-64 w-full rounded-[24px]" />
        <Skeleton className="h-40 w-full rounded-[24px]" />
      </div>
    );
  }

  if (!problem) {
    return (
      <EmptyState
        title="Post not found"
        description="This problem may have been removed or is private."
        action={
          <Link to={ROUTES.HOME}>
            <Button>Back to Home</Button>
          </Link>
        }
      />
    );
  }

  const isAuthor = user?.id === problem.author_id;
  const authorUsername = problem.profiles?.username ?? 'member';
  const authorName = problem.profiles?.display_name ?? authorUsername;
  const categoryName = problem.categories?.name ?? 'General';
  const categorySlug = problem.categories?.slug ?? 'general';
  const visualMedia = media.filter((m) => m.media_type === 'image' || m.media_type === 'video');

  return (
    <div className="flex flex-col gap-5">
      <article className="rounded-[24px] border border-white/85 bg-white/92 p-5 shadow-[0_8px_28px_rgba(15,35,75,0.06)] sm:p-6">
        <header className="mb-4 flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link to={`/profile/${authorUsername}`}>
              <Avatar name={authorName} src={problem.profiles?.avatar_url ?? undefined} size="md" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <Link
                  to={`/profile/${authorUsername}`}
                  className="truncate text-[15px] font-bold text-[#0F1E33] hover:text-[#1D6BFF]"
                >
                  {authorUsername}
                </Link>
                {problem.profiles?.is_verified && <VerifiedBadge />}
              </div>
              <p className="text-xs text-[var(--color-text-muted)]">
                {formatRelativeTime(problem.created_at)} •{' '}
                <Link to={`/categories/${categorySlug}`} className="font-semibold text-[#1D6BFF] hover:underline">
                  In {categoryName}
                </Link>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isAuthor ? (
              <button
                type="button"
                onClick={() => void handleToggleFollow()}
                className={cn(
                  'cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
                  following ? 'bg-[#EAF2FF] text-[#1D6BFF]' : 'bg-[#F1F5FA] text-[#162940] hover:bg-[#E4ECF6]',
                )}
              >
                {following ? 'Following' : 'Follow'}
              </button>
            ) : (
              <>
                <Link to={`/problems/${problem.id}/edit`}>
                  <Button variant="secondary" size="sm">
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </Button>
                </Link>
                <Button variant="secondary" size="sm" onClick={() => void handleDeletePost()}>
                  <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                </Button>
              </>
            )}
          </div>
        </header>

        <div className="mb-2 flex flex-wrap gap-2">
          <Badge tone={problem.accepted_solution_id ? 'success' : 'info'}>
            {problem.accepted_solution_id ? 'Solved' : problem.status}
          </Badge>
        </div>

        <h1 className="text-[22px] font-bold leading-snug tracking-[-0.02em] text-[#0F1E33] sm:text-[26px]">
          {problem.title}
        </h1>
        <p className="mt-3 whitespace-pre-wrap text-[15px] leading-[1.65] text-[#2C3E52]">
          {problem.description}
        </p>

        {/* Real uploaded media gallery */}
        {visualMedia.length > 0 && (
          <div className={cn('mt-4 grid gap-2.5', visualMedia.length === 1 ? 'grid-cols-1' : 'grid-cols-2')}>
            {visualMedia.map((m, idx) => {
              const url = getPublicMediaUrl(m.storage_bucket, m.storage_path);
              const poster = getPublicMediaUrl(m.storage_bucket, m.thumbnail_path);
              if (!url) return null;
              return m.media_type === 'video' ? (
                <video
                  key={m.id}
                  src={url}
                  poster={poster ?? undefined}
                  controls
                  preload="metadata"
                  playsInline
                  className="max-h-[480px] w-full rounded-2xl bg-black object-contain"
                />
              ) : (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setLightboxIdx(idx)}
                  className="cursor-zoom-in overflow-hidden rounded-2xl bg-[var(--color-bg-ice)]"
                >
                  <img src={url} alt={m.alt_text ?? problem.title} className="max-h-[460px] w-full object-cover" />
                </button>
              );
            })}
          </div>
        )}

        {poll && (
          <div className="mt-4">
            <PollWidget initialPoll={poll} />
          </div>
        )}

        {/* Real persisted engagement bar */}
        <footer className="mt-5 flex items-center justify-between border-t border-[var(--color-border-subtle)] pt-3.5">
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => void handleToggleLike()}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold',
                liked ? 'text-rose-500' : 'text-[#2C3E52] hover:text-rose-500',
              )}
            >
              <Heart className={cn('h-5 w-5', liked && 'fill-current')} />
              <span className="tabular-nums">{likesCount}</span>
            </button>
            <a href="#comments" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2C3E52] hover:text-[#1D6BFF]">
              <MessageCircle className="h-5 w-5" />
              <span>Discuss</span>
            </a>
            <button
              type="button"
              onClick={() => void handleShare()}
              className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-[#2C3E52] hover:text-[#1D6BFF]"
            >
              <Share2 className="h-4.5 w-4.5" />
              <span className="tabular-nums">{sharesCount}</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => void handleToggleSave()}
            aria-pressed={saved}
            aria-label={saved ? 'Remove bookmark' : 'Bookmark post'}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold transition-colors',
              saved ? 'bg-[#EAF2FF] text-[#1D6BFF]' : 'text-[#2C3E52] hover:bg-[#EEF4FF]',
            )}
          >
            <Bookmark className={cn('h-4.5 w-4.5', saved && 'fill-current')} />
            <span>{saved ? 'Saved' : 'Save'}</span>
          </button>
        </footer>
      </article>

      {/* Solutions Section */}
      <section className="flex flex-col gap-4 rounded-[24px] border border-white/85 bg-white/90 p-5 shadow-[0_8px_28px_rgba(15,35,75,0.06)]">
        <h2 className="text-[18px] font-bold text-[#0F1E33]">Solutions ({solutions.length})</h2>

        {solutions.map((s) => {
          const accepted = problem.accepted_solution_id === s.id;
          return (
            <div
              key={s.id}
              className={cn(
                'rounded-2xl border p-4',
                accepted ? 'border-[#0D8259]/40 bg-[#ECFBF4]' : 'border-[var(--color-border-subtle)] bg-white',
              )}
            >
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-[#0F1E33]">{s.title}</span>
                  {accepted && (
                    <Badge tone="success">
                      <CheckCircle2 className="h-3 w-3" /> Accepted
                    </Badge>
                  )}
                </div>
                {isAuthor && !accepted && (
                  <Button size="sm" variant="secondary" onClick={() => void handleAccept(s.id)}>
                    Mark Accepted
                  </Button>
                )}
              </div>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#2C3E52]">{s.content}</p>
              <p className="mt-2 text-xs text-[var(--color-text-muted)]">
                Shared {formatRelativeTime(s.created_at)}
              </p>
            </div>
          );
        })}

        <form onSubmit={(e) => void handleSubmitSolution(e)} className="flex flex-col gap-2.5 border-t border-[var(--color-border-subtle)] pt-4">
          <h3 className="text-sm font-semibold text-[#0F1E33]">Contribute a Solution</h3>
          <Input
            value={solTitle}
            onChange={(e) => setSolTitle(e.target.value)}
            placeholder="Solution headline"
            disabled={!user}
          />
          <Textarea
            value={solContent}
            onChange={(e) => setSolContent(e.target.value)}
            placeholder={user ? 'Explain step-by-step how to solve this problem...' : 'Sign in to submit a solution.'}
            rows={3}
            disabled={!user}
          />
          <div className="flex justify-end">
            <Button type="submit" loading={solSubmitting} disabled={!user}>
              <Send className="h-3.5 w-3.5" /> Submit Solution
            </Button>
          </div>
        </form>
      </section>

      {/* Real Hydrated Comments */}
      <div className="rounded-[24px] border border-white/85 bg-white/90 p-5 shadow-[0_8px_28px_rgba(15,35,75,0.06)]">
        <RealCommentsSection problemId={problem.id} />
      </div>

      <MediaLightbox media={visualMedia} initialIndex={lightboxIdx} onClose={() => setLightboxIdx(null)} />
    </div>
  );
}

export function SolutionsPage() {
  const [items, setItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      const res = await recommendationService.getFeed({ mode: 'most_helpful', limit: 24 });
      if (!active) return;
      if (res.ok) {
        setItems(res.data);
      } else {
        setError(res.error.message);
      }
      setLoading(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">Helpful Solutions</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Community problems with top-rated and accepted answers.
        </p>
      </div>
      {error && <Alert variant="warning">{error}</Alert>}
      {loading ? (
        <Skeleton className="h-52 w-full rounded-[24px]" />
      ) : items.length === 0 ? (
        <EmptyState title="No solutions yet" description="Contribute the first solution to an open problem." />
      ) : (
        <div className="flex flex-col gap-4">
          {items.map((item) => (
            <LiveFeedCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
