-- ============================================================================
-- Migration 015: Fix Missing Grants on public.notifications (and re-verify DM grants)
-- ============================================================================
-- Root cause: public.notifications had RLS policies for `authenticated`,
-- but no table-level GRANT SELECT, UPDATE, DELETE TO authenticated, causing
-- HTTP 401/403 (42501 permission denied) when loading /notifications.
-- ============================================================================

GRANT SELECT, UPDATE, DELETE ON TABLE public.notifications TO authenticated;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notifications_select_own ON public.notifications;
CREATE POLICY notifications_select_own
  ON public.notifications FOR SELECT TO authenticated
  USING (recipient_id = auth.uid());

DROP POLICY IF EXISTS notifications_update_own ON public.notifications;
CREATE POLICY notifications_update_own
  ON public.notifications FOR UPDATE TO authenticated
  USING (recipient_id = auth.uid())
  WITH CHECK (recipient_id = auth.uid());

DROP POLICY IF EXISTS notifications_delete_own ON public.notifications;
CREATE POLICY notifications_delete_own
  ON public.notifications FOR DELETE TO authenticated
  USING (recipient_id = auth.uid());

-- Re-verify DM table grants (idempotent)
GRANT SELECT ON TABLE public.conversations TO authenticated;
GRANT SELECT, DELETE ON TABLE public.conversation_participants TO authenticated;
GRANT UPDATE (request_status, last_read_at, is_muted, is_archived) ON TABLE public.conversation_participants TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.messages TO authenticated;

-- Also ensure reports table grants are present for authenticated users (RLS enforced)
GRANT SELECT, INSERT ON TABLE public.reports TO authenticated;
