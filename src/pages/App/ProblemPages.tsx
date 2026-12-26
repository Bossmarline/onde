import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Clock,
  Eye,
  ImagePlus,
  Lightbulb,
  MessageSquare,
  Paperclip,
  Plus,
  Send,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { EDITORIAL_IMAGES, ROUTES, getTopicImage } from '@/constants';
import {
  CATEGORIES,
  FIXTURE_COMMUNITIES,
  FIXTURE_PROBLEMS,
  FIXTURE_SOLUTIONS,
} from '@/data/fixtures';
import { envConfig } from '@/lib/supabase';
import { categoryService, problemService } from '@/services';
import {
  Avatar,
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
  StatusBadge,
  Tabs,
  Tag,
  Textarea,
  VoteButton,
  useToast,
} from '@/components/ui';
import { FixtureNotice, MagneticWrap, PageReveal } from '@/components/common';
import { ProblemCard, SolutionCard } from '@/components/domain';
import { cn } from '@/lib/utilities';

export function ProblemsPage() {
  const [tab, setTab] = useState<'all' | 'trending' | 'unsolved' | 'recent' | 'following' | 'mine'>(
    'all',
  );
  const [query, setQuery] = useState('');

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FIXTURE_PROBLEMS.filter((p) => {
      if (tab === 'unsolved' && p.status === 'solved') return false;
      if (tab === 'following' && p.category !== 'Environment' && p.category !== 'Design') return false;
      if (tab === 'mine' && p.authorUsername !== 'aarav_mehta') return false;
      if (q && !p.title.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => (tab === 'trending' ? b.votesCount - a.votesCount : 0));
  }, [tab, query]);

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
            Structured real-world challenges seeking practical, comparable community solutions.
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

      <FixtureNotice />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          ariaLabel="Problems view tabs"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'all', label: 'All' },
            { value: 'trending', label: 'Trending' },
            { value: 'unsolved', label: 'Unsolved' },
            { value: 'recent', label: 'Recent' },
            { value: 'following', label: 'Following' },
            { value: 'mine', label: 'Mine' },
          ]}
        />
        <SearchBar value={query} onChange={setQuery} placeholder="Filter problems..." className="sm:w-56" />
      </div>

      {list.length === 0 ? (
        <EmptyState
          image={EDITORIAL_IMAGES.heroStudio}
          icon={<Lightbulb className="h-5 w-5" aria-hidden="true" />}
          title="No problems match your filter"
          description="Clear your search keyword or switch to another tab."
        />
      ) : (
        <div className="flex flex-col gap-5">
          {list.map((p, idx) => (
            <ProblemCard key={p.id} problem={p} variant={idx === 0 ? 'feature' : 'editorial'} />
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
  const { showToast } = useToast();
  const problem = FIXTURE_PROBLEMS.find((p) => p.id === id) ?? FIXTURE_PROBLEMS[0];
  const solutions = FIXTURE_SOLUTIONS.filter((s) => s.problemId === problem?.id);
  const [following, setFollowing] = useState(false);
  const [replyOpen, setReplyOpen] = useState(false);
  const [solutionTitle, setSolutionTitle] = useState('');
  const [solutionBody, setSolutionBody] = useState('');
  const [commentText, setCommentText] = useState('');
  const [localComments, setLocalComments] = useState<Array<{ id: string; author: string; text: string; time: string }>>([]);

  if (!problem) return null;

  const handleComment = (e: FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setLocalComments((prev) => [
      ...prev,
      { id: `${Date.now()}`, author: 'You (preview)', text: commentText.trim(), time: 'Just now' },
    ]);
    setCommentText('');
    showToast('Comment added to this session preview.', 'info');
  };

  const handleSolutionSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (solutionTitle.trim().length < 5 || solutionBody.trim().length < 20) {
      showToast('Add a concise title and at least 20 characters explaining your solution.', 'info');
      return;
    }
    setReplyOpen(false);
    setSolutionTitle('');
    setSolutionBody('');
    showToast('Solution proposal validated cleanly for preview.', 'success');
  };

  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <Link
        to={ROUTES.PROBLEMS}
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-accent-blue)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Problems
      </Link>

      <FixtureNotice />

      {/* Hero Editorial Problem Sheet */}
      <Card padding="none" className="overflow-hidden rounded-[var(--radius-2xl)]">
        <div className="relative h-52 overflow-hidden bg-[var(--color-bg-ice)] sm:h-64">
          <img
            src={getTopicImage(problem.category)}
            alt={problem.category}
            fetchPriority="high"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0d1526]/70 via-[#0d1526]/15 to-transparent" />
          <div className="absolute inset-x-5 bottom-4 flex flex-wrap items-center justify-between gap-2 sm:inset-x-8">
            <div className="flex flex-wrap gap-1.5">
              <CategoryBadge category={problem.category} />
              <StatusBadge status={problem.status} />
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/35 px-3 py-1 text-xs font-medium text-white backdrop-blur-md">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {problem.postedAt}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-5 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Avatar name={problem.authorName} size="md" />
              <div>
                <Link
                  to={`/profile/${problem.authorUsername}`}
                  className="text-sm font-semibold text-[var(--color-text-primary)] hover:text-[var(--color-accent-blue)]"
                >
                  {problem.authorName}
                </Link>
                <p className="text-xs text-[var(--color-text-muted)]">@{problem.authorUsername}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant={following ? 'secondary' : 'outline'}
                onClick={() => setFollowing((f) => !f)}
                leftIcon={following ? <UserCheck className="h-3.5 w-3.5" /> : <UserPlus className="h-3.5 w-3.5" />}
                className="rounded-full"
              >
                {following ? 'Following' : 'Follow'}
              </Button>
              <BookmarkButton />
              <ShareButton path={`/problem/${problem.id}`} />
            </div>
          </div>

          <h1 className="cs-page-title text-[var(--color-text-primary)]">{problem.title}</h1>
          <p className="whitespace-pre-line text-[15px] leading-relaxed text-[var(--color-text-secondary)]">
            {problem.description}
          </p>

          <div className="rounded-[var(--radius-md)] border border-[var(--color-accent-green-border)] bg-[var(--color-accent-green-soft)]/70 p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-accent-green)] uppercase">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Expected outcome
            </p>
            <p className="mt-1 text-sm text-[var(--color-text-primary)]">{problem.expectedOutcome}</p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {problem.tags.map((t) => (
              <Tag key={t} label={t} />
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-subtle)] pt-4">
            <div className="flex items-center gap-3">
              <VoteButton initialCount={problem.votesCount} />
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)]">
                <Lightbulb className="h-4 w-4 text-[var(--color-accent-green)]" aria-hidden="true" />
                {solutions.length} proposed solutions
              </span>
            </div>
            <Button variant="primary" onClick={() => setReplyOpen(true)} className="rounded-full">
              Propose a Solution
            </Button>
          </div>
        </div>
      </Card>

      {/* Proposed Solutions Comparison */}
      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">
          Solutions ({solutions.length})
        </h2>
        {solutions.length === 0 ? (
          <EmptyState
            icon={<Lightbulb className="h-5 w-5" aria-hidden="true" />}
            title="No solutions submitted yet"
            description="Share a practical step-by-step approach or reference design to help resolve this problem."
            action={
              <Button variant="primary" onClick={() => setReplyOpen(true)} className="rounded-full">
                Submit first solution
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {solutions.map((s) => (
              <SolutionCard key={s.id} solution={s} />
            ))}
          </div>
        )}
      </section>

      {/* Discussion Thread */}
      <section className="flex flex-col gap-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-[var(--color-text-primary)]">
          <MessageSquare className="h-4.5 w-4.5 text-[var(--color-accent-blue)]" aria-hidden="true" />
          Discussion
        </h2>
        <Card glass padding="md" className="flex flex-col gap-4">
          <form onSubmit={handleComment} className="flex flex-col gap-2.5 sm:flex-row">
            <Input
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Ask a clarifying question or add context..."
              aria-label="Add a comment"
              className="flex-1"
            />
            <Button
              type="submit"
              variant="primary"
              leftIcon={<Send className="h-3.5 w-3.5" aria-hidden="true" />}
              className="rounded-full"
            >
              Post
            </Button>
          </form>

          {localComments.length > 0 && (
            <div className="flex flex-col gap-2 border-t border-[var(--color-border-subtle)] pt-3">
              {localComments.map((c) => (
                <div key={c.id} className="rounded-[var(--radius-sm)] bg-white/80 p-3 text-sm">
                  <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)]">
                    <span className="font-semibold text-[var(--color-text-primary)]">{c.author}</span>
                    <span>{c.time}</span>
                  </div>
                  <p className="mt-1 text-[var(--color-text-secondary)]">{c.text}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </section>

      <Dialog
        open={replyOpen}
        onClose={() => setReplyOpen(false)}
        title="Propose a solution"
        description={`Contributing to: ${problem.title}`}
      >
        <form onSubmit={handleSolutionSubmit} className="flex flex-col gap-4">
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
            <Button type="submit" variant="primary" className="rounded-full">
              Submit Proposal
            </Button>
          </div>
        </form>
      </Dialog>
    </PageReveal>
  );
}

export function SolutionsPage() {
  const [tab, setTab] = useState<'popular' | 'accepted' | 'recent' | 'mine'>('popular');
  const [query, setQuery] = useState('');

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FIXTURE_SOLUTIONS.filter((s) => {
      if (tab === 'accepted' && !s.isAccepted) return false;
      if (tab === 'mine' && s.authorUsername !== 'ananya_rao') return false;
      if (q && !s.title.toLowerCase().includes(q) && !s.summary.toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => (tab === 'popular' ? b.votesCount - a.votesCount : 0));
  }, [tab, query]);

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
              Compare accepted proposals, reference guides, and practical blueprints side by side.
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

      <FixtureNotice />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          ariaLabel="Solutions filter"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'popular', label: 'Popular' },
            { value: 'accepted', label: 'Accepted' },
            { value: 'recent', label: 'Recent' },
            { value: 'mine', label: 'My Contributions' },
          ]}
        />
        <SearchBar value={query} onChange={setQuery} placeholder="Search solutions..." className="sm:w-56" />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {list.map((s) => (
          <SolutionCard key={s.id} solution={s} />
        ))}
      </div>
    </PageReveal>
  );
}
