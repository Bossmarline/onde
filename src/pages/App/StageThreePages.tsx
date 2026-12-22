import { useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  Calendar,
  Compass,
  Plus,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { ROUTES } from '@/constants';
import { CATEGORIES, FIXTURE_PROBLEMS } from '@/data/fixtures';
import { mockCrowdSolveRepository } from '@/repositories/crowdSolveRepository';
import { useAppState } from '@/app/providers/AppStateContext';
import {
  Alert,
  Badge,
  Breadcrumbs,
  Button,
  Card,
  CategoryBadge,
  EmptyState,
  Input,
  SearchBar,
  StatusBadge,
  Tabs,
  Textarea,
  useToast,
} from '@/components/ui';
import { FixtureNotice, PageReveal } from '@/components/common';
import { CommunityCard, ProblemCard, SolutionCard } from '@/components/domain';

export function DashboardPage() {
  const [viewMode, setViewMode] = useState<'returning' | 'first_time'>('returning');
  const { savedProblemIds } = useAppState();
  const problems = mockCrowdSolveRepository.listProblems();
  const solutions = mockCrowdSolveRepository.listSolutions();
  const communities = mockCrowdSolveRepository.listCommunities();
  const savedProblems = problems.filter((p) => savedProblemIds.includes(p.id));

  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--color-text-primary)] sm:text-3xl">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Your activity hub for problems, solutions, saved items, and followed communities.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Tabs
            ariaLabel="Dashboard preview state"
            value={viewMode}
            onChange={setViewMode}
            options={[
              { value: 'returning', label: 'Returning' },
              { value: 'first_time', label: 'First-time' },
            ]}
          />
          <Link
            to={ROUTES.PROBLEMS_CREATE}
            className="inline-flex h-10 items-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-accent-blue)] px-4 text-sm font-medium text-white shadow-[var(--shadow-xs)] hover:bg-[var(--color-accent-blue-hover)]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Problem</span>
          </Link>
        </div>
      </div>

      <FixtureNotice />

      {viewMode === 'first_time' ? (
        <EmptyState
          icon={<Sparkles className="h-5 w-5" aria-hidden="true" />}
          title="Welcome to CrowdSolve"
          description="Your personal feed will fill up as you follow topics, save problems, publish questions, or contribute solutions."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link
                to={ROUTES.EXPLORE}
                className="inline-flex h-9 items-center rounded-[var(--radius-md)] bg-[var(--color-accent-blue)] px-4 text-sm font-medium text-white"
              >
                Explore Problems
              </Link>
              <Link
                to={ROUTES.CATEGORIES}
                className="inline-flex h-9 items-center rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 text-sm font-medium text-[var(--color-text-primary)]"
              >
                Browse Categories
              </Link>
            </div>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              ['Active Problems', problems.filter((p) => p.status !== 'solved').length, ROUTES.PROBLEMS],
              ['My Contributions', solutions.length, ROUTES.SOLUTIONS],
              ['Saved Problems', savedProblems.length, ROUTES.SAVED],
            ].map(([label, value, to]) => (
              <Link key={String(label)} to={String(to)}>
                <Card interactive padding="md" className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-[var(--color-text-muted)]">{label}</span>
                  <span className="text-2xl font-semibold text-[var(--color-text-primary)]">
                    {value}
                  </span>
                </Card>
              </Link>
            ))}
          </div>

          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
                Saved Problems
              </h2>
              <Link to={ROUTES.SAVED} className="text-xs font-medium text-[var(--color-accent-blue)] hover:underline">
                Manage saved
              </Link>
            </div>
            {savedProblems.length > 0 ? (
              <div className="grid gap-4 lg:grid-cols-2">
                {savedProblems.map((p) => (
                  <ProblemCard key={p.id} problem={p} />
                ))}
              </div>
            ) : (
              <Card padding="md" className="text-sm text-[var(--color-text-secondary)]">
                No saved problems yet.
              </Card>
            )}
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
              Recommended Communities
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {communities.slice(0, 3).map((c) => (
                <CommunityCard key={c.id} community={c} />
              ))}
            </div>
          </section>
        </>
      )}
    </PageReveal>
  );
}

export function SavedItemsPage() {
  const {
    savedProblemIds,
    savedSolutionIds,
    savedDiscussionIds,
    toggleSaveProblem,
    toggleSaveSolution,
    toggleSaveDiscussion,
  } = useAppState();
  const [tab, setTab] = useState<'problems' | 'solutions' | 'discussions'>('problems');
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();
  const savedProblems = useMemo(
    () =>
      mockCrowdSolveRepository
        .listProblems()
        .filter((p) => savedProblemIds.includes(p.id) && (!q || p.title.toLowerCase().includes(q))),
    [savedProblemIds, q],
  );
  const savedSolutions = useMemo(
    () =>
      mockCrowdSolveRepository
        .listSolutions()
        .filter((s) => savedSolutionIds.includes(s.id) && (!q || s.title.toLowerCase().includes(q))),
    [savedSolutionIds, q],
  );
  const savedDiscussions = useMemo(
    () =>
      mockCrowdSolveRepository
        .listDiscussions()
        .filter(
          (d) => savedDiscussionIds.includes(d.id) && (!q || d.title.toLowerCase().includes(q)),
        ),
    [savedDiscussionIds, q],
  );

  return (
    <PageReveal className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">Saved Items</h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Temporary frontend saved list for reviewing problems, solutions, and discussions later.
        </p>
      </div>
      <FixtureNotice label="Saved state lives in browser memory during Stage 03 and resets on full page refresh." />
      <SearchBar value={query} onChange={setQuery} placeholder="Search saved items..." />
      <Tabs
        ariaLabel="Saved item types"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'problems', label: 'Problems', count: savedProblems.length },
          { value: 'solutions', label: 'Solutions', count: savedSolutions.length },
          { value: 'discussions', label: 'Discussions', count: savedDiscussions.length },
        ]}
      />

      {tab === 'problems' &&
        (savedProblems.length > 0 ? (
          <div className="flex flex-col gap-4">
            {savedProblems.map((p) => (
              <div key={p.id} className="flex flex-col gap-1.5">
                <ProblemCard problem={p} />
                <button
                  type="button"
                  onClick={() => toggleSaveProblem(p.id)}
                  className="inline-flex w-fit items-center gap-1 self-end rounded px-2 py-1 text-xs text-[var(--color-text-muted)] hover:bg-[var(--color-accent-rose-soft)] hover:text-[var(--color-accent-rose)] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove from saved
                </button>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Bookmark className="h-5 w-5" aria-hidden="true" />}
            title="No saved problems"
            description="Bookmark problems while browsing to keep them handy here."
          />
        ))}

      {tab === 'solutions' &&
        (savedSolutions.length > 0 ? (
          <div className="flex flex-col gap-4">
            {savedSolutions.map((s) => (
              <div key={s.id} className="flex flex-col gap-1.5">
                <SolutionCard solution={s} />
                <button
                  type="button"
                  onClick={() => toggleSaveSolution(s.id)}
                  className="inline-flex w-fit items-center gap-1 self-end rounded px-2 py-1 text-xs text-[var(--color-text-muted)] hover:bg-[var(--color-accent-rose-soft)] hover:text-[var(--color-accent-rose)] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove from saved
                </button>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Bookmark className="h-5 w-5" aria-hidden="true" />}
            title="No saved solutions"
            description="Solutions you save will appear here."
          />
        ))}

      {tab === 'discussions' &&
        (savedDiscussions.length > 0 ? (
          <div className="flex flex-col gap-3">
            {savedDiscussions.map((d) => (
              <Card key={d.id} padding="md" className="flex items-start justify-between gap-3">
                <div>
                  <Badge tone="blue">{d.topic}</Badge>
                  <h2 className="mt-2 text-base font-semibold text-[var(--color-text-primary)]">
                    {d.title}
                  </h2>
                  <p className="mt-1 text-sm text-[var(--color-text-secondary)]">{d.excerpt}</p>
                </div>
                <button
                  type="button"
                  aria-label="Remove saved discussion"
                  onClick={() => toggleSaveDiscussion(d.id)}
                  className="rounded p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-accent-rose-soft)] hover:text-[var(--color-accent-rose)] cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Bookmark className="h-5 w-5" aria-hidden="true" />}
            title="No saved discussions"
            description="Saved discussion threads will appear here."
          />
        ))}
    </PageReveal>
  );
}

export function EditProblemPage() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();
  const existing = mockCrowdSolveRepository.getProblemById(id ?? '') ?? FIXTURE_PROBLEMS[0];

  const [title, setTitle] = useState(existing?.title ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [category, setCategory] = useState(existing?.category ?? 'Technology');
  const [tags, setTags] = useState(existing?.tags.join(', ') ?? '');
  const [error, setError] = useState<string | undefined>();

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 10) {
      setError('Problem title must be at least 10 characters.');
      return;
    }
    setError(undefined);
    showToast('Edit validated locally. Persistence connects in Stage 04 (Supabase).');
  };

  return (
    <PageReveal className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <Breadcrumbs
        items={[
          { label: 'Problems', to: ROUTES.PROBLEMS },
          { label: existing?.title ?? 'Problem', to: `/problems/${existing?.id ?? 'prob-1'}` },
          { label: 'Edit' },
        ]}
      />
      <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">Edit Problem</h1>
      <FixtureNotice label="Prefilled with local mock fixture data. Saving validates inputs only in Stage 03." />
      <Card padding="lg">
        <form onSubmit={handleSave} className="flex flex-col gap-4">
          <Input
            label="Problem Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            error={error}
          />
          <Textarea
            label="Detailed Description"
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="edit-cat" className="text-sm font-medium text-[var(--color-text-primary)]">
                Category
              </label>
              <select
                id="edit-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-10 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="Tags"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--color-border-subtle)] pt-4">
            <Link
              to={`/problems/${existing?.id ?? 'prob-1'}`}
              className="inline-flex h-9 items-center rounded-[var(--radius-md)] px-4 text-sm font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]"
            >
              Cancel
            </Link>
            <Button type="submit" variant="primary" size="sm">
              Save Changes
            </Button>
          </div>
        </form>
      </Card>
    </PageReveal>
  );
}

export function ChallengeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();
  const challenge =
    mockCrowdSolveRepository.getChallengeById(id ?? '') ??
    mockCrowdSolveRepository.listChallenges()[0];

  if (!challenge) return null;

  return (
    <PageReveal className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <Link
        to={ROUTES.CHALLENGES}
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-accent-blue)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Challenges
      </Link>
      <FixtureNotice />
      <Card padding="lg" className="glass-card flex flex-col gap-4 overflow-hidden">
        {challenge.imageUrl && (
          <div className="-mx-6 -mt-6 mb-2 h-52 overflow-hidden bg-[#dbeafe] sm:-mx-8 sm:-mt-8 sm:h-64">
            <img
              src={challenge.imageUrl}
              alt={challenge.title}
              className="h-full w-full object-cover"
            />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <CategoryBadge category={challenge.category} />
          <StatusBadge status={challenge.status} />
        </div>
        <h1 className="text-2xl font-extrabold text-[var(--color-text-primary)] sm:text-3xl">
          {challenge.title}
        </h1>
        <p className="text-sm text-[var(--color-text-muted)]">Organized by {challenge.organizer}</p>
        <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
          {challenge.description}
        </p>
        <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--color-text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />
            Deadline: {challenge.daysLeftLabel ?? challenge.deadline}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Users className="h-4 w-4 text-[var(--color-accent-green)]" aria-hidden="true" />
            {challenge.participantsLabel ?? challenge.participants.toLocaleString()} participants (fixture)
          </span>
        </div>
        <div className="pt-2">
          <Button
            variant="primary"
            onClick={() =>
              showToast('Challenge participation connects in Stage 05+ backend integration.')
            }
          >
            Join Challenge (Preview)
          </Button>
        </div>
      </Card>
    </PageReveal>
  );
}

export function EditProfilePage() {
  const { showToast } = useToast();
  const [displayName, setDisplayName] = useState('Aarav Mehta');
  const [username, setUsername] = useState('aarav_mehta');
  const [bio, setBio] = useState(
    'Building practical open-source tools for urban mobility, water conservation, and transparent civic systems.',
  );
  const [interests, setInterests] = useState('Environment, Technology, Engineering');
  const [website, setWebsite] = useState('');

  return (
    <PageReveal className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <Breadcrumbs
        items={[
          { label: 'Settings', to: ROUTES.SETTINGS },
          { label: 'Edit Profile' },
        ]}
      />
      <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">Edit Profile</h1>
      <Alert tone="info">
        Frontend-only profile editor preview. Changes are not saved to a database in Stage 03.
      </Alert>
      <Card padding="lg">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            showToast('Profile validated locally. Persistence connects in Stage 04.');
          }}
          className="flex flex-col gap-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Display Name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
            <Input
              label="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>
          <Textarea label="Bio" rows={4} value={bio} onChange={(e) => setBio(e.target.value)} />
          <Input
            label="Interests"
            value={interests}
            onChange={(e) => setInterests(e.target.value)}
            hint="Comma-separated topics."
          />
          <Input
            label="Website (optional)"
            type="url"
            placeholder="https://example.org"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
          <div className="flex justify-end gap-2 border-t border-[var(--color-border-subtle)] pt-4">
            <Link
              to="/profile/aarav_mehta"
              className="inline-flex h-9 items-center rounded-[var(--radius-md)] px-4 text-sm font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]"
            >
              Cancel
            </Link>
            <Button type="submit" variant="primary" size="sm">
              Save Profile
            </Button>
          </div>
        </form>
      </Card>
    </PageReveal>
  );
}

export function ProfileSubPage({
  section,
}: {
  section: 'problems' | 'solutions' | 'activity';
}) {
  const { username } = useParams<{ username: string }>();
  const user =
    mockCrowdSolveRepository.getUserByUsername(username ?? '') ??
    mockCrowdSolveRepository.listUsers()[0];
  if (!user) return null;

  const problems = mockCrowdSolveRepository
    .listProblems()
    .filter((p) => p.authorUsername === user.username);
  const solutions = mockCrowdSolveRepository
    .listSolutions()
    .filter((s) => s.authorUsername === user.username);

  return (
    <PageReveal className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <Breadcrumbs
        items={[
          { label: user.displayName, to: `/profile/${user.username}` },
          { label: section.charAt(0).toUpperCase() + section.slice(1) },
        ]}
      />
      <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">
        {user.displayName} — {section.charAt(0).toUpperCase() + section.slice(1)}
      </h1>
      <FixtureNotice />
      {section === 'problems' &&
        (problems.length > 0 ? (
          problems.map((p) => <ProblemCard key={p.id} problem={p} />)
        ) : (
          <EmptyState
            icon={<Compass className="h-5 w-5" aria-hidden="true" />}
            title="No problems published yet"
            description="Published problems for this profile will appear here."
          />
        ))}
      {section === 'solutions' &&
        (solutions.length > 0 ? (
          solutions.map((s) => <SolutionCard key={s.id} solution={s} />)
        ) : (
          <EmptyState
            icon={<Compass className="h-5 w-5" aria-hidden="true" />}
            title="No solutions submitted yet"
            description="Submitted solutions for this profile will appear here."
          />
        ))}
      {section === 'activity' && (
        <Card padding="md" className="text-sm text-[var(--color-text-secondary)]">
          Recent public activity timeline connects to real event logs in Stage 04. Currently
          displaying preview counts: {user.problemsCount} problems · {user.solutionsCount} solutions
          · {user.acceptedCount} accepted.
        </Card>
      )}
    </PageReveal>
  );
}
