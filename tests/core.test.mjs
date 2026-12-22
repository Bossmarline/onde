import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(import.meta.dirname, '..');

test('Zero AI dependencies in package.json', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const allDeps = {
    ...pkg.dependencies,
    ...pkg.devDependencies,
  };
  const forbidden = ['openai', '@google/generative-ai', '@anthropic-ai/sdk', 'ai', 'langchain'];
  for (const name of forbidden) {
    assert.equal(Object.hasOwn(allDeps, name), false, `Forbidden AI dependency found: ${name}`);
  }
});

test('Environment example contains only safe public placeholders', () => {
  const envExample = fs.readFileSync(path.join(root, '.env.example'), 'utf8');
  assert.match(envExample, /VITE_SUPABASE_URL=\s*$/m);
  assert.match(envExample, /VITE_SUPABASE_ANON_KEY=\s*$/m);
  assert.doesNotMatch(envExample, /service_role|eyJ[a-zA-Z0-9_-]+/i);
});

test('.gitignore excludes secret .env files and dist output', () => {
  const gitignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
  assert.match(gitignore, /^\.env$/m);
  assert.match(gitignore, /^\.env\.local$/m);
  assert.match(gitignore, /^dist\/$/m);
});

test('All ordered Supabase migrations exist and enable RLS', () => {
  const migrationsDir = path.join(root, 'supabase', 'migrations');
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  assert.ok(files.length >= 4, `Expected at least 4 SQL migrations, found ${files.length}`);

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
  assert.doesNotMatch(combined, /service_role/i);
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

test('Source files contain zero unsafe HTML sinks or hardcoded secrets', () => {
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
