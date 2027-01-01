import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Bell,
  BellOff,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  Flag,
  FolderPlus,
  GitCompareArrows,
  Heart,
  ImagePlus,
  Link2,
  MessageCircle,
  Pencil,
  Pin,
  Plus,
  Repeat2,
  Reply,
  Save,
  Send,
  Share2,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ROUTES } from '@/constants';
import {
  PRIMARY_POST_TYPE_CONFIGS,
  canEditPost,
  getIntelligentStatusMeta,
  getPostTypeBadgeMeta,
  getRemainingEditLabel,
  type ManagedPostType,
} from '@/lib/postTypeMeta';
import {
  attachmentService,
  categoryService,
  communityService,
  engagementService,
  getPublicMediaUrl,
  pollService,
  problemService,
  profileService,
  recommendationService,
  savedService,
  searchService,
  solutionService,
  storyService,
  tagService,
  type CommunitySummary,
  type FeedItem,
  type FeedMode,
  type PollData,
  type PopularSolutionSummary,
  type PostMediaRecord,
  type ProblemLinkItem,
  type RelatedProblemSummary,
  type SimilarProblemMatch,
  type SolutionReactionSummary,
  type SolutionReplyWithAuthor,
} from '@/services';
import type { SearchProblemResult } from '@/services/searchService';
import type { ProblemVisibilityDb } from '@/types/database';
import { getSupabaseClient } from '@/lib/supabase';
import { validateExternalUrl } from '@/lib/security';
import { useAuth } from '@/hooks/useAuth';
import { LiveFeedCard, RealCommentsSection, ReportModal } from '@/components/domain';
import { LIQUID_SPRING } from '@/components/common';
import {
  MediaLightbox,
  PollWidget,
  SaveToCollectionDialog,
  SolutionComparisonModal,
  VerifiedBadge,
  type ComparableSolution,
} from '@/components/social';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  EmptyState,
  Input,
  Skeleton,
  Tabs,
  Textarea,
  Toggle,
  useToast,
} from '@/components/ui';
import { cn, formatRelativeTime } from '@/lib/utilities';

function validateHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function parseTagsInput(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[\s,]+/)
        .map((t) => t.trim().replace(/^#+/, '').toLowerCase())
        .filter((t) => t.length >= 2 && t.length <= 32),
    ),
  ).slice(0, 8);
}

function renderInlineLinks(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(^|[\s(])([@#])([a-zA-Z0-9_][a-zA-Z0-9_-]{1,39})/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = pattern.exec(text);

  while (match !== null) {
    const prefix = match[1] ?? '';
    const sigil = match[2] ?? '';
    const token = match[3] ?? '';
    const tokenStart = match.index + prefix.length;
    if (tokenStart > lastIndex) nodes.push(text.slice(lastIndex, tokenStart));
    if (sigil === '@') {
      nodes.push(
        <Link
          key={`p-m-${tokenStart}`}
          to={`/profile/${encodeURIComponent(token.toLowerCase())}`}
          className="font-medium text-[var(--color-accent-blue)] hover:underline"
        >
          @{token}
        </Link>,
      );
    } else {
      nodes.push(
        <Link
          key={`p-h-${tokenStart}`}
          to={`/search?q=${encodeURIComponent(`#${token}`)}`}
          className="font-medium text-[var(--color-accent-blue)] hover:underline"
        >
          #{token}
        </Link>,
      );
    }
    lastIndex = match.index + match[0].length;
    match = pattern.exec(text);
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

const PROBLEM_TABS: Array<{ value: FeedMode; label: string }> = [
  { value: 'latest', label: 'Latest' },
  { value: 'trending', label: 'Trending' },
  { value: 'unanswered', label: 'Unanswered' },
  { value: 'most_helpful', label: 'Most Helpful' },
  { value: 'following', label: 'Following' },
];

type ProblemStatusChip = 'all' | 'open' | 'solved' | 'unsolved';

export function ProblemsPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<FeedMode>('latest');
  const [statusChip, setStatusChip] = useState<ProblemStatusChip>('all');
  const [categories, setCategories] = useState<Array<{ id: string; name: string; slug: string }>>([]);
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>('');
  const [items, setItems] = useState<FeedItem[]>([]);
  const [searchRows, setSearchRows] = useState<SearchProblemResult[]>([]);
  const [usingSearch, setUsingSearch] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void categoryService.listActive().then((res) => {
      if (!active || !res.ok) return;
      setCategories(res.data.map((c) => ({ id: c.id, name: c.name, slug: c.slug })));
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);

      if (statusChip === 'open' || statusChip === 'solved') {
        setUsingSearch(true);
        const sort =
          tab === 'most_helpful'
            ? 'most_solutions'
            : tab === 'trending'
              ? 'most_discussed'
              : 'latest';
        const res = await searchService.searchProblems({
          categorySlug: selectedCategorySlug || undefined,
          status: statusChip,
          sort,
          limit: 24,
        });
        if (!active) return;
        if (res.ok) {
          setSearchRows(res.data);
          setItems([]);
        } else {
          setSearchRows([]);
          setError(res.error.message);
        }
        setLoading(false);
        return;
      }

      setUsingSearch(false);
      const effectiveMode: FeedMode = statusChip === 'unsolved' ? 'unanswered' : tab;
      const res = await recommendationService.getFeed({
        mode: effectiveMode,
        categorySlug: selectedCategorySlug || null,
        limit: 24,
      });
      if (!active) return;
      if (res.ok) {
        setItems(res.data);
        setSearchRows([]);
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
  }, [tab, statusChip, selectedCategorySlug]);

  const categoryNameById = useMemo(
    () => new Map(categories.map((c) => [c.id, c.slug === 'programming' ? 'Coding' : c.name])),
    [categories],
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="cs-page-title text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">
            Problems
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Browse open questions and community-solved problems.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/knowledge">
            <Button variant="secondary" size="sm" className="min-h-[44px] sm:min-h-[36px]">
              <BookOpen className="h-4 w-4" aria-hidden="true" /> Knowledge Library
            </Button>
          </Link>
          {user && (
            <Link to="/saved?tab=drafts">
              <Button variant="ghost" size="sm" className="min-h-[44px] sm:min-h-[36px]">
                Drafts
              </Button>
            </Link>
          )}
          <Link to={ROUTES.PROBLEMS_CREATE}>
            <Button className="min-h-[44px] sm:min-h-[38px]">
              <Plus className="h-4 w-4" aria-hidden="true" /> Create Post
            </Button>
          </Link>
        </div>
      </div>

      <Tabs
        items={PROBLEM_TABS.map((t) => ({ value: t.value, label: t.label }))}
        value={tab}
        onChange={(v) => setTab(v as FeedMode)}
      />

      <div className="cs-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status">
          {(
            [
              { value: 'all', label: 'All' },
              { value: 'open', label: 'Open' },
              { value: 'solved', label: 'Solved' },
              { value: 'unsolved', label: 'Unsolved' },
            ] as const
          ).map((chip) => (
            <button
              key={chip.value}
              type="button"
              aria-pressed={statusChip === chip.value}
              onClick={() => setStatusChip(chip.value)}
              className={cn(
                'min-h-[38px] cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors sm:min-h-[32px]',
                statusChip === chip.value
                  ? 'border-[var(--color-accent-blue)] bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]'
                  : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]',
              )}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 text-xs font-medium text-[var(--color-text-secondary)]">
          <span className="sr-only">Category filter</span>
          <select
            value={selectedCategorySlug}
            onChange={(e) => setSelectedCategorySlug(e.target.value)}
            className="min-h-[40px] rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-accent-blue)] focus:outline-none sm:min-h-[34px]"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.slug === 'programming' ? 'Coding' : c.name}
              </option>
            ))}
          </select>
        </label>
      </div>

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
      ) : usingSearch ? (
        searchRows.length === 0 ? (
          <EmptyState
            title="No matching problems"
            description="Try a different status chip or category filter."
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setStatusChip('all');
                  setSelectedCategorySlug('');
                }}
              >
                Clear Filters
              </Button>
            }
          />
        ) : (
          <div className="flex flex-col gap-3.5">
            {searchRows.map((p) => {
              const solved = Boolean(p.accepted_solution_id || p.status === 'solved');
              return (
                <article
                  key={p.id}
                  className="cs-surface min-w-0 rounded-[24px] p-4 transition-shadow hover:shadow-[var(--shadow-md)] sm:p-5"
                >
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <Badge tone={solved ? 'success' : 'blue'}>
                      {solved ? 'Solved' : p.status.replace('_', ' ')}
                    </Badge>
                    <span className="text-xs font-semibold text-[var(--color-accent-blue)]">
                      {categoryNameById.get(p.category_id) ?? 'General'}
                    </span>
                    <span className="text-xs text-[var(--color-text-muted)]">
                      {formatRelativeTime(p.created_at)}
                    </span>
                  </div>
                  <h3 className="break-words text-[16.5px] font-semibold text-[var(--color-text-primary)]">
                    <Link to={`/problem/${p.id}`} className="hover:text-[var(--color-accent-blue)]">
                      {p.title}
                    </Link>
                  </h3>
                  <p className="mt-1 line-clamp-2 break-words text-sm text-[var(--color-text-secondary)]">
                    {p.description}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-4 text-xs font-medium text-[var(--color-text-muted)] tabular-nums">
                    <span>{p.votes_score} votes</span>
                    <span>{p.solutions_count} solutions</span>
                    <span>{p.comments_count} comments</span>
                  </div>
                </article>
              );
            })}
          </div>
        )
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
  progress: number;
}

const DRAFT_AUTOSAVE_KEY = 'cs_problem_draft_autosave_v1';

interface DraftAutosaveData {
  title: string;
  description: string;
  categoryId: string;
  communityId: string;
  tagsText: string;
  visibility: ProblemVisibilityDb;
  isAnonymous: boolean;
  bountyPoints: number;
  links: ProblemLinkItem[];
  enablePoll: boolean;
  pollQuestion: string;
  pollOptions: string[];
  savedAt: string;
}

function readLocalAutosave(): DraftAutosaveData | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_AUTOSAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DraftAutosaveData>;
    if (!parsed || (!parsed.title?.trim() && !parsed.description?.trim())) return null;
    return {
      title: typeof parsed.title === 'string' ? parsed.title : '',
      description: typeof parsed.description === 'string' ? parsed.description : '',
      categoryId: typeof parsed.categoryId === 'string' ? parsed.categoryId : '',
      communityId: typeof parsed.communityId === 'string' ? parsed.communityId : '',
      tagsText: typeof parsed.tagsText === 'string' ? parsed.tagsText : '',
      visibility: (parsed.visibility as ProblemVisibilityDb) ?? 'public',
      isAnonymous: Boolean(parsed.isAnonymous),
      bountyPoints: typeof parsed.bountyPoints === 'number' ? Math.max(0, parsed.bountyPoints) : 0,
      links: Array.isArray(parsed.links) ? parsed.links : [],
      enablePoll: Boolean(parsed.enablePoll),
      pollQuestion: typeof parsed.pollQuestion === 'string' ? parsed.pollQuestion : '',
      pollOptions: Array.isArray(parsed.pollOptions) && parsed.pollOptions.length >= 2 ? parsed.pollOptions : ['', ''],
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function clearLocalAutosave(): void {
  try {
    window.localStorage.removeItem(DRAFT_AUTOSAVE_KEY);
  } catch {
    // Ignore storage failures.
  }
}

export function CreateProblemPage() {
  const { user, profile } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const draftParamId = searchParams.get('draft');
  const typeParam = (searchParams.get('type') ?? '').toLowerCase().trim();
  const validTypeKeys = new Set<string>(PRIMARY_POST_TYPE_CONFIGS.map((c) => c.key));
  const initialPostType: ManagedPostType = validTypeKeys.has(typeParam)
    ? (typeParam as ManagedPostType)
    : typeParam === 'post' || typeParam === 'news' || typeParam === 'education' || typeParam === 'technology'
      ? 'information'
      : 'problem';

  const [selectedPostType, setSelectedPostType] = useState<ManagedPostType>(initialPostType);
  const [composerMode, setComposerMode] = useState<'post' | 'story'>('post');
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [pendingAutosave, setPendingAutosave] = useState<DraftAutosaveData | null>(() =>
    draftParamId ? null : readLocalAutosave(),
  );

  const [draftId, setDraftId] = useState<string | null>(draftParamId);
  const [savedDraftBanner, setSavedDraftBanner] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categories, setCategories] = useState<Array<{ id: string; name: string; slug: string }>>([]);
  const [communities, setCommunities] = useState<CommunitySummary[]>([]);
  const [categoryId, setCategoryId] = useState('');
  const [showCustomCategory, setShowCustomCategory] = useState(false);
  const [customCategory, setCustomCategory] = useState('');
  const [articleAuthorName, setArticleAuthorName] = useState('');
  const [communityId, setCommunityId] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [visibility, setVisibility] = useState<ProblemVisibilityDb>('public');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [bountyPoints, setBountyPoints] = useState(0);
  const [userReputation, setUserReputation] = useState<number>(0);

  const [links, setLinks] = useState<ProblemLinkItem[]>([]);
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const [linkLabelInput, setLinkLabelInput] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);

  const [similarProblems, setSimilarProblems] = useState<SimilarProblemMatch[]>([]);
  const [checkingSimilar, setCheckingSimilar] = useState(false);

  const [mediaItems, setMediaItems] = useState<LocalMediaItem[]>([]);
  const [enablePoll, setEnablePoll] = useState(initialPostType === 'poll');
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  const [storyFile, setStoryFile] = useState<File | null>(null);
  const [storyPreview, setStoryPreview] = useState<string | null>(null);
  const [storyCaption, setStoryCaption] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const storyInputRef = useRef<HTMLInputElement>(null);
  const urlsRef = useRef<string[]>([]);

  useEffect(() => {
    let active = true;
    const urls = urlsRef.current;
    void categoryService.listActive().then((res) => {
      if (!active || !res.ok) return;
      setCategories(res.data.map((c) => ({ id: c.id, name: c.name, slug: c.slug })));
      if (res.data[0]) setCategoryId((prev) => prev || (res.data[0]?.id ?? ''));
    });
    void communityService.listCommunities({ limit: 50 }).then((res) => {
      if (!active || !res.ok) return;
      setCommunities(res.data);
    });
    return () => {
      active = false;
      for (const u of urls) URL.revokeObjectURL(u);
    };
  }, []);

  // Load real reputation balance for bounty validation
  useEffect(() => {
    if (!profile?.username) return;
    let active = true;
    void profileService.getByUsername(profile.username).then((res) => {
      if (!active || !res.ok || !res.data) return;
      setUserReputation(Math.max(0, Number(res.data.reputation ?? 0)));
    });
    return () => {
      active = false;
    };
  }, [profile?.username]);

  // Load existing draft when ?draft=<id> is present
  useEffect(() => {
    if (!draftParamId || !user) return;
    let active = true;
    void problemService.getProblemById(draftParamId).then((res) => {
      if (!active || !res.ok || !res.data) return;
      const d = res.data;
      if (d.author_id !== user.id) {
        push({ variant: 'error', title: 'Draft unavailable', description: 'You can only edit your own drafts.' });
        return;
      }
      setDraftId(d.id);
      setTitle(d.title);
      setDescription(d.description);
      setCategoryId(d.category_id);
      setCommunityId(d.community_id ?? '');
      setVisibility(d.visibility);
      setIsAnonymous(Boolean(d.is_anonymous));
      setBountyPoints(Math.max(0, Number(d.bounty_points ?? 0)));
      if (Array.isArray(d.links)) {
        const parsed = d.links
          .filter((item): item is { url: string; label?: string } =>
            Boolean(item && typeof item === 'object' && 'url' in item && typeof item.url === 'string'),
          )
          .map((item) => ({ url: item.url, label: typeof item.label === 'string' ? item.label : undefined }));
        setLinks(parsed);
      }
    });
    return () => {
      active = false;
    };
  }, [draftParamId, user, push]);

  // Debounced deterministic live duplicate problem detection (zero AI!)
  useEffect(() => {
    const clean = title.trim();
    if (clean.length < 4) {
      const clearTimer = window.setTimeout(() => {
        setSimilarProblems([]);
        setCheckingSimilar(false);
      }, 0);
      return () => window.clearTimeout(clearTimer);
    }

    const timer = window.setTimeout(() => {
      setCheckingSimilar(true);
      void problemService
        .findSimilarProblems(clean, {
          categoryId: categoryId || null,
          excludeId: draftId,
        })
        .then((res) => {
          setCheckingSimilar(false);
          if (res.ok) {
            setSimilarProblems(res.data.slice(0, 4));
          }
        });
    }, 380);

    return () => window.clearTimeout(timer);
  }, [title, categoryId, draftId]);

  const handleAddMedia = (files: FileList | null) => {
    if (!files) return;
    const next: LocalMediaItem[] = [];
    for (const file of Array.from(files).slice(0, 10 - mediaItems.length)) {
      if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
        push({ variant: 'error', title: 'Unsupported file', description: `${file.name} is not a supported image (JPEG, PNG, WebP, GIF, AVIF) or PDF.` });
        continue;
      }
      const previewUrl = URL.createObjectURL(file);
      urlsRef.current.push(previewUrl);
      next.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl,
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

  // Debounced localStorage draft autosave
  useEffect(() => {
    if (draftParamId || composerMode !== 'post') return;
    if (!title.trim() && !description.trim() && links.length === 0 && !tagsText.trim()) return;
    const timer = window.setTimeout(() => {
      try {
        const snapshot: DraftAutosaveData = {
          title,
          description,
          categoryId,
          communityId,
          tagsText,
          visibility,
          isAnonymous,
          bountyPoints,
          links,
          enablePoll,
          pollQuestion,
          pollOptions,
          savedAt: new Date().toISOString(),
        };
        window.localStorage.setItem(DRAFT_AUTOSAVE_KEY, JSON.stringify(snapshot));
      } catch {
        // Ignore quota / storage errors.
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [
    draftParamId,
    composerMode,
    title,
    description,
    categoryId,
    communityId,
    tagsText,
    visibility,
    isAnonymous,
    bountyPoints,
    links,
    enablePoll,
    pollQuestion,
    pollOptions,
  ]);

  const handleRestoreAutosave = () => {
    if (!pendingAutosave) return;
    setTitle(pendingAutosave.title);
    setDescription(pendingAutosave.description);
    if (pendingAutosave.categoryId) setCategoryId(pendingAutosave.categoryId);
    setCommunityId(pendingAutosave.communityId);
    setTagsText(pendingAutosave.tagsText);
    setVisibility(pendingAutosave.visibility);
    setIsAnonymous(pendingAutosave.isAnonymous);
    setBountyPoints(pendingAutosave.bountyPoints);
    setLinks(pendingAutosave.links);
    setEnablePoll(pendingAutosave.enablePoll);
    setPollQuestion(pendingAutosave.pollQuestion);
    setPollOptions(pendingAutosave.pollOptions);
    setPendingAutosave(null);
    push({ variant: 'success', title: 'Draft restored', description: 'Your unsaved changes are back.' });
  };

  const handleDiscardAutosave = () => {
    clearLocalAutosave();
    setPendingAutosave(null);
  };

  const handleAddLink = () => {
    const check = validateExternalUrl(linkUrlInput);
    if (!check.valid || !check.normalized) {
      setLinkError(check.reason ?? 'Enter a valid public URL starting with https:// or http://');
      return;
    }
    const valid = check.normalized;
    if (links.some((l) => l.url === valid)) {
      setLinkError('This link has already been added.');
      return;
    }
    if (links.length >= 6) {
      setLinkError('You can attach up to 6 external links.');
      return;
    }
    setLinkError(null);
    setLinks((prev) => [...prev, { url: valid, label: linkLabelInput.trim() || undefined }]);
    setLinkUrlInput('');
    setLinkLabelInput('');
  };

  const parsedTags = useMemo(() => parseTagsInput(tagsText), [tagsText]);
  const safeBounty = Math.max(0, Math.floor(Number.isFinite(bountyPoints) ? bountyPoints : 0));
  const bountyError =
    safeBounty > userReputation
      ? `Bounty cannot exceed your current reputation (${userReputation} pts).`
      : null;

  const persistPost = async (targetStatus: 'draft' | 'open') => {
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Please log in to continue.' });
      navigate(ROUTES.LOGIN);
      return;
    }
    if (targetStatus === 'open') {
      if (title.trim().length < 5) {
        push({ variant: 'error', title: 'Title too short', description: 'Write at least 5 characters.' });
        return;
      }
      if (description.trim().length < 15) {
        push({ variant: 'error', title: 'Description too short', description: 'Provide a bit more context (15+ characters).' });
        return;
      }
    } else if (title.trim().length < 3) {
      push({ variant: 'error', title: 'Add a short title', description: 'Enter at least 3 characters to save a draft.' });
      return;
    }
    if (!categoryId) {
      push({ variant: 'error', title: 'Choose a topic', description: 'Select a category for your post.' });
      return;
    }
    if (bountyError) {
      push({ variant: 'error', title: 'Invalid bounty points', description: bountyError });
      return;
    }

    if (targetStatus === 'draft') setSavingDraft(true);
    else setSubmitting(true);
    setUploadStatus(targetStatus === 'draft' ? 'Saving draft...' : 'Creating post...');

    const derivedType: ManagedPostType =
      enablePoll && pollQuestion.trim() ? 'poll' : selectedPostType;

    const cleanAuthor = articleAuthorName.trim();
    const rawDesc = description.trim() || 'Draft in progress...';
    const finalDescription =
      derivedType === 'article' && cleanAuthor && !rawDesc.includes(`Author: ${cleanAuthor}`)
        ? `Author: ${cleanAuthor}\n\n${rawDesc}`
        : rawDesc;

    const payload = {
      title: title.trim(),
      description: finalDescription,
      categoryId,
      communityId: communityId || null,
      status: targetStatus,
      visibility,
      postType: derivedType,
      links,
      isAnonymous,
      bountyPoints: safeBounty,
    };

    const result = draftId
      ? await problemService.updateProblem(draftId, payload)
      : await problemService.createProblem(payload);

    if (!result.ok) {
      setSubmitting(false);
      setSavingDraft(false);
      setUploadStatus(null);
      push({ variant: 'error', title: targetStatus === 'draft' ? 'Draft save failed' : 'Could not publish', description: result.error.message });
      return;
    }

    const problemId = result.data.id;
    setDraftId(problemId);

    // Attach parsed #hashtags / tags plus any custom category entered by the user
    const customSlug = customCategory
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
    const finalTags = customSlug && !parsedTags.includes(customSlug)
      ? [customSlug, ...parsedTags].slice(0, 8)
      : parsedTags;
    if (finalTags.length > 0) {
      await tagService.attachTags(problemId, finalTags);
    }

    // Upload real compressed images to post-media bucket
    if (mediaItems.length > 0) {
      for (let i = 0; i < mediaItems.length; i++) {
        const m = mediaItems[i];
        if (!m) continue;
        setUploadStatus(`Uploading image ${i + 1} of ${mediaItems.length}...`);
        const upRes = await attachmentService.uploadPostMedia(problemId, m.file, i, (pct) => {
          setMediaItems((prev) => prev.map((x) => (x.id === m.id ? { ...x, progress: pct } : x)));
        });
        if (!upRes.ok) {
          push({ variant: 'error', title: `Upload failed for ${m.file.name}`, description: upRes.error.message });
        }
      }
      setMediaItems([]);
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
    setSavingDraft(false);
    setUploadStatus(null);

    if (targetStatus === 'draft') {
      clearLocalAutosave();
      setSavedDraftBanner(true);
      push({ variant: 'success', title: 'Draft saved', description: 'Find it anytime in Saved > Drafts.' });
      navigate(ROUTES.HOME, { replace: true });
      return;
    }

    clearLocalAutosave();
    push({ variant: 'success', title: 'Published!', description: 'Your post is now live.' });
    navigate(ROUTES.HOME, { replace: true });
  };

  const handleSubmitPost = async (e: FormEvent) => {
    e.preventDefault();
    await persistPost('open');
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
    navigate(ROUTES.HOME, { replace: true });
  };

  const selectedCategoryName = categories.find((c) => c.id === categoryId)?.name ?? 'Topic';
  const selectedCommunityName = communities.find((c) => c.id === communityId)?.name ?? null;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="cs-page-title text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">
            {draftId ? 'Edit Draft' : 'Create'}
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Share a real problem, links, photos, poll, or 24-hour story.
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
          to publish posts, save drafts, or share stories.
        </Alert>
      )}

      {pendingAutosave && composerMode === 'post' && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-accent-blue-border)] bg-[var(--color-accent-blue-soft)] px-4 py-3 text-sm"
        >
          <div className="min-w-0">
            <p className="font-semibold text-[var(--color-text-primary)]">
              Restore unsaved draft?
            </p>
            <p className="truncate text-xs text-[var(--color-text-secondary)]">
              {pendingAutosave.title ? `"${pendingAutosave.title}"` : 'Untitled draft'} saved locally.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDiscardAutosave}
              className="min-h-[38px]"
            >
              Discard
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleRestoreAutosave}
              className="min-h-[38px]"
            >
              Restore
            </Button>
          </div>
        </div>
      )}

      {savedDraftBanner && (
        <Alert variant="success" title="Draft saved">
          Your draft is safely stored. You can keep editing or manage it anytime in{' '}
          <Link to="/saved?tab=drafts" className="font-semibold underline">
            Saved &rarr; Drafts
          </Link>
          .
        </Alert>
      )}

      {composerMode === 'story' ? (
        <div className="cs-surface rounded-[24px] p-5">
          <input
            ref={storyInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              if (!f.type.startsWith('image/')) {
                push({ variant: 'error', title: 'Images only', description: 'Stories support JPEG, PNG, WebP, GIF, and AVIF images (max 10 MB).' });
                return;
              }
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
              className="flex h-64 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface-muted)] hover:border-[var(--color-accent-blue)] hover:bg-[var(--color-accent-blue-soft)]"
            >
              <Upload className="h-7 w-7 text-[var(--color-accent-blue)]" aria-hidden="true" />
              <span className="text-sm font-semibold text-[var(--color-text-primary)]">Upload photo story</span>
              <span className="text-xs text-[var(--color-text-muted)]">JPEG, PNG, WebP, GIF, AVIF • max 10 MB</span>
            </button>
          ) : (
            <div className="relative overflow-hidden rounded-2xl bg-black">
              <img src={storyPreview} alt="Story preview" className="max-h-96 w-full object-contain" />
              <button
                type="button"
                aria-label="Remove story media"
                onClick={() => {
                  setStoryFile(null);
                  setStoryPreview(null);
                }}
                className="absolute right-3 top-3 inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white sm:h-8 sm:w-8"
              >
                <X className="h-4 w-4" aria-hidden="true" />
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
        <form onSubmit={(e) => void handleSubmitPost(e)} className="cs-surface flex flex-col gap-5 rounded-[24px] p-5">
          {/* 3-Step Wizard Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] pb-3.5">
            <nav aria-label="Create post steps" className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { step: 1 as const, label: '1. Basics' },
                  { step: 2 as const, label: '2. Details & Media' },
                  { step: 3 as const, label: '3. Review & Publish' },
                ]
              ).map((item) => {
                const active = wizardStep === item.step;
                const done = wizardStep > item.step;
                return (
                  <button
                    key={item.step}
                    type="button"
                    aria-current={active ? 'step' : undefined}
                    onClick={() => setWizardStep(item.step)}
                    className={cn(
                      'inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors sm:min-h-[32px]',
                      active
                        ? 'border-[var(--color-accent-blue)] bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]'
                        : done
                          ? 'border-[var(--color-accent-green-border)] bg-[var(--color-accent-green-soft)] text-[var(--color-accent-green)]'
                          : 'border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]',
                    )}
                  >
                    {done && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {user && (
              <Link
                to="/saved?tab=drafts"
                className="text-xs font-semibold text-[var(--color-accent-blue)] hover:underline"
              >
                View saved drafts
              </Link>
            )}
          </div>

          {/* Step 1: Basics */}
          {wizardStep === 1 && (
            <div className="flex flex-col gap-4">
              <div>
                <p className="mb-2 text-xs font-semibold text-[var(--color-text-secondary)]">
                  Post Type
                </p>
                <div className="no-scrollbar flex flex-wrap gap-1.5">
                  {PRIMARY_POST_TYPE_CONFIGS.map((cfg) => {
                    const active = selectedPostType === cfg.key;
                    return (
                      <button
                        key={cfg.key}
                        type="button"
                        onClick={() => {
                          setSelectedPostType(cfg.key);
                          if (cfg.key === 'poll') setEnablePoll(true);
                          else setEnablePoll(false);
                        }}
                        className={cn(
                          'cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition-all',
                          active
                            ? 'border-[#1D6BFF] bg-[#1D6BFF] text-white shadow-sm'
                            : 'border-[var(--color-border-subtle)] bg-white text-[var(--color-text-secondary)] hover:border-[var(--color-accent-blue-border)] hover:bg-[#F3F8FF]',
                        )}
                      >
                        {cfg.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <Input
                label={
                  selectedPostType === 'question'
                    ? 'Question Title'
                    : selectedPostType === 'problem'
                      ? 'Problem Title'
                      : selectedPostType === 'poll'
                        ? 'Poll Question'
                        : selectedPostType === 'article'
                          ? 'Article / Research Paper Title'
                          : 'Post Title'
                }
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  selectedPostType === 'question'
                    ? 'e.g. How do I renew my driving license online?'
                    : selectedPostType === 'news'
                      ? 'e.g. New metro line opens next month...'
                      : selectedPostType === 'education'
                        ? 'e.g. Complete guide to SQL joins with examples'
                        : selectedPostType === 'technology'
                          ? 'e.g. Faster Vite builds with Rolldown bundler'
                          : 'e.g. Best approach to cut CI build times on a monorepo?'
                }
                maxLength={160}
                required
              />

              {/* Live Deterministic Duplicate Detection Banner */}
              {(checkingSimilar || similarProblems.length > 0) && (
                <div
                  aria-live="polite"
                  className="rounded-2xl border border-[var(--color-accent-amber-border)] bg-[var(--color-accent-amber-soft)] p-3.5"
                >
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-accent-amber)]">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {checkingSimilar
                      ? 'Checking for similar existing problems...'
                      : 'Similar problems already exist — check if one solves yours'}
                  </p>
                  {similarProblems.length > 0 && (
                    <ul className="mt-2 flex flex-col gap-1.5">
                      {similarProblems.map((sim) => (
                        <li key={sim.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <Link
                            to={`/problem/${sim.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-[var(--color-text-primary)] underline-offset-2 hover:text-[var(--color-accent-blue)] hover:underline"
                          >
                            {sim.title}
                          </Link>
                          <span className="shrink-0 text-[var(--color-text-muted)] tabular-nums">
                            {sim.status} • {sim.solutions_count} solutions
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-2">
                <label className="flex flex-col gap-1.5 text-sm font-medium text-[var(--color-text-primary)]">
                  Category
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    required
                    className="h-10 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-accent-blue)] focus:outline-none"
                  >
                    {categories.length === 0 && <option value="">Loading categories...</option>}
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.slug === 'programming' ? 'Coding (Programming)' : c.name}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  onClick={() => setShowCustomCategory((prev) => !prev)}
                  className="w-fit cursor-pointer text-xs font-semibold text-[var(--color-accent-blue)] hover:underline"
                >
                  {showCustomCategory ? 'Hide custom category' : '+ Write custom category'}
                </button>

                {showCustomCategory && (
                  <Input
                    label="Custom Category Name"
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    placeholder="e.g. Robotics, Local Civic Issue, Farming..."
                    maxLength={40}
                    hint="Saved automatically as a topic tag on your post."
                  />
                )}
              </div>

              {selectedPostType === 'article' && (
                <Input
                  label="Author Name (optional)"
                  value={articleAuthorName}
                  onChange={(e) => setArticleAuthorName(e.target.value)}
                  placeholder="e.g. Dr. A. P. J. Abdul Kalam or your name"
                  maxLength={100}
                  hint="Displayed at the top of your article or research paper."
                />
              )}

              <Textarea
                label="Description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explain the problem, constraints, what you tried, and what outcome you need... Supports @mentions and #hashtags."
                rows={6}
                required
              />
            </div>
          )}

          {/* Step 2: Details & Media */}
          {wizardStep === 2 && (
            <div className="flex flex-col gap-4">
              <Input
                label="Hashtags & Tags (comma or space separated)"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="e.g. #react #performance ci-cd"
                hint={parsedTags.length > 0 ? `Parsed: ${parsedTags.map((t) => `#${t}`).join(' ')}` : 'Up to 8 tags'}
              />

              {/* External Links Builder (SSRF-guarded) */}
              <div className="flex flex-col gap-2 rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-3.5">
                <span className="flex items-center gap-1.5 text-sm font-medium text-[var(--color-text-primary)]">
                  <Link2 className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />
                  External Links (optional)
                </span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,180px)_auto]">
                  <input
                    type="url"
                    value={linkUrlInput}
                    onChange={(e) => setLinkUrlInput(e.target.value)}
                    placeholder="https://example.com/reference"
                    aria-label="External link URL"
                    className="h-10 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-blue)] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={linkLabelInput}
                    onChange={(e) => setLinkLabelInput(e.target.value)}
                    placeholder="Label (optional)"
                    aria-label="External link label"
                    maxLength={60}
                    className="h-10 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-blue)] focus:outline-none"
                  />
                  <Button type="button" variant="secondary" size="sm" onClick={handleAddLink} className="min-h-[40px]">
                    <Plus className="h-4 w-4" aria-hidden="true" /> Add
                  </Button>
                </div>
                {linkError && (
                  <p role="alert" className="text-xs font-medium text-[var(--color-accent-rose)]">
                    {linkError}
                  </p>
                )}
                {links.length > 0 && (
                  <ul className="flex flex-wrap gap-2 pt-1">
                    {links.map((lnk) => (
                      <li
                        key={lnk.url}
                        className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-1 text-xs"
                      >
                        <ExternalLink className="h-3 w-3 shrink-0 text-[var(--color-accent-blue)]" aria-hidden="true" />
                        <span className="truncate font-medium text-[var(--color-text-primary)]">
                          {lnk.label || lnk.url}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove link ${lnk.label || lnk.url}`}
                          onClick={() => setLinks((prev) => prev.filter((x) => x.url !== lnk.url))}
                          className="cursor-pointer text-[var(--color-text-muted)] hover:text-[var(--color-accent-rose)]"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Real Image Upload Area */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-[var(--color-text-primary)]">Images &amp; PDF (optional)</span>
                  <span className="text-xs text-[var(--color-text-muted)]">{mediaItems.length}/10 files • Max 10 MB • Auto-compressed</span>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/avif,application/pdf"
                  multiple
                  className="sr-only"
                  onChange={(e) => handleAddMedia(e.target.files)}
                />
                {mediaItems.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {mediaItems.map((m) => (
                      <div key={m.id} className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-[var(--color-bg-ice)]">
                        <img src={m.previewUrl} alt={m.file.name} className="h-full w-full object-cover" />
                        {m.progress > 0 && m.progress < 100 && (
                          <div className="absolute inset-x-0 bottom-0 bg-black/60 p-1">
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/30">
                              <div className="h-full bg-[var(--color-sky-blue)]" style={{ width: `${m.progress}%` }} />
                            </div>
                          </div>
                        )}
                        <button
                          type="button"
                          aria-label={`Remove ${m.file.name}`}
                          onClick={() => handleRemoveMedia(m.id)}
                          className="absolute right-1.5 top-1.5 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-black/65 text-white sm:h-6 sm:w-6"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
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
                    disabled={mediaItems.length >= 10}
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] sm:min-h-[36px]"
                  >
                    <ImagePlus className="h-4 w-4" aria-hidden="true" /> Add Image / PDF
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Review & Publish + Collapsible Advanced Options */}
          {wizardStep === 3 && (
            <div className="flex flex-col gap-4">
              <article className="flex flex-col gap-3 rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-text-muted)]">
                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--color-text-primary)]">
                    <Eye className="h-3.5 w-3.5 text-[var(--color-accent-blue)]" aria-hidden="true" />
                    Preview:
                  </span>
                  <span className="font-semibold text-[var(--color-text-primary)]">
                    {isAnonymous ? 'Anonymous Member' : profile?.username ?? 'You'}
                  </span>
                  {isAnonymous && (
                    <Badge tone="neutral">
                      <EyeOff className="h-3 w-3" aria-hidden="true" /> Anonymous
                    </Badge>
                  )}
                  <span>•</span>
                  <span className="font-semibold text-[var(--color-accent-blue)]">In {selectedCategoryName}</span>
                  {selectedCommunityName && <span>• {selectedCommunityName}</span>}
                  <Badge tone="blue" className="capitalize">
                    {visibility}
                  </Badge>
                  {safeBounty > 0 && (
                    <Badge tone="amber">
                      <Award className="h-3 w-3" aria-hidden="true" /> {safeBounty} pts bounty
                    </Badge>
                  )}
                </div>

                <h2 className="break-words text-xl font-bold text-[var(--color-text-primary)]">
                  {title || 'Untitled problem'}
                </h2>
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--color-text-secondary)]">
                  {description || 'Your description will appear here.'}
                </p>

                {links.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {links.map((l) => (
                      <span
                        key={l.url}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] px-2.5 py-1 text-xs text-[var(--color-accent-blue)]"
                      >
                        <ExternalLink className="h-3 w-3" aria-hidden="true" /> {l.label || l.url}
                      </span>
                    ))}
                  </div>
                )}

                {parsedTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {parsedTags.map((t) => (
                      <span
                        key={t}
                        className="rounded-full bg-[var(--color-bg-ice)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-accent-blue)]"
                      >
                        #{t}
                      </span>
                    ))}
                  </div>
                )}

                {mediaItems.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {mediaItems.map((m) => (
                      <div key={m.id} className="aspect-[4/3] overflow-hidden rounded-xl bg-[var(--color-bg-ice)]">
                        <img src={m.previewUrl} alt={m.file.name} className="h-full w-full object-cover" />
                      </div>
                    ))}
                  </div>
                )}

                {enablePoll && pollQuestion && (
                  <div className="rounded-xl border border-[var(--color-accent-blue-border)] bg-[var(--color-accent-blue-soft)] p-3 text-sm">
                    <p className="font-semibold text-[var(--color-text-primary)]">{pollQuestion}</p>
                    <ul className="mt-1 list-disc pl-5 text-xs text-[var(--color-text-secondary)]">
                      {pollOptions.filter(Boolean).map((o, i) => (
                        <li key={i}>{o}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </article>

              {/* Collapsible Advanced Options */}
              <details className="group rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)]">
                <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-[var(--color-text-primary)]">
                  <span>Advanced options</span>
                  <ChevronDown
                    className="h-4 w-4 text-[var(--color-text-muted)] transition-transform group-open:rotate-180 motion-reduce:transition-none"
                    aria-hidden="true"
                  />
                </summary>

                <div className="flex flex-col gap-4 border-t border-[var(--color-border-subtle)] p-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="flex flex-col gap-1.5 text-sm font-medium text-[var(--color-text-primary)]">
                      Visibility
                      <select
                        value={visibility}
                        onChange={(e) => setVisibility(e.target.value as ProblemVisibilityDb)}
                        className="h-10 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-accent-blue)] focus:outline-none"
                      >
                        <option value="public">Public (visible in feed)</option>
                        <option value="unlisted">Unlisted (link only)</option>
                        <option value="followers">Followers only</option>
                        <option value="private">Private (only you)</option>
                      </select>
                    </label>

                    <label className="flex flex-col gap-1.5 text-sm font-medium text-[var(--color-text-primary)]">
                      Community (optional)
                      <select
                        value={communityId}
                        onChange={(e) => setCommunityId(e.target.value)}
                        className="h-10 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-accent-blue)] focus:outline-none"
                      >
                        <option value="">General feed (none)</option>
                        {communities.map((cm) => (
                          <option key={cm.id} value={cm.id}>
                            {cm.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                      type="number"
                      min={0}
                      max={Math.max(0, userReputation)}
                      step={1}
                      label="Problem Bounty (reputation points)"
                      value={String(bountyPoints)}
                      onChange={(e) => setBountyPoints(Math.max(0, parseInt(e.target.value || '0', 10) || 0))}
                      hint={`Reputation points only — zero real money. Your balance: ${userReputation} pts.`}
                      error={bountyError ?? undefined}
                      disabled={!user || userReputation === 0}
                    />

                    <div className="flex items-center">
                      <Toggle
                        label="Post anonymously"
                        description="Your name, username, and avatar are hidden from other members. You and moderators can still manage this post."
                        checked={isAnonymous}
                        onChange={setIsAnonymous}
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <Button
                      type="button"
                      variant={enablePoll ? 'primary' : 'secondary'}
                      size="sm"
                      onClick={() => setEnablePoll((p) => !p)}
                      className="min-h-[44px] w-fit sm:min-h-[36px]"
                    >
                      <BarChart3 className="h-4 w-4" aria-hidden="true" /> {enablePoll ? 'Remove Poll' : 'Add Poll'}
                    </Button>

                    {enablePoll && (
                      <div className="flex flex-col gap-2.5 rounded-2xl border border-[var(--color-accent-blue-border)] bg-[var(--color-accent-blue-soft)] p-4">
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
                              className="h-10 flex-1 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-accent-blue)] focus:outline-none sm:h-9"
                            />
                            {pollOptions.length > 2 && (
                              <button
                                type="button"
                                aria-label="Remove option"
                                onClick={() => setPollOptions((prev) => prev.filter((_, i) => i !== idx))}
                                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[var(--color-accent-rose)] hover:bg-[var(--color-accent-rose-soft)]"
                              >
                                <X className="h-4 w-4" aria-hidden="true" />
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
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add option
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </details>
            </div>
          )}

          {uploadStatus && (
            <p className="text-xs font-medium text-[var(--color-accent-blue)]">{uploadStatus}</p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-3">
            <div className="flex items-center gap-2">
              {wizardStep > 1 ? (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={submitting || savingDraft}
                  onClick={() => setWizardStep((prev) => (prev === 3 ? 2 : 1))}
                  className="min-h-[44px] sm:min-h-[38px]"
                >
                  Back
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={submitting || savingDraft}
                  onClick={() => navigate(-1)}
                  className="min-h-[44px] sm:min-h-[38px]"
                >
                  Cancel
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                loading={savingDraft}
                disabled={!user || submitting}
                onClick={() => void persistPost('draft')}
                className="min-h-[44px] sm:min-h-[38px]"
              >
                <Save className="h-4 w-4" aria-hidden="true" /> Save Draft
              </Button>

              {wizardStep < 3 ? (
                <Button
                  type="button"
                  onClick={() => setWizardStep((prev) => (prev === 1 ? 2 : 3))}
                  className="min-h-[44px] sm:min-h-[38px]"
                >
                  Next
                </Button>
              ) : (
                <Button
                  type="submit"
                  loading={submitting}
                  disabled={!user || savingDraft || Boolean(bountyError)}
                  className="min-h-[44px] sm:min-h-[38px]"
                >
                  Publish Post
                </Button>
              )}
            </div>
          </div>
        </form>
      )}
    </div>
  );
}

interface DetailProblem {
  id: string;
  author_id: string;
  category_id: string;
  community_id?: string | null;
  title: string;
  description: string;
  status: string;
  post_type?: string;
  visibility: string;
  is_anonymous?: boolean;
  bounty_points?: number;
  links?: unknown;
  accepted_solution_id: string | null;
  comments_locked?: boolean;
  solutions_disabled?: boolean;
  created_at: string;
  profiles?: { username: string; display_name: string; avatar_url: string | null; is_verified?: boolean } | null;
  categories?: { name: string; slug: string } | null;
  problem_tags?: Array<{ tags?: { name: string; slug: string } | null }>;
}

interface RichSolutionItem {
  id: string;
  problem_id: string;
  author_id: string;
  title: string;
  content: string;
  votes_score: number;
  is_pinned?: boolean;
  created_at: string;
  author_username: string;
  author_display_name: string;
  author_avatar_url: string | null;
  author_is_verified: boolean;
}

interface SolutionCardItemProps {
  solution: RichSolutionItem;
  isAccepted: boolean;
  isProblemOwner: boolean;
  canPin: boolean;
  reaction?: SolutionReactionSummary;
  media: PostMediaRecord[];
  replies: SolutionReplyWithAuthor[];
  isSaved: boolean;
  currentUserId?: string;
  onAccept: (id: string) => void;
  onClearAccept: () => void;
  onPinToggle: (sol: RichSolutionItem) => void;
  onReaction: (id: string, vote: -1 | 1) => void;
  onSaveToggle: (id: string) => void;
  onUpdate: (id: string, title: string, content: string) => Promise<void>;
  onDelete: (id: string) => void;
  onAddReply: (solutionId: string, content: string, parentReplyId?: string | null) => Promise<void>;
  onDeleteReply: (solutionId: string, replyId: string) => Promise<void>;
  onOpenMedia: (media: PostMediaRecord[], idx: number) => void;
  onSaveToCollection: (sol: RichSolutionItem) => void;
}

function SolutionCardItem({
  solution,
  isAccepted,
  isProblemOwner,
  canPin,
  reaction,
  media,
  replies,
  isSaved,
  currentUserId,
  onAccept,
  onClearAccept,
  onPinToggle,
  onReaction,
  onSaveToggle,
  onUpdate,
  onDelete,
  onAddReply,
  onDeleteReply,
  onOpenMedia,
  onSaveToCollection,
}: SolutionCardItemProps) {
  const isOwn = Boolean(currentUserId && currentUserId === solution.author_id);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(solution.title);
  const [editContent, setEditContent] = useState(solution.content);
  const [savingEdit, setSavingEdit] = useState(false);

  const [repliesOpen, setRepliesOpen] = useState(false);
  const [replyDraft, setReplyDraft] = useState('');
  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
  const [postingReply, setPostingReply] = useState(false);

  const topReplies = replies.filter((r) => !r.parent_reply_id);
  const childReplies = new Map<string, SolutionReplyWithAuthor[]>();
  for (const r of replies) {
    if (r.parent_reply_id) {
      const list = childReplies.get(r.parent_reply_id) ?? [];
      list.push(r);
      childReplies.set(r.parent_reply_id, list);
    }
  }

  const score = reaction?.score ?? solution.votes_score;
  const upvotes = reaction?.upvotes ?? Math.max(0, solution.votes_score);
  const downvotes = reaction?.downvotes ?? 0;
  const myVote = reaction?.my_vote ?? null;

  const submitEdit = async () => {
    if (editTitle.trim().length < 3 || editContent.trim().length < 15) return;
    setSavingEdit(true);
    await onUpdate(solution.id, editTitle.trim(), editContent.trim());
    setSavingEdit(false);
    setEditing(false);
  };

  const submitReply = async (e: FormEvent) => {
    e.preventDefault();
    const clean = replyDraft.trim();
    if (!clean) return;
    setPostingReply(true);
    await onAddReply(solution.id, clean, replyTargetId);
    setReplyDraft('');
    setReplyTargetId(null);
    setRepliesOpen(true);
    setPostingReply(false);
  };

  return (
    <article
      className={cn(
        'min-w-0 rounded-2xl border p-4',
        isAccepted
          ? 'border-[var(--color-accent-green-border)] bg-[var(--color-accent-green-soft)]'
          : solution.is_pinned
            ? 'border-[var(--color-accent-blue-border)] bg-[var(--color-accent-blue-soft)]/40'
            : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]',
      )}
    >
      <header className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link to={`/profile/${solution.author_username}`} className="shrink-0">
            <Avatar
              name={solution.author_display_name}
              src={solution.author_avatar_url ?? undefined}
              size="sm"
            />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Link
                to={`/profile/${solution.author_username}`}
                className="truncate text-xs font-bold text-[var(--color-text-primary)] hover:text-[var(--color-accent-blue)]"
              >
                {solution.author_username}
              </Link>
              {solution.author_is_verified && <VerifiedBadge className="h-3.5 w-3.5" />}
              <span className="text-xs text-[var(--color-text-muted)]">• {formatRelativeTime(solution.created_at)}</span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {isAccepted && (
                <Badge tone="success">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Accepted
                </Badge>
              )}
              {solution.is_pinned && (
                <Badge tone="blue">
                  <Pin className="h-3 w-3" aria-hidden="true" /> Pinned
                </Badge>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {canPin && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onPinToggle(solution)}
              className="min-h-[36px] sm:min-h-[30px]"
            >
              <Pin className="h-3.5 w-3.5" aria-hidden="true" />
              {solution.is_pinned ? 'Unpin' : 'Pin'}
            </Button>
          )}
          {isProblemOwner && (
            isAccepted ? (
              <Button size="sm" variant="secondary" onClick={onClearAccept} className="min-h-[36px] sm:min-h-[30px]">
                Unaccept
              </Button>
            ) : (
              <Button size="sm" variant="solve" onClick={() => onAccept(solution.id)} className="min-h-[36px] sm:min-h-[30px]">
                Mark Accepted
              </Button>
            )
          )}
        </div>
      </header>

      {editing ? (
        <div className="flex flex-col gap-2.5 py-1">
          <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} maxLength={160} />
          <Textarea value={editContent} onChange={(e) => setEditContent(e.target.value)} rows={4} />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="secondary" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button size="sm" loading={savingEdit} onClick={() => void submitEdit()}>
              Save Changes
            </Button>
          </div>
        </div>
      ) : (
        <>
          <h3 className="break-words text-[15px] font-bold text-[var(--color-text-primary)]">{solution.title}</h3>
          <p className="mt-1.5 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-sm leading-relaxed text-[var(--color-text-primary)]">
            {renderInlineLinks(solution.content)}
          </p>
        </>
      )}

      {media.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {media
            .filter((m) => m.media_type === 'image')
            .map((m, idx) => {
              const url = getPublicMediaUrl(m.storage_bucket, m.storage_path);
              if (!url) return null;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onOpenMedia(media.filter((x) => x.media_type === 'image'), idx)}
                  className="aspect-[4/3] cursor-zoom-in overflow-hidden rounded-xl bg-[var(--color-bg-ice)]"
                >
                  <img src={url} alt={m.alt_text ?? solution.title} className="h-full w-full object-cover" />
                </button>
              );
            })}
        </div>
      )}

      {/* Solution Action Row */}
      <footer className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-2.5 text-xs font-medium text-[var(--color-text-muted)]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={myVote === 1}
            aria-label="Upvote solution"
            onClick={() => onReaction(solution.id, 1)}
            className={cn(
              'inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 transition-colors sm:min-h-[30px]',
              myVote === 1
                ? 'border-[var(--color-accent-green)] bg-[var(--color-accent-green-soft)] text-[var(--color-accent-green)]'
                : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-accent-green-soft)]',
            )}
          >
            <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="tabular-nums">{upvotes}</span>
          </button>

          <button
            type="button"
            aria-pressed={myVote === -1}
            aria-label="Downvote solution"
            onClick={() => onReaction(solution.id, -1)}
            className={cn(
              'inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 transition-colors sm:min-h-[30px]',
              myVote === -1
                ? 'border-[var(--color-accent-rose)] bg-[var(--color-accent-rose-soft)] text-[var(--color-accent-rose)]'
                : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-accent-rose-soft)]',
            )}
          >
            <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="tabular-nums">{downvotes}</span>
          </button>

          <span className="px-1 text-[11px] font-semibold tabular-nums text-[var(--color-text-secondary)]">
            Score {score}
          </span>

          <button
            type="button"
            onClick={() => setRepliesOpen((o) => !o)}
            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-accent-blue)] sm:min-h-[30px]"
          >
            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="tabular-nums">{replies.length} replies</span>
            {repliesOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={isSaved}
            onClick={() => onSaveToggle(solution.id)}
            className={cn(
              'inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 sm:min-h-[30px]',
              isSaved
                ? 'bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]'
                : 'hover:bg-[var(--color-bg-ice)]',
            )}
          >
            <Bookmark className={cn('h-3.5 w-3.5', isSaved && 'fill-current')} aria-hidden="true" />
            <span>{isSaved ? 'Saved' : 'Save'}</span>
          </button>

          <button
            type="button"
            aria-label="Save solution to collection"
            onClick={() => onSaveToCollection(solution)}
            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-full px-2 py-1 hover:bg-[var(--color-bg-ice)] sm:min-h-[30px]"
          >
            <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {isOwn && !editing && (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditTitle(solution.title);
                  setEditContent(solution.content);
                  setEditing(true);
                }}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-full px-2 py-1 hover:text-[var(--color-accent-blue)] sm:min-h-[30px]"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit
              </button>
              <button
                type="button"
                onClick={() => onDelete(solution.id)}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-full px-2 py-1 hover:text-[var(--color-accent-rose)] sm:min-h-[30px]"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete
              </button>
            </>
          )}
        </div>
      </footer>

      {/* Threaded Solution Replies */}
      {repliesOpen && (
        <div className="mt-3 flex flex-col gap-2.5 border-t border-[var(--color-border-subtle)] pt-3">
          {topReplies.map((r) => {
            const nested = childReplies.get(r.id) ?? [];
            return (
              <div key={r.id} className="flex flex-col gap-1.5">
                <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5">
                      <Link
                        to={`/profile/${r.author_username}`}
                        className="font-semibold text-[var(--color-text-primary)] hover:text-[var(--color-accent-blue)]"
                      >
                        @{r.author_username}
                      </Link>
                      {r.author_is_verified && <VerifiedBadge className="h-3 w-3" />}
                      <span className="text-[var(--color-text-muted)]">• {formatRelativeTime(r.created_at)}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[var(--color-text-muted)]">
                      {currentUserId && (
                        <button
                          type="button"
                          onClick={() => setReplyTargetId(r.id)}
                          className="inline-flex cursor-pointer items-center gap-1 hover:text-[var(--color-accent-blue)]"
                        >
                          <Reply className="h-3 w-3" aria-hidden="true" /> Reply
                        </button>
                      )}
                      {currentUserId === r.author_id && (
                        <button
                          type="button"
                          onClick={() => void onDeleteReply(solution.id, r.id)}
                          className="inline-flex cursor-pointer items-center gap-1 hover:text-[var(--color-accent-rose)]"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap break-words text-xs text-[var(--color-text-primary)]">
                    {renderInlineLinks(r.content)}
                  </p>
                </div>

                {nested.map((child) => (
                  <div
                    key={child.id}
                    className="ml-6 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-[var(--color-text-primary)]">
                        @{child.author_username}{' '}
                        <span className="font-normal text-[var(--color-text-muted)]">• {formatRelativeTime(child.created_at)}</span>
                      </span>
                      {currentUserId === child.author_id && (
                        <button
                          type="button"
                          onClick={() => void onDeleteReply(solution.id, child.id)}
                          className="cursor-pointer text-[var(--color-text-muted)] hover:text-[var(--color-accent-rose)]"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap break-words text-xs text-[var(--color-text-secondary)]">
                      {renderInlineLinks(child.content)}
                    </p>
                  </div>
                ))}
              </div>
            );
          })}

          {currentUserId && (
            <form onSubmit={(e) => void submitReply(e)} className="flex flex-col gap-1.5">
              {replyTargetId && (
                <div className="flex items-center gap-2 text-[11px] text-[var(--color-accent-blue)]">
                  <span>Replying to a thread comment</span>
                  <button
                    type="button"
                    onClick={() => setReplyTargetId(null)}
                    className="cursor-pointer underline"
                  >
                    Cancel
                  </button>
                </div>
              )}
              <div className="flex flex-wrap gap-2 sm:flex-nowrap">
                <input
                  type="text"
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  placeholder="Write a reply to this solution..."
                  className="h-10 min-w-0 flex-1 rounded-full border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3.5 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-blue)] focus:outline-none sm:h-9"
                />
                <Button type="submit" size="sm" loading={postingReply} disabled={!replyDraft.trim()}>
                  Reply
                </Button>
              </div>
            </form>
          )}
        </div>
      )}
    </article>
  );
}

export function ProblemDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, isModeratorOrAdmin } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const prefersReduced = useReducedMotion();
  const docReduced =
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-reduced-motion') === 'true';
  const reducedMotion = Boolean(prefersReduced || docReduced);

  const [problem, setProblem] = useState<DetailProblem | null>(null);
  const [media, setMedia] = useState<PostMediaRecord[]>([]);
  const [poll, setPoll] = useState<PollData | null>(null);
  const [related, setRelated] = useState<RelatedProblemSummary[]>([]);

  const [solutions, setSolutions] = useState<RichSolutionItem[]>([]);
  const [solutionSort, setSolutionSort] = useState<'votes' | 'latest'>('votes');
  const [reactionsMap, setReactionsMap] = useState<Record<string, SolutionReactionSummary>>({});
  const [solutionMediaMap, setSolutionMediaMap] = useState<Record<string, PostMediaRecord[]>>({});
  const [solutionRepliesMap, setSolutionRepliesMap] = useState<Record<string, SolutionReplyWithAuthor[]>>({});
  const [savedSolutionIds, setSavedSolutionIds] = useState<Set<string>>(new Set());

  const [liked, setLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(0);
  const [saved, setSaved] = useState(false);
  const [sharesCount, setSharesCount] = useState(0);
  const [reposted, setReposted] = useState(false);
  const [repostsCount, setRepostsCount] = useState(0);
  const [followingAuthor, setFollowingAuthor] = useState(false);
  const [followingProblem, setFollowingProblem] = useState(false);

  const [loading, setLoading] = useState(true);
  const [lightboxMedia, setLightboxMedia] = useState<PostMediaRecord[]>([]);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [collectionTarget, setCollectionTarget] = useState<{ problemId?: string; solutionId?: string; title?: string } | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  const [solTitle, setSolTitle] = useState('');
  const [solContent, setSolContent] = useState('');
  const [solMediaFiles, setSolMediaFiles] = useState<LocalMediaItem[]>([]);
  const [solSubmitting, setSolSubmitting] = useState(false);
  const solFileInputRef = useRef<HTMLInputElement>(null);
  const solUrlsRef = useRef<string[]>([]);

  const hydrateSolutions = useCallback(async (problemId: string, sort: 'votes' | 'latest') => {
    const client = getSupabaseClient();
    if (!client) return;

    const { data, error } = await client
      .from('solutions')
      .select('*, profiles:author_id(username, display_name, avatar_url, is_verified)')
      .eq('problem_id', problemId)
      .is('deleted_at', null)
      .order(sort === 'votes' ? 'votes_score' : 'created_at', { ascending: false });

    if (error || !data) return;

    const rows = data as unknown as Array<{
      id: string;
      problem_id: string;
      author_id: string;
      title: string;
      content: string;
      votes_score: number;
      is_pinned?: boolean;
      created_at: string;
      profiles?: { username: string; display_name: string; avatar_url: string | null; is_verified?: boolean } | null;
    }>;

    const mapped: RichSolutionItem[] = rows.map((r) => ({
      id: r.id,
      problem_id: r.problem_id,
      author_id: r.author_id,
      title: r.title,
      content: r.content,
      votes_score: Number(r.votes_score ?? 0),
      is_pinned: Boolean(r.is_pinned),
      created_at: r.created_at,
      author_username: r.profiles?.username ?? `member_${r.author_id.slice(0, 6)}`,
      author_display_name: r.profiles?.display_name ?? `Member ${r.author_id.slice(0, 6)}`,
      author_avatar_url: r.profiles?.avatar_url ?? null,
      author_is_verified: Boolean(r.profiles?.is_verified),
    }));

    setSolutions(mapped);

    const solIds = mapped.map((s) => s.id);
    if (solIds.length > 0) {
      const [rxRes, ...extras] = await Promise.all([
        solutionService.getReactionsSummary(solIds),
        ...solIds.map((sid) =>
          Promise.all([solutionService.listMedia(sid), solutionService.listReplies(sid)]).then(
            ([mRes, repRes]) => ({
              sid,
              media: mRes.ok ? mRes.data : [],
              replies: repRes.ok ? repRes.data : [],
            }),
          ),
        ),
      ]);

      if (rxRes.ok) setReactionsMap(rxRes.data);
      const nextMedia: Record<string, PostMediaRecord[]> = {};
      const nextReplies: Record<string, SolutionReplyWithAuthor[]> = {};
      for (const item of extras) {
        nextMedia[item.sid] = item.media;
        nextReplies[item.sid] = item.replies;
      }
      setSolutionMediaMap(nextMedia);
      setSolutionRepliesMap(nextReplies);
    }
  }, []);

  useEffect(() => {
    const urls = solUrlsRef.current;
    return () => {
      for (const u of urls) URL.revokeObjectURL(u);
    };
  }, []);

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

      const [probRes, engRes, mediaRes, pollRes, relRes] = await Promise.all([
        client
          .from('problems')
          .select(
            'id, author_id, category_id, community_id, title, description, status, post_type, visibility, is_anonymous, bounty_points, links, accepted_solution_id, comments_locked, solutions_disabled, created_at, profiles:author_id(username, display_name, avatar_url, is_verified), categories:category_id(name, slug), problem_tags(tags(name, slug))',
          )
          .eq('id', id)
          .is('deleted_at', null)
          .maybeSingle(),
        engagementService.getEngagement([id]),
        client
          .from('post_media')
          .select('*')
          .eq('problem_id', id)
          .order('sort_order', { ascending: true }),
        client
          .from('polls')
          .select('id, question, expires_at, poll_options(id, label, votes_count, sort_order)')
          .eq('problem_id', id)
          .maybeSingle(),
        problemService.getRelatedProblems(id, 6),
      ]);

      if (!active) return;

      const p = probRes.data as unknown as DetailProblem | null;
      setProblem(p);

      if (engRes.ok && engRes.data[0]) {
        setLiked(engRes.data[0].liked_by_me);
        setLikesCount(engRes.data[0].likes_count);
        setSaved(engRes.data[0].saved_by_me);
        setSharesCount(engRes.data[0].shares_count);
      }
      if (Array.isArray(mediaRes.data)) setMedia(mediaRes.data as unknown as PostMediaRecord[]);
      if (pollRes.data) {
        const rawPoll = pollRes.data as unknown as {
          id: string;
          question: string;
          expires_at: string | null;
          poll_options?: Array<{ id: string; label: string; votes_count: number; sort_order: number }>;
        };
        const opts = (rawPoll.poll_options ?? []).sort((a, b) => a.sort_order - b.sort_order);
        setPoll({
          id: rawPoll.id,
          question: rawPoll.question,
          expires_at: rawPoll.expires_at,
          total_votes: opts.reduce((s, o) => s + Number(o.votes_count ?? 0), 0),
          my_vote_option_id: null,
          options: opts,
        });
      }
      if (relRes.ok) setRelated(relRes.data);

      await hydrateSolutions(id, solutionSort);

      // Load real repost count + user-specific state
      const { count: rCount } = await client
        .from('reposts')
        .select('id', { count: 'exact', head: true })
        .eq('problem_id', id);
      if (active && typeof rCount === 'number') setRepostsCount(rCount);

      if (p && user) {
        void engagementService.recordRecentlyViewed(p.id);
        void engagementService.recordEvent(p.id, 'view');

        const [isFollowProb, savedSolsRes, myRepostRes] = await Promise.all([
          engagementService.isFollowingProblem(p.id),
          savedService.listSavedSolutions(50, 0),
          client
            .from('reposts')
            .select('id')
            .eq('problem_id', p.id)
            .eq('user_id', user.id)
            .maybeSingle(),
        ]);

        if (active) {
          setFollowingProblem(isFollowProb);
          if (savedSolsRes.ok) {
            setSavedSolutionIds(new Set(savedSolsRes.data.map((s) => s.solution_id)));
          }
          setReposted(Boolean(myRepostRes.data));
        }

        if (p.author_id !== user.id && !p.is_anonymous) {
          const followingIds = await engagementService.listFollowingIds();
          if (active && followingIds.ok) setFollowingAuthor(followingIds.data.includes(p.author_id));
        }
      }

      setLoading(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, [id, user, solutionSort, hydrateSolutions]);

  // Realtime like count sync on detail page
  useEffect(() => {
    if (!id) return;
    return engagementService.subscribeToPostLikes(id, () => {
      void engagementService.getEngagement([id]).then((res) => {
        if (!res.ok || !res.data[0]) return;
        setLikesCount(res.data[0].likes_count);
        setLiked(res.data[0].liked_by_me);
      });
    });
  }, [id]);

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

  const handleToggleRepost = async () => {
    if (!problem || !user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to repost this thread.' });
      return;
    }
    const prev = reposted;
    const prevCount = repostsCount;
    setReposted(!prev);
    setRepostsCount(Math.max(0, prevCount + (!prev ? 1 : -1)));
    const res = await engagementService.toggleRepost(problem.id);
    if (!res.ok) {
      setReposted(prev);
      setRepostsCount(prevCount);
      push({ variant: 'error', title: 'Repost failed', description: res.error.message });
      return;
    }
    setReposted(res.data.reposted);
    setRepostsCount(res.data.count);
    push({ variant: 'success', title: res.data.reposted ? 'Reposted' : 'Repost removed' });
  };

  const handleToggleFollowProblem = async () => {
    if (!problem || !user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to follow this problem.' });
      return;
    }
    const prev = followingProblem;
    setFollowingProblem(!prev);
    const res = await engagementService.toggleProblemFollow(problem.id);
    if (!res.ok) {
      setFollowingProblem(prev);
      push({ variant: 'error', title: 'Update failed', description: res.error.message });
      return;
    }
    setFollowingProblem(res.data.following);
    push({ variant: 'success', title: res.data.following ? 'Following updates' : 'Unfollowed problem' });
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

  const handleToggleFollowAuthor = async () => {
    if (!problem || !user) {
      push({ variant: 'error', title: 'Sign in required' });
      return;
    }
    const prev = followingAuthor;
    setFollowingAuthor(!prev);
    const res = await engagementService.toggleFollowUser(problem.author_id);
    if (!res.ok) {
      setFollowingAuthor(prev);
      return;
    }
    setFollowingAuthor(res.data.following);
  };

  const handleAddSolutionMedia = (files: FileList | null) => {
    if (!files) return;
    const next: LocalMediaItem[] = [];
    for (const file of Array.from(files).slice(0, 4 - solMediaFiles.length)) {
      if (!file.type.startsWith('image/')) {
        push({ variant: 'error', title: 'Unsupported file', description: 'Solutions support JPEG, PNG, WebP, GIF, or AVIF images.' });
        continue;
      }
      const previewUrl = URL.createObjectURL(file);
      solUrlsRef.current.push(previewUrl);
      next.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl,
        progress: 0,
      });
    }
    setSolMediaFiles((prev) => [...prev, ...next]);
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
    if (!res.ok) {
      setSolSubmitting(false);
      push({ variant: 'error', title: 'Could not submit solution', description: res.error.message });
      return;
    }

    if (solMediaFiles.length > 0) {
      for (let i = 0; i < solMediaFiles.length; i += 1) {
        const m = solMediaFiles[i];
        if (!m) continue;
        const upRes = await solutionService.uploadMedia(res.data.id, m.file, i, (pct) => {
          setSolMediaFiles((prev) => prev.map((x) => (x.id === m.id ? { ...x, progress: pct } : x)));
        });
        if (!upRes.ok) {
          push({ variant: 'error', title: `Media failed for ${m.file.name}`, description: upRes.error.message });
        }
      }
    }

    setSolSubmitting(false);
    setSolTitle('');
    setSolContent('');
    setSolMediaFiles([]);
    await hydrateSolutions(problem.id, solutionSort);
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

  const handleClearAccept = async () => {
    if (!problem) return;
    const res = await solutionService.clearAcceptedSolution(problem.id);
    if (!res.ok) {
      push({ variant: 'error', title: 'Could not clear accepted solution', description: res.error.message });
      return;
    }
    setProblem((prev) => (prev ? { ...prev, accepted_solution_id: null, status: 'open' } : prev));
    push({ variant: 'success', title: 'Accepted solution cleared' });
  };

  const handlePinSolution = async (sol: RichSolutionItem) => {
    const client = getSupabaseClient();
    if (!client) return;
    const nextPinned = !sol.is_pinned;
    const { data, error } = await (client as unknown as {
      from: (t: string) => {
        update: (patch: Record<string, unknown>) => {
          eq: (col: string, val: string) => {
            select: (cols: string) => {
              maybeSingle: () => Promise<{ data: { id: string; is_pinned: boolean } | null; error: { message: string } | null }>;
            };
          };
        };
      };
    })
      .from('solutions')
      .update({ is_pinned: nextPinned })
      .eq('id', sol.id)
      .select('id, is_pinned')
      .maybeSingle();

    if (error || !data) {
      push({
        variant: 'error',
        title: 'Pinning requires moderator permission',
        description: error?.message ?? 'Your current database policy restricts pinning solutions to moderators.',
      });
      return;
    }
    setSolutions((prev) => prev.map((x) => (x.id === sol.id ? { ...x, is_pinned: Boolean(data.is_pinned) } : x)));
    push({ variant: 'success', title: data.is_pinned ? 'Solution pinned' : 'Solution unpinned' });
  };

  const handleSolutionReaction = async (solutionId: string, vote: -1 | 1) => {
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to react to solutions.' });
      return;
    }
    const res = await solutionService.toggleReaction(solutionId, vote);
    if (!res.ok) {
      push({ variant: 'error', title: 'Reaction failed', description: res.error.message });
      return;
    }
    setReactionsMap((prev) => ({
      ...prev,
      [solutionId]: {
        solution_id: solutionId,
        upvotes: res.data.upvotes,
        downvotes: res.data.downvotes,
        score: res.data.score,
        my_vote: res.data.my_vote,
      },
    }));
  };

  const handleSaveSolutionToggle = async (solutionId: string) => {
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to save solutions.' });
      return;
    }
    const already = savedSolutionIds.has(solutionId);
    const res = already
      ? await savedService.unsaveSolution(solutionId)
      : await savedService.saveSolution(solutionId);
    if (!res.ok) {
      push({ variant: 'error', title: 'Could not update bookmark', description: res.error.message });
      return;
    }
    setSavedSolutionIds((prev) => {
      const next = new Set(prev);
      if (already) next.delete(solutionId);
      else next.add(solutionId);
      return next;
    });
    push({ variant: 'success', title: already ? 'Removed from saved solutions' : 'Solution saved' });
  };

  const handleUpdateSolution = async (solId: string, nextTitle: string, nextContent: string) => {
    const res = await solutionService.updateSolution(solId, { title: nextTitle, content: nextContent });
    if (!res.ok) {
      push({ variant: 'error', title: 'Update failed', description: res.error.message });
      return;
    }
    setSolutions((prev) =>
      prev.map((s) => (s.id === solId ? { ...s, title: nextTitle, content: nextContent } : s)),
    );
    push({ variant: 'success', title: 'Solution updated' });
  };

  const handleDeleteSolution = async (solId: string) => {
    const res = await solutionService.softDeleteSolution(solId);
    if (!res.ok) {
      push({ variant: 'error', title: 'Delete failed', description: res.error.message });
      return;
    }
    setSolutions((prev) => prev.filter((s) => s.id !== solId));
    push({ variant: 'success', title: 'Solution deleted' });
  };

  const handleAddSolutionReply = async (
    solutionId: string,
    content: string,
    parentReplyId?: string | null,
  ) => {
    const res = await solutionService.addReply({ solutionId, content, parentReplyId });
    if (!res.ok) {
      push({ variant: 'error', title: 'Reply failed', description: res.error.message });
      return;
    }
    const listRes = await solutionService.listReplies(solutionId);
    if (listRes.ok) {
      setSolutionRepliesMap((prev) => ({ ...prev, [solutionId]: listRes.data }));
    }
  };

  const handleDeleteSolutionReply = async (solutionId: string, replyId: string) => {
    const res = await solutionService.deleteReply(replyId);
    if (!res.ok) {
      push({ variant: 'error', title: 'Delete failed', description: res.error.message });
      return;
    }
    setSolutionRepliesMap((prev) => ({
      ...prev,
      [solutionId]: (prev[solutionId] ?? []).filter((r) => r.id !== replyId && r.parent_reply_id !== replyId),
    }));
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

  const orderedSolutions = useMemo(() => {
    if (!problem) return solutions;
    return [...solutions].sort((a, b) => {
      const aAcc = problem.accepted_solution_id === a.id ? 1 : 0;
      const bAcc = problem.accepted_solution_id === b.id ? 1 : 0;
      if (aAcc !== bAcc) return bAcc - aAcc;
      const aPin = a.is_pinned ? 1 : 0;
      const bPin = b.is_pinned ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;
      if (solutionSort === 'latest') return Date.parse(b.created_at) - Date.parse(a.created_at);
      const aScore = reactionsMap[a.id]?.score ?? a.votes_score;
      const bScore = reactionsMap[b.id]?.score ?? b.votes_score;
      return bScore - aScore;
    });
  }, [problem, solutions, solutionSort, reactionsMap]);

  const comparableSolutions: ComparableSolution[] = useMemo(
    () =>
      orderedSolutions.map((s) => ({
        id: s.id,
        title: s.title,
        content: s.content,
        author_username: s.author_username,
        author_display_name: s.author_display_name,
        author_is_verified: s.author_is_verified,
        votes_score: reactionsMap[s.id]?.score ?? s.votes_score,
        upvotes_count: reactionsMap[s.id]?.upvotes,
        downvotes_count: reactionsMap[s.id]?.downvotes,
        replies_count: solutionRepliesMap[s.id]?.length ?? 0,
        media_count: solutionMediaMap[s.id]?.length ?? 0,
        is_pinned: s.is_pinned,
        created_at: s.created_at,
      })),
    [orderedSolutions, reactionsMap, solutionRepliesMap, solutionMediaMap],
  );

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
  const isMaskedAnon = Boolean(problem.is_anonymous && !isAuthor);
  const authorUsername = problem.profiles?.username ?? 'member';
  const authorName = problem.profiles?.display_name ?? authorUsername;
  const categoryName = problem.categories?.name ?? 'General';
  const categorySlug = problem.categories?.slug ?? 'general';
  const visualMedia = media.filter((m) => m.media_type === 'image');
  const bountyPoints = Math.max(0, Number(problem.bounty_points ?? 0));
  const safeLinks = Array.isArray(problem.links)
    ? (problem.links as Array<{ url?: string; label?: string }>)
        .map((l) => ({ url: l?.url ? validateHttpUrl(l.url) : null, label: l?.label?.trim() }))
        .filter((l): l is { url: string; label: string | undefined } => Boolean(l.url))
    : [];
  const tags = (problem.problem_tags ?? [])
    .map((pt) => pt.tags?.slug)
    .filter((slug): slug is string => Boolean(slug));
  const editableNow = isAuthor && canEditPost(problem.created_at, problem.status);
  const editRemainingLabel = editableNow
    ? getRemainingEditLabel(problem.created_at, problem.status)
    : null;
  const detailPostTypeMeta = getPostTypeBadgeMeta(poll ? 'poll' : problem.post_type);
  const detailStatusMeta = getIntelligentStatusMeta({
    post_type: problem.post_type,
    status: problem.status,
    accepted_solution_id: problem.accepted_solution_id,
    solutions_count: solutions.length,
    poll,
  });

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="flex min-w-0 flex-col gap-5">
        <article className="cs-surface min-w-0 rounded-[24px] p-5 sm:p-6">
          <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              {isMaskedAnon ? (
                <Avatar name="Anonymous" size="md" />
              ) : (
                <Link to={`/profile/${authorUsername}`}>
                  <Avatar name={authorName} src={problem.profiles?.avatar_url ?? undefined} size="md" />
                </Link>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  {isMaskedAnon ? (
                    <span className="text-[15px] font-bold text-[var(--color-text-primary)]">
                      Anonymous Member
                    </span>
                  ) : (
                    <Link
                      to={`/profile/${authorUsername}`}
                      className="truncate text-[15px] font-bold text-[var(--color-text-primary)] hover:text-[var(--color-accent-blue)]"
                    >
                      {authorUsername}
                    </Link>
                  )}
                  {!isMaskedAnon && problem.profiles?.is_verified && <VerifiedBadge />}
                  {problem.is_anonymous && (
                    <Badge tone="neutral">
                      <EyeOff className="h-3 w-3" aria-hidden="true" />
                      {isAuthor ? 'Anonymous (only you see your name)' : 'Anonymous'}
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {formatRelativeTime(problem.created_at)} •{' '}
                  <Link
                    to={`/categories/${categorySlug}`}
                    className="font-semibold text-[var(--color-accent-blue)] hover:underline"
                  >
                    In {categorySlug === 'programming' ? 'Coding' : categoryName}
                  </Link>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isAuthor && !isMaskedAnon && (
                <button
                  type="button"
                  onClick={() => void handleToggleFollowAuthor()}
                  className={cn(
                    'min-h-[38px] cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors sm:min-h-[32px]',
                    followingAuthor
                      ? 'bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]'
                      : 'bg-[var(--color-bg-ice)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)]',
                  )}
                >
                  {followingAuthor ? 'Following' : 'Follow'}
                </button>
              )}
              {isAuthor && (
                <>
                  {editableNow && (
                    <Link to={`/problems/${problem.id}/edit`}>
                      <Button variant="secondary" size="sm" className="min-h-[38px] sm:min-h-[32px]">
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit
                        {editRemainingLabel && (
                          <span className="ml-1 text-[10px] font-semibold text-[var(--color-accent-blue)]">
                            ({editRemainingLabel})
                          </span>
                        )}
                      </Button>
                    </Link>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label="Delete post"
                    onClick={() => {
                      if (window.confirm('Delete this post permanently? This cannot be undone.')) {
                        void handleDeletePost();
                      }
                    }}
                    className="min-h-[38px] sm:min-h-[32px]"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[var(--color-accent-rose)]" aria-hidden="true" />
                  </Button>
                </>
              )}
            </div>
          </header>

          <div className="mb-2.5 flex flex-wrap gap-2">
            {detailPostTypeMeta && (
              <Badge tone={detailPostTypeMeta.tone}>{detailPostTypeMeta.label}</Badge>
            )}
            {detailStatusMeta && (
              <Badge tone={detailStatusMeta.tone}>
                {detailStatusMeta.tone === 'success' && (
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                )}
                {detailStatusMeta.label}
              </Badge>
            )}
            {problem.visibility !== 'public' && (
              <Badge tone="neutral" className="capitalize">
                {problem.visibility}
              </Badge>
            )}
            {bountyPoints > 0 && (
              <Badge tone="amber" title="Reputation points only — zero real money">
                <Award className="h-3 w-3" aria-hidden="true" />
                {bountyPoints} pts bounty
              </Badge>
            )}
          </div>

          <h1 className="break-words text-[22px] font-bold leading-snug tracking-[-0.02em] text-[var(--color-text-primary)] sm:text-[26px]">
            {problem.title}
          </h1>
          <p className="mt-3 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[15px] leading-[1.65] text-[var(--color-text-primary)]">
            {renderInlineLinks(problem.description)}
          </p>

          {/* External Links */}
          {safeLinks.length > 0 && (
            <div className="mt-4 flex flex-col gap-1.5 rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-3.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Reference Links
              </h2>
              <ul className="flex flex-col gap-1.5">
                {safeLinks.map((lnk) => (
                  <li key={lnk.url}>
                    <a
                      href={lnk.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex max-w-full items-center gap-1.5 text-sm font-medium text-[var(--color-accent-blue)] hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{lnk.label || lnk.url}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Hashtags */}
          {tags.length > 0 && (
            <div className="mt-3.5 flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <Link
                  key={tag}
                  to={`/search?q=${encodeURIComponent(`#${tag}`)}`}
                  className="rounded-full bg-[var(--color-bg-ice)] px-3 py-1 text-xs font-medium text-[var(--color-accent-blue)] hover:bg-[var(--color-accent-blue-soft)]"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          )}

          {/* Real uploaded image gallery */}
          {visualMedia.length > 0 && (
            <div className={cn('mt-4 grid gap-2.5', visualMedia.length === 1 ? 'grid-cols-1' : 'grid-cols-2')}>
              {visualMedia.map((m, idx) => {
                const url = getPublicMediaUrl(m.storage_bucket, m.storage_path);
                if (!url) return null;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setLightboxMedia(visualMedia);
                      setLightboxIdx(idx);
                    }}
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
          <footer className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-3.5">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <button
                type="button"
                aria-pressed={liked}
                onClick={() => void handleToggleLike()}
                className={cn(
                  'inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-sm font-semibold sm:min-h-[34px]',
                  liked ? 'text-[var(--color-accent-rose)]' : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-accent-rose-soft)]',
                )}
              >
                <motion.span
                  key={liked ? 'dl' : 'du'}
                  initial={reducedMotion ? false : { scale: 0.72 }}
                  animate={{ scale: 1 }}
                  transition={reducedMotion ? { duration: 0 } : LIQUID_SPRING}
                  className="inline-flex"
                >
                  <Heart className={cn('h-5 w-5', liked && 'fill-current')} aria-hidden="true" />
                </motion.span>
                <span className="tabular-nums">{likesCount}</span>
              </button>

              <a
                href="#comments"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-2.5 text-sm font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-accent-blue-soft)] hover:text-[var(--color-accent-blue)] sm:min-h-[34px]"
              >
                <MessageCircle className="h-5 w-5" aria-hidden="true" />
                <span>Discuss</span>
              </a>

              <button
                type="button"
                aria-pressed={reposted}
                onClick={() => void handleToggleRepost()}
                className={cn(
                  'inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-sm font-semibold sm:min-h-[34px]',
                  reposted ? 'text-[var(--color-accent-green)]' : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-accent-green-soft)]',
                )}
              >
                <Repeat2 className="h-5 w-5" aria-hidden="true" />
                <span className="tabular-nums">{repostsCount}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleShare()}
                className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-sm font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-accent-blue-soft)] sm:min-h-[34px]"
              >
                <Share2 className="h-4.5 w-4.5" aria-hidden="true" />
                <span className="tabular-nums">{sharesCount}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-pressed={followingProblem}
                onClick={() => void handleToggleFollowProblem()}
                className={cn(
                  'inline-flex min-h-[40px] cursor-pointer items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold sm:min-h-[32px]',
                  followingProblem
                    ? 'bg-[var(--color-accent-teal-soft)] text-[var(--color-accent-teal)]'
                    : 'bg-[var(--color-bg-ice)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]',
                )}
              >
                {followingProblem ? <BellOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Bell className="h-3.5 w-3.5" aria-hidden="true" />}
                <span>{followingProblem ? 'Following' : 'Follow'}</span>
              </button>

              <button
                type="button"
                aria-pressed={saved}
                onClick={() => void handleToggleSave()}
                className={cn(
                  'inline-flex min-h-[40px] cursor-pointer items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold sm:min-h-[32px]',
                  saved
                    ? 'bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]'
                    : 'bg-[var(--color-bg-ice)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]',
                )}
              >
                <Bookmark className={cn('h-3.5 w-3.5', saved && 'fill-current')} aria-hidden="true" />
                <span>{saved ? 'Saved' : 'Save'}</span>
              </button>

              <button
                type="button"
                aria-label="Save to collection"
                onClick={() => setCollectionTarget({ problemId: problem.id, title: problem.title })}
                className="inline-flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-full bg-[var(--color-bg-ice)] text-[var(--color-text-secondary)] hover:bg-[var(--color-accent-blue-soft)] hover:text-[var(--color-accent-blue)] sm:min-h-[32px] sm:min-w-[32px]"
              >
                <FolderPlus className="h-4 w-4" aria-hidden="true" />
              </button>

              {!isAuthor && user && (
                <button
                  type="button"
                  aria-label="Report problem"
                  onClick={() => setReportOpen(true)}
                  className="inline-flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-full bg-[var(--color-bg-ice)] text-[var(--color-text-secondary)] hover:bg-[var(--color-accent-rose-soft)] hover:text-[var(--color-accent-rose)] sm:min-h-[32px] sm:min-w-[32px]"
                >
                  <Flag className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </footer>
        </article>

        {/* Upgraded Rich Solutions Section */}
        <section className="cs-surface flex flex-col gap-4 rounded-[24px] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[18px] font-bold text-[var(--color-text-primary)]">
              Solutions ({solutions.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {solutions.length >= 2 && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setCompareOpen(true)}
                  className="min-h-[38px] sm:min-h-[32px]"
                >
                  <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
                  Compare Solutions
                </Button>
              )}
              <label className="text-xs">
                <span className="sr-only">Sort solutions</span>
                <select
                  value={solutionSort}
                  onChange={(e) => setSolutionSort(e.target.value as 'votes' | 'latest')}
                  className="min-h-[38px] rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2.5 text-xs font-medium text-[var(--color-text-primary)] sm:min-h-[32px]"
                >
                  <option value="votes">Most Helpful</option>
                  <option value="latest">Latest</option>
                </select>
              </label>
            </div>
          </div>

          {orderedSolutions.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[var(--color-border-default)] bg-[var(--color-surface-muted)] py-6 text-center text-sm text-[var(--color-text-muted)]">
              No solutions submitted yet. Share a step-by-step fix below!
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {orderedSolutions.map((s) => (
                <SolutionCardItem
                  key={s.id}
                  solution={s}
                  isAccepted={problem.accepted_solution_id === s.id}
                  isProblemOwner={isAuthor}
                  canPin={Boolean(isAuthor || isModeratorOrAdmin)}
                  reaction={reactionsMap[s.id]}
                  media={solutionMediaMap[s.id] ?? []}
                  replies={solutionRepliesMap[s.id] ?? []}
                  isSaved={savedSolutionIds.has(s.id)}
                  currentUserId={user?.id}
                  onAccept={(sid) => void handleAccept(sid)}
                  onClearAccept={() => void handleClearAccept()}
                  onPinToggle={(sol) => void handlePinSolution(sol)}
                  onReaction={(sid, vote) => void handleSolutionReaction(sid, vote)}
                  onSaveToggle={(sid) => void handleSaveSolutionToggle(sid)}
                  onUpdate={handleUpdateSolution}
                  onDelete={(sid) => void handleDeleteSolution(sid)}
                  onAddReply={handleAddSolutionReply}
                  onDeleteReply={handleDeleteSolutionReply}
                  onOpenMedia={(items, idx) => {
                    setLightboxMedia(items);
                    setLightboxIdx(idx);
                  }}
                  onSaveToCollection={(sol) => setCollectionTarget({ solutionId: sol.id, title: sol.title })}
                />
              ))}
            </div>
          )}

          {/* Rich Solution Composer with Image Uploads */}
          {problem.solutions_disabled ? (
            <div className="border-t border-[var(--color-border-subtle)] pt-4">
              <div className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] px-4 py-3 text-sm text-[var(--color-text-secondary)]">
                New solutions are currently disabled by moderators for this post.
              </div>
            </div>
          ) : (
          <form
            onSubmit={(e) => void handleSubmitSolution(e)}
            className="flex flex-col gap-2.5 border-t border-[var(--color-border-subtle)] pt-4"
          >
            <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">Contribute a Solution</h3>
            <Input
              value={solTitle}
              onChange={(e) => setSolTitle(e.target.value)}
              placeholder="Solution headline"
              disabled={!user}
            />
            <Textarea
              value={solContent}
              onChange={(e) => setSolContent(e.target.value)}
              placeholder={
                user
                  ? 'Explain step-by-step how to solve this problem... Supports @mentions and #hashtags.'
                  : 'Sign in to submit a solution.'
              }
              rows={3}
              disabled={!user}
            />

            <input
              ref={solFileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
              multiple
              className="sr-only"
              onChange={(e) => handleAddSolutionMedia(e.target.files)}
            />

            {solMediaFiles.length > 0 && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {solMediaFiles.map((m) => (
                  <div key={m.id} className="relative aspect-[4/3] overflow-hidden rounded-xl bg-[var(--color-bg-ice)]">
                    <img src={m.previewUrl} alt={m.file.name} className="h-full w-full object-cover" />
                    {m.progress > 0 && m.progress < 100 && (
                      <div className="absolute inset-x-0 bottom-0 bg-black/60 p-1">
                        <div className="h-1 w-full overflow-hidden rounded-full bg-white/30">
                          <div className="h-full bg-[var(--color-sky-blue)]" style={{ width: `${m.progress}%` }} />
                        </div>
                      </div>
                    )}
                    <button
                      type="button"
                      aria-label={`Remove ${m.file.name}`}
                      onClick={() => {
                        URL.revokeObjectURL(m.previewUrl);
                        setSolMediaFiles((prev) => prev.filter((x) => x.id !== m.id));
                      }}
                      className="absolute right-1 top-1 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-black/65 text-white"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!user || solMediaFiles.length >= 4}
                onClick={() => solFileInputRef.current?.click()}
                className="min-h-[40px] sm:min-h-[34px]"
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                Add Image ({solMediaFiles.length}/4)
              </Button>
              <Button
                type="submit"
                loading={solSubmitting}
                disabled={!user}
                className="min-h-[40px] sm:min-h-[34px]"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" /> Submit Solution
              </Button>
            </div>
          </form>
          )}
        </section>

        {/* Real Hydrated Realtime Comments */}
        <div className="cs-surface rounded-[24px] p-5">
          <RealCommentsSection
            problemId={problem.id}
            problemAuthorId={problem.author_id}
            commentsLocked={Boolean(problem.comments_locked)}
          />
        </div>
      </div>

      {/* Sidebar: Related / Similar Problems */}
      <aside aria-label="Related problems" className="flex min-w-0 flex-col gap-4">
        <section className="cs-surface rounded-[24px] p-4">
          <h2 className="text-sm font-bold text-[var(--color-text-primary)]">Related Problems</h2>
          {related.length === 0 ? (
            <p className="mt-2 text-xs text-[var(--color-text-muted)]">
              No similar problems found yet.
            </p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2.5">
              {related.map((r) => (
                <li key={r.id}>
                  <Link
                    to={`/problem/${r.id}`}
                    className="block rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-3 no-underline transition-colors hover:border-[var(--color-accent-blue-border)] hover:bg-[var(--color-accent-blue-soft)]/30"
                  >
                    <p className="text-[11px] font-semibold text-[var(--color-accent-blue)]">
                      {r.category_slug === 'programming' ? 'Coding' : r.category_name} • {r.status}
                    </p>
                    <h3 className="mt-1 line-clamp-2 text-xs font-semibold leading-snug text-[var(--color-text-primary)]">
                      {r.title}
                    </h3>
                    <p className="mt-1.5 text-[11px] text-[var(--color-text-muted)] tabular-nums">
                      {r.solutions_count} solutions • {r.comments_count} comments
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>

      <MediaLightbox media={lightboxMedia} initialIndex={lightboxIdx} onClose={() => setLightboxIdx(null)} />

      <SaveToCollectionDialog
        open={Boolean(collectionTarget)}
        onClose={() => setCollectionTarget(null)}
        problemId={collectionTarget?.problemId}
        solutionId={collectionTarget?.solutionId}
        itemTitle={collectionTarget?.title}
      />

      <SolutionComparisonModal
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        problemTitle={problem.title}
        solutions={comparableSolutions}
        acceptedSolutionId={problem.accepted_solution_id}
        isProblemOwner={isAuthor}
        onAccept={(sid) => void handleAccept(sid)}
      />

      {problem && (
        <ReportModal
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          targetType="problem"
          targetId={problem.id}
          targetLabel="Problem"
        />
      )}
    </div>
  );
}

type SolutionsDirSort = 'popular' | 'latest' | 'accepted';

export function SolutionsPage() {
  const [sort, setSort] = useState<SolutionsDirSort>('popular');
  const [solutions, setSolutions] = useState<PopularSolutionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      const res = await solutionService.listPopularSolutions(30, 0);
      if (!active) return;
      if (res.ok) {
        setSolutions(res.data);
      } else {
        setSolutions([]);
        setError(res.error.message);
      }
      setLoading(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const displayed = useMemo(() => {
    const list =
      sort === 'accepted' ? solutions.filter((s) => s.is_accepted) : [...solutions];
    if (sort === 'latest') {
      list.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    } else {
      list.sort((a, b) => b.votes_score - a.votes_score || Date.parse(b.created_at) - Date.parse(a.created_at));
    }
    return list;
  }, [solutions, sort]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="cs-page-title text-[24px] font-bold tracking-[-0.025em] text-[var(--color-text-primary)]">
            Helpful Solutions
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Top-rated and accepted answers from the CrowdSolve community.
          </p>
        </div>
        <Link to="/knowledge">
          <Button variant="secondary" size="sm" className="min-h-[44px] sm:min-h-[36px]">
            <BookOpen className="h-4 w-4" aria-hidden="true" /> Knowledge Library
          </Button>
        </Link>
      </div>

      <Tabs
        items={[
          { value: 'popular', label: 'Most Popular' },
          { value: 'latest', label: 'Latest' },
          { value: 'accepted', label: 'Accepted Only' },
        ]}
        value={sort}
        onChange={(v) => setSort(v as SolutionsDirSort)}
      />

      {error && (
        <Alert variant="warning" title="Solutions directory unavailable">
          {error}
        </Alert>
      )}

      {loading ? (
        <div className="flex flex-col gap-3.5">
          <Skeleton className="h-44 w-full rounded-[24px]" />
          <Skeleton className="h-44 w-full rounded-[24px]" />
        </div>
      ) : displayed.length === 0 ? (
        <EmptyState
          title={sort === 'accepted' ? 'No accepted solutions yet' : 'No solutions yet'}
          description="Contribute the first solution to an open problem."
          action={
            <Link to={ROUTES.PROBLEMS}>
              <Button>Browse Open Problems</Button>
            </Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          {displayed.map((sol) => (
            <article key={sol.id} className="cs-surface min-w-0 rounded-[24px] p-5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Link to={`/profile/${sol.author_username}`} className="shrink-0">
                    <Avatar name={sol.author_display_name} src={sol.author_avatar_url ?? undefined} size="sm" />
                  </Link>
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 truncate text-xs font-bold text-[var(--color-text-primary)]">
                      <Link to={`/profile/${sol.author_username}`} className="truncate hover:text-[var(--color-accent-blue)]">
                        {sol.author_display_name}
                      </Link>
                      {sol.author_is_verified && <VerifiedBadge className="h-3.5 w-3.5" />}
                    </p>
                    <p className="text-[11px] text-[var(--color-text-muted)]">
                      @{sol.author_username} • {formatRelativeTime(sol.created_at)}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {sol.is_accepted && (
                    <Badge tone="success">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Accepted
                    </Badge>
                  )}
                  <Badge tone="blue">{sol.category_slug === 'programming' ? 'Coding' : sol.category_name}</Badge>
                </div>
              </div>
              <p className="text-xs text-[var(--color-text-muted)]">
                For{' '}
                <Link to={`/problem/${sol.problem_id}`} className="font-semibold text-[var(--color-accent-blue)] hover:underline">
                  {sol.problem_title}
                </Link>
              </p>
              <h2 className="mt-1 break-words text-[16px] font-bold text-[var(--color-text-primary)]">
                <Link to={`/problem/${sol.problem_id}`} className="hover:text-[var(--color-accent-blue)]">
                  {sol.title}
                </Link>
              </h2>
              <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--color-text-secondary)]">
                {sol.content}
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-2.5 text-xs text-[var(--color-text-muted)]">
                <div className="flex flex-wrap items-center gap-3 tabular-nums">
                  <span className="inline-flex items-center gap-1 text-[var(--color-accent-green)]">
                    <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" /> {sol.upvotes_count}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[var(--color-accent-rose)]">
                    <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" /> {sol.downvotes_count}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" /> {sol.replies_count} replies
                  </span>
                </div>
                <Link to={`/problem/${sol.problem_id}`} className="font-semibold text-[var(--color-accent-blue)] hover:underline">
                  Open problem &rarr;
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
