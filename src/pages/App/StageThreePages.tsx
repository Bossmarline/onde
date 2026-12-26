import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Bookmark, CheckCircle2, Trophy } from 'lucide-react';
import { ROUTES } from '@/constants';
import {
  challengeService,
  problemService,
  profileService,
  savedService,
  type ChallengeRecord,
} from '@/services';
import { useAuth } from '@/hooks/useAuth';
import { Button, EmptyState, Input, Skeleton, Textarea, useToast } from '@/components/ui';
import { formatRelativeTime } from '@/lib/utilities';
import { SettingsPage } from './AccountPages';
import { HomePage } from './HomeExplorePages';

export function DashboardPage() {
  return <HomePage />;
}

export function SavedItemsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<Array<{ problem_id: string; created_at: string; title: string }>>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void savedService.listSavedProblems(50).then((res) => {
      if (!active) return;
      if (res.ok) {
        setItems(
          res.data.map((r) => ({
            problem_id: r.problem_id,
            created_at: r.created_at,
            title: `Saved post (${r.problem_id.slice(0, 8)})`,
          })),
        );
      }
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [user]);
  const loading = Boolean(user) && !loaded;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">Saved Items</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">Your bookmarked problems and posts.</p>
      </div>

      {!user ? (
        <EmptyState
          icon={<Bookmark className="h-6 w-6" />}
          title="Sign in to view saved items"
          description="Bookmarks sync to your account across all devices."
          action={
            <Link to={ROUTES.LOGIN}>
              <Button>Sign In</Button>
            </Link>
          }
        />
      ) : loading ? (
        <Skeleton className="h-32 w-full rounded-2xl" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bookmark className="h-6 w-6" />}
          title="Nothing saved yet"
          description="Tap the bookmark icon on any post to save it here."
        />
      ) : (
        <div className="flex flex-col gap-2.5">
          {items.map((item) => (
            <Link
              key={item.problem_id}
              to={`/problem/${item.problem_id}`}
              className="flex items-center justify-between gap-3 rounded-2xl border border-white/85 bg-white/90 p-4 no-underline shadow-sm hover:shadow-md"
            >
              <span className="truncate text-sm font-semibold text-[#0F1E33]">{item.title}</span>
              <span className="shrink-0 text-xs text-[var(--color-text-muted)]">
                {formatRelativeTime(item.created_at)}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function EditProblemPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { push } = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    let active = true;
    void problemService.getProblemById(id).then((res) => {
      if (!active) return;
      if (res.ok && res.data) {
        setTitle(res.data.title);
        setDescription(res.data.description);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [id]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setSaving(true);
    const res = await problemService.updateProblem(id, { title: title.trim(), description: description.trim() });
    setSaving(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Update failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: 'Post updated' });
    navigate(`/problem/${id}`);
  };

  if (loading) return <Skeleton className="h-56 w-full rounded-2xl" />;

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4 rounded-[24px] border border-white/85 bg-white/92 p-5 shadow-sm">
      <h1 className="text-[22px] font-bold text-[#0F1E33]">Edit Post</h1>
      <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} required />
      <Textarea label="Description" value={description} onChange={(e) => setDescription(e.target.value)} rows={6} required />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => navigate(-1)}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          Save Changes
        </Button>
      </div>
    </form>
  );
}

export function ChallengeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [challenge, setChallenge] = useState<ChallengeRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    let active = true;
    void challengeService.listPublic().then((res) => {
      if (!active) return;
      if (res.ok) {
        setChallenge(res.data.find((c) => c.id === id) ?? null);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) return <Skeleton className="h-48 w-full rounded-2xl" />;
  if (!challenge) {
    return (
      <EmptyState
        icon={<Trophy className="h-6 w-6" />}
        title="Challenge not found"
        description="This challenge may have closed or does not exist."
        action={
          <Link to={ROUTES.CHALLENGES}>
            <Button>Browse Challenges</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="rounded-[24px] border border-white/85 bg-white/92 p-6 shadow-sm">
      <h1 className="text-[24px] font-bold text-[#0F1E33]">{challenge.title}</h1>
      <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-[var(--color-text-secondary)]">
        {challenge.description}
      </p>
    </div>
  );
}

export function EditProfilePage() {
  return <SettingsPage />;
}

export function ProfileSubPage({
  tab,
  section,
}: {
  tab?: 'problems' | 'solutions' | 'activity';
  section?: 'problems' | 'solutions' | 'activity';
}) {
  const activeTab = tab ?? section ?? 'problems';
  const { username } = useParams<{ username: string }>();
  const [items, setItems] = useState<Array<{ id: string; title: string; link: string; created_at: string }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!username) return;
    let active = true;
    void profileService.getByUsername(username).then(async (res) => {
      if (!active || !res.ok || !res.data) {
        setLoading(false);
        return;
      }
      if (activeTab === 'solutions') {
        const sols = await profileService.listUserSolutions(res.data.id, 30);
        if (active && sols.ok) {
          setItems(sols.data.map((s) => ({ id: s.id, title: s.title, link: `/problem/${s.problem_id}`, created_at: s.created_at })));
        }
      } else {
        const probs = await profileService.listUserProblems(res.data.id, 30);
        if (active && probs.ok) {
          setItems(probs.data.map((p) => ({ id: p.id, title: p.title, link: `/problem/${p.id}`, created_at: p.created_at })));
        }
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [username, activeTab]);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-bold capitalize text-[#0F1E33]">
        @{username} • {activeTab}
      </h1>
      {loading ? (
        <Skeleton className="h-32 w-full rounded-2xl" />
      ) : items.length === 0 ? (
        <EmptyState icon={<CheckCircle2 className="h-5 w-5" />} title={`No ${activeTab} yet`} description="Real activity will appear here." />
      ) : (
        <div className="flex flex-col gap-2.5">
          {items.map((item) => (
            <Link key={item.id} to={item.link} className="rounded-2xl border border-white/85 bg-white/90 p-4 no-underline shadow-sm hover:shadow-md">
              <p className="text-sm font-semibold text-[#0F1E33]">{item.title}</p>
              <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">{formatRelativeTime(item.created_at)}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
