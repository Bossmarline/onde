import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Clock,
  Eye,
  Heart,
  ImagePlus,
  Lightbulb,
  Paperclip,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { EDITORIAL_IMAGES, ROUTES, getTopicImage } from '@/constants';
import { CATEGORIES, FIXTURE_COMMUNITIES } from '@/data/fixtures';
import { envConfig } from '@/lib/supabase';
import {
  categoryService,
  engagementService,
  problemService,
  recommendationService,
  solutionService,
  type FeedItem,
  type FeedMode,
} from '@/services';
import type { ProblemRow } from '@/services/problemService';
import type { SolutionRow } from '@/services/solutionService';
import { useAuth } from '@/hooks/useAuth';
import {
  Badge,
  BookmarkButton,
  Button,
  Card,
  CategoryBadge,
  Dialog,
  EmptyState,
  Input,
  SearchBar,
  ShareButton,
  Skeleton,
  Tabs,
  Tag,
  Textarea,
  useToast,
} from '@/components/ui';
import { MagneticWrap, PageReveal } from '@/components/common';
import { LiveFeedCard, RealCommentsSection } from '@/components/domain';
import { cn } from '@/lib/utilities';

export function ProblemsPage() {
  const configured = envConfig.isSupabaseConfigured;
  const [tab, setTab] = useState<FeedMode>('latest');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(configured);

  useEffect(() => {
    if (!configured) return;
    let active = true;
    void recommendationService.getFeed({ mode: tab, limit: 30 }).then((res) => {
      if (!active) return;
      setItems(res.ok ? res.data : []);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [configured, tab]);

  const list = query.trim()
    ? items.filter((p) => {
        const q = query.trim().toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.category_name.toLowerCase().includes(q)
        );
      })
    : items;

  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.06em] text-[var(--color-accent-blue)] uppercase">
            Problems Index
          </p>
          <h1 className="cs-page-title mt-1 text-[var(--color-text-primary)]">
            Open problems &amp; questions
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Live real-world challenges from Supabase seeking practical community solutions.
          </p>
        </div>
        <MagneticWrap strength={0.16}>
          <Link
            to={ROUTES.PROBLEMS_CREATE}
            className="cs-btn-primary inline-flex h-10 items-center gap-1.5 rounded-full px-5 text-sm font-medium"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Ask the Crowd</span>
          </Link>
        </MagneticWrap>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          ariaLabel="Problems view tabs"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'latest', label: 'Latest' },
            { value: 'trending', label: 'Trending' },
            { value: 'most_helpful', label: 'Most Helpful' },
            { value: 'unanswered', label: 'Unanswered' },
            { value: 'following', label: 'Following' },
          ]}
        />
        <SearchBar value={query} onChange={setQuery} placeholder="Filter problems..." className="sm:w-56" />
      </div>

      {loading ? (
        <div className="flex flex-col gap-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-52 rounded-[var(--radius-xl)]" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          image={EDITORIAL_IMAGES.heroStudio}
          icon={<Lightbulb className="h-5 w-5" aria-hidden="true" />}
          title="No posts yet. Be the first to start a discussion."
          description="Published problems will appear here automatically as real users post them."
          action={
            <Link
              to={ROUTES.PROBLEMS_CREATE}
              className="cs-btn-primary inline-flex h-10 items-center gap-1.5 rounded-full px-5 text-sm font-medium"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Ask the Crowd</span>
            </Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-5">
          {list.map((item) => (
            <LiveFeedCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </PageReveal>
  );
}

interface AttachedPreview {
  name: string;
  size: number;
  url: string;
  isImage: boolean;
}

export function CreateProblemPage() {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Technology');
  const [community, setCommunity] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [outcome, setOutcome] = useState('');
  const [deadline, setDeadline] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'unlisted'>('public');
  const [enablePoll, setEnablePoll] = useState(false);
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [attachments, setAttachments] = useState<AttachedPreview[]>([]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<{ title?: string; description?: string }>({});

  const addTag = () => {
    const clean = tagInput.trim().toLowerCase().replace(/^#/, '');
    if (!clean || tags.includes(clean) || tags.length >= 6) return;
    setTags((prev) => [...prev, clean]);
    setTagInput('');
  };

  const handleFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 4);
    const previews = files.map((file) => ({
      name: file.name,
      size: file.size,
      url: URL.createObjectURL(file),
      isImage: file.type.startsWith('image/'),
    }));
    setAttachments((prev) => [...prev, ...previews].slice(0, 4));
    e.target.value = '';
  };

  const removeAttachment = (index: number) => {
    setAttachments((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((_, i) => i !== index);
    });
  };

  const validate = () => {
    const next: { title?: string; description?: string } = {};
    if (title.trim().length < 10) next.title = 'Title should be at least 10 characters.';
    if (description.trim().length < 30) {
      next.description = 'Provide at least 30 characters describing context and constraints.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handlePublish = async (e: FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    if (!envConfig.isSupabaseConfigured) {
      showToast(
        'Validated cleanly in preview mode. Connect Supabase to save published problems permanently.',
        'info',
      );
      return;
    }

    setSubmitting(true);
    const catsRes = await categoryService.listActive();
    const matchedCat = catsRes.ok
      ? catsRes.data.find((c) => c.name.toLowerCase() === category.toLowerCase()) ?? catsRes.data[0]
      : undefined;

    if (!matchedCat) {
      setSubmitting(false);
      showToast('Unable to resolve a category in Supabase. Ensure seed 001_categories.sql is loaded.', 'info');
      return;
    }

    const res = await problemService.createProblem({
      title: title.trim(),
      description: [
        description.trim(),
        outcome.trim() ? `\n\nExpected outcome:\n${outcome.trim()}` : '',
        tags.length > 0 ? `\n\nTags: ${tags.map((t) => `#${t}`).join(' ')}` : '',
      ].join(''),
      categoryId: matchedCat.id,
      visibility,
      status: 'open',
    });
    setSubmitting(false);

    if (!res.ok) {
      showToast(res.error.message, 'info');
      return;
    }
    showToast('Problem published to Crowd Solve.', 'success');
    handleClear();
  };

  const handleClear = () => {
    attachments.forEach((a) => URL.revokeObjectURL(a.url));
    setTitle('');
    setDescription('');
    setTags([]);
    setTagInput('');
    setOutcome('');
    setDeadline('');
    setCommunity('');
    setPollOptions(['', '']);
    setEnablePoll(false);
    setAttachments([]);
    setErrors({});
  };

  return (
    <PageReveal className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div>
        <p className="text-xs font-semibold tracking-[0.06em] text-[var(--color-accent-blue)] uppercase">
          Ask the Crowd
        </p>
        <h1 className="cs-page-title mt-1 text-[var(--color-text-primary)]">
          Start a problem or question
        </h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          A distraction-free editor designed for clear context, visual evidence, and actionable answers.
        </p>
      </div>

      <form onSubmit={(e) => void handlePublish(e)} noValidate className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <Card glass padding="lg" className="flex flex-col gap-5 rounded-[var(--radius-xl)]">
          {/* Category cover strip preview */}
          <div className="relative h-28 overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)]">
            <img
              src={getTopicImage(category)}
              alt={`${category} topic backdrop`}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0d1526]/65 via-transparent to-transparent" />
            <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between text-white">
              <span className="text-xs font-medium tracking-[0.04em] uppercase">{category}</span>
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] backdrop-blur-md">
                {visibility === 'public' ? 'Public post' : 'Unlisted link'}
              </span>
            </div>
          </div>

          <Input
            label="Problem title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. How can small apartments harvest balcony rainwater reliably?"
            error={errors.title}
          />

          <Textarea
            label="Context & details"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={6}
            placeholder="Describe what you tried, physical or budget constraints, and who this affects..."
            error={errors.description}
          />

          {/* Interactive Toolbar */}
          <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)]/65 p-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf,.txt,.md"
              multiple
              onChange={handleFiles}
              className="hidden"
              aria-label="Attach images or files"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="cs-glass-pill inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-[var(--color-text-primary)] cursor-pointer"
            >
              <ImagePlus className="h-3.5 w-3.5 text-[var(--color-accent-blue)]" aria-hidden="true" />
              Add images / files
            </button>
            <button
              type="button"
              onClick={() => setEnablePoll((p) => !p)}
              aria-pressed={enablePoll}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors cursor-pointer',
                enablePoll
                  ? 'border-[var(--color-accent-blue)] bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]'
                  : 'cs-glass-pill text-[var(--color-text-primary)]',
              )}
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              {enablePoll ? 'Poll attached' : 'Add poll'}
            </button>
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="cs-glass-pill ml-auto inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-[var(--color-text-primary)] cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              Preview
            </button>
          </div>

          {attachments.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {attachments.map((file, idx) => (
                <div
                  key={`${file.name}-${idx}`}
                  className="group relative overflow-hidden rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-white"
                >
                  {file.isImage ? (
                    <img src={file.url} alt={file.name} className="aspect-square w-full object-cover" />
                  ) : (
                    <div className="flex aspect-square flex-col items-center justify-center p-2 text-center">
                      <Paperclip className="mb-1 h-5 w-5 text-[var(--color-accent-blue)]" aria-hidden="true" />
                      <span className="line-clamp-2 text-[11px] font-medium text-[var(--color-text-secondary)]">
                        {file.name}
                      </span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => removeAttachment(idx)}
                    aria-label={`Remove ${file.name}`}
                    className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/70 text-white cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {enablePoll && (
            <div className="flex flex-col gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-white/80 p-4">
              <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                Community poll options (local preview)
              </p>
              {pollOptions.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Input
                    value={opt}
                    onChange={(e) => {
                      const next = [...pollOptions];
                      next[idx] = e.target.value;
                      setPollOptions(next);
                    }}
                    placeholder={`Option ${idx + 1}`}
                    aria-label={`Poll option ${idx + 1}`}
                  />
                  {pollOptions.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setPollOptions((p) => p.filter((_, i) => i !== idx))}
                      aria-label="Remove poll option"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--color-text-muted)] hover:bg-[var(--color-bg-ice)] cursor-pointer"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
              {pollOptions.length < 4 && (
                <button
                  type="button"
                  onClick={() => setPollOptions((p) => [...p, ''])}
                  className="w-fit text-xs font-medium text-[var(--color-accent-blue)] hover:underline cursor-pointer"
                >
                  + Add option
                </button>
              )}
            </div>
          )}

          <Input
            label="Expected outcome (optional)"
            value={outcome}
            onChange={(e) => setOutcome(e.target.value)}
            placeholder="What does a good solution look like?"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-subtle)] pt-4">
            <Button type="button" variant="ghost" onClick={handleClear}>
              Clear draft
            </Button>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={() => setPreviewOpen(true)} className="rounded-full">
                Preview post
              </Button>
              <Button type="submit" variant="primary" isLoading={submitting} className="rounded-full">
                Publish Problem
              </Button>
            </div>
          </div>
        </Card>

        {/* Metadata Sidebar */}
        <aside className="flex flex-col gap-4">
          <Card glass padding="md" className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-xs font-medium text-[var(--color-text-primary)]">
              <span>Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-9.5 rounded-[var(--radius-sm)] border border-[var(--color-border-default)] bg-white px-3 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-medium text-[var(--color-text-primary)]">
              <span>Community (optional)</span>
              <select
                value={community}
                onChange={(e) => setCommunity(e.target.value)}
                className="h-9.5 rounded-[var(--radius-sm)] border border-[var(--color-border-default)] bg-white px-3 text-sm"
              >
                <option value="">General feed</option>
                {FIXTURE_COMMUNITIES.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[var(--color-text-primary)]">Tags (up to 6)</span>
              <div className="flex gap-1.5">
                <Input
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                  placeholder="water, solar..."
                />
                <Button type="button" variant="secondary" size="sm" onClick={addTag} className="shrink-0">
                  Add
                </Button>
              </div>
              {tags.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {tags.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTags((prev) => prev.filter((item) => item !== t))}
                      className="inline-flex items-center gap-1 rounded-full bg-[var(--color-accent-blue-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-accent-blue)] cursor-pointer"
                    >
                      #{t} <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <Input
              label="Target deadline (optional)"
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
            />

            <label className="flex flex-col gap-1.5 text-xs font-medium text-[var(--color-text-primary)]">
              <span>Visibility</span>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as 'public' | 'unlisted')}
                className="h-9.5 rounded-[var(--radius-sm)] border border-[var(--color-border-default)] bg-white px-3 text-sm"
              >
                <option value="public">Public (discoverable)</option>
                <option value="unlisted">Unlisted (link only)</option>
              </select>
            </label>
          </Card>

          <Card padding="md" className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
            <p className="mb-1.5 font-semibold text-[var(--color-text-primary)]">
              Writing tips
            </p>
            <ul className="flex list-disc flex-col gap-1 pl-4">
              <li>State the exact constraint (budget, location, or tooling).</li>
              <li>Attach a photo or diagram whenever space matters.</li>
              <li>Mention what you already tried so solutions build forward.</li>
            </ul>
          </Card>
        </aside>
      </form>

      <Dialog
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Post preview"
        description="Review how your problem brief will appear to the community."
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-1.5">
            <CategoryBadge category={category} />
            {community && <Badge tone="teal">{community}</Badge>}
          </div>
          <h3 className="text-lg font-semibold text-[var(--color-text-primary)]">
            {title || 'Untitled problem'}
          </h3>
          <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {description || 'Your context and details will appear here.'}
          </p>
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {tags.map((t) => (
                <Tag key={t} label={t} />
              ))}
            </div>
          )}
        </div>
      </Dialog>
    </PageReveal>
  );
}

export function ProblemDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { showToast } = useToast();
  const configured = envConfig.isSupabaseConfigured;

  const [problem, setProblem] = useState<ProblemRow | null>(null);
  const [solutions, setSolutions] = useState<SolutionRow[]>([]);
  const [loading, setLoading] = useState(configured && Boolean(id));
  const [error, setError] = useState<string | null>(null);

  const [liked, setLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(0);
  const [commentsCount, setCommentsCount] = useState(0);

  const [replyOpen, setReplyOpen] = useState(false);
  const [solutionTitle, setSolutionTitle] = useState('');
  const [solutionBody, setSolutionBody] = useState('');
  const [submittingSolution, setSubmittingSolution] = useState(false);

  useEffect(() => {
    if (!configured || !id) return;
    let active = true;
    void Promise.all([
      problemService.getProblemById(id),
      solutionService.listByProblem(id),
      engagementService.getEngagement([id]),
    ]).then(([probRes, solRes, engRes]) => {
      if (!active) return;
      if (!probRes.ok) {
        setError(probRes.error.message);
        setProblem(null);
      } else {
        setProblem(probRes.data);
      }
      if (solRes.ok) setSolutions(solRes.data.filter((s) => !s.deleted_at));
      if (engRes.ok && engRes.data[0]) {
        setLiked(engRes.data[0].liked_by_me);
        setLikesCount(engRes.data[0].likes_count);
        setCommentsCount(engRes.data[0].comments_count);
      }
      setLoading(false);
    });

    if (user) {
      void engagementService.recordEvent(id, 'view');
    }

    return () => {
      active = false;
    };
  }, [configured, id, user]);

  const handleToggleLike = async () => {
    if (!problem) return;
    if (!user) {
      showToast('Please sign in to like this problem.', 'info');
      return;
    }
    const prevLiked = liked;
    const prevCount = likesCount;
    setLiked(!prevLiked);
    setLikesCount(Math.max(prevCount + (prevLiked ? -1 : 1), 0));

    const res = await engagementService.togglePostLike(problem.id);
    if (!res.ok) {
      setLiked(prevLiked);
      setLikesCount(prevCount);
      showToast(res.error.message, 'info');
      return;
    }
    setLiked(res.data.liked);
    setLikesCount(res.data.count);
  };

  const handleSolutionSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!problem) return;
    if (!user) {
      showToast('Please sign in to submit a solution.', 'info');
      return;
    }
    if (solutionTitle.trim().length < 5 || solutionBody.trim().length < 20) {
      showToast('Add a clear title and at least 20 characters explaining your solution.', 'info');
      return;
    }

    setSubmittingSolution(true);
    const res = await solutionService.submitSolution({
      problemId: problem.id,
      title: solutionTitle.trim(),
      content: solutionBody.trim(),
    });
    setSubmittingSolution(false);

    if (!res.ok) {
      showToast(res.error.message, 'info');
      return;
    }
    setSolutions((prev) => [...prev, res.data]);
    setReplyOpen(false);
    setSolutionTitle('');
    setSolutionBody('');
    showToast('Solution published.', 'success');
  };

  const handleAccept = async (solutionId: string) => {
    if (!problem) return;
    const res = await solutionService.acceptSolution(problem.id, solutionId);
    if (!res.ok) {
      showToast(res.error.message, 'info');
      return;
    }
    setProblem((prev) =>
      prev ? { ...prev, accepted_solution_id: solutionId, status: 'solved' } : prev,
    );
    showToast('Accepted solution saved.', 'success');
  };

  if (loading) {
    return (
      <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-5">
        <Skeleton className="h-64 rounded-[var(--radius-2xl)]" />
        <Skeleton className="h-40 rounded-[var(--radius-xl)]" />
      </PageReveal>
    );
  }

  if (!problem) {
    return (
      <PageReveal className="mx-auto flex w-full max-w-3xl flex-col gap-5">
        <Link
          to={ROUTES.PROBLEMS}
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-accent-blue)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Problems
        </Link>
        <EmptyState
          image={EDITORIAL_IMAGES.heroStudio}
          icon={<Lightbulb className="h-5 w-5" aria-hidden="true" />}
          title={error ? 'Unable to load problem' : 'Nothing here yet. Check back later.'}
          description={error ?? 'This problem could not be found or is no longer public.'}
        />
      </PageReveal>
    );
  }

  const isAuthor = Boolean(user && user.id === problem.author_id);

  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <Link
        to={ROUTES.PROBLEMS}
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-accent-blue)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Problems
      </Link>

      <Card padding="none" className="overflow-hidden rounded-[var(--radius-2xl)]">
        <div className="relative h-48 overflow-hidden bg-[var(--color-bg-ice)] sm:h-56">
          <img
            src={EDITORIAL_IMAGES.heroStudio}
            alt={problem.title}
            fetchPriority="high"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0d1526]/70 via-[#0d1526]/15 to-transparent" />
          <div className="absolute inset-x-6 bottom-4 flex flex-wrap items-center justify-between gap-2">
            <Badge tone={problem.status === 'solved' ? 'green' : 'blue'} className="capitalize">
              {problem.status.replace('_', ' ')}
            </Badge>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/35 px-3 py-1 text-xs font-medium text-white backdrop-blur-md">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {new Date(problem.created_at).toLocaleDateString()}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-5 p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h1 className="cs-page-title text-[var(--color-text-primary)]">{problem.title}</h1>
            <div className="flex items-center gap-1.5">
              <BookmarkButton />
              <ShareButton path={`/problems/${problem.id}`} />
            </div>
          </div>

          <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-[var(--color-text-secondary)]">
            {problem.description}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-subtle)] pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={liked}
                onClick={() => void handleToggleLike()}
                className={cn(
                  'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium cursor-pointer transition-all active:scale-95',
                  liked
                    ? 'border-[var(--color-accent-rose-border)] bg-[var(--color-accent-rose-soft)] text-[var(--color-accent-rose)]'
                    : 'border-[var(--color-border-subtle)] bg-white text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]',
                )}
              >
                <Heart className={cn('h-3.5 w-3.5', liked && 'fill-current')} aria-hidden="true" />
                <span>{likesCount} likes</span>
              </button>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)]">
                <Lightbulb className="h-4 w-4 text-[var(--color-accent-green)]" aria-hidden="true" />
                {solutions.length} solutions · {commentsCount} comments
              </span>
            </div>
            <Button variant="primary" onClick={() => setReplyOpen(true)} className="rounded-full">
              Propose a Solution
            </Button>
          </div>
        </div>
      </Card>

      <section id="solutions" className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">
          Solutions ({solutions.length})
        </h2>
        {solutions.length === 0 ? (
          <EmptyState
            icon={<Lightbulb className="h-5 w-5" aria-hidden="true" />}
            title="Nothing here yet. Check back later."
            description="No solutions submitted yet. Share a practical step-by-step approach."
            action={
              <Button variant="primary" onClick={() => setReplyOpen(true)} className="rounded-full">
                Submit first solution
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {solutions.map((s) => {
              const accepted = problem.accepted_solution_id === s.id;
              return (
                <Card
                  key={s.id}
                  padding="md"
                  className={cn(
                    'flex flex-col gap-3 rounded-[var(--radius-xl)]',
                    accepted && 'border-[var(--color-accent-green-border)] bg-[var(--color-accent-green-soft)]/50',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
                      {s.title}
                    </h3>
                    {accepted && (
                      <Badge tone="green">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Accepted
                      </Badge>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--color-text-secondary)]">
                    {s.content}
                  </p>
                  <div className="mt-auto flex items-center justify-between border-t border-[var(--color-border-subtle)] pt-3 text-xs text-[var(--color-text-muted)]">
                    <span>{new Date(s.created_at).toLocaleDateString()}</span>
                    {isAuthor && !accepted && (
                      <Button size="sm" variant="solve" onClick={() => void handleAccept(s.id)}>
                        Accept Solution
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <RealCommentsSection problemId={problem.id} onCountChange={setCommentsCount} />

      <Dialog
        open={replyOpen}
        onClose={() => setReplyOpen(false)}
        title="Propose a solution"
        description={`Contributing to: ${problem.title}`}
      >
        <form onSubmit={(e) => void handleSolutionSubmit(e)} className="flex flex-col gap-4">
          <Input
            label="Solution title"
            value={solutionTitle}
            onChange={(e) => setSolutionTitle(e.target.value)}
            placeholder="Summarize your approach in one line"
          />
          <Textarea
            label="Step-by-step explanation"
            rows={5}
            value={solutionBody}
            onChange={(e) => setSolutionBody(e.target.value)}
            placeholder="Outline materials, cost, trade-offs, and implementation steps..."
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setReplyOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={submittingSolution} className="rounded-full">
              Submit Proposal
            </Button>
          </div>
        </form>
      </Dialog>
    </PageReveal>
  );
}

export function SolutionsPage() {
  const configured = envConfig.isSupabaseConfigured;
  const [tab, setTab] = useState<'most_helpful' | 'trending' | 'latest'>('most_helpful');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(configured);

  useEffect(() => {
    if (!configured) return;
    let active = true;
    void recommendationService.getFeed({ mode: tab, limit: 24 }).then((res) => {
      if (!active) return;
      setItems(res.ok ? res.data.filter((r) => r.solutions_count > 0 || r.status === 'solved') : []);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [configured, tab]);

  const list = query.trim()
    ? items.filter((s) => {
        const q = query.trim().toLowerCase();
        return s.title.toLowerCase().includes(q) || s.description.toLowerCase().includes(q);
      })
    : items;

  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <div className="relative overflow-hidden rounded-[var(--radius-2xl)] border border-white/90 bg-white shadow-[var(--shadow-sm)]">
        <div className="grid items-center sm:grid-cols-[1.2fr_0.8fr]">
          <div className="p-6 sm:p-8">
            <Badge tone="green" className="mb-3">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Verified Knowledge
            </Badge>
            <h1 className="cs-page-title text-[var(--color-text-primary)]">Solutions library</h1>
            <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-[var(--color-text-secondary)]">
              Compare accepted proposals and real community solutions side by side.
            </p>
          </div>
          <div className="hidden h-full min-h-[190px] overflow-hidden sm:block">
            <img
              src={EDITORIAL_IMAGES.engineering}
              alt="Clean energy microgrid engineering architecture"
              fetchPriority="high"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          ariaLabel="Solutions filter"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'most_helpful', label: 'Most Helpful' },
            { value: 'trending', label: 'Trending' },
            { value: 'latest', label: 'Latest' },
          ]}
        />
        <SearchBar value={query} onChange={setQuery} placeholder="Search solutions..." className="sm:w-56" />
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2].map((i) => (
            <Skeleton key={i} className="h-52 rounded-[var(--radius-xl)]" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          image={EDITORIAL_IMAGES.engineering}
          icon={<CheckCircle2 className="h-5 w-5" aria-hidden="true" />}
          title="Nothing here yet. Check back later."
          description="Problems with submitted or accepted solutions will appear here automatically."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((item) => (
            <LiveFeedCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </PageReveal>
  );
}
