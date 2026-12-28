import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Flag,
  Heart,
  MessageSquare,
  Pencil,
  Reply,
  Send,
  Trash2,
} from 'lucide-react';
import { commentService, engagementService, privacyService, reportService } from '@/services';
import { getSupabaseClient } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Avatar, Badge, Button, Dialog, Skeleton, Textarea, useToast } from '@/components/ui';
import { VerifiedBadge } from '@/components/social';
import { cn, formatRelativeTime } from '@/lib/utilities';

export interface RealCommentsSectionProps {
  problemId: string;
  problemAuthorId?: string;
  commentsLocked?: boolean;
}

interface HydratedComment {
  id: string;
  problem_id: string | null;
  solution_id: string | null;
  parent_id: string | null;
  author_id: string;
  author_username: string;
  author_display_name: string;
  author_avatar_url: string | null;
  author_is_verified: boolean;
  content: string;
  created_at: string;
  updated_at: string;
  likes_count: number;
  liked_by_me: boolean;
  reply_count: number;
  is_hidden: boolean;
}

const PAGE_SIZE = 25;

const COMMENT_REPORT_REASONS = [
  'Spam or unwanted promotion',
  'Harassment or personal attack',
  'Misleading or harmful advice',
  'Off-topic or disruptive',
] as const;

function renderCommentText(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(^|[\s(])([@#])([a-zA-Z0-9_][a-zA-Z0-9_-]{1,39})/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = pattern.exec(text);

  while (match !== null) {
    const prefix = match[1] ?? '';
    const sigil = match[2] ?? '';
    const token = match[3] ?? '';
    const tokenStart = match.index + prefix.length;

    if (tokenStart > lastIndex) {
      nodes.push(text.slice(lastIndex, tokenStart));
    }
    if (sigil === '@') {
      nodes.push(
        <Link
          key={`cm-${tokenStart}`}
          to={`/profile/${encodeURIComponent(token.toLowerCase())}`}
          className="font-medium text-[var(--color-accent-blue)] hover:underline"
        >
          @{token}
        </Link>,
      );
    } else {
      nodes.push(
        <Link
          key={`ch-${tokenStart}`}
          to={`/search?q=${encodeURIComponent(`#${token}`)}`}
          className="font-medium text-[var(--color-accent-blue)] hover:underline"
        >
          #{token}
        </Link>,
      );
    }
    lastIndex = match.index + match[0].length;
    match = pattern.exec(text);
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

export function RealCommentsSection({ problemId, problemAuthorId, commentsLocked = false }: RealCommentsSectionProps) {
  const { user, isModeratorOrAdmin } = useAuth();
  const { push } = useToast();
  const [comments, setComments] = useState<HydratedComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [expandedThreads, setExpandedThreads] = useState<Record<string, boolean>>({});
  const [reportingCommentId, setReportingCommentId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState<string>(COMMENT_REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);

  const realtimeTimerRef = useRef<number | null>(null);
  const canModerate = Boolean(isModeratorOrAdmin || (user?.id && problemAuthorId && user.id === problemAuthorId));

  const fetchHiddenFlags = useCallback(async (ids: string[]): Promise<Record<string, boolean>> => {
    const client = getSupabaseClient();
    if (!client || ids.length === 0) return {};
    const { data, error } = await client
      .from('comments')
      .select('id, is_hidden')
      .in('id', ids);
    if (error || !data) return {};
    const map: Record<string, boolean> = {};
    for (const row of data) {
      map[row.id] = Boolean(row.is_hidden);
    }
    return map;
  }, []);

  const fetchPage = useCallback(
    async (offset: number, append: boolean) => {
      const client = getSupabaseClient();
      if (!client) {
        setLoading(false);
        return;
      }

      // 1. Prefer hydrated RPC from Migration 007
      const { data: rpcData, error: rpcErr } = await (client as unknown as {
        rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: HydratedComment[] | null; error: unknown }>;
      }).rpc('get_comments_with_meta', {
        p_problem_id: problemId,
        p_limit: PAGE_SIZE,
        p_offset: offset,
      });

      if (!rpcErr && Array.isArray(rpcData)) {
        const ids = rpcData.map((c) => c.id);
        const hiddenMap = await fetchHiddenFlags(ids);
        const normalized: HydratedComment[] = rpcData.map((c) => ({
          ...c,
          author_is_verified: Boolean(c.author_is_verified),
          likes_count: Number(c.likes_count ?? 0),
          liked_by_me: Boolean(c.liked_by_me),
          reply_count: Number(c.reply_count ?? 0),
          is_hidden: Boolean(hiddenMap[c.id] ?? c.is_hidden),
        }));
        setHasMore(normalized.length >= PAGE_SIZE);
        setComments((prev) => {
          if (!append) return normalized;
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...normalized.filter((n) => !seen.has(n.id))];
        });
        setLoading(false);
        setLoadingMore(false);
        return;
      }

      // 2. Fallback to commentService.listByProblem (M001–M006)
      const res = await commentService.listByProblem(problemId, PAGE_SIZE, offset);
      if (res.ok) {
        const mapped: HydratedComment[] = res.data.map((c) => ({
          id: c.id,
          problem_id: c.problem_id,
          solution_id: c.solution_id,
          parent_id: c.parent_id,
          author_id: c.author_id,
          author_username: `member_${c.author_id.slice(0, 6)}`,
          author_display_name: `Member ${c.author_id.slice(0, 6)}`,
          author_avatar_url: null,
          author_is_verified: false,
          content: c.content,
          created_at: c.created_at,
          updated_at: c.updated_at,
          likes_count: 0,
          liked_by_me: false,
          reply_count: 0,
          is_hidden: Boolean(c.is_hidden),
        }));
        setHasMore(mapped.length >= PAGE_SIZE);
        setComments((prev) => (append ? [...prev, ...mapped] : mapped));
      }
      setLoading(false);
      setLoadingMore(false);
    },
    [problemId, fetchHiddenFlags],
  );

  useEffect(() => {
    const id = window.setTimeout(() => {
      void fetchPage(0, false);
    }, 0);
    return () => window.clearTimeout(id);
  }, [fetchPage]);

  // Supabase Realtime live comment updates for this thread
  useEffect(() => {
    const client = getSupabaseClient();
    if (!client || !problemId) return;

    const channel = client
      .channel(`problem-comments-${problemId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'comments',
          filter: `problem_id=eq.${problemId}`,
        },
        () => {
          if (realtimeTimerRef.current !== null) {
            window.clearTimeout(realtimeTimerRef.current);
          }
          realtimeTimerRef.current = window.setTimeout(() => {
            void fetchPage(0, false);
          }, 260);
        },
      )
      .subscribe();

    return () => {
      if (realtimeTimerRef.current !== null) {
        window.clearTimeout(realtimeTimerRef.current);
      }
      void client.removeChannel(channel);
    };
  }, [problemId, fetchPage]);

  const handleLoadMore = () => {
    setLoadingMore(true);
    void fetchPage(comments.length, true);
  };

  const handleCreateComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to post a comment.' });
      return;
    }
    const clean = draft.trim();
    if (!clean) return;
    setSubmitting(true);
    const res = await commentService.createComment({ problemId, content: clean });
    setSubmitting(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Could not post comment', description: res.error.message });
      return;
    }
    setDraft('');
    await fetchPage(0, false);
    push({ variant: 'success', title: 'Comment added' });
  };

  const handleReply = async (parentId: string) => {
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to reply.' });
      return;
    }
    const clean = replyDraft.trim();
    if (!clean) return;
    setSubmitting(true);
    const res = await commentService.createComment({ problemId, parentId, content: clean });
    setSubmitting(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Reply failed', description: res.error.message });
      return;
    }
    setReplyDraft('');
    setReplyingTo(null);
    setExpandedThreads((prev) => ({ ...prev, [parentId]: true }));
    await fetchPage(0, false);
    push({ variant: 'success', title: 'Reply posted' });
  };

  const handleSaveEdit = async (commentId: string) => {
    const clean = editDraft.trim();
    if (!clean) return;
    const res = await commentService.updateComment(commentId, clean);
    if (!res.ok) {
      push({ variant: 'error', title: 'Update failed', description: res.error.message });
      return;
    }
    setComments((prev) =>
      prev.map((c) => (c.id === commentId ? { ...c, content: clean, updated_at: new Date().toISOString() } : c)),
    );
    setEditingId(null);
    setEditDraft('');
    push({ variant: 'success', title: 'Comment updated' });
  };

  const handleDelete = async (commentId: string) => {
    const res = await commentService.softDeleteComment(commentId);
    if (!res.ok) {
      push({ variant: 'error', title: 'Delete failed', description: res.error.message });
      return;
    }
    setComments((prev) => prev.filter((c) => c.id !== commentId && c.parent_id !== commentId));
    push({ variant: 'success', title: 'Comment removed' });
  };

  const handleToggleHide = async (comment: HydratedComment) => {
    const res = await privacyService.toggleHideComment(comment.id);
    if (!res.ok) {
      push({ variant: 'error', title: 'Unable to update visibility', description: res.error.message });
      return;
    }
    setComments((prev) => prev.map((c) => (c.id === comment.id ? { ...c, is_hidden: res.data } : c)));
    push({ variant: 'success', title: res.data ? 'Comment hidden' : 'Comment unhidden' });
  };

  const handleToggleLike = async (comment: HydratedComment) => {
    if (!user) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to like comments.' });
      return;
    }
    const prevLiked = comment.liked_by_me;
    const prevCount = comment.likes_count;
    setComments((prev) =>
      prev.map((c) =>
        c.id === comment.id
          ? { ...c, liked_by_me: !prevLiked, likes_count: Math.max(0, prevCount + (prevLiked ? -1 : 1)) }
          : c,
      ),
    );
    const res = await engagementService.toggleCommentLike(comment.id);
    if (!res.ok) {
      setComments((prev) =>
        prev.map((c) => (c.id === comment.id ? { ...c, liked_by_me: prevLiked, likes_count: prevCount } : c)),
      );
      push({ variant: 'error', title: 'Like failed', description: res.error.message });
      return;
    }
    setComments((prev) =>
      prev.map((c) => (c.id === comment.id ? { ...c, liked_by_me: res.data.liked, likes_count: res.data.count } : c)),
    );
  };

  const handleSubmitReport = async () => {
    if (!user || !reportingCommentId) {
      push({ variant: 'error', title: 'Sign in required', description: 'Log in to report comments.' });
      return;
    }
    setReportBusy(true);
    const res = await reportService.submitReport({
      targetType: 'comment',
      targetId: reportingCommentId,
      reason: reportReason,
      details: reportDetails.trim() || undefined,
    });
    setReportBusy(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Report failed', description: res.error.message });
      return;
    }
    setReportingCommentId(null);
    setReportDetails('');
    push({ variant: 'success', title: 'Comment reported', description: 'Moderators will review it.' });
  };

  const topLevel = comments.filter((c) => !c.parent_id);
  const repliesByParent = new Map<string, HydratedComment[]>();
  for (const c of comments) {
    if (c.parent_id) {
      const list = repliesByParent.get(c.parent_id) ?? [];
      list.push(c);
      repliesByParent.set(c.parent_id, list);
    }
  }

  const renderComment = (comment: HydratedComment, isReply = false) => {
    const isOwner = user?.id === comment.author_id;
    const replies = repliesByParent.get(comment.id) ?? [];
    const replyTotal = Math.max(replies.length, comment.reply_count);
    const isExpanded = expandedThreads[comment.id] ?? true;
    const hideBodyForReader = comment.is_hidden && !canModerate && !isOwner;

    return (
      <div
        key={comment.id}
        className={cn(
          'min-w-0 rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-3.5',
          isReply && 'ml-5 mt-2 bg-[var(--color-surface-muted)] sm:ml-10',
          comment.is_hidden && !hideBodyForReader && 'opacity-75 border-dashed border-[var(--color-accent-amber-border)]',
        )}
      >
        <div className="flex items-start gap-2.5">
          <Link to={`/profile/${comment.author_username}`} className="shrink-0">
            <Avatar
              name={comment.author_display_name}
              src={comment.author_avatar_url ?? undefined}
              size="sm"
            />
          </Link>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <Link
                to={`/profile/${comment.author_username}`}
                className="inline-flex items-center gap-1 font-semibold text-[var(--color-text-primary)] hover:text-[var(--color-accent-blue)]"
              >
                {comment.author_username}
                {comment.author_is_verified && <VerifiedBadge className="h-3.5 w-3.5" />}
              </Link>
              <span className="text-[var(--color-text-muted)]" aria-hidden="true">•</span>
              <span className="text-[var(--color-text-muted)]">{formatRelativeTime(comment.created_at)}</span>
              {comment.is_hidden && (
                <Badge tone="amber">
                  <EyeOff className="h-3 w-3" aria-hidden="true" /> Hidden
                </Badge>
              )}
            </div>

            {hideBodyForReader ? (
              <p className="mt-1.5 text-xs italic text-[var(--color-text-muted)]">
                This comment was hidden by the post author or a moderator.
              </p>
            ) : editingId === comment.id ? (
              <div className="mt-2 flex flex-col gap-2">
                <Textarea
                  value={editDraft}
                  onChange={(e) => setEditDraft(e.target.value)}
                  rows={2}
                />
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => void handleSaveEdit(comment.id)}>
                    Save
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setEditingId(null)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <p className="mt-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[14px] leading-relaxed text-[var(--color-text-primary)]">
                {renderCommentText(comment.content)}
              </p>
            )}

            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[var(--color-text-muted)]">
              {!hideBodyForReader && (
                <button
                  type="button"
                  onClick={() => void handleToggleLike(comment)}
                  className={cn(
                    'inline-flex min-h-[36px] cursor-pointer items-center gap-1 transition-colors sm:min-h-[28px]',
                    comment.liked_by_me ? 'text-[var(--color-accent-rose)]' : 'hover:text-[var(--color-accent-rose)]',
                  )}
                >
                  <Heart className={cn('h-3.5 w-3.5', comment.liked_by_me && 'fill-current')} aria-hidden="true" />
                  <span className="tabular-nums">{comment.likes_count}</span>
                </button>
              )}

              {!isReply && !hideBodyForReader && (
                <button
                  type="button"
                  onClick={() => setReplyingTo((prev) => (prev === comment.id ? null : comment.id))}
                  className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 hover:text-[var(--color-accent-blue)] sm:min-h-[28px]"
                >
                  <Reply className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reply</span>
                </button>
              )}

              {!isReply && replyTotal > 0 && (
                <button
                  type="button"
                  onClick={() => setExpandedThreads((prev) => ({ ...prev, [comment.id]: !isExpanded }))}
                  className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 text-[var(--color-accent-blue)] sm:min-h-[28px]"
                >
                  {isExpanded ? <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
                  <span>
                    {replyTotal} {replyTotal === 1 ? 'reply' : 'replies'}
                  </span>
                </button>
              )}

              {canModerate && (
                <button
                  type="button"
                  onClick={() => void handleToggleHide(comment)}
                  className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 hover:text-[var(--color-accent-amber)] sm:min-h-[28px]"
                >
                  {comment.is_hidden ? (
                    <>
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" /> Unhide
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> Hide
                    </>
                  )}
                </button>
              )}

              {isOwner && editingId !== comment.id && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(comment.id);
                      setEditDraft(comment.content);
                    }}
                    className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 hover:text-[var(--color-accent-blue)] sm:min-h-[28px]"
                  >
                    <Pencil className="h-3 w-3" aria-hidden="true" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(comment.id)}
                    className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 hover:text-[var(--color-accent-rose)] sm:min-h-[28px]"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" /> Delete
                  </button>
                </>
              )}

              {!isOwner && user && !hideBodyForReader && (
                <button
                  type="button"
                  onClick={() => setReportingCommentId(comment.id)}
                  className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 hover:text-[var(--color-accent-rose)] sm:min-h-[28px]"
                >
                  <Flag className="h-3 w-3" aria-hidden="true" /> Report
                </button>
              )}
            </div>

            {replyingTo === comment.id && (
              <div className="mt-2.5 flex flex-wrap gap-2 sm:flex-nowrap">
                <input
                  type="text"
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  placeholder={`Reply to @${comment.author_username}...`}
                  className="h-10 min-w-0 flex-1 rounded-full border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-blue)] focus:outline-none sm:h-9"
                />
                <Button size="sm" loading={submitting} onClick={() => void handleReply(comment.id)}>
                  Send
                </Button>
              </div>
            )}
          </div>
        </div>

        {!isReply && isExpanded && replies.map((r) => renderComment(r, true))}
      </div>
    );
  };

  return (
    <section id="comments" aria-label="Comments" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4.5 w-4.5 text-[var(--color-accent-blue)]" aria-hidden="true" />
          <h2 className="text-[17px] font-bold text-[var(--color-text-primary)]">
            Discussion ({comments.length})
          </h2>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--color-text-muted)]">
          <span className="h-2 w-2 rounded-full bg-[var(--color-online-dot)]" aria-hidden="true" />
          Live thread
        </span>
      </div>

      {commentsLocked ? (
        <div className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] px-4 py-3 text-sm text-[var(--color-text-secondary)]">
          Comments are currently locked by moderators for this post.
        </div>
      ) : (
        <form onSubmit={(e) => void handleCreateComment(e)} className="flex flex-col gap-2">
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              user
                ? 'Share a comment, suggestion, or mention someone with @username...'
                : 'Sign in to join the discussion...'
            }
            rows={2}
            disabled={!user}
          />
          <div className="flex justify-end">
            <Button type="submit" size="sm" loading={submitting} disabled={!user || !draft.trim()}>
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Post Comment</span>
            </Button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex flex-col gap-2.5">
          <Skeleton className="h-20 w-full rounded-2xl" />
          <Skeleton className="h-20 w-full rounded-2xl" />
        </div>
      ) : topLevel.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[var(--color-border-default)] bg-[var(--color-surface-muted)] py-8 text-center text-sm text-[var(--color-text-muted)]">
          No comments yet. Start the discussion!
        </p>
      ) : (
        <div className="flex flex-col gap-2.5">
          {topLevel.map((c) => renderComment(c, false))}
          {hasMore && (
            <div className="flex justify-center pt-1">
              <Button variant="secondary" size="sm" loading={loadingMore} onClick={handleLoadMore}>
                Load more comments
              </Button>
            </div>
          )}
        </div>
      )}

      <Dialog
        open={Boolean(reportingCommentId)}
        onClose={() => setReportingCommentId(null)}
        title="Report Comment"
        description="Moderators will review this comment."
        size="sm"
      >
        <div className="flex flex-col gap-3">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-xs font-semibold text-[var(--color-text-secondary)]">
              Reason
            </legend>
            {COMMENT_REPORT_REASONS.map((r) => (
              <label
                key={r}
                className={cn(
                  'flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-sm',
                  reportReason === r
                    ? 'border-[var(--color-accent-blue)] bg-[var(--color-accent-blue-soft)] text-[var(--color-text-primary)]'
                    : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)]',
                )}
              >
                <input
                  type="radio"
                  name="comment-report-reason"
                  value={r}
                  checked={reportReason === r}
                  onChange={() => setReportReason(r)}
                />
                <span>{r}</span>
              </label>
            ))}
          </fieldset>
          <Textarea
            label="Details (optional)"
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
            rows={2}
            placeholder="Optional context for reviewers..."
          />
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" size="sm" onClick={() => setReportingCommentId(null)}>
              Cancel
            </Button>
            <Button type="button" variant="danger" size="sm" loading={reportBusy} onClick={() => void handleSubmitReport()}>
              Submit Report
            </Button>
          </div>
        </div>
      </Dialog>
    </section>
  );
}
