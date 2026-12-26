import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Clock, Search, Sparkles, Trash2, Users } from 'lucide-react';
import { ROUTES } from '@/constants';
import {
  engagementService,
  recommendationService,
  searchService,
  storyService,
  type FeedItem,
  type FeedMode,
  type PersonalizedCategory,
  type StoryGroup,
  type UnifiedSearchResult,
} from '@/services';
import { useAuth } from '@/hooks/useAuth';
import { LiveFeedCard } from '@/components/domain';
import {
  FollowingCarousel,
  InterestCategoryRail,
  StoriesRow,
  StoryViewerModal,
  VerifiedBadge,
} from '@/components/social';
import { Alert, Avatar, Button, EmptyState, Skeleton, Tabs, useToast } from '@/components/ui';
import { formatRelativeTime } from '@/lib/utilities';

const PAGE_SIZE = 12;

export function HomePage() {
  const { user } = useAuth();
  const { push } = useToast();

  const [categories, setCategories] = useState<PersonalizedCategory[]>([]);
  const [activeCategorySlug, setActiveCategorySlug] = useState<string | null>(null);

  const [storyGroups, setStoryGroups] = useState<StoryGroup[]>([]);
  const [activeStoryGroupIdx, setActiveStoryGroupIdx] = useState<number | null>(null);

  const [followingPosts, setFollowingPosts] = useState<FeedItem[]>([]);

  const [items, setItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const sentinelRef = useRef<HTMLDivElement>(null);
  const itemsRef = useRef<FeedItem[]>([]);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const loadCategories = useCallback(async () => {
    const res = await recommendationService.getPersonalizedCategories();
    if (res.ok) setCategories(res.data);
  }, []);

  const loadStories = useCallback(async () => {
    if (!user) {
      setStoryGroups([]);
      return;
    }
    const res = await storyService.listActiveStories();
    if (res.ok) setStoryGroups(res.data);
  }, [user]);

  const loadFollowingCarousel = useCallback(async () => {
    if (!user) {
      setFollowingPosts([]);
      return;
    }
    const res = await recommendationService.getFeed({ mode: 'following', limit: 6, offset: 0 });
    if (res.ok) setFollowingPosts(res.data);
  }, [user]);

  const fetchFeedPage = useCallback(
    async (slug: string | null, append: boolean) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setError(null);
      }

      const excludeIds = append ? itemsRef.current.map((i) => i.id) : [];
      const res = await recommendationService.getFeed({
        mode: slug ? 'recommended' : 'for_you',
        categorySlug: slug,
        limit: PAGE_SIZE,
        offset: append ? excludeIds.length : 0,
        excludeIds,
      });

      if (!res.ok) {
        if (!append) {
          setItems([]);
          setError(res.error.message);
        }
        setHasMore(false);
      } else {
        const nextRows = res.data;
        setHasMore(nextRows.length >= PAGE_SIZE);
        setItems((prev) => {
          if (!append) return nextRows;
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...nextRows.filter((n) => !seen.has(n.id))];
        });
      }

      setLoading(false);
      setLoadingMore(false);
    },
    [],
  );

  // Initial metadata loads
  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadCategories();
      void loadStories();
      void loadFollowingCarousel();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadCategories, loadStories, loadFollowingCarousel]);

  // Feed load on category change
  useEffect(() => {
    const t = window.setTimeout(() => {
      void fetchFeedPage(activeCategorySlug, false);
    }, 0);
    return () => window.clearTimeout(t);
  }, [activeCategorySlug, fetchFeedPage]);

  // Infinite scroll IntersectionObserver
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || loading || loadingMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void fetchFeedPage(activeCategorySlug, true);
        }
      },
      { rootMargin: '420px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, activeCategorySlug, fetchFeedPage]);

  const handleToggleInterest = async (categoryId: string, nextFollowed: boolean) => {
    const res = await engagementService.setUserInterest(categoryId, nextFollowed);
    if (!res.ok) {
      push({ variant: 'error', title: 'Could not update interest', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: nextFollowed ? 'Topic followed' : 'Topic unfollowed' });
    await loadCategories();
  };

  const handleCategorySelect = (slug: string | null) => {
    setActiveCategorySlug(slug);
    if (slug) {
      const cat = categories.find((c) => c.slug === slug);
      if (cat && user) void engagementService.recordTopicSignal(cat.id, 0.3);
    }
  };

  const handleFollowChanged = (authorId: string, following: boolean) => {
    setItems((prev) =>
      prev.map((i) => (i.author_id === authorId ? { ...i, is_following_author: following } : i)),
    );
    void loadFollowingCarousel();
    void loadStories();
  };

  const handleLikeChanged = (problemId: string, liked: boolean, count: number) => {
    setItems((prev) =>
      prev.map((i) => (i.id === problemId ? { ...i, liked_by_me: liked, likes_count: count } : i)),
    );
    setFollowingPosts((prev) =>
      prev.map((i) => (i.id === problemId ? { ...i, liked_by_me: liked, likes_count: count } : i)),
    );
  };

  const handleCarouselLike = async (item: FeedItem) => {
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to like posts.' });
      return;
    }
    const res = await engagementService.togglePostLike(item.id);
    if (res.ok) {
      handleLikeChanged(item.id, res.data.liked, res.data.count);
    }
  };

  const handleCarouselShare = async (item: FeedItem) => {
    const url = `${window.location.origin}/problem/${item.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: item.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        push({ variant: 'success', title: 'Link copied' });
      }
      if (user) void engagementService.recordEvent(item.id, 'share');
    } catch {
      // cancelled
    }
  };

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      {/* 1. Dynamic Interest Category Pill Rail */}
      <InterestCategoryRail
        categories={categories}
        activeSlug={activeCategorySlug}
        onSelect={handleCategorySelect}
        onToggleInterest={handleToggleInterest}
        isAuthenticated={Boolean(user)}
      />

      {/* 2. Stories Section (Create Post tile + Add Story + real followed-user stories) */}
      <StoriesRow
        groups={storyGroups}
        isAuthenticated={Boolean(user)}
        onSelectGroup={(idx) => setActiveStoryGroupIdx(idx)}
        onStoryCreated={() => void loadStories()}
      />

      {/* 3. Following Horizontal Post Carousel */}
      {followingPosts.length > 0 && activeCategorySlug === null && (
        <FollowingCarousel
          items={followingPosts}
          onLike={(item) => void handleCarouselLike(item)}
          onShare={(item) => void handleCarouselShare(item)}
        />
      )}

      {/* 4. Main Infinite Feed */}
      <section aria-label="Main feed" className="flex flex-col gap-3.5 sm:gap-4">
        {error && (
          <Alert variant="warning" title="Feed setup needed">
            {error}
          </Alert>
        )}

        {loading ? (
          <div className="flex flex-col gap-3.5">
            <Skeleton className="h-52 w-full rounded-[24px]" />
            <Skeleton className="h-64 w-full rounded-[24px]" />
            <Skeleton className="h-44 w-full rounded-[24px]" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="h-6 w-6" />}
            title={
              activeCategorySlug
                ? 'No posts in this topic yet'
                : 'No posts yet — be the first to ask'
            }
            description={
              activeCategorySlug
                ? 'Try switching back to For You or publish the first problem in this category.'
                : 'Publish a real problem, question, photo, video, or poll for the community to solve together.'
            }
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {activeCategorySlug && (
                  <Button variant="secondary" onClick={() => setActiveCategorySlug(null)}>
                    Show For You
                  </Button>
                )}
                <Link to={ROUTES.PROBLEMS_CREATE}>
                  <Button>Create Post</Button>
                </Link>
              </div>
            }
          />
        ) : (
          <>
            {items.map((item) => (
              <LiveFeedCard
                key={item.id}
                item={item}
                onDismiss={(id) => setItems((prev) => prev.filter((x) => x.id !== id))}
                onFollowChanged={handleFollowChanged}
                onLikeChanged={handleLikeChanged}
              />
            ))}

            <div ref={sentinelRef} className="flex min-h-[24px] items-center justify-center py-2">
              {loadingMore && <Skeleton className="h-32 w-full rounded-[24px]" />}
              {!hasMore && items.length > 0 && (
                <p className="text-xs font-medium text-[var(--color-text-muted)]">
                  You&apos;re all caught up.
                </p>
              )}
            </div>
          </>
        )}
      </section>

      <StoryViewerModal
        groups={storyGroups}
        initialGroupIndex={activeStoryGroupIdx}
        onClose={() => setActiveStoryGroupIdx(null)}
      />
    </div>
  );
}

const EXPLORE_MODES: Array<{ value: FeedMode; label: string }> = [
  { value: 'trending', label: 'Trending' },
  { value: 'latest', label: 'Latest' },
  { value: 'most_helpful', label: 'Most Helpful' },
  { value: 'unanswered', label: 'Unanswered' },
  { value: 'recommended', label: 'Recommended' },
];

export function ExplorePage() {
  const { user } = useAuth();
  const { push } = useToast();
  const [mode, setMode] = useState<FeedMode>('trending');
  const [categories, setCategories] = useState<PersonalizedCategory[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [items, setItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCats = useCallback(async () => {
    const res = await recommendationService.getPersonalizedCategories();
    if (res.ok) setCategories(res.data);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadCats();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadCats]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      const res = await recommendationService.getFeed({
        mode,
        categorySlug: selectedSlug,
        limit: 24,
      });
      if (!active) return;
      if (res.ok) {
        setItems(res.data);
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
  }, [mode, selectedSlug]);

  const handleToggleInterest = async (categoryId: string, nextFollowed: boolean) => {
    const res = await engagementService.setUserInterest(categoryId, nextFollowed);
    if (!res.ok) {
      push({ variant: 'error', title: 'Could not update interest', description: res.error.message });
      return;
    }
    await loadCats();
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">Explore</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Discover trending problems, helpful solutions, and active topics.
          </p>
        </div>
        <Link to={ROUTES.SEARCH}>
          <Button variant="secondary" size="sm">
            <Search className="h-4 w-4" aria-hidden="true" /> Search All
          </Button>
        </Link>
      </div>

      <InterestCategoryRail
        categories={categories}
        activeSlug={selectedSlug}
        onSelect={setSelectedSlug}
        onToggleInterest={handleToggleInterest}
        isAuthenticated={Boolean(user)}
      />

      <Tabs
        items={EXPLORE_MODES.map((m) => ({ value: m.value, label: m.label }))}
        value={mode}
        onChange={(v) => setMode(v as FeedMode)}
      />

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
      ) : items.length === 0 ? (
        <EmptyState
          title="No matching posts"
          description="Try another filter or publish the first post in this topic."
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
              onFollowChanged={(authorId, following) =>
                setItems((prev) =>
                  prev.map((i) => (i.author_id === authorId ? { ...i, is_following_author: following } : i)),
                )
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}

type SearchTab = 'all' | 'problems' | 'users' | 'solutions' | 'topics';

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const initialQuery = params.get('q') ?? '';
  const [inputValue, setInputValue] = useState(initialQuery);
  const [activeTab, setActiveTab] = useState<SearchTab>('all');
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [results, setResults] = useState<UnifiedSearchResult>({
    problems: [],
    users: [],
    solutions: [],
    topics: [],
  });
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(Boolean(initialQuery));
  const { user } = useAuth();

  useEffect(() => {
    void searchService.listRecentSearches().then(setRecentSearches);
  }, [user]);

  const executeSearch = useCallback(async (raw: string) => {
    const clean = raw.trim();
    if (!clean) {
      setResults({ problems: [], users: [], solutions: [], topics: [] });
      setHasSearched(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    setHasSearched(true);
    const res = await searchService.searchAll(clean, 20);
    if (res.ok) {
      setResults(res.data);
      // Record topic signal if search matches a category
      const matchedTopic = res.data.topics[0];
      if (matchedTopic && user) {
        void engagementService.recordTopicSignal(matchedTopic.id, 0.4);
      }
    }
    setLoading(false);
  }, [user]);

  // Debounced live search when query changes
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void executeSearch(inputValue);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [inputValue, executeSearch]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inputValue.trim();
    setParams(clean ? { q: clean } : {});
    if (clean) {
      await searchService.addRecentSearch(clean);
      setRecentSearches(await searchService.listRecentSearches());
      await executeSearch(clean);
    }
  };

  const handlePickRecent = (term: string) => {
    setInputValue(term);
    setParams({ q: term });
    void executeSearch(term);
  };

  const handleClearHistory = async () => {
    await searchService.clearRecentSearches();
    setRecentSearches([]);
  };

  const totalCount =
    results.problems.length +
    results.users.length +
    results.solutions.length +
    results.topics.length;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">Search CrowdSolve</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Find problems, solutions, people, usernames, and topics.
        </p>
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex items-center gap-2 rounded-full border border-[var(--color-border-subtle)] bg-white px-4 py-1.5 shadow-[0_6px_18px_rgba(15,35,75,0.06)] focus-within:border-[#1D6BFF]"
      >
        <Search className="h-4.5 w-4.5 shrink-0 text-[var(--color-text-muted)]" aria-hidden="true" />
        <input
          type="search"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder="Search problems, @users, solutions, or topics..."
          aria-label="Search CrowdSolve"
          autoFocus
          className="h-10 flex-1 bg-transparent text-[15px] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none"
        />
        <Button type="submit" size="sm">
          Search
        </Button>
      </form>

      {/* Recent Searches */}
      {!hasSearched && recentSearches.length > 0 && (
        <section className="rounded-2xl border border-white/80 bg-white/80 p-4 shadow-sm">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[var(--color-text-muted)] uppercase">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Recent searches
            </h2>
            <button
              type="button"
              onClick={() => void handleClearHistory()}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-rose-600 hover:underline"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" /> Clear history
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {recentSearches.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => handlePickRecent(term)}
                className="cursor-pointer rounded-full bg-[var(--color-bg-ice)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--color-text-primary)] hover:bg-[#DCEBFF]"
              >
                {term}
              </button>
            ))}
          </div>
        </section>
      )}

      {hasSearched && (
        <>
          <Tabs
            items={[
              { value: 'all', label: `All (${totalCount})` },
              { value: 'problems', label: `Problems (${results.problems.length})` },
              { value: 'users', label: `People (${results.users.length})` },
              { value: 'solutions', label: `Solutions (${results.solutions.length})` },
              { value: 'topics', label: `Topics (${results.topics.length})` },
            ]}
            value={activeTab}
            onChange={(v) => setActiveTab(v as SearchTab)}
          />

          {loading ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-24 w-full rounded-2xl" />
              <Skeleton className="h-24 w-full rounded-2xl" />
            </div>
          ) : totalCount === 0 ? (
            <EmptyState
              icon={<Search className="h-5 w-5" />}
              title={`No results for "${inputValue.trim()}"`}
              description="Try broader keywords, a username, or explore popular topics."
            />
          ) : (
            <div className="flex flex-col gap-5">
              {(activeTab === 'all' || activeTab === 'topics') && results.topics.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h2 className="text-sm font-semibold text-[var(--color-text-secondary)]">Topics</h2>
                  <div className="flex flex-wrap gap-2">
                    {results.topics.map((t) => (
                      <Link
                        key={t.id}
                        to={`/categories/${t.slug}`}
                        className="rounded-full border border-[var(--color-border-subtle)] bg-white px-4 py-2 text-sm font-medium text-[#1D6BFF] hover:bg-[#EEF4FF]"
                      >
                        {t.slug === 'programming' ? 'Coding' : t.name}
                        {t.problems_count > 0 && (
                          <span className="ml-1.5 text-xs text-[var(--color-text-muted)]">{t.problems_count}</span>
                        )}
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              {(activeTab === 'all' || activeTab === 'users') && results.users.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text-secondary)]">
                    <Users className="h-4 w-4" aria-hidden="true" /> People
                  </h2>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {results.users.map((u) => (
                      <Link
                        key={u.id}
                        to={`/profile/${u.username}`}
                        className="flex items-center gap-3 rounded-2xl border border-[var(--color-border-subtle)] bg-white/90 p-3 no-underline hover:bg-white"
                      >
                        <Avatar name={u.display_name} src={u.avatar_url ?? undefined} size="md" />
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-1 truncate text-sm font-semibold text-[#0F1E33]">
                            {u.display_name}
                            {u.is_verified && <VerifiedBadge className="h-3.5 w-3.5" />}
                          </p>
                          <p className="truncate text-xs text-[var(--color-text-muted)]">@{u.username}</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              {(activeTab === 'all' || activeTab === 'problems') && results.problems.length > 0 && (
                <section className="flex flex-col gap-2.5">
                  <h2 className="text-sm font-semibold text-[var(--color-text-secondary)]">Problems & Posts</h2>
                  {results.problems.map((p) => (
                    <Link
                      key={p.id}
                      to={`/problem/${p.id}`}
                      className="rounded-2xl border border-[var(--color-border-subtle)] bg-white/90 p-4 no-underline transition-shadow hover:shadow-md"
                    >
                      <p className="text-xs font-medium text-[#1D6BFF]">
                        @{p.author_username} • {formatRelativeTime(p.created_at)} • In {p.category_name}
                      </p>
                      <h3 className="mt-1 text-[15.5px] font-semibold text-[#0F1E33]">{p.title}</h3>
                      <p className="mt-1 line-clamp-2 text-sm text-[var(--color-text-secondary)]">{p.description}</p>
                    </Link>
                  ))}
                </section>
              )}

              {(activeTab === 'all' || activeTab === 'solutions') && results.solutions.length > 0 && (
                <section className="flex flex-col gap-2.5">
                  <h2 className="text-sm font-semibold text-[var(--color-text-secondary)]">Solutions</h2>
                  {results.solutions.map((s) => (
                    <Link
                      key={s.id}
                      to={`/problem/${s.problem_id}`}
                      className="rounded-2xl border border-[var(--color-border-subtle)] bg-white/90 p-4 no-underline hover:shadow-md"
                    >
                      <p className="text-xs text-[var(--color-text-muted)]">
                        Solution to <strong className="text-[#0F1E33]">{s.problem_title}</strong> • by @{s.author_username}
                      </p>
                      <h3 className="mt-1 text-[15px] font-semibold text-[#0F1E33]">{s.title}</h3>
                      <p className="mt-1 line-clamp-2 text-sm text-[var(--color-text-secondary)]">{s.content}</p>
                    </Link>
                  ))}
                </section>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
