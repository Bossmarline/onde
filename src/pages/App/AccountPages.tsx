import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bell,
  CheckCheck,
  MapPin,
  MessageSquare,
  Send,
  Shield,
  Trophy,
  UserPlus,
} from 'lucide-react';
import { EDITORIAL_IMAGES } from '@/constants';
import { envConfig } from '@/lib/supabase';
import {
  engagementService,
  notificationService,
  type LeaderboardEntry,
  type NotificationRecord,
} from '@/services';
import { useAuth } from '@/hooks/useAuth';
import {
  FIXTURE_CONVERSATIONS,
  FIXTURE_PROBLEMS,
  FIXTURE_USERS,
} from '@/data/fixtures';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  Input,
  Skeleton,
  Tabs,
  useToast,
} from '@/components/ui';
import { FixtureNotice, PageReveal } from '@/components/common';
import { ProblemCard } from '@/components/domain';
import { cn } from '@/lib/utilities';

export function LeaderboardPage() {
  const configured = envConfig.isSupabaseConfigured;
  const [members, setMembers] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(configured);

  useEffect(() => {
    if (!configured) return;
    let active = true;
    void engagementService.listRealContributors(30).then((res) => {
      if (!active) return;
      setMembers(res.ok ? res.data : []);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [configured]);

  return (
    <PageReveal className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <div>
        <h1 className="cs-page-title text-[var(--color-text-primary)]">Contributors</h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Real registered members from your Supabase database. Zero synthetic rankings or fabricated points.
        </p>
      </div>

      {loading ? (
        <Skeleton className="h-48 rounded-[var(--radius-xl)]" />
      ) : members.length === 0 ? (
        <EmptyState
          icon={<Trophy className="h-5 w-5" aria-hidden="true" />}
          title="Nothing here yet. Check back later."
          description="Real member profiles will appear here once accounts register in Crowd Solve."
        />
      ) : (
        <Card padding="none" className="overflow-hidden rounded-[var(--radius-xl)]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)]/60 text-xs text-[var(--color-text-muted)]">
                  <th className="px-4 py-3 font-medium">#</th>
                  <th className="px-4 py-3 font-medium">Member</th>
                  <th className="px-4 py-3 text-right font-medium">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {members.map((member, idx) => (
                  <tr key={member.id} className="hover:bg-[var(--color-bg-ice)]/40">
                    <td className="px-4 py-3.5 font-mono text-xs text-[var(--color-text-muted)]">
                      {idx + 1}
                    </td>
                    <td className="px-4 py-3.5">
                      <Link
                        to={`/profile/${member.username}`}
                        className="flex items-center gap-2.5 hover:text-[var(--color-accent-blue)]"
                      >
                        <Avatar
                          name={member.display_name || member.username}
                          src={member.avatar_url ?? undefined}
                          size="sm"
                        />
                        <div>
                          <p className="font-medium text-[var(--color-text-primary)]">
                            {member.display_name || member.username}
                          </p>
                          <p className="text-xs text-[var(--color-text-muted)]">@{member.username}</p>
                        </div>
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 text-right text-xs text-[var(--color-text-muted)]">
                      {new Date(member.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </PageReveal>
  );
}

export function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const { showToast } = useToast();
  const [following, setFollowing] = useState(false);
  const [tab, setTab] = useState<'problems' | 'skills' | 'badges'>('problems');

  const user = FIXTURE_USERS.find((u) => u.username === username) ?? FIXTURE_USERS[0];
  if (!user) return null;
  const userProblems = FIXTURE_PROBLEMS.filter((p) => p.authorUsername === user.username);

  return (
    <PageReveal className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <FixtureNotice />
      <Card padding="none" className="overflow-hidden rounded-[var(--radius-2xl)]">
        <div className="relative h-40 overflow-hidden bg-[var(--color-bg-ice)] sm:h-48">
          <img
            src={EDITORIAL_IMAGES.heroStudio}
            alt="Profile cover backdrop"
            fetchPriority="high"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0d1526]/45 via-transparent to-transparent" />
        </div>
        <div className="px-6 pb-6">
          <div className="-mt-11 flex flex-wrap items-end justify-between gap-4">
            <Avatar name={user.displayName} src={user.avatarUrl} size="lg" className="h-22 w-22 text-xl ring-4 ring-white shadow-[var(--shadow-md)]" />
            <div className="flex gap-2">
              <Button
                variant={following ? 'secondary' : 'primary'}
                size="sm"
                leftIcon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
                onClick={() => setFollowing((f) => !f)}
              >
                {following ? 'Following' : 'Follow'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<MessageSquare className="h-4 w-4" aria-hidden="true" />}
                onClick={() =>
                  showToast('Direct messaging connects once Supabase backend is configured.')
                }
              >
                Message
              </Button>
            </div>
          </div>

          <div className="mt-4">
            <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">
              {user.displayName}
            </h1>
            <p className="text-sm text-[var(--color-text-muted)]">
              @{user.username} · {user.roleTitle}
            </p>
            <p className="mt-2 inline-flex items-center gap-1 text-xs text-[var(--color-text-muted)]">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              {user.location}
            </p>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
              {user.bio}
            </p>
          </div>

          <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-[var(--color-border-subtle)] pt-4 sm:grid-cols-4">
            {[
              ['Points', user.points.toLocaleString()],
              ['Problems', user.problemsCount],
              ['Solutions', user.solutionsCount],
              ['Accepted', user.acceptedCount],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-[var(--radius-md)] bg-[var(--color-bg-ice)]/70 p-3">
                <dt className="text-xs text-[var(--color-text-muted)]">{label}</dt>
                <dd className="mt-0.5 text-lg font-semibold text-[var(--color-text-primary)]">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </Card>

      <Tabs
        ariaLabel="Profile tabs"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'problems', label: 'Problems', count: userProblems.length },
          { value: 'skills', label: 'Skills & Interests' },
          { value: 'badges', label: 'Achievements', count: user.badges.length },
        ]}
      />

      {tab === 'problems' && (
        <div className="flex flex-col gap-4">
          {userProblems.length > 0 ? (
            userProblems.map((p) => <ProblemCard key={p.id} problem={p} />)
          ) : (
            <Card padding="md" className="text-sm text-[var(--color-text-secondary)]">
              No preview problems listed for this contributor yet.
            </Card>
          )}
        </div>
      )}

      {tab === 'skills' && (
        <Card padding="md" className="flex flex-col gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">Skills</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {user.skills.map((s) => (
                <Badge key={s} tone="blue">
                  {s}
                </Badge>
              ))}
            </div>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">Interests</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {user.interests.map((i) => (
                <Badge key={i} tone="green">
                  {i}
                </Badge>
              ))}
            </div>
          </div>
        </Card>
      )}

      {tab === 'badges' && (
        <Card padding="md" className="flex flex-wrap gap-2.5">
          {user.badges.map((b) => (
            <Badge key={b} tone="amber" className="px-3 py-1 text-xs">
              <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
              {b}
            </Badge>
          ))}
        </Card>
      )}
    </PageReveal>
  );
}

export function NotificationsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(Boolean(user && envConfig.isSupabaseConfigured));

  useEffect(() => {
    if (!user || !envConfig.isSupabaseConfigured) return;
    let active = true;
    void notificationService.listMine(50).then((res) => {
      if (!active) return;
      setItems(res.ok ? res.data : []);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [user]);

  const markAllRead = async () => {
    const res = await notificationService.markAllRead();
    if (!res.ok) {
      showToast(res.error.message, 'info');
      return;
    }
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    showToast('All notifications marked read.', 'success');
  };

  const markOneRead = async (id: string) => {
    const res = await notificationService.markRead(id);
    if (res.ok) {
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    }
  };

  return (
    <PageReveal className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="cs-page-title text-[var(--color-text-primary)]">Notifications</h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Real activity from likes, comments, replies, follows, and accepted solutions.
          </p>
        </div>
        {items.some((n) => !n.is_read) && (
          <Button
            variant="outline"
            size="sm"
            leftIcon={<CheckCheck className="h-4 w-4" aria-hidden="true" />}
            onClick={() => void markAllRead()}
          >
            Mark All as Read
          </Button>
        )}
      </div>

      {!user ? (
        <EmptyState
          icon={<Bell className="h-5 w-5" aria-hidden="true" />}
          title="Sign in to view notifications"
          description="Your real activity notifications appear here once you sign in."
        />
      ) : loading ? (
        <Skeleton className="h-44 rounded-[var(--radius-xl)]" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-5 w-5" aria-hidden="true" />}
          title="Nothing here yet. Check back later."
          description="You will be notified when someone likes, comments, replies, or follows you."
        />
      ) : (
        <Card padding="none" className="divide-y divide-[var(--color-border-subtle)] overflow-hidden rounded-[var(--radius-xl)]">
          {items.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => {
                if (!n.is_read) void markOneRead(n.id);
              }}
              className={cn(
                'flex w-full items-start gap-3 px-5 py-4 text-left transition-colors cursor-pointer hover:bg-[var(--color-bg-ice)]/40',
                !n.is_read && 'bg-[var(--color-accent-blue-soft)]/50',
              )}
            >
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-light-blue)] text-[var(--color-accent-blue)]">
                <Bell className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                    {n.title}
                  </p>
                  <span className="shrink-0 text-xs text-[var(--color-text-muted)]">
                    {new Date(n.created_at).toLocaleString()}
                  </span>
                </div>
                <p className="mt-1 text-sm text-[var(--color-text-secondary)]">{n.message}</p>
              </div>
              {!n.is_read && (
                <span
                  aria-label="Unread"
                  className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[var(--color-accent-blue)]"
                />
              )}
            </button>
          ))}
        </Card>
      )}
    </PageReveal>
  );
}

export function MessagesPage() {
  const { showToast } = useToast();
  const [selectedId, setSelectedId] = useState<string | null>(FIXTURE_CONVERSATIONS[0]?.id ?? null);
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const [draft, setDraft] = useState('');

  const active = FIXTURE_CONVERSATIONS.find((c) => c.id === selectedId) ?? null;

  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">Messages</h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Direct collaborator conversations. Message delivery is not active yet (UI preview only).
        </p>
      </div>

      <FixtureNotice label="Messaging UI preview — messages are not transmitted or stored until Supabase Realtime & RLS policies are connected." />

      <Card padding="none" className="grid min-h-[460px] overflow-hidden md:grid-cols-[280px_1fr]">
        {/* Conversation List */}
        <div
          className={cn(
            'flex flex-col border-r border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)]',
            mobileShowThread && 'hidden md:flex',
          )}
        >
          <div className="border-b border-[var(--color-border-subtle)] px-4 py-3 text-xs font-semibold tracking-[0.05em] text-[var(--color-text-muted)] uppercase">
            Conversations
          </div>
          <div className="divide-y divide-[var(--color-border-subtle)]">
            {FIXTURE_CONVERSATIONS.map((conv) => (
              <button
                key={conv.id}
                type="button"
                onClick={() => {
                  setSelectedId(conv.id);
                  setMobileShowThread(true);
                }}
                className={cn(
                  'flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors cursor-pointer',
                  selectedId === conv.id
                    ? 'bg-[var(--color-light-blue)]/65'
                    : 'hover:bg-[var(--color-bg-ice)]',
                )}
              >
                <Avatar name={conv.participantName} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-medium text-[var(--color-text-primary)]">
                      {conv.participantName}
                    </p>
                    <span className="text-[11px] text-[var(--color-text-muted)]">
                      {conv.lastTimestamp}
                    </span>
                  </div>
                  <p className="truncate text-xs text-[var(--color-text-secondary)]">
                    {conv.messages[conv.messages.length - 1]?.body}
                  </p>
                </div>
                {conv.unreadCount > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--color-accent-blue)] px-1.5 text-[10px] font-semibold text-white">
                    {conv.unreadCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Conversation Thread */}
        <div
          className={cn(
            'flex flex-col bg-[var(--color-bg-surface)]',
            !mobileShowThread && 'hidden md:flex',
          )}
        >
          {active ? (
            <>
              <div className="flex items-center gap-3 border-b border-[var(--color-border-subtle)] px-4 py-3">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  aria-label="Back to conversations"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)] md:hidden cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <Avatar name={active.participantName} size="sm" />
                <div>
                  <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                    {active.participantName}
                  </p>
                  <p className="text-xs text-[var(--color-text-muted)]">{active.roleTitle}</p>
                </div>
              </div>

              <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
                {active.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn(
                      'max-w-[82%] rounded-[var(--radius-md)] px-3.5 py-2.5 text-sm leading-relaxed',
                      msg.fromMe
                        ? 'ml-auto bg-[var(--color-accent-blue)] text-white'
                        : 'border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)] text-[var(--color-text-primary)]',
                    )}
                  >
                    <p>{msg.body}</p>
                    <p
                      className={cn(
                        'mt-1 text-[10px]',
                        msg.fromMe ? 'text-white/75' : 'text-[var(--color-text-muted)]',
                      )}
                    >
                      {msg.time}
                    </p>
                  </div>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!draft.trim()) return;
                  showToast('Messaging backend is not connected yet — message was not sent.');
                  setDraft('');
                }}
                className="flex items-center gap-2 border-t border-[var(--color-border-subtle)] p-3"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a message (preview only)..."
                  aria-label="Message composer"
                  className="h-10 flex-1 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-3.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  leftIcon={<Send className="h-4 w-4" aria-hidden="true" />}
                >
                  Send
                </Button>
              </form>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-6">
              <EmptyState
                icon={<MessageSquare className="h-5 w-5" aria-hidden="true" />}
                title="No conversation selected"
                description="Choose a conversation from the sidebar to preview messages."
              />
            </div>
          )}
        </div>
      </Card>
    </PageReveal>
  );
}

const SETTINGS_SECTIONS = [
  'Account',
  'Profile',
  'Privacy',
  'Notifications',
  'Security',
  'Blocked Users',
  'Appearance',
  'Connected Accounts',
] as const;

export function SettingsPage() {
  const { showToast } = useToast();
  const [section, setSection] = useState<(typeof SETTINGS_SECTIONS)[number]>('Account');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [displayName, setDisplayName] = useState('Aarav Mehta');

  return (
    <PageReveal className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">Settings</h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Manage your CrowdSolve preferences, privacy controls, and account security.
        </p>
      </div>
      <FixtureNotice label="Settings interface preview — changes do not persist to a database yet." />

      <div className="grid gap-5 md:grid-cols-[220px_1fr]">
        <nav aria-label="Settings sections" className="no-scrollbar flex gap-1 overflow-x-auto md:flex-col">
          {SETTINGS_SECTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSection(s)}
              className={cn(
                'shrink-0 rounded-[var(--radius-sm)] px-3 py-2 text-left text-sm font-medium transition-colors cursor-pointer',
                section === s
                  ? 'bg-[var(--color-light-blue)] text-[var(--color-accent-blue)]'
                  : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-ice)]',
              )}
            >
              {s}
            </button>
          ))}
        </nav>

        <Card padding="lg" className="flex flex-col gap-5">
          <div>
            <h2 className="text-lg font-semibold text-[var(--color-text-primary)]">{section}</h2>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
              Configure your {section.toLowerCase()} options once backend auth is enabled.
            </p>
          </div>

          {section === 'Profile' || section === 'Account' ? (
            <div className="flex flex-col gap-4">
              <Input
                label="Display Name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
              <Input
                label="Email Address"
                type="email"
                value="preview@crowdsolve.local"
                disabled
                hint="Managed by Supabase Auth once connected."
              />
              <div>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() =>
                    showToast('Profile updates will persist once Supabase is connected.')
                  }
                >
                  Save Changes
                </Button>
              </div>
            </div>
          ) : section === 'Security' ? (
            <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)]/60 p-4 text-sm text-[var(--color-text-secondary)]">
              <p className="inline-flex items-center gap-2 font-medium text-[var(--color-text-primary)]">
                <Shield className="h-4 w-4 text-[var(--color-accent-blue)]" aria-hidden="true" />
                Password &amp; Session Security
              </p>
              <p>Active sessions use PKCE token handling with email verification enforcement.</p>
              <div>
                <Button variant="danger" size="sm" onClick={() => setConfirmOpen(true)}>
                  Sign out all sessions
                </Button>
              </div>
            </div>
          ) : (
            <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-6 text-sm text-[var(--color-text-secondary)]">
              {section} controls are prepared for backend integration in the Auth &amp; Profile
              phase.
            </div>
          )}
        </Card>
      </div>

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Sign out of all sessions?"
        description="This preview action demonstrates the accessible confirmation dialog."
      >
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => setConfirmOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              setConfirmOpen(false);
              showToast('No live session exists yet in this preview environment.');
            }}
          >
            Confirm
          </Button>
        </div>
      </Dialog>
    </PageReveal>
  );
}
