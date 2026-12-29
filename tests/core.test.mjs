import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(import.meta.dirname, '..');

test('Zero AI dependencies in package.json', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
  const forbidden = ['openai', '@google/generative-ai', '@anthropic-ai/sdk', 'ai', 'langchain'];
  for (const name of forbidden) {
    assert.equal(Object.hasOwn(allDeps, name), false, `Forbidden AI dependency found: ${name}`);
  }
});

test('Environment example contains only safe public placeholders', () => {
  const envExample = fs.readFileSync(path.join(root, '.env.example'), 'utf8');
  assert.match(envExample, /VITE_SUPABASE_URL=\s*$/m);
  assert.match(envExample, /VITE_SUPABASE_PUBLISHABLE_KEY=\s*$/m);
  assert.doesNotMatch(envExample, /sb_secret_|eyJ[a-zA-Z0-9_-]{12,}/i);
});

test('.gitignore excludes secret .env files and dist output', () => {
  const gitignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
  assert.match(gitignore, /^\.env$/m);
  assert.match(gitignore, /^\.env\.local$/m);
  assert.match(gitignore, /^dist\/$/m);
});

test('All ordered Supabase migrations exist and enable RLS on all 63 tables', () => {
  const migrationsDir = path.join(root, 'supabase', 'migrations');
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  assert.ok(files.length >= 9, `Expected at least 9 SQL migrations, found ${files.length}`);

  const combined = files
    .map((f) => fs.readFileSync(path.join(migrationsDir, f), 'utf8'))
    .join('\n');

  const requiredTables = [
    'profiles',
    'categories',
    'tags',
    'problem_tags',
    'problems',
    'solutions',
    'problem_votes',
    'solution_votes',
    'comments',
    'saved_problems',
    'saved_solutions',
    'communities',
    'community_members',
    'notifications',
    'reports',
    'moderation_logs',
    'user_roles',
    'challenge_categories',
    'challenges',
    'challenge_submissions',
    'rewards',
    'user_points',
    'activity_logs',
    'post_likes',
    'comment_likes',
    'user_follows',
    'user_interests',
    'engagement_events',
    'feed_ranking_config',
    'post_media',
    'polls',
    'poll_options',
    'poll_votes',
    'stories',
    'story_views',
    'story_reactions',
    'user_topic_signals',
    'search_history',
    'platform_settings',
    'homepage_banners',
    'support_tickets',
    'user_warnings',
    'reputation_history',
    'admin_login_logs',
    'scheduled_announcements',
    'system_error_logs',
    // Migration 009 tables
    'user_blocks',
    'user_mutes',
    'user_preferences',
    'conversations',
    'conversation_participants',
    'messages',
    'reposts',
    'problem_follows',
    'recently_viewed',
    'saved_collections',
    'saved_collection_items',
    'solution_reactions',
    'solution_replies',
    'solution_media',
    'badges',
    'user_badges',
    'user_streaks',
  ];

  for (const table of requiredTables) {
    assert.match(
      combined,
      new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`),
      `Missing RLS enablement for table public.${table}`,
    );
  }

  assert.match(combined, /FUNCTION public\.accept_solution\(/);
  assert.match(combined, /FUNCTION public\.search_problems\(/);
  assert.match(combined, /FUNCTION public\.resolve_report\(/);
  assert.match(combined, /FUNCTION public\.assign_user_role\(/);
  assert.match(combined, /FUNCTION public\.set_user_suspension\(/);
  assert.match(combined, /FUNCTION public\.get_my_role\(/);
  assert.match(combined, /FUNCTION public\.get_feed_v2\(/);
  assert.match(combined, /FUNCTION public\.vote_poll\(/);
  assert.match(combined, /FUNCTION public\.search_all\(/);
  assert.match(combined, /FUNCTION public\.get_profile_stats\(/);
  assert.match(combined, /FUNCTION public\.get_comments_with_meta\(/);
  assert.match(combined, /FUNCTION public\.get_personalized_categories\(/);
  assert.match(combined, /FUNCTION public\.is_owner_super_admin\(/);
  assert.match(combined, /ekanshtwr@gmail\.com/);
  assert.match(combined, /FUNCTION public\.admin_get_dashboard_stats\(/);
  assert.match(combined, /FUNCTION public\.admin_update_user_controls\(/);
  // Migration 009 RPCs
  assert.match(combined, /FUNCTION public\.is_conversation_participant\(/);
  assert.match(combined, /FUNCTION public\.get_or_create_direct_conversation\(/);
  assert.match(combined, /FUNCTION public\.mark_conversation_read\(/);
  assert.match(combined, /FUNCTION public\.get_unread_message_count\(/);
  assert.match(combined, /FUNCTION public\.find_similar_problems\(/);
  assert.match(combined, /FUNCTION public\.get_related_problems\(/);
  assert.match(combined, /FUNCTION public\.get_leaderboard_period\(/);
  assert.match(combined, /FUNCTION public\.get_user_dashboard_stats\(/);
  assert.match(combined, /FUNCTION public\.export_my_personal_data\(/);
  assert.match(combined, /FUNCTION public\.deactivate_my_account\(/);
  assert.match(combined, /FUNCTION public\.record_daily_activity_streak\(/);
  assert.match(combined, /FUNCTION public\.evaluate_user_badges\(/);
  assert.doesNotMatch(combined, /service_role/i);
});

test('Public signup trigger assigns ONLY standard user role', () => {
  const m5 = fs.readFileSync(
    path.join(root, 'supabase', 'migrations', '202612220005_rbac_challenges_rewards_storage.sql'),
    'utf8',
  );
  assert.match(m5, /INSERT INTO public\.user_roles \(user_id, role\)\s+VALUES \(NEW\.id, 'user'\)/);
  assert.doesNotMatch(m5, /VALUES \(NEW\.id, '(admin|super_admin|moderator)'\)/);
});

test('Public and app layouts expose zero Admin links and router locks /admin strictly to owner super_admin', () => {
  const bottomDock = fs.readFileSync(path.join(root, 'src', 'components', 'layout', 'BottomDock.tsx'), 'utf8');
  const publicLayout = fs.readFileSync(path.join(root, 'src', 'components', 'layout', 'PublicLayout.tsx'), 'utf8');
  const appLayout = fs.readFileSync(path.join(root, 'src', 'components', 'layout', 'AppLayout.tsx'), 'utf8');
  const routes = fs.readFileSync(path.join(root, 'src', 'constants', 'routes.ts'), 'utf8');
  const router = fs.readFileSync(path.join(root, 'src', 'app', 'router.tsx'), 'utf8');

  assert.doesNotMatch(bottomDock, /ROUTES\.ADMIN|to:\s*['"]\/admin|to=\{?['"]\/admin/);
  assert.doesNotMatch(publicLayout, /ROUTES\.ADMIN|to=["']\/admin/);
  assert.doesNotMatch(appLayout, /ROUTES\.ADMIN|to=["']\/admin/);
  assert.match(bottomDock, /to=\{ROUTES\.HOME\}/);
  assert.match(bottomDock, /to=\{ROUTES\.EXPLORE\}/);
  assert.match(bottomDock, /CreateActionSheet/);
  assert.match(bottomDock, /to=\{ROUTES\.MESSAGES\}/);
  assert.match(bottomDock, /const profilePath\s*=[\s\S]*`\/profile\/\$\{profile\.username\}`/);
  assert.match(bottomDock, /to=\{profilePath\}/);

  assert.match(routes, /MESSAGES_THREAD:\s*'\/messages\/:conversationId'/);
  assert.match(routes, /KNOWLEDGE:\s*'\/knowledge'/);
  assert.match(routes, /DRAFTS:\s*'\/drafts'/);
  assert.match(router, /path:\s*ROUTES\.MESSAGES_THREAD/);
  assert.match(router, /path:\s*ROUTES\.KNOWLEDGE/);
  assert.match(router, /path:\s*ROUTES\.DRAFTS/);

  assert.match(router, /<AdminRoute ownerOnly allowedRoles=\{\['super_admin'\]\}>/);
  assert.match(router, /ROUTES\.UNAUTHORIZED/);
});

test('All legacy demo fixture and mock repository files are removed', () => {
  assert.equal(fs.existsSync(path.join(root, 'src', 'data', 'fixtures.ts')), false);
  assert.equal(fs.existsSync(path.join(root, 'src', 'repositories', 'crowdSolveRepository.ts')), false);
  assert.equal(fs.existsSync(path.join(root, 'src', 'components', 'common', 'FixtureNotice.tsx')), false);
});

test('Seed script includes all 11 initial categories', () => {
  const seed = fs.readFileSync(path.join(root, 'supabase', 'seed', '001_categories.sql'), 'utf8');
  const slugs = [
    'technology',
    'programming',
    'education',
    'science',
    'business',
    'startups',
    'design',
    'productivity',
    'career',
    'community',
    'general',
  ];
  for (const slug of slugs) {
    assert.ok(seed.includes(`'${slug}'`), `Missing seeded category slug: ${slug}`);
  }
});

test('vercel.json configures SPA rewrite and security headers', () => {
  const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  assert.ok(Array.isArray(vercel.rewrites) && vercel.rewrites.length > 0);
  const headerKeys = new Set(
    (vercel.headers ?? []).flatMap((h) => (h.headers ?? []).map((x) => x.key)),
  );
  assert.ok(headerKeys.has('Content-Security-Policy'));
  assert.ok(headerKeys.has('X-Frame-Options'));
  assert.ok(headerKeys.has('X-Content-Type-Options'));
});

test('Source files reject sb_secret_ keys and contain zero unsafe HTML sinks', () => {
  const envCode = fs.readFileSync(path.join(root, 'src', 'lib', 'supabase', 'env.ts'), 'utf8');
  assert.match(envCode, /sb_secret_/);

  const walk = (dir) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    return entries.flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? walk(full) : [full];
    });
  };
  const srcFiles = walk(path.join(root, 'src')).filter((f) => /\.(ts|tsx)$/.test(f));
  for (const file of srcFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(content, /dangerouslySetInnerHTML|service_role|SUPABASE_SERVICE/);
  }
});

test('Migration 010 enables RLS on new tables, defines materialized views, and grants has_role to anon', () => {
  const m10Path = path.join(root, 'supabase', 'migrations', '202612270010_security_reliability_platform.sql');
  assert.equal(fs.existsSync(m10Path), true, 'Missing Migration 010 SQL file');
  const m10 = fs.readFileSync(m10Path, 'utf8');

  const m10Tables = [
    'user_sessions',
    'audit_log_chain',
    'customer_rate_limits',
    'job_queue',
    'platform_events',
    'archived_notifications',
    'archived_engagement_events',
  ];

  for (const table of m10Tables) {
    assert.match(
      m10,
      new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`),
      `Missing RLS enablement for Migration 010 table public.${table}`,
    );
  }

  assert.match(m10, /mv_category_stats/);
  assert.match(m10, /mv_daily_activity_stats/);
  assert.match(m10, /GRANT EXECUTE ON FUNCTION public\.has_role\(text\[\]\) TO anon, authenticated;/);
  assert.doesNotMatch(m10, /service_role/i);
});

test('Security utilities, uniform auth errors, CommandPalette, and AdminGateway meet contracts', () => {
  const urlGuard = fs.readFileSync(path.join(root, 'src', 'lib', 'security', 'urlGuard.ts'), 'utf8');
  assert.match(urlGuard, /export function validateExternalUrl/);
  assert.match(urlGuard, /export function isSafeExternalUrl/);

  const authService = fs.readFileSync(path.join(root, 'src', 'services', 'authService.ts'), 'utf8');
  assert.match(authService, /export const GENERIC_LOGIN_ERROR/);
  assert.match(authService, /export const GENERIC_RESET_MESSAGE/);

  const commandPalette = fs.readFileSync(path.join(root, 'src', 'components', 'common', 'CommandPalette.tsx'), 'utf8');
  assert.doesNotMatch(commandPalette, /ROUTES\.ADMIN|\/admin/);

  const onboardingTour = fs.readFileSync(path.join(root, 'src', 'components', 'common', 'OnboardingTour.tsx'), 'utf8');
  assert.doesNotMatch(onboardingTour, /ROUTES\.ADMIN|\/admin/);

  const router = fs.readFileSync(path.join(root, 'src', 'app', 'router.tsx'), 'utf8');
  assert.match(router, /<AdminGateway>/);
  assert.equal(fs.existsSync(path.join(root, 'src', 'components', 'auth', 'AdminGateway.tsx')), true);
});

test('Migration 011 defines 5 storage buckets, 9 RLS tables, key RPCs, and zero service_role', () => {
  const m11Path = path.join(
    root,
    'supabase',
    'migrations',
    '202612270011_social_video_reels_media_pipeline.sql',
  );
  assert.equal(fs.existsSync(m11Path), true, 'Missing Migration 011 SQL file');
  const m11 = fs.readFileSync(m11Path, 'utf8');

  const buckets = [
    'post-images',
    'post-videos',
    'video-thumbnails',
    'image-thumbnails',
    'profile-media',
  ];
  for (const bucket of buckets) {
    assert.ok(m11.includes(`'${bucket}'`), `Missing Migration 011 storage bucket: ${bucket}`);
  }

  const m11Tables = [
    'media_assets',
    'videos',
    'video_likes',
    'video_comments',
    'video_comment_likes',
    'video_views',
    'saved_videos',
    'video_shares',
    'media_processing_jobs',
  ];
  for (const table of m11Tables) {
    assert.match(
      m11,
      new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`),
      `Missing RLS enablement for Migration 011 table public.${table}`,
    );
  }

  assert.match(m11, /FUNCTION public\.get_reels_feed\(/);
  assert.match(m11, /FUNCTION public\.record_video_view\(/);
  assert.match(m11, /FUNCTION public\.delete_video_with_media\(/);
  assert.match(m11, /FUNCTION public\.admin_update_upload_limits\(/);
  assert.doesNotMatch(m11, /service_role/i);
});

test('Video ecosystem is completely removed and Migration 012 enforces image-only platform', () => {
  assert.equal(fs.existsSync(path.join(root, 'src', 'pages', 'App', 'ReelsPage.tsx')), false);
  assert.equal(fs.existsSync(path.join(root, 'src', 'pages', 'App', 'VideoUploadPage.tsx')), false);
  assert.equal(fs.existsSync(path.join(root, 'src', 'pages', 'App', 'VideoDetailPage.tsx')), false);
  assert.equal(fs.existsSync(path.join(root, 'src', 'services', 'videoService.ts')), false);
  assert.equal(fs.existsSync(path.join(root, 'docs', 'architecture', 'video_transcoding_pipeline.md')), false);

  const m12Path = path.join(
    root,
    'supabase',
    'migrations',
    '202612280012_remove_video_system_image_only.sql',
  );
  assert.equal(fs.existsSync(m12Path), true, 'Missing Migration 012 image-only cleanup SQL');
  const m12 = fs.readFileSync(m12Path, 'utf8');
  assert.match(m12, /DROP TABLE IF EXISTS public\.videos CASCADE;/);
  assert.match(m12, /DROP FUNCTION IF EXISTS public\.get_reels_feed/);
  assert.doesNotMatch(m12, /service_role/i);

  const sigCheck = fs.readFileSync(
    path.join(root, 'src', 'lib', 'media', 'signatureCheck.ts'),
    'utf8',
  );
  assert.match(sigCheck, /export (?:async )?function validateFileSignature/);

  const filesToCheck = [
    'src/components/social/CreateActionSheet.tsx',
    'src/components/social/ShareToMessageDialog.tsx',
    'src/pages/App/ProfilePage.tsx',
    'src/pages/App/HomeExplorePages.tsx',
    'src/pages/App/MessagesPage.tsx',
    'src/components/domain/LiveFeedCard.tsx',
  ];

  for (const rel of filesToCheck) {
    const full = path.join(root, rel);
    assert.equal(fs.existsSync(full), true, `Missing expected file: ${rel}`);
    const content = fs.readFileSync(full, 'utf8');
    assert.doesNotMatch(content, /ROUTES\.ADMIN|\/admin/, `Unexpected /admin reference in ${rel}`);
  }

  // Ensure ZERO video tags, video MIME types, or video autoplay toggles remain in src/
  const walkSrc = (dir) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    return entries.flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? walkSrc(full) : [full];
    });
  };
  for (const file of walkSrc(path.join(root, 'src')).filter((f) => /\.(ts|tsx|css)$/.test(f))) {
    const content = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(
      content,
      /<video\b|video\/mp4|video\/webm|video\/quicktime|autoplay_videos/i,
      `Leftover video reference found in ${path.relative(root, file)}`,
    );
  }
});

test('Migration 013 enforces governance triggers, image-only DB guards, owner self-lockout protection, and privacy-safe admin RPCs', () => {
  const m13Path = path.join(
    root,
    'supabase',
    'migrations',
    '202612280013_audit_fixes_security_admin.sql',
  );
  assert.equal(fs.existsSync(m13Path), true, 'Missing Migration 013 SQL file');
  const m13 = fs.readFileSync(m13Path, 'utf8');
  assert.match(m13, /enforce_problem_insert_governance/);
  assert.match(m13, /enforce_solution_insert_governance/);
  assert.match(m13, /enforce_comment_insert_governance/);
  assert.match(m13, /enforce_image_only_media_row/);
  assert.match(m13, /enforce_image_only_story_row/);
  assert.match(m13, /enforce_image_only_message_row/);
  assert.match(m13, /admin_get_user_details/);
  assert.match(m13, /admin_get_messaging_safety_stats/);
  assert.match(m13, /Cannot suspend, ban, or delete your own Super Admin account/);
  assert.doesNotMatch(m13, /service_role/i);
});

test('Migration 014 and Edge Function implement advanced reporting, immutable IDs, rate limits, internal notes, and email logs', () => {
  const m14Path = path.join(
    root,
    'supabase',
    'migrations',
    '202612290014_advanced_reporting_moderation.sql',
  );
  assert.equal(fs.existsSync(m14Path), true, 'Missing Migration 014 SQL file');
  const m14 = fs.readFileSync(m14Path, 'utf8');

  for (const tbl of ['report_internal_notes', 'report_history', 'report_email_logs']) {
    assert.match(
      m14,
      new RegExp(`ALTER TABLE public\\.${tbl} ENABLE ROW LEVEL SECURITY;`),
      `Missing RLS for public.${tbl}`,
    );
  }
  assert.match(m14, /generate_unique_report_code/);
  assert.match(m14, /enforce_report_insert_rules/);
  assert.match(m14, /protect_report_immutability/);
  assert.match(m14, /submit_user_report/);
  assert.match(m14, /get_my_reports/);
  assert.match(m14, /admin_list_reports_v2/);
  assert.match(m14, /admin_get_report_detail/);
  assert.match(m14, /admin_add_report_note/);
  assert.match(m14, /admin_assign_report/);
  assert.match(m14, /admin_take_report_action/);
  assert.match(m14, /admin_list_report_email_logs/);
  assert.doesNotMatch(m14, /service_role/i);

  const fnPath = path.join(root, 'supabase', 'functions', 'report-notifications', 'index.ts');
  assert.equal(fs.existsSync(fnPath), true, 'Missing report-notifications Edge Function');
  const fnCode = fs.readFileSync(fnPath, 'utf8');
  assert.match(fnCode, /reporter_confirmation/);
  assert.match(fnCode, /reporter_status_update/);
  assert.match(fnCode, /reported_user_decision/);
  assert.match(fnCode, /sendViaResendWithRetry/);

  assert.equal(fs.existsSync(path.join(root, 'src', 'components', 'domain', 'ReportModal.tsx')), true);
  assert.equal(fs.existsSync(path.join(root, 'src', 'pages', 'App', 'MyReportsPage.tsx')), true);
  assert.equal(fs.existsSync(path.join(root, 'src', 'pages', 'Admin', 'AdminReportsPage.tsx')), true);
});

test('Migration 016, PWA manifest/SW/icons, auto bug monitor, and feature requests meet contracts', () => {
  const m16Path = path.join(
    root,
    'supabase',
    'migrations',
    '202612290016_bug_monitoring_and_feature_requests.sql',
  );
  assert.equal(fs.existsSync(m16Path), true, 'Missing Migration 016 SQL file');
  const m16 = fs.readFileSync(m16Path, 'utf8');
  assert.match(m16, /log_client_error/);
  assert.match(m16, /admin_list_error_logs/);
  assert.match(m16, /admin_resolve_error_log/);
  assert.match(m16, /ALTER TABLE public\.feature_requests ENABLE ROW LEVEL SECURITY;/);
  assert.match(m16, /ALTER TABLE public\.feature_request_votes ENABLE ROW LEVEL SECURITY;/);
  assert.match(m16, /toggle_feature_request_vote/);
  assert.match(m16, /admin_update_feature_request/);
  assert.doesNotMatch(m16, /service_role/i);

  assert.equal(fs.existsSync(path.join(root, 'public', 'manifest.webmanifest')), true);
  assert.equal(fs.existsSync(path.join(root, 'public', 'sw.js')), true);
  assert.equal(fs.existsSync(path.join(root, 'public', 'icons', 'icon-192.png')), true);
  assert.equal(fs.existsSync(path.join(root, 'public', 'icons', 'icon-512.png')), true);
  assert.equal(fs.existsSync(path.join(root, 'public', 'icons', 'apple-touch-icon.png')), true);

  assert.equal(fs.existsSync(path.join(root, 'src', 'services', 'errorMonitorService.ts')), true);
  assert.equal(fs.existsSync(path.join(root, 'src', 'services', 'featureRequestService.ts')), true);
  assert.equal(fs.existsSync(path.join(root, 'src', 'pages', 'App', 'FeatureRequestsPage.tsx')), true);
  assert.equal(fs.existsSync(path.join(root, 'src', 'components', 'common', 'PwaInstallBanner.tsx')), true);
});


