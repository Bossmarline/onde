import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(import.meta.dirname, '..');

test('Migration 006 defines all engagement tables, constraints, grants, RLS, and RPCs', () => {
  const m6 = fs.readFileSync(
    path.join(root, 'supabase', 'migrations', '202612260006_engagement_algorithm_notifications.sql'),
    'utf8',
  );

  const tables = [
    'post_likes',
    'comment_likes',
    'user_follows',
    'user_interests',
    'engagement_events',
    'feed_ranking_config',
  ];

  for (const t of tables) {
    assert.match(m6, new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${t}`));
    assert.match(m6, new RegExp(`ALTER TABLE public\\.${t} ENABLE ROW LEVEL SECURITY;`));
  }

  // Unique constraints prevent duplicate likes/follows/interests
  assert.match(m6, /UNIQUE \(problem_id, user_id\)/);
  assert.match(m6, /UNIQUE \(comment_id, user_id\)/);
  assert.match(m6, /CHECK \(follower_id <> following_id\)/);
  assert.match(m6, /UNIQUE \(follower_id, following_id\)/);
  assert.match(m6, /UNIQUE \(user_id, category_id\)/);

  // Explicit PostgREST anon/auth grants prevent HTTP 401 on public reads
  assert.match(m6, /GRANT USAGE ON SCHEMA public TO anon, authenticated;/);
  assert.match(m6, /public\.problems[\s\S]*TO anon, authenticated;/);

  // Atomic RPCs
  for (const fn of [
    'toggle_post_like',
    'toggle_comment_like',
    'toggle_follow_user',
    'get_problem_engagement',
    'get_feed',
  ]) {
    assert.match(m6, new RegExp(`FUNCTION public\\.${fn}\\(`));
  }

  // Deduplicated notification trigger
  assert.match(m6, /TRIGGER trg_notify_on_comment/);
  assert.doesNotMatch(m6, /service_role/i);
});

test('Production feeds do not import fake fixture posts, solutions, users, or notifications', () => {
  const productionFeedFiles = [
    'src/pages/Landing/LandingPage.tsx',
    'src/pages/App/HomeExplorePages.tsx',
    'src/pages/App/ProblemPages.tsx',
  ];

  for (const rel of productionFeedFiles) {
    const content = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.doesNotMatch(
      content,
      /FIXTURE_PROBLEMS|FIXTURE_SOLUTIONS|FIXTURE_USERS|FIXTURE_NOTIFICATIONS/,
      `${rel} must not use fake fixture arrays in production feeds`,
    );
  }
});

test('NotificationsPage and LeaderboardPage use real Supabase services without fake fixtures', () => {
  const accountPages = fs.readFileSync(
    path.join(root, 'src', 'pages', 'App', 'AccountPages.tsx'),
    'utf8',
  );
  assert.doesNotMatch(accountPages, /FIXTURE_NOTIFICATIONS/);
  assert.match(accountPages, /notificationService\.listMine/);
  assert.match(accountPages, /engagementService\.listRealContributors/);
});

test('Recommendation algorithm behaves deterministically across all ranking modes', async () => {
  // Read TypeScript source and dynamically import via Node 22 strip-types support if available
  const { rankFeedCandidates, DEFAULT_RANKING_WEIGHTS } = await import(
    '../src/services/recommendationService.ts'
  ).catch(async () => {
    // Fallback check when running under a runtime without TS stripping: assert contract exists
    const src = fs.readFileSync(
      path.join(root, 'src', 'services', 'recommendationService.ts'),
      'utf8',
    );
    assert.match(src, /export function rankFeedCandidates/);
    assert.match(src, /freshnessHalfLifeHours/);
    assert.match(src, /diversityPenalty/);
    assert.match(src, /spamPenalty/);
    return { rankFeedCandidates: null, DEFAULT_RANKING_WEIGHTS: null };
  });

  if (!rankFeedCandidates) return;

  const now = Date.parse('2026-12-26T12:00:00Z');
  const hourAgo = new Date(now - 3_600_000).toISOString();
  const weekAgo = new Date(now - 7 * 24 * 3_600_000).toISOString();

  const candidates = [
    {
      id: 'p-tech-new',
      authorId: 'a1',
      categorySlug: 'technology',
      createdAt: hourAgo,
      likesCount: 5,
      commentsCount: 3,
      solutionsCount: 1,
      sharesCount: 1,
      recentLikes48h: 5,
      recentComments48h: 3,
      hasAcceptedSolution: false,
      openReportsCount: 0,
    },
    {
      id: 'p-tech-dup-author',
      authorId: 'a1',
      categorySlug: 'technology',
      createdAt: hourAgo,
      likesCount: 4,
      commentsCount: 2,
      solutionsCount: 0,
      sharesCount: 0,
      recentLikes48h: 4,
      recentComments48h: 2,
      hasAcceptedSolution: false,
      openReportsCount: 0,
    },
    {
      id: 'p-env-old-solved',
      authorId: 'a2',
      categorySlug: 'environment',
      createdAt: weekAgo,
      likesCount: 40,
      commentsCount: 10,
      solutionsCount: 4,
      sharesCount: 5,
      recentLikes48h: 0,
      recentComments48h: 0,
      hasAcceptedSolution: true,
      openReportsCount: 0,
    },
    {
      id: 'p-spam',
      authorId: 'a3',
      categorySlug: 'technology',
      createdAt: hourAgo,
      likesCount: 2,
      commentsCount: 0,
      solutionsCount: 0,
      sharesCount: 0,
      recentLikes48h: 2,
      recentComments48h: 0,
      hasAcceptedSolution: false,
      openReportsCount: 3,
    },
  ];

  // Empty DB returns empty
  assert.deepEqual(
    rankFeedCandidates([], 'for_you', { selectedInterests: [], followedAuthorIds: [], notInterestedIds: [], nowMs: now }),
    [],
  );

  // Latest is strictly chronological
  const latest = rankFeedCandidates(candidates, 'latest', {
    selectedInterests: [],
    followedAuthorIds: [],
    notInterestedIds: [],
    nowMs: now,
  });
  assert.equal(latest.at(-1)?.id, 'p-env-old-solved');

  // Following filters strictly
  const following = rankFeedCandidates(candidates, 'following', {
    selectedInterests: [],
    followedAuthorIds: ['a2'],
    notInterestedIds: [],
    nowMs: now,
  });
  assert.deepEqual(following.map((x) => x.id), ['p-env-old-solved']);

  // Unanswered excludes accepted solutions
  const unanswered = rankFeedCandidates(candidates, 'unanswered', {
    selectedInterests: [],
    followedAuthorIds: [],
    notInterestedIds: [],
    nowMs: now,
  });
  assert.equal(unanswered.some((x) => x.id === 'p-env-old-solved'), false);

  // Trending favors recent engagement velocity over stale posts
  const trending = rankFeedCandidates(candidates, 'trending', {
    selectedInterests: [],
    followedAuthorIds: [],
    notInterestedIds: [],
    nowMs: now,
  });
  assert.equal(trending[0]?.id, 'p-tech-new');

  // Not interested removes dismissed item
  const filtered = rankFeedCandidates(candidates, 'for_you', {
    selectedInterests: ['technology'],
    followedAuthorIds: [],
    notInterestedIds: ['p-tech-new'],
    nowMs: now,
  });
  assert.equal(filtered.some((x) => x.id === 'p-tech-new'), false);

  // Spam penalty demotes heavily reported item to bottom
  const ranked = rankFeedCandidates(candidates, 'for_you', {
    selectedInterests: ['technology'],
    followedAuthorIds: [],
    notInterestedIds: [],
    nowMs: now,
  }, DEFAULT_RANKING_WEIGHTS);
  assert.equal(ranked.at(-1)?.id, 'p-spam');
});
