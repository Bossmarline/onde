import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FolderKanban, Handshake, MessagesSquare, Trophy, Users } from 'lucide-react';
import { ROUTES } from '@/constants';
import { challengeService, type ChallengeRecord } from '@/services';
import { Button, EmptyState, Skeleton } from '@/components/ui';

export function CommunitiesPage() {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">Communities</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Topic-focused groups for deeper problem solving.
        </p>
      </div>
      <EmptyState
        icon={<Users className="h-6 w-6" />}
        title="No communities created yet"
        description="Browse active topics on Explore or start a discussion in the main feed."
        action={
          <Link to={ROUTES.CATEGORIES}>
            <Button>Browse Topics</Button>
          </Link>
        }
      />
    </div>
  );
}

export function CommunityDetailPage() {
  const { id, slug } = useParams<{ id?: string; slug?: string }>();
  const label = slug ?? id ?? 'Community';
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-[24px] font-bold capitalize text-[#0F1E33]">{label}</h1>
      <EmptyState
        icon={<Users className="h-6 w-6" />}
        title="Community feed empty"
        description="Publish the first post in this topic to get the conversation started."
        action={
          <Link to={ROUTES.PROBLEMS_CREATE}>
            <Button>Create Post</Button>
          </Link>
        }
      />
    </div>
  );
}

export function DiscussionsPage() {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">Discussions</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Open community threads and questions.
        </p>
      </div>
      <EmptyState
        icon={<MessagesSquare className="h-6 w-6" />}
        title="Join discussions on the feed"
        description="Every problem post includes real nested comments, replies, likes, and @mentions."
        action={
          <Link to={ROUTES.HOME}>
            <Button>Open Feed</Button>
          </Link>
        }
      />
    </div>
  );
}

export function ChallengesPage() {
  const [challenges, setChallenges] = useState<ChallengeRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void challengeService.listPublic().then((res) => {
      if (!active) return;
      if (res.ok) setChallenges(res.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">Challenges</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Real community problem-solving challenges from the database.
        </p>
      </div>
      {loading ? (
        <Skeleton className="h-40 w-full rounded-2xl" />
      ) : challenges.length === 0 ? (
        <EmptyState
          icon={<Trophy className="h-6 w-6" />}
          title="No active challenges right now"
          description="Published challenges will appear here automatically."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {challenges.map((c) => (
            <Link
              key={c.id}
              to={`/challenges/${c.id}`}
              className="rounded-2xl border border-white/85 bg-white/90 p-5 no-underline shadow-sm hover:shadow-md"
            >
              <h2 className="text-base font-bold text-[#0F1E33]">{c.title}</h2>
              <p className="mt-1.5 line-clamp-2 text-sm text-[var(--color-text-secondary)]">
                {c.description}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function CollaboratePage() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">Collaborate</h1>
      <EmptyState
        icon={<Handshake className="h-6 w-6" />}
        title="No open collaboration rooms yet"
        description="Start solving real problems together inside the main feed and solution threads."
        action={
          <Link to={ROUTES.HOME}>
            <Button>Go to Feed</Button>
          </Link>
        }
      />
    </div>
  );
}

export function ProjectsPage() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">Projects</h1>
      <EmptyState
        icon={<FolderKanban className="h-6 w-6" />}
        title="No community projects yet"
        description="Published collaborative projects will appear here once launched."
        action={
          <Link to={ROUTES.PROBLEMS_CREATE}>
            <Button>Share a Problem</Button>
          </Link>
        }
      />
    </div>
  );
}
