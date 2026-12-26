-- CrowdSolve Stage 04 — Seed 001: Initial Categories (Idempotent)

INSERT INTO public.categories (name, slug, description, icon, sort_order, is_active)
VALUES
  ('Technology', 'technology', 'Software, hardware, internet infrastructure, and practical tech challenges.', 'cpu', 1, true),
  ('Programming', 'programming', 'Coding, debugging, architecture, tooling, and open-source workflows.', 'code', 2, true),
  ('Education', 'education', 'Learning methods, school accessibility, teaching resources, and student projects.', 'graduation-cap', 3, true),
  ('Science', 'science', 'Physics, biology, chemistry, research workflows, and science communication.', 'flask-conical', 4, true),
  ('Business', 'business', 'Operations, small business workflows, sustainability, and finance clarity.', 'briefcase', 5, true),
  ('Startups', 'startups', 'Early-stage execution, validation, team building, and product discovery.', 'rocket', 6, true),
  ('Design', 'design', 'UI/UX, accessibility, urban wayfinding, print clarity, and product craft.', 'palette', 7, true),
  ('Productivity', 'productivity', 'Time management, documentation habits, team coordination, and focus.', 'check-square', 8, true),
  ('Career', 'career', 'Skill development, interviewing, mentorship, and career transitions.', 'compass', 9, true),
  ('Community', 'community', 'Local civic improvements, volunteering, public spaces, and shared initiatives.', 'users', 10, true),
  ('Automation', 'automation', 'Workflows, scripts, no-code pipelines, and repetitive process optimization.', 'zap', 11, true),
  ('General', 'general', 'Everyday questions and practical problems that span multiple disciplines.', 'message-circle', 12, true)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  icon = EXCLUDED.icon,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active;
