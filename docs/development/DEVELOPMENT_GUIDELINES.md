# CrowdSolve — Development Guidelines

## 1. Non-Negotiable Rules

1. No AI APIs or paid AI services.
2. No fake production data, mock logins, or dead placeholder buttons.
3. No secrets or service-role keys in frontend code or Git commits.
4. Keep the platform free for users; avoid unnecessary paid infrastructure.
5. Inspect existing files before modifying them; preserve working behavior.
6. Never claim a build, lint, or runtime check passed unless it was actually executed.

## 2. TypeScript Standards

- Strict mode is enabled globally (`strict`, `noUnusedLocals`, `noUnusedParameters`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`).
- Avoid `any`. Prefer `unknown` with explicit narrowing.
- Use `import type` for type-only imports.
- Keep shared domain types in `src/types/` and feature-local types in `src/features/<module>/types.ts`.

## 3. Component & Design Token Conventions

- All colors, radii, shadows, and typography flow from `src/styles/tokens.css`.
- Keep the visual palette light and calm: Milky White & Soft Ice Blue surfaces, Light Blue primary accent, Soft Green solved/positive accent, subtle semantic badges.
- Avoid dark-dominant screens, neon colors, purple-dominant themes, and cluttered glassmorphism.
- Export reusable primitives from `src/components/ui/index.ts` and layout components from `src/components/layout/index.ts`.
- Follow the `PascalCase.tsx` naming convention for React components and `camelCase.ts` for utilities, hooks, and services.

## 4. Accessibility Standards

- Every page exposes a single semantic `<main id="main-content">` landmark paired with the skip link.
- Interactive elements use native `<button>`, `<a>`/`<Link>`, `<input>`, `<textarea>`, and `<dialog>` elements.
- Form fields always pair a visible `<label>` with `useId()`, plus `aria-invalid` and `aria-describedby` for errors.
- Active navigation links carry `aria-current="page"` (provided automatically by React Router `<NavLink>`).
- Respect user motion preferences (`<MotionConfig reducedMotion="user">` and CSS `@media (prefers-reduced-motion: reduce)`).

## 5. Git & Workflow Hygiene

- Run before committing:
  - `npm run typecheck`
  - `npm run lint`
  - `npm run build`
- Use clear, scoped commit messages describing *why* a change was made.
- Keep database schema changes strictly in versioned SQL files inside `supabase/migrations/`.
