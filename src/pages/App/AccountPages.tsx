import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AtSign,
  Bell,
  Bookmark,
  CheckCheck,
  CheckCircle2,
  Heart,
  LogOut,
  MessageCircle,
  MessageSquare,
  Settings,
  Trophy,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { ROUTES } from '@/constants';
import {
  attachmentService,
  authService,
  engagementService,
  getNotificationTargetRoute,
  notificationService,
  profileService,
  recommendationService,
  savedService,
  type FeedItem,
  type LeaderboardEntry,
  type NotificationRecord,
  type PersonalizedCategory,
  type ProfileStatsRecord,
  type UserSolutionSummary,
} from '@/services';
import { useAuth } from '@/hooks/useAuth';
import { LiveFeedCard } from '@/components/domain';
import { VerifiedBadge } from '@/components/social';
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
  useToast,
} from '@/components/ui';
import { cn, formatRelativeTime } from '@/lib/utilities';

export function LeaderboardPage() {
  const [rows, setRows] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      const res = await engagementService.listRealContributors(30);
      if (!active) return;
      if (res.ok) setRows(res.data);
      else setError(res.error.message);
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
        <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">
          <Trophy className="h-5 w-5 text-amber-500" aria-hidden="true" /> Contributors
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Ranked strictly from real submitted and accepted solutions in the database.
        </p>
      </div>

      {error && <Alert variant="warning">{error}</Alert>}

      {loading ? (
        <div className="flex flex-col gap-2.5">
          <Skeleton className="h-16 w-full rounded-2xl" />
          <Skeleton className="h-16 w-full rounded-2xl" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="No contributors yet"
          description="As members publish problems and accepted solutions, real rankings appear here."
        />
      ) : (
        <div className="flex flex-col gap-2.5">
          {rows.map((row, idx) => (
            <Link
              key={row.id}
              to={`/profile/${row.username}`}
              className="flex items-center justify-between gap-3 rounded-2xl border border-white/85 bg-white/90 p-3.5 no-underline shadow-sm transition-shadow hover:shadow-md"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="w-6 text-center text-sm font-bold tabular-nums text-[var(--color-text-muted)]">
                  #{idx + 1}
                </span>
                <Avatar name={row.display_name} src={row.avatar_url ?? undefined} size="md" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#0F1E33]">{row.display_name}</p>
                  <p className="truncate text-xs text-[var(--color-text-muted)]">@{row.username}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-sm font-bold tabular-nums text-[#1D6BFF]">{row.reputation} pts</p>
                <p className="text-[11px] text-[var(--color-text-muted)]">
                  {row.solutions_count} solutions • {row.accepted_count} accepted
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const { user, profile: authProfile } = useAuth();
  const { push } = useToast();

  const [profile, setProfile] = useState<ProfileStatsRecord | null>(null);
  const [posts, setPosts] = useState<FeedItem[]>([]);
  const [solutions, setSolutions] = useState<UserSolutionSummary[]>([]);
  const [savedPosts, setSavedPosts] = useState<Array<{ id: string; title: string; created_at: string }>>([]);
  const [tab, setTab] = useState<'posts' | 'solutions' | 'saved'>('posts');
  const [loading, setLoading] = useState(true);
  const [followBusy, setFollowBusy] = useState(false);

  const resolvedUsername = username ?? authProfile?.username ?? '';

  useEffect(() => {
    if (!resolvedUsername) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      const res = await profileService.getByUsername(resolvedUsername);
      if (!active) return;
      if (res.ok && res.data) {
        setProfile(res.data);
        const [postsRes, solsRes] = await Promise.all([
          profileService.listUserProblems(res.data.id, 24),
          profileService.listUserSolutions(res.data.id, 24),
        ]);
        if (!active) return;
        if (postsRes.ok) setPosts(postsRes.data);
        if (solsRes.ok) setSolutions(solsRes.data);

        if (user?.id === res.data.id) {
          const savedRes = await savedService.listSavedProblems(24);
          if (active && savedRes.ok) {
            setSavedPosts(
              savedRes.data.map((s) => ({
                id: s.problem_id,
                title: `Saved post (${s.problem_id.slice(0, 8)})`,
                created_at: s.created_at,
              })),
            );
          }
        }
      } else {
        setProfile(null);
      }
      setLoading(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, [resolvedUsername, user?.id]);

  const handleToggleFollow = async () => {
    if (!profile || !user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to follow members.' });
      return;
    }
    setFollowBusy(true);
    const res = await engagementService.toggleFollowUser(profile.id);
    setFollowBusy(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Follow failed', description: res.error.message });
      return;
    }
    setProfile((prev) =>
      prev ? { ...prev, is_following: res.data.following, followers_count: res.data.followersCount } : prev,
    );
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-44 w-full rounded-[24px]" />
        <Skeleton className="h-32 w-full rounded-[24px]" />
      </div>
    );
  }

  if (!profile) {
    return (
      <EmptyState
        icon={<Users className="h-6 w-6" />}
        title="Profile not found"
        description={`No member found with username "@${resolvedUsername}".`}
        action={
          <Link to={ROUTES.HOME}>
            <Button>Back to Home</Button>
          </Link>
        }
      />
    );
  }

  const isOwn = user?.id === profile.id;

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-[26px] border border-white/85 bg-white/92 p-5 shadow-[0_10px_30px_rgba(15,35,75,0.07)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <Avatar name={profile.display_name} src={profile.avatar_url ?? undefined} size="lg" className="h-16 w-16 text-lg" />
            <div className="min-w-0">
              <h1 className="flex items-center gap-1.5 text-[22px] font-bold text-[#0F1E33]">
                <span className="truncate">{profile.display_name}</span>
                {profile.is_verified && <VerifiedBadge className="h-5 w-5" />}
              </h1>
              <p className="text-sm text-[var(--color-text-muted)]">@{profile.username}</p>
              {profile.bio && (
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#435366]">{profile.bio}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isOwn ? (
              <Link to={ROUTES.SETTINGS_PROFILE}>
                <Button variant="secondary" size="sm">
                  <Settings className="h-4 w-4" /> Edit Profile
                </Button>
              </Link>
            ) : (
              <Button
                variant={profile.is_following ? 'secondary' : 'primary'}
                size="sm"
                loading={followBusy}
                onClick={() => void handleToggleFollow()}
              >
                {profile.is_following ? 'Following' : 'Follow'}
              </Button>
            )}
          </div>
        </div>

        {/* Real DB counts */}
        <div className="mt-5 grid grid-cols-3 gap-3 border-t border-[var(--color-border-subtle)] pt-4 sm:grid-cols-5">
          <div>
            <p className="text-lg font-bold tabular-nums text-[#0F1E33]">{profile.followers_count}</p>
            <p className="text-xs text-[var(--color-text-muted)]">Followers</p>
          </div>
          <div>
            <p className="text-lg font-bold tabular-nums text-[#0F1E33]">{profile.following_count}</p>
            <p className="text-xs text-[var(--color-text-muted)]">Following</p>
          </div>
          <div>
            <p className="text-lg font-bold tabular-nums text-[#1D6BFF]">{profile.reputation}</p>
            <p className="text-xs text-[var(--color-text-muted)]">Reputation</p>
          </div>
          <div className="hidden sm:block">
            <p className="text-lg font-bold tabular-nums text-[#0F1E33]">{posts.length}</p>
            <p className="text-xs text-[var(--color-text-muted)]">Posts</p>
          </div>
          <div className="hidden sm:block">
            <p className="text-lg font-bold tabular-nums text-[#0D8259]">{profile.accepted_count}</p>
            <p className="text-xs text-[var(--color-text-muted)]">Accepted</p>
          </div>
        </div>
      </section>

      <Tabs
        items={[
          { value: 'posts', label: `Posts (${posts.length})` },
          { value: 'solutions', label: `Solutions (${solutions.length})` },
          ...(isOwn ? [{ value: 'saved', label: `Saved (${savedPosts.length})` }] : []),
        ]}
        value={tab}
        onChange={(v) => setTab(v as 'posts' | 'solutions' | 'saved')}
      />

      {tab === 'posts' && (
        posts.length === 0 ? (
          <EmptyState
            title="No posts yet"
            description={isOwn ? 'Publish your first problem or question.' : 'This member has not published any posts yet.'}
            action={
              isOwn ? (
                <Link to={ROUTES.PROBLEMS_CREATE}>
                  <Button>Create Post</Button>
                </Link>
              ) : undefined
            }
          />
        ) : (
          <div className="flex flex-col gap-4">
            {posts.map((p) => (
              <LiveFeedCard key={p.id} item={p} />
            ))}
          </div>
        )
      )}

      {tab === 'solutions' && (
        solutions.length === 0 ? (
          <EmptyState title="No solutions yet" description="Solutions contributed will appear here." />
        ) : (
          <div className="flex flex-col gap-3">
            {solutions.map((s) => (
              <Link
                key={s.id}
                to={`/problem/${s.problem_id}`}
                className="rounded-2xl border border-white/85 bg-white/90 p-4 no-underline shadow-sm hover:shadow-md"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-[var(--color-text-muted)]">
                    On <strong className="text-[#0F1E33]">{s.problem_title}</strong> • {formatRelativeTime(s.created_at)}
                  </p>
                  {s.is_accepted && (
                    <Badge tone="success">
                      <CheckCircle2 className="h-3 w-3" /> Accepted
                    </Badge>
                  )}
                </div>
                <h3 className="mt-1 text-sm font-bold text-[#0F1E33]">{s.title}</h3>
                <p className="mt-1 line-clamp-2 text-sm text-[var(--color-text-secondary)]">{s.content}</p>
              </Link>
            ))}
          </div>
        )
      )}

      {tab === 'saved' && isOwn && (
        savedPosts.length === 0 ? (
          <EmptyState
            icon={<Bookmark className="h-5 w-5" />}
            title="No saved posts yet"
            description="Bookmark posts in your feed to revisit them here."
          />
        ) : (
          <div className="flex flex-col gap-2.5">
            {savedPosts.map((s) => (
              <Link
                key={s.id}
                to={`/problem/${s.id}`}
                className="flex items-center justify-between rounded-2xl border border-white/85 bg-white/90 p-4 no-underline shadow-sm hover:shadow-md"
              >
                <span className="truncate text-sm font-semibold text-[#0F1E33]">{s.title}</span>
                <span className="shrink-0 text-xs text-[var(--color-text-muted)]">
                  Saved {formatRelativeTime(s.created_at)}
                </span>
              </Link>
            ))}
          </div>
        )
      )}
    </div>
  );
}

function notifIcon(type: string) {
  if (type === 'post_liked' || type === 'comment_liked') return <Heart className="h-4 w-4 text-rose-500" />;
  if (type === 'comment_added' || type === 'comment_reply') return <MessageCircle className="h-4 w-4 text-[#1D6BFF]" />;
  if (type === 'user_followed') return <UserPlus className="h-4 w-4 text-[#0D8259]" />;
  if (type === 'mention') return <AtSign className="h-4 w-4 text-amber-500" />;
  if (type === 'solution_accepted') return <CheckCircle2 className="h-4 w-4 text-[#0D8259]" />;
  return <Bell className="h-4 w-4 text-[#1D6BFF]" />;
}

export function NotificationsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { push } = useToast();
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const res = await notificationService.listMine(50);
    if (res.ok) setItems(res.data);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const handleMarkAllRead = async () => {
    const res = await notificationService.markAllRead();
    if (!res.ok) {
      push({ variant: 'error', title: 'Update failed', description: res.error.message });
      return;
    }
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    push({ variant: 'success', title: 'All caught up' });
  };

  const handleClickRow = async (n: NotificationRecord) => {
    if (!n.is_read) {
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
      void notificationService.markRead(n.id);
    }
    navigate(getNotificationTargetRoute(n));
  };

  const unread = items.filter((n) => !n.is_read).length;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">Notifications</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            {unread > 0 ? `${unread} unread updates` : 'Likes, comments, replies, follows, and mentions.'}
          </p>
        </div>
        {user && unread > 0 && (
          <Button variant="secondary" size="sm" onClick={() => void handleMarkAllRead()}>
            <CheckCheck className="h-4 w-4" /> Mark all read
          </Button>
        )}
      </div>

      {!user ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title="Sign in to view notifications"
          description="Track likes, replies, mentions, and new followers in real time."
          action={
            <Link to={ROUTES.LOGIN}>
              <Button>Sign In</Button>
            </Link>
          }
        />
      ) : loading ? (
        <div className="flex flex-col gap-2.5">
          <Skeleton className="h-18 w-full rounded-2xl" />
          <Skeleton className="h-18 w-full rounded-2xl" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title="No notifications yet"
          description="Real activity on your posts, solutions, and profile will show up here."
        />
      ) : (
        <div className="flex flex-col gap-2">
          {items.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => void handleClickRow(n)}
              className={cn(
                'flex w-full cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors',
                n.is_read
                  ? 'border-white/80 bg-white/80 hover:bg-white'
                  : 'border-[#BBD5FF] bg-[#EFF5FF] hover:bg-[#E5F0FF]',
              )}
            >
              <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white shadow-sm">
                {notifIcon(n.type)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-[#0F1E33]">{n.title}</span>
                  <span className="shrink-0 text-[11px] text-[var(--color-text-muted)]">
                    {formatRelativeTime(n.created_at)}
                  </span>
                </span>
                <span className="mt-0.5 block line-clamp-2 text-xs text-[var(--color-text-secondary)]">
                  {n.message}
                </span>
              </span>
              {!n.is_read && <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-[#1D6BFF]" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function MessagesPage() {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">Messages</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Direct messaging is scheduled for the next backend phase.
        </p>
      </div>
      <EmptyState
        icon={<MessageSquare className="h-6 w-6" />}
        title="No direct messages yet"
        description="Use comments and replies on any problem post to collaborate publicly right now."
        action={
          <Link to={ROUTES.HOME}>
            <Button>Back to Feed</Button>
          </Link>
        }
      />
    </div>
  );
}

export function SettingsPage() {
  const { user, profile, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const { push } = useToast();

  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [categories, setCategories] = useState<PersonalizedCategory[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [syncedProfileId, setSyncedProfileId] = useState<string | null>(profile?.id ?? null);
  const avatarRef = useRef<HTMLInputElement>(null);

  if (profile && profile.id !== syncedProfileId) {
    setSyncedProfileId(profile.id);
    setDisplayName(profile.display_name ?? '');
    setUsername(profile.username ?? '');
    setBio(profile.bio ?? '');
  }

  useEffect(() => {
    void recommendationService.getPersonalizedCategories().then((res) => {
      if (res.ok) setCategories(res.data);
    });
  }, [user]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    const res = await profileService.updateProfile({ displayName, username, bio });
    setSaving(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Update failed', description: res.error.message });
      return;
    }
    await refreshProfile?.();
    push({ variant: 'success', title: 'Profile updated' });
  };

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file || !user) return;
    setUploadingAvatar(true);
    const up = await attachmentService.uploadToBucket(file, 'avatars');
    if (!up.ok || !up.data.publicUrl) {
      setUploadingAvatar(false);
      push({ variant: 'error', title: 'Avatar upload failed', description: up.ok ? 'No URL returned.' : up.error.message });
      return;
    }
    const save = await profileService.updateProfile({ avatarUrl: up.data.publicUrl });
    setUploadingAvatar(false);
    if (!save.ok) {
      push({ variant: 'error', title: 'Could not save avatar', description: save.error.message });
      return;
    }
    await refreshProfile?.();
    push({ variant: 'success', title: 'Profile photo updated' });
  };

  const handleToggleInterest = async (cat: PersonalizedCategory) => {
    const next = !cat.is_followed;
    setCategories((prev) => prev.map((c) => (c.id === cat.id ? { ...c, is_followed: next } : c)));
    const res = await engagementService.setUserInterest(cat.id, next);
    if (!res.ok) {
      setCategories((prev) => prev.map((c) => (c.id === cat.id ? { ...c, is_followed: !next } : c)));
      push({ variant: 'error', title: 'Interest update failed', description: res.error.message });
    }
  };

  const handleSignOut = async () => {
    await authService.logout();
    push({ variant: 'success', title: 'Signed out' });
    navigate(ROUTES.LANDING);
  };

  if (!user) {
    return (
      <EmptyState
        title="Sign in to manage settings"
        description="Edit your profile, avatar, followed topics, and account access."
        action={
          <Link to={ROUTES.LOGIN}>
            <Button>Sign In</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">Settings</h1>
        <Button variant="secondary" size="sm" onClick={() => void handleSignOut()}>
          <LogOut className="h-4 w-4" /> Sign Out
        </Button>
      </div>

      {/* Profile Form */}
      <form
        onSubmit={(e) => void handleSaveProfile(e)}
        className="flex flex-col gap-4 rounded-[24px] border border-white/85 bg-white/92 p-5 shadow-sm"
      >
        <div className="flex items-center gap-4">
          <Avatar name={displayName || user.email || 'User'} src={profile?.avatar_url ?? undefined} size="lg" />
          <div>
            <input
              ref={avatarRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => void handleAvatarUpload(e.target.files?.[0])}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={uploadingAvatar}
              onClick={() => avatarRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" /> Change Photo
            </Button>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">{user.email}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="Display name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
          <Input label="Username" value={username} onChange={(e) => setUsername(e.target.value)} required />
        </div>

        <Textarea label="Bio" value={bio} onChange={(e) => setBio(e.target.value)} rows={3} maxLength={500} />

        <div className="flex justify-end">
          <Button type="submit" loading={saving}>
            Save Changes
          </Button>
        </div>
      </form>

      {/* Manage Interests */}
      <section className="rounded-[24px] border border-white/85 bg-white/92 p-5 shadow-sm">
        <h2 className="text-base font-bold text-[#0F1E33]">Manage Interests</h2>
        <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
          Topics you follow are prioritized in your homepage category pills and For You feed.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => void handleToggleInterest(cat)}
              className={cn(
                'cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
                cat.is_followed
                  ? 'bg-[#1D6BFF] text-white'
                  : 'bg-[var(--color-bg-ice)] text-[var(--color-text-primary)] hover:bg-[#DCEBFF]',
              )}
            >
              {cat.slug === 'programming' ? 'Coding' : cat.name}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
