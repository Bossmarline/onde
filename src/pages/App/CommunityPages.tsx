import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Flag,
  FolderKanban,
  Handshake,
  MessageSquare,
  Users,
} from 'lucide-react';
import { ROUTES, getTopicImage } from '@/constants';
import {
  FIXTURE_CHALLENGES,
  FIXTURE_COMMUNITIES,
  FIXTURE_DISCUSSIONS,
  FIXTURE_PROBLEMS,
  FIXTURE_PROJECTS,
  FIXTURE_USERS,
  type FixtureChallenge,
} from '@/data/fixtures';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CategoryBadge,
  Dialog,
  StatusBadge,
  Tabs,
  VoteButton,
  useToast,
} from '@/components/ui';
import { FixtureNotice, PageReveal } from '@/components/common';
import {
  ChallengeCard,
  CommunityCard,
  ContributorCard,
  ProblemCard,
} from '@/components/domain';

export function CommunitiesPage() {
  const [tab, setTab] = useState<'featured' | 'all' | 'mine'>('featured');
  const communities = FIXTURE_COMMUNITIES.filter((c) =>
    tab === 'featured' ? c.featured : tab === 'mine' ? c.slug === 'civic-tech-india' : true,
  );

  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">Communities</h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Focused hubs organized around real-world domains, disciplines, and regions.
        </p>
      </div>
      <FixtureNotice />
      <Tabs
        ariaLabel="Communities view"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'featured', label: 'Featured' },
          { value: 'all', label: 'All Communities' },
          { value: 'mine', label: 'My Communities' },
        ]}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {communities.map((c) => (
          <CommunityCard key={c.id} community={c} />
        ))}
      </div>
    </PageReveal>
  );
}

export function CommunityDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [joined, setJoined] = useState(false);
  const [tab, setTab] = useState<'posts' | 'discussions' | 'members' | 'rules'>('posts');
  const community = FIXTURE_COMMUNITIES.find((c) => c.id === id) ?? FIXTURE_COMMUNITIES[0];
  if (!community) return null;

  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <Link
        to={ROUTES.COMMUNITIES}
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-accent-blue)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Communities
      </Link>

      <FixtureNotice />

      <Card padding="none" className="overflow-hidden rounded-[var(--radius-2xl)]">
        <div className="relative h-48 overflow-hidden bg-[var(--color-bg-ice)] sm:h-56">
          <img
            src={getTopicImage(community.category)}
            alt={community.name}
            fetchPriority="high"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0d1526]/75 via-[#0d1526]/18 to-transparent" />
          <div className="absolute inset-x-6 bottom-5 flex flex-wrap items-end justify-between gap-4 text-white">
            <div>
              <CategoryBadge category={community.category} />
              <h1 className="mt-2 text-2xl font-semibold !text-white sm:text-3xl">
                {community.name}
              </h1>
            </div>
            <Button
              variant={joined ? 'glass' : 'primary'}
              onClick={() => setJoined((j) => !j)}
              className="rounded-full"
            >
              {joined ? 'Joined' : 'Join Community'}
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
          <p className="max-w-2xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {community.description}
          </p>
          <p className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--color-bg-ice)] px-3 py-1 text-xs font-medium text-[var(--color-text-secondary)]">
            <Users className="h-3.5 w-3.5 text-[var(--color-accent-blue)]" aria-hidden="true" />
            {community.membersCount.toLocaleString()} members · {community.activeThreads} active
          </p>
        </div>
      </Card>

      <Tabs
        ariaLabel="Community sections"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'posts', label: 'Problems' },
          { value: 'discussions', label: 'Discussions' },
          { value: 'members', label: 'Members' },
          { value: 'rules', label: 'Rules' },
        ]}
      />

      {tab === 'posts' && (
        <div className="flex flex-col gap-4">
          {FIXTURE_PROBLEMS.slice(0, 2).map((p) => (
            <ProblemCard key={p.id} problem={p} />
          ))}
        </div>
      )}

      {tab === 'discussions' && (
        <div className="flex flex-col gap-3">
          {FIXTURE_DISCUSSIONS.map((d) => (
            <Card key={d.id} padding="md">
              <Badge tone="blue">{d.topic}</Badge>
              <h2 className="mt-2 text-base font-semibold text-[var(--color-text-primary)]">
                {d.title}
              </h2>
              <p className="mt-1 text-sm text-[var(--color-text-secondary)]">{d.excerpt}</p>
            </Card>
          ))}
        </div>
      )}

      {tab === 'members' && (
        <div className="grid gap-3 sm:grid-cols-2">
          {FIXTURE_USERS.map((u) => (
            <ContributorCard key={u.id} user={u} />
          ))}
        </div>
      )}

      {tab === 'rules' && (
        <Card padding="md">
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Community Guidelines
          </h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-[var(--color-text-secondary)]">
            {community.rules.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ol>
        </Card>
      )}
    </PageReveal>
  );
}

export function DiscussionsPage() {
  const { showToast } = useToast();
  const [topic, setTopic] = useState<'all' | 'Community Process' | 'Engineering'>('all');
  const list = FIXTURE_DISCUSSIONS.filter((d) => topic === 'all' || d.topic === topic);

  return (
    <PageReveal className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">Discussions</h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Comfortable threaded conversations for brainstorming, trade-offs, and shared learning.
        </p>
      </div>
      <FixtureNotice />
      <Tabs
        ariaLabel="Discussion topic filter"
        value={topic}
        onChange={setTopic}
        options={[
          { value: 'all', label: 'All Topics' },
          { value: 'Community Process', label: 'Community Process' },
          { value: 'Engineering', label: 'Engineering' },
        ]}
      />
      <div className="flex flex-col gap-5">
        {list.map((disc) => (
          <Card key={disc.id} padding="lg" className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Avatar name={disc.authorName} size="sm" />
                <div>
                  <p className="text-sm font-medium text-[var(--color-text-primary)]">
                    {disc.authorName}
                  </p>
                  <p className="text-xs text-[var(--color-text-muted)]">{disc.postedAt}</p>
                </div>
              </div>
              <Badge tone="blue">{disc.topic}</Badge>
            </div>
            <div>
              <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">
                {disc.title}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-text-secondary)]">
                {disc.excerpt}
              </p>
            </div>
            <div className="flex items-center justify-between border-y border-[var(--color-border-subtle)] py-2.5">
              <div className="flex items-center gap-2">
                <VoteButton initialCount={disc.reactions} label="React" />
                <span className="inline-flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  {disc.replies.length} top-level replies
                </span>
              </div>
              <button
                type="button"
                onClick={() => showToast('Reporting workflow connects once Supabase RLS is active.')}
                className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2 py-1 text-xs text-[var(--color-text-muted)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-accent-rose)] cursor-pointer"
              >
                <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                Report
              </button>
            </div>

            {/* Nested Comment Threads */}
            <div className="flex flex-col gap-3">
              {disc.replies.map((reply) => (
                <div
                  key={reply.id}
                  className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                      {reply.authorName}{' '}
                      <span className="font-normal text-[var(--color-text-muted)]">
                        · {reply.postedAt}
                      </span>
                    </span>
                    <VoteButton initialCount={reply.votes} />
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-text-secondary)]">
                    {reply.body}
                  </p>

                  {reply.children && reply.children.length > 0 && (
                    <div className="mt-3 space-y-2 border-l-2 border-[var(--color-sky-blue)] pl-3.5">
                      {reply.children.map((child) => (
                        <div
                          key={child.id}
                          className="rounded-[var(--radius-sm)] bg-[var(--color-bg-surface)] p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                              {child.authorName}{' '}
                              <span className="font-normal text-[var(--color-text-muted)]">
                                · {child.postedAt}
                              </span>
                            </span>
                            <VoteButton initialCount={child.votes} />
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                            {child.body}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </PageReveal>
  );
}

export function ChallengesPage() {
  const [status, setStatus] = useState<'all' | 'active' | 'upcoming' | 'completed'>('all');
  const [selected, setSelected] = useState<FixtureChallenge | null>(null);
  const list = FIXTURE_CHALLENGES.filter((c) => status === 'all' || c.status === status);

  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">Challenges</h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Time-bound problem-solving sprints organized by CrowdSolve communities.
        </p>
      </div>
      <FixtureNotice />
      <Tabs
        ariaLabel="Challenge status"
        value={status}
        onChange={setStatus}
        options={[
          { value: 'all', label: 'All' },
          { value: 'active', label: 'Active' },
          { value: 'upcoming', label: 'Upcoming' },
          { value: 'completed', label: 'Completed' },
        ]}
      />
      <div className="grid gap-4 md:grid-cols-2">
        {list.map((c) => (
          <ChallengeCard key={c.id} challenge={c} onSelect={setSelected} />
        ))}
      </div>

      <Dialog
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.title ?? 'Challenge Details'}
        description={selected ? `Organized by ${selected.organizer}` : undefined}
      >
        {selected && (
          <div className="flex flex-col gap-4 text-sm">
            <div className="flex items-center gap-2">
              <CategoryBadge category={selected.category} />
              <StatusBadge status={selected.status} />
            </div>
            <p className="leading-relaxed text-[var(--color-text-secondary)]">
              {selected.description}
            </p>
            <div className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)] p-3 text-xs text-[var(--color-text-secondary)]">
              <p>
                <strong className="text-[var(--color-text-primary)]">Deadline:</strong>{' '}
                {selected.deadline}
              </p>
              <p className="mt-1">
                <strong className="text-[var(--color-text-primary)]">Participants (fixture):</strong>{' '}
                {selected.participants}
              </p>
            </div>
            <div className="flex justify-end">
              <Button variant="primary" size="sm" onClick={() => setSelected(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </PageReveal>
  );
}

export function CollaboratePage() {
  const { showToast } = useToast();
  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">Collaboration</h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Find teammates, browse open project roles, and pair skills with real-world problems.
        </p>
      </div>
      <FixtureNotice />
      <div className="grid gap-4 md:grid-cols-2">
        {FIXTURE_PROJECTS.map((proj) => (
          <Card key={proj.id} padding="md" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <CategoryBadge category={proj.category} />
              <span className="text-xs text-[var(--color-text-muted)]">
                {proj.teamCount} members
              </span>
            </div>
            <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
              {proj.title}
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)]">{proj.summary}</p>
            <div className="flex flex-wrap gap-1.5">
              {proj.openRoles.map((role) => (
                <Badge key={role} tone="teal">
                  Open: {role}
                </Badge>
              ))}
            </div>
            <div className="mt-auto pt-2">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Handshake className="h-4 w-4" aria-hidden="true" />}
                onClick={() =>
                  showToast('Collaboration requests connect once backend messaging is active.')
                }
              >
                Request to Join
              </Button>
            </div>
          </Card>
        ))}
      </div>
      <Card padding="md" className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
          Contributors Open to Collaborate
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {FIXTURE_USERS.map((u) => (
            <ContributorCard key={u.id} user={u} />
          ))}
        </div>
      </Card>
    </PageReveal>
  );
}

export function ProjectsPage() {
  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">Projects</h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Shared productivity workspaces turning CrowdSolve solutions into finished initiatives.
        </p>
      </div>
      <FixtureNotice />
      <div className="grid gap-5 lg:grid-cols-2">
        {FIXTURE_PROJECTS.map((proj) => (
          <Card key={proj.id} padding="lg" className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FolderKanban
                  className="h-4 w-4 text-[var(--color-accent-blue)]"
                  aria-hidden="true"
                />
                <CategoryBadge category={proj.category} />
              </div>
              <span className="text-xs text-[var(--color-text-muted)]">{proj.updatedAt}</span>
            </div>
            <div>
              <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">
                {proj.title}
              </h2>
              <p className="mt-1 text-sm text-[var(--color-text-secondary)]">{proj.summary}</p>
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs font-medium">
                <span className="text-[var(--color-text-secondary)]">Progress</span>
                <span className="text-[var(--color-accent-blue)]">{proj.progress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-bg-ice)]">
                <div
                  className="h-full rounded-full bg-[var(--color-accent-blue)] transition-all"
                  style={{ width: `${proj.progress}%` }}
                />
              </div>
            </div>
            <ul className="flex flex-col gap-2 border-t border-[var(--color-border-subtle)] pt-3">
              {proj.tasks.map((task) => (
                <li
                  key={task.id}
                  className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)]"
                >
                  {task.done ? (
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 text-[var(--color-accent-green)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Circle
                      className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]"
                      aria-hidden="true"
                    />
                  )}
                  <span className={task.done ? 'line-through opacity-70' : ''}>{task.label}</span>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </PageReveal>
  );
}
