import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  Lightbulb,
  Paperclip,
  Plus,
} from 'lucide-react';
import { ROUTES } from '@/constants';
import { CATEGORIES, FIXTURE_PROBLEMS, FIXTURE_SOLUTIONS } from '@/data/fixtures';
import {
  Avatar,
  Badge,
  BookmarkButton,
  Button,
  Card,
  CategoryBadge,
  Dialog,
  Input,
  ShareButton,
  StatusBadge,
  Tabs,
  Tag,
  Textarea,
  VoteButton,
  useToast,
} from '@/components/ui';
import { FixtureNotice, PageReveal } from '@/components/common';
import { ProblemCard, SolutionCard } from '@/components/domain';

export function ProblemsPage() {
  const [tab, setTab] = useState<'all' | 'trending' | 'unsolved' | 'recent' | 'following' | 'mine'>(
    'all',
  );

  const list = FIXTURE_PROBLEMS.filter((p) => {
    if (tab === 'unsolved') return p.status !== 'solved';
    if (tab === 'following') return p.category === 'Environment' || p.category === 'Design';
    if (tab === 'mine') return p.authorUsername === 'aarav_mehta';
    return true;
  }).sort((a, b) => (tab === 'trending' ? b.votesCount - a.votesCount : 0));

  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">Problems</h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Structured real-world challenges seeking practical community solutions.
          </p>
        </div>
        <Link
          to={ROUTES.CREATE_PROBLEM}
          className="inline-flex h-10 items-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-accent-blue)] px-4 text-sm font-medium text-white shadow-[var(--shadow-xs)] hover:bg-[var(--color-accent-blue-hover)]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Post Problem
        </Link>
      </div>

      <FixtureNotice />

      <Tabs
        ariaLabel="Problems view tabs"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'all', label: 'All Problems' },
          { value: 'trending', label: 'Trending' },
          { value: 'unsolved', label: 'Unsolved' },
          { value: 'recent', label: 'Recently Posted' },
          { value: 'following', label: 'Following' },
          { value: 'mine', label: 'My Problems' },
        ]}
      />

      <div className="flex flex-col gap-4">
        {list.map((p) => (
          <ProblemCard key={p.id} problem={p} />
        ))}
      </div>
    </PageReveal>
  );
}

export function CreateProblemPage() {
  const { showToast } = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Technology');
  const [tags, setTags] = useState('');
  const [links, setLinks] = useState('');
  const [outcome, setOutcome] = useState('');
  const [deadline, setDeadline] = useState('');
  const [visibility, setVisibility] = useState('public');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [errors, setErrors] = useState<{ title?: string; description?: string }>({});

  const validate = () => {
    const next: { title?: string; description?: string } = {};
    if (title.trim().length < 10) next.title = 'Title should be at least 10 characters.';
    if (description.trim().length < 30)
      next.description = 'Provide at least 30 characters describing context and constraints.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handlePublish = (e: FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    showToast(
      'Form validated cleanly. Live problem publishing connects once Supabase is linked.',
      'info',
    );
  };

  const handleClear = () => {
    setTitle('');
    setDescription('');
    setTags('');
    setLinks('');
    setOutcome('');
    setDeadline('');
    setErrors({});
  };

  return (
    <PageReveal className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">
          Create a Problem
        </h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Clear context, constraints, and expected outcomes help contributors propose better
          solutions.
        </p>
      </div>

      <FixtureNotice label="Draft preview and validation run locally. No data is persisted to a backend yet." />

      <Card padding="lg">
        <form onSubmit={handlePublish} noValidate className="flex flex-col gap-5">
          <Input
            label="Problem Title"
            placeholder="e.g., Low-cost rainwater filter maintenance checklist for rural schools"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            hint="Aim for a concise, specific summary (10+ characters)."
            error={errors.title}
          />

          <Textarea
            label="Detailed Description"
            rows={5}
            placeholder="Explain the problem context, who is affected, constraints, and what has already been tried."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            error={errors.description}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="problem-category"
                className="text-sm font-medium text-[var(--color-text-primary)]"
              >
                Category
              </label>
              <select
                id="problem-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-10 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] shadow-[var(--shadow-xs)]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="problem-visibility"
                className="text-sm font-medium text-[var(--color-text-primary)]"
              >
                Visibility
              </label>
              <select
                id="problem-visibility"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value)}
                className="h-10 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] shadow-[var(--shadow-xs)]"
              >
                <option value="public">Public (Anyone can view & solve)</option>
                <option value="community">Community members only</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Tags"
              placeholder="water, schools, maintenance"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              hint="Comma-separated keywords."
            />
            <Input
              label="Deadline (optional)"
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
            />
          </div>

          <Input
            label="Expected Outcome"
            placeholder="e.g., One-page checklist and bill of materials under ₹600"
            value={outcome}
            onChange={(e) => setOutcome(e.target.value)}
          />

          <Input
            label="Relevant Links (optional)"
            type="url"
            placeholder="https://example.org/reference"
            value={links}
            onChange={(e) => setLinks(e.target.value)}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-subtle)] pt-5">
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="md"
                leftIcon={<Eye className="h-4 w-4" aria-hidden="true" />}
                onClick={() => setPreviewOpen(true)}
              >
                Draft Preview
              </Button>
              <Button
                variant="ghost"
                size="md"
                onClick={() =>
                  showToast('Local draft saving connects with backend storage in a future phase.')
                }
              >
                Save Draft
              </Button>
              <Button variant="ghost" size="md" onClick={handleClear}>
                Clear Form
              </Button>
            </div>

            <Button type="submit" variant="primary" size="md">
              Publish Problem
            </Button>
          </div>
        </form>
      </Card>

      <Dialog
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Draft Preview"
        description="Preview of how your problem statement will appear in CrowdSolve."
      >
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <CategoryBadge category={category} />
            <StatusBadge status="open" />
          </div>
          <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
            {title.trim() || 'Untitled problem statement'}
          </h2>
          <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {description.trim() || 'Your detailed description will appear here.'}
          </p>
          {outcome.trim() && (
            <p className="rounded-[var(--radius-sm)] bg-[var(--color-bg-ice)] p-3 text-xs text-[var(--color-text-secondary)]">
              <strong className="text-[var(--color-text-primary)]">Expected outcome:</strong>{' '}
              {outcome}
            </p>
          )}
          <div className="mt-2 flex justify-end">
            <Button variant="primary" size="sm" onClick={() => setPreviewOpen(false)}>
              Back to editor
            </Button>
          </div>
        </div>
      </Dialog>
    </PageReveal>
  );
}

export function ProblemDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();
  const [solutionModalOpen, setSolutionModalOpen] = useState(false);
  const [solTitle, setSolTitle] = useState('');
  const [solBody, setSolBody] = useState('');

  const problem = FIXTURE_PROBLEMS.find((p) => p.id === id) ?? FIXTURE_PROBLEMS[0];
  if (!problem) return null;
  const relatedSolutions = FIXTURE_SOLUTIONS.filter((s) => s.problemId === problem.id);
  const relatedProblems = FIXTURE_PROBLEMS.filter((p) => p.id !== problem.id).slice(0, 2);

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

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="flex flex-col gap-5">
          <Card padding="lg" className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CategoryBadge category={problem.category} />
                <StatusBadge status={problem.status} />
              </div>
              <div className="flex items-center gap-1">
                <BookmarkButton />
                <ShareButton path={`/problem/${problem.id}`} />
              </div>
            </div>

            <h1 className="text-2xl font-semibold leading-snug text-[var(--color-text-primary)]">
              {problem.title}
            </h1>

            <div className="flex items-center gap-2.5 text-sm">
              <Avatar name={problem.authorName} size="sm" />
              <div>
                <Link
                  to={`/profile/${problem.authorUsername}`}
                  className="font-medium text-[var(--color-text-primary)] hover:text-[var(--color-accent-blue)]"
                >
                  {problem.authorName}
                </Link>
                <p className="text-xs text-[var(--color-text-muted)]">Posted {problem.postedAt}</p>
              </div>
            </div>

            <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
              {problem.description}
            </p>

            <div className="rounded-[var(--radius-md)] border border-[var(--color-soft-green)] bg-[var(--color-accent-green-soft)]/70 p-4">
              <p className="text-xs font-semibold text-[var(--color-accent-green)] uppercase">
                Expected Outcome
              </p>
              <p className="mt-1 text-sm text-[var(--color-text-primary)]">
                {problem.expectedOutcome}
              </p>
            </div>

            {problem.hasAttachment && problem.attachmentLabel && (
              <div className="inline-flex w-fit items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)] px-3 py-2 text-xs font-medium text-[var(--color-text-secondary)]">
                <Paperclip className="h-3.5 w-3.5 text-[var(--color-accent-blue)]" aria-hidden="true" />
                {problem.attachmentLabel}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {problem.tags.map((t) => (
                <Tag key={t} label={t} />
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-subtle)] pt-4">
              <VoteButton initialCount={problem.votesCount} />
              <Button
                variant="solve"
                leftIcon={<Lightbulb className="h-4 w-4" aria-hidden="true" />}
                onClick={() => setSolutionModalOpen(true)}
              >
                Submit Solution
              </Button>
            </div>
          </Card>

          <section className="flex flex-col gap-3">
            <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
              Solutions ({relatedSolutions.length})
            </h2>
            {relatedSolutions.length > 0 ? (
              relatedSolutions.map((sol) => <SolutionCard key={sol.id} solution={sol} />)
            ) : (
              <Card padding="md" className="text-sm text-[var(--color-text-secondary)]">
                No preview solutions attached to this fixture item yet. Use &ldquo;Submit
                Solution&rdquo; to inspect the composer modal.
              </Card>
            )}
          </section>
        </div>

        <aside className="flex flex-col gap-4">
          <Card padding="md" className="flex flex-col gap-3">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text-primary)]">
              <Clock className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />
              Problem Timeline
            </h2>
            <ul className="flex flex-col gap-2.5 text-xs text-[var(--color-text-secondary)]">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 text-[var(--color-accent-green)]" aria-hidden="true" />
                <span>Problem published ({problem.postedAt})</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 text-[var(--color-accent-blue)]" aria-hidden="true" />
                <span>{problem.solutionsCount} community solutions drafted</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 text-[var(--color-text-muted)]" aria-hidden="true" />
                <span>Status: {problem.status.replace('_', ' ')}</span>
              </li>
            </ul>
          </Card>

          <Card padding="md" className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Related Problems
            </h2>
            {relatedProblems.map((rp) => (
              <Link
                key={rp.id}
                to={`/problem/${rp.id}`}
                className="rounded-[var(--radius-sm)] p-2 transition-colors hover:bg-[var(--color-bg-ice)]"
              >
                <p className="text-xs font-medium text-[var(--color-text-primary)]">{rp.title}</p>
                <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                  {rp.category} · {rp.solutionsCount} solutions
                </p>
              </Link>
            ))}
          </Card>
        </aside>
      </div>

      <Dialog
        open={solutionModalOpen}
        onClose={() => setSolutionModalOpen(false)}
        title="Submit a Solution"
        description="Contribute a clear, actionable approach. Live submission connects with Supabase later."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSolutionModalOpen(false);
            showToast(
              'Solution draft validated. Backend saving connects in a future Supabase phase.',
            );
            setSolTitle('');
            setSolBody('');
          }}
          className="flex flex-col gap-4"
        >
          <Input
            label="Solution Title"
            required
            value={solTitle}
            onChange={(e) => setSolTitle(e.target.value)}
            placeholder="Summarize your proposed approach"
          />
          <Textarea
            label="Detailed Steps & References"
            required
            value={solBody}
            onChange={(e) => setSolBody(e.target.value)}
            placeholder="Describe how your solution works, estimated cost, and trade-offs."
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setSolutionModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="solve">
              Submit Draft
            </Button>
          </div>
        </form>
      </Dialog>
    </PageReveal>
  );
}

export function SolutionsPage() {
  const [tab, setTab] = useState<'popular' | 'recent' | 'helpful' | 'mine'>('popular');

  const solutions = FIXTURE_SOLUTIONS.filter((s) =>
    tab === 'mine' ? s.authorUsername === 'aarav_mehta' : true,
  ).sort((a, b) => (tab === 'popular' || tab === 'helpful' ? b.votesCount - a.votesCount : 0));

  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">Solutions</h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Peer-reviewed approaches and accepted solutions contributed across CrowdSolve.
        </p>
      </div>

      <FixtureNotice />

      <Tabs
        ariaLabel="Solutions filter"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'popular', label: 'Popular Solutions' },
          { value: 'recent', label: 'Recent' },
          { value: 'helpful', label: 'Most Helpful' },
          { value: 'mine', label: 'My Contributions' },
        ]}
      />

      <div className="flex flex-col gap-4">
        {solutions.map((s) => (
          <SolutionCard key={s.id} solution={s} />
        ))}
      </div>

      <Card padding="md" className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Solution Comparison Snapshot
          </h2>
          <Badge tone="neutral">Preview Fixture</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--color-border-subtle)] text-xs text-[var(--color-text-muted)]">
                <th className="py-2 pr-4 font-medium">Solution</th>
                <th className="py-2 pr-4 font-medium">Contributor</th>
                <th className="py-2 pr-4 font-medium">Votes</th>
                <th className="py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-subtle)]">
              {FIXTURE_SOLUTIONS.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 pr-4 font-medium text-[var(--color-text-primary)]">
                    {s.title}
                  </td>
                  <td className="py-2.5 pr-4 text-[var(--color-text-secondary)]">
                    {s.authorName}
                  </td>
                  <td className="py-2.5 pr-4 text-[var(--color-text-secondary)]">
                    {s.votesCount}
                  </td>
                  <td className="py-2.5">
                    {s.isAccepted ? (
                      <Badge tone="green">Accepted</Badge>
                    ) : (
                      <Badge tone="blue">Proposed</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </PageReveal>
  );
}
