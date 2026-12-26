import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Heart, MessageSquare, Pencil, Reply, Send, Trash2 } from 'lucide-react';
import { commentService, engagementService } from '@/services';
import type { CommentRow } from '@/services/commentService';
import { useAuth } from '@/hooks/useAuth';
import { Button, Card, EmptyState, Skeleton, Textarea, useToast } from '@/components/ui';
import { cn } from '@/lib/utilities';

const MAX_COMMENT_LENGTH = 2000;

export function RealCommentsSection({
  problemId,
  onCountChange,
}: {
  problemId: string;
  onCountChange?: (count: number) => void;
}) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newContent, setNewContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');

  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [likeCounts, setLikeCounts] = useState<Record<string, number>>({});


  useEffect(() => {
    let active = true;
    void commentService.listByProblem(problemId, 100, 0).then((res) => {
      if (!active) return;
      if (!res.ok) {
        setError(res.error.message);
        setComments([]);
        setLoading(false);
        return;
      }
      const activeRows = res.data.filter((c) => !c.deleted_at);
      setComments(activeRows);
      onCountChange?.(activeRows.length);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [problemId, onCountChange]);

  const topLevel = useMemo(() => comments.filter((c) => !c.parent_id), [comments]);
  const repliesByParent = useMemo(() => {
    const map = new Map<string, CommentRow[]>();
    for (const c of comments) {
      if (!c.parent_id) continue;
      const list = map.get(c.parent_id) ?? [];
      list.push(c);
      map.set(c.parent_id, list);
    }
    return map;
  }, [comments]);

  const handleCreate = async (e: FormEvent, parentId?: string) => {
    e.preventDefault();
    if (!user) {
      showToast('Please sign in to post a comment.', 'info');
      return;
    }
    const text = (parentId ? replyContent : newContent).trim();
    if (text.length === 0) {
      showToast('Comment cannot be empty.', 'info');
      return;
    }
    if (text.length > MAX_COMMENT_LENGTH) {
      showToast(`Comments must be ${MAX_COMMENT_LENGTH} characters or fewer.`, 'info');
      return;
    }

    setSubmitting(true);
    const res = await commentService.createComment({
      problemId,
      parentId,
      content: text,
    });
    setSubmitting(false);

    if (!res.ok) {
      showToast(res.error.message, 'info');
      return;
    }

    setComments((prev) => {
      const next = [...prev, res.data];
      onCountChange?.(next.length);
      return next;
    });
    if (parentId) {
      setReplyingTo(null);
      setReplyContent('');
    } else {
      setNewContent('');
    }
    showToast(parentId ? 'Reply posted.' : 'Comment posted.', 'success');
  };

  const handleSaveEdit = async (id: string) => {
    const text = editContent.trim();
    if (!text) return;
    if (text.length > MAX_COMMENT_LENGTH) {
      showToast(`Comments must be ${MAX_COMMENT_LENGTH} characters or fewer.`, 'info');
      return;
    }
    const res = await commentService.updateComment(id, text);
    if (!res.ok) {
      showToast(res.error.message, 'info');
      return;
    }
    setComments((prev) => prev.map((c) => (c.id === id ? res.data : c)));
    setEditingId(null);
    setEditContent('');
    showToast('Comment updated.', 'success');
  };

  const handleDelete = async (id: string) => {
    const res = await commentService.softDeleteComment(id);
    if (!res.ok) {
      showToast(res.error.message, 'info');
      return;
    }
    setComments((prev) => {
      const next = prev.filter((c) => c.id !== id && c.parent_id !== id);
      onCountChange?.(next.length);
      return next;
    });
    showToast('Comment deleted.', 'success');
  };

  const handleCommentLike = async (commentId: string) => {
    if (!user) {
      showToast('Please sign in to like comments.', 'info');
      return;
    }
    const prevLiked = Boolean(likedIds[commentId]);
    const prevCount = likeCounts[commentId] ?? 0;
    setLikedIds((p) => ({ ...p, [commentId]: !prevLiked }));
    setLikeCounts((p) => ({ ...p, [commentId]: Math.max(prevCount + (prevLiked ? -1 : 1), 0) }));

    const res = await engagementService.toggleCommentLike(commentId);
    if (!res.ok) {
      setLikedIds((p) => ({ ...p, [commentId]: prevLiked }));
      setLikeCounts((p) => ({ ...p, [commentId]: prevCount }));
      showToast(res.error.message, 'info');
      return;
    }
    setLikedIds((p) => ({ ...p, [commentId]: res.data.liked }));
    setLikeCounts((p) => ({ ...p, [commentId]: res.data.count }));
  };

  const renderComment = (comment: CommentRow, isReply = false) => {
    const isOwner = Boolean(user && user.id === comment.author_id);
    const liked = Boolean(likedIds[comment.id]);
    const count = likeCounts[comment.id] ?? 0;

    return (
      <div
        key={comment.id}
        className={cn(
          'rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-white/85 p-4',
          isReply && 'ml-6 sm:ml-10 bg-[var(--color-bg-canvas)]/70',
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-text-muted)]">
          <span className="font-medium text-[var(--color-text-primary)]">
            {isOwner ? 'You' : `Member ${comment.author_id.slice(0, 6)}`}
          </span>
          <span>
            {new Date(comment.created_at).toLocaleString()}
            {comment.updated_at !== comment.created_at ? ' · edited' : ''}
          </span>
        </div>

        {editingId === comment.id ? (
          <div className="mt-2 flex flex-col gap-2">
            <Textarea
              rows={3}
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              aria-label="Edit comment"
            />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                Cancel
              </Button>
              <Button size="sm" variant="primary" onClick={() => void handleSaveEdit(comment.id)}>
                Save
              </Button>
            </div>
          </div>
        ) : (
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {comment.content}
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={liked}
            onClick={() => void handleCommentLike(comment.id)}
            className={cn(
              'inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-medium cursor-pointer',
              liked
                ? 'border-[var(--color-accent-rose-border)] bg-[var(--color-accent-rose-soft)] text-[var(--color-accent-rose)]'
                : 'border-[var(--color-border-subtle)] bg-white text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]',
            )}
          >
            <Heart className={cn('h-3 w-3', liked && 'fill-current')} aria-hidden="true" />
            <span>{count}</span>
          </button>

          {!isReply && (
            <button
              type="button"
              onClick={() => setReplyingTo(replyingTo === comment.id ? null : comment.id)}
              className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-[var(--color-text-muted)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)] cursor-pointer"
            >
              <Reply className="h-3 w-3" aria-hidden="true" />
              <span>Reply</span>
            </button>
          )}

          {isOwner && editingId !== comment.id && (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditingId(comment.id);
                  setEditContent(comment.content);
                }}
                className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-[var(--color-text-muted)] hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                <Pencil className="h-3 w-3" aria-hidden="true" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDelete(comment.id)}
                className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-[var(--color-accent-rose)] hover:bg-[var(--color-accent-rose-soft)] cursor-pointer"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                <span>Delete</span>
              </button>
            </>
          )}
        </div>

        {replyingTo === comment.id && (
          <form onSubmit={(e) => void handleCreate(e, comment.id)} className="mt-3 flex flex-col gap-2">
            <Textarea
              rows={2}
              value={replyContent}
              onChange={(e) => setReplyContent(e.target.value)}
              placeholder="Write a reply..."
              aria-label="Reply text"
            />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setReplyingTo(null)}>
                Cancel
              </Button>
              <Button size="sm" type="submit" variant="primary" isLoading={submitting}>
                Post Reply
              </Button>
            </div>
          </form>
        )}

        {(repliesByParent.get(comment.id) ?? []).length > 0 && (
          <div className="mt-3 flex flex-col gap-2">
            {(repliesByParent.get(comment.id) ?? []).map((reply) => renderComment(reply, true))}
          </div>
        )}
      </div>
    );
  };

  return (
    <section id="comments" className="flex flex-col gap-4">
      <h2 className="flex items-center gap-2 text-lg font-semibold text-[var(--color-text-primary)]">
        <MessageSquare className="h-4.5 w-4.5 text-[var(--color-accent-blue)]" aria-hidden="true" />
        Comments ({comments.length})
      </h2>

      <Card glass padding="md" className="flex flex-col gap-4">
        <form onSubmit={(e) => void handleCreate(e)} className="flex flex-col gap-2.5">
          <Textarea
            rows={3}
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder={
              user ? 'Share a thoughtful comment or clarifying question...' : 'Sign in to join the conversation...'
            }
            aria-label="Write a comment"
          />
          <div className="flex items-center justify-between">
            <span className="text-xs text-[var(--color-text-muted)]">
              {newContent.length}/{MAX_COMMENT_LENGTH}
            </span>
            <Button
              type="submit"
              variant="primary"
              isLoading={submitting}
              leftIcon={<Send className="h-3.5 w-3.5" aria-hidden="true" />}
              className="rounded-full"
            >
              Post Comment
            </Button>
          </div>
        </form>

        {error && (
          <p className="text-xs text-[var(--color-accent-amber)]">{error}</p>
        )}

        {loading ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-20 rounded-[var(--radius-md)]" />
            <Skeleton className="h-20 rounded-[var(--radius-md)]" />
          </div>
        ) : topLevel.length === 0 ? (
          <EmptyState
            icon={<MessageSquare className="h-5 w-5" aria-hidden="true" />}
            title="No comments yet. Start the conversation."
            description="Ask clarifying questions or share observations about this problem."
          />
        ) : (
          <div className="flex flex-col gap-3">
            {topLevel.map((comment) => renderComment(comment))}
          </div>
        )}
      </Card>
    </section>
  );
}
