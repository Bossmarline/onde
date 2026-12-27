import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Link2, Search, Send, Share2 } from 'lucide-react';
import {
  messagingService,
  type ChatUserOption,
  type ConversationSummary,
} from '@/services';
import { useAuth } from '@/hooks/useAuth';
import { Alert, Avatar, Button, Dialog, Input, Skeleton, useToast } from '@/components/ui';
import { VerifiedBadge } from './VerifiedBadge';

export interface ShareToMessageDialogProps {
  open: boolean;
  onClose: () => void;
  shareUrl: string;
  shareTitle: string;
  shareKind: 'post' | 'video' | 'reel';
  onShared?: (channel: 'dm' | 'copy' | 'native') => void;
}

const KIND_LABELS: Record<ShareToMessageDialogProps['shareKind'], string> = {
  post: 'Post',
  video: 'Video',
  reel: 'Reel',
};

function resolveAbsoluteUrl(rawUrl: string): string {
  if (/^https?:\/\//i.test(rawUrl)) return rawUrl;
  if (typeof window === 'undefined') return rawUrl;
  const normalized = rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`;
  return `${window.location.origin}${normalized}`;
}

async function copyTextSafe(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function ShareToMessageDialog({
  open,
  onClose,
  shareUrl,
  shareTitle,
  shareKind,
  onShared,
}: ShareToMessageDialogProps) {
  const { user } = useAuth();
  const { push } = useToast();

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [userResults, setUserResults] = useState<ChatUserOption[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [note, setNote] = useState('');
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [sendingTargetId, setSendingTargetId] = useState<string | null>(null);
  const [sentTargetIds, setSentTargetIds] = useState<Record<string, boolean>>({});

  const fullUrl = resolveAbsoluteUrl(shareUrl);
  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const loadConversations = useCallback(async () => {
    if (!user) return;
    setLoadingConversations(true);
    setError(null);
    const res = await messagingService.listConversations({ includeArchived: false });
    if (!res.ok) {
      setConversations([]);
      setError(res.error.message);
    } else {
      setConversations(res.data.slice(0, 12));
    }
    setLoadingConversations(false);
  }, [user]);

  useEffect(() => {
    if (!open) return;
    const resetTimer = window.setTimeout(() => {
      setError(null);
      setCopied(false);
      setSentTargetIds({});
      setSearchQuery('');
      setUserResults([]);
      setNote('');
      if (user) {
        void loadConversations();
      }
    }, 0);
    return () => window.clearTimeout(resetTimer);
  }, [open, user, loadConversations]);

  useEffect(() => {
    if (!open || !user) return;
    const term = searchQuery.trim();
    if (!term) {
      const clearTimer = window.setTimeout(() => {
        setUserResults([]);
        setSearchingUsers(false);
      }, 0);
      return () => window.clearTimeout(clearTimer);
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearchingUsers(true);
      const res = await messagingService.searchUsersToChat(term, 10);
      if (cancelled) return;
      if (res.ok) {
        setUserResults(res.data);
      } else {
        setUserResults([]);
      }
      setSearchingUsers(false);
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, user, searchQuery]);

  const buildMessageBody = (): string => {
    const trimmedNote = note.trim();
    const header = shareTitle.trim() ? `${shareTitle.trim()}\n` : '';
    if (trimmedNote) {
      return `${trimmedNote}\n${header}${fullUrl}`;
    }
    return `${header}${fullUrl}`;
  };

  const handleCopyLink = async () => {
    const ok = await copyTextSafe(fullUrl);
    if (ok) {
      setCopied(true);
      onShared?.('copy');
      push({ variant: 'success', title: 'Link copied' });
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      push({ variant: 'error', title: 'Unable to copy link' });
    }
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) return;
    try {
      await navigator.share({
        title: shareTitle || `CrowdSolve ${KIND_LABELS[shareKind]}`,
        text: shareTitle || `Check out this ${shareKind} on CrowdSolve`,
        url: fullUrl,
      });
      onShared?.('native');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      push({ variant: 'error', title: 'Unable to open system share sheet' });
    }
  };

  const sendToConversation = async (conversationId: string, targetKey: string, label: string) => {
    if (sendingTargetId) return;
    setSendingTargetId(targetKey);
    setError(null);
    const res = await messagingService.sendMessage({
      conversationId,
      body: buildMessageBody(),
    });
    setSendingTargetId(null);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    setSentTargetIds((prev) => ({ ...prev, [targetKey]: true }));
    onShared?.('dm');
    push({ variant: 'success', title: `Sent to ${label}` });
  };

  const sendToUser = async (target: ChatUserOption) => {
    if (sendingTargetId) return;
    const key = `user-${target.id}`;
    setSendingTargetId(key);
    setError(null);

    const convRes = await messagingService.getOrCreateDirectConversation(target.id);
    if (!convRes.ok) {
      setSendingTargetId(null);
      setError(convRes.error.message);
      return;
    }

    const res = await messagingService.sendMessage({
      conversationId: convRes.data,
      body: buildMessageBody(),
    });
    setSendingTargetId(null);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    setSentTargetIds((prev) => ({ ...prev, [key]: true }));
    onShared?.('dm');
    push({ variant: 'success', title: `Sent to ${target.display_name}` });
  };

  const kindLabel = KIND_LABELS[shareKind];
  const hasSearch = searchQuery.trim().length > 0;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Share ${kindLabel}`}
      description={shareTitle || `Send this ${shareKind} via link or direct message`}
      size="md"
    >
      <div className="flex flex-col gap-4">
        {/* Link preview + quick actions */}
        <div className="flex flex-col gap-2.5 rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)] p-3">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]"
              aria-hidden="true"
            >
              <Link2 className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                {shareTitle || `CrowdSolve ${kindLabel}`}
              </p>
              <p className="truncate text-[11px] text-[var(--color-text-muted)]">{fullUrl}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant={copied ? 'solve' : 'outline'}
              onClick={() => void handleCopyLink()}
              leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              className="min-h-[44px] flex-1 sm:min-h-[38px]"
            >
              {copied ? 'Copied' : 'Copy Link'}
            </Button>

            {canNativeShare && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => void handleNativeShare()}
                leftIcon={<Share2 className="h-3.5 w-3.5" />}
                className="min-h-[44px] flex-1 sm:min-h-[38px]"
              >
                Share via…
              </Button>
            )}
          </div>
        </div>

        {/* Direct message section */}
        {!user ? (
          <div className="rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-4 text-center">
            <p className="text-sm text-[var(--color-text-secondary)]">
              Sign in to send this {shareKind} directly in a message.
            </p>
            <div className="mt-3">
              <Link
                to="/login"
                onClick={onClose}
                className="cs-btn-primary inline-flex min-h-[44px] items-center justify-center rounded-full px-5 text-sm font-medium"
              >
                Sign in
              </Link>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <Input
              label="Add a note (optional)"
              placeholder={`Say something about this ${shareKind}...`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={280}
            />

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search users by @username or name..."
                aria-label="Search users to send message"
                className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] pl-9 pr-3 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-blue)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-blue-soft)]"
              />
            </div>

            {error && <Alert tone="error">{error}</Alert>}

            <div className="flex max-h-[260px] flex-col gap-1.5 overflow-y-auto pr-0.5">
              {hasSearch ? (
                searchingUsers ? (
                  <div className="flex flex-col gap-2 py-1">
                    <Skeleton className="h-12 w-full rounded-[var(--radius-md)]" />
                    <Skeleton className="h-12 w-full rounded-[var(--radius-md)]" />
                  </div>
                ) : userResults.length === 0 ? (
                  <p className="py-5 text-center text-sm text-[var(--color-text-muted)]">
                    No users found for &ldquo;{searchQuery.trim()}&rdquo;.
                  </p>
                ) : (
                  userResults.map((target) => {
                    const key = `user-${target.id}`;
                    const isSent = Boolean(sentTargetIds[key]);
                    const isSending = sendingTargetId === key;
                    return (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 py-2"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar
                            name={target.display_name}
                            src={target.avatar_url ?? undefined}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="flex items-center gap-1 truncate text-sm font-medium text-[var(--color-text-primary)]">
                              <span className="truncate">{target.display_name}</span>
                              {target.is_verified && <VerifiedBadge />}
                            </p>
                            <p className="truncate text-xs text-[var(--color-text-muted)]">
                              @{target.username}
                            </p>
                          </div>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant={isSent ? 'solve' : 'primary'}
                          loading={isSending}
                          disabled={Boolean(sendingTargetId && !isSending) || isSent}
                          onClick={() => void sendToUser(target)}
                          leftIcon={
                            isSent ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              <Send className="h-3.5 w-3.5" />
                            )
                          }
                          className="min-h-[44px] shrink-0 sm:min-h-[36px]"
                        >
                          {isSent ? 'Sent' : 'Send'}
                        </Button>
                      </div>
                    );
                  })
                )
              ) : loadingConversations ? (
                <div className="flex flex-col gap-2 py-1">
                  <Skeleton className="h-12 w-full rounded-[var(--radius-md)]" />
                  <Skeleton className="h-12 w-full rounded-[var(--radius-md)]" />
                  <Skeleton className="h-12 w-full rounded-[var(--radius-md)]" />
                </div>
              ) : conversations.length === 0 ? (
                <p className="py-5 text-center text-sm text-[var(--color-text-muted)]">
                  No recent conversations yet. Search a username above to start one.
                </p>
              ) : (
                <>
                  <p className="px-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                    Recent Conversations
                  </p>
                  {conversations.map((conv) => {
                    const key = `conv-${conv.conversation_id}`;
                    const label = conv.is_group
                      ? conv.title || 'Group chat'
                      : conv.other_display_name || conv.other_username || 'Member';
                    const isSent = Boolean(sentTargetIds[key]);
                    const isSending = sendingTargetId === key;
                    return (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 py-2"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar
                            name={label}
                            src={conv.other_avatar_url ?? undefined}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="flex items-center gap-1 truncate text-sm font-medium text-[var(--color-text-primary)]">
                              <span className="truncate">{label}</span>
                              {!conv.is_group && conv.other_is_verified && <VerifiedBadge />}
                            </p>
                            {!conv.is_group && conv.other_username && (
                              <p className="truncate text-xs text-[var(--color-text-muted)]">
                                @{conv.other_username}
                              </p>
                            )}
                          </div>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant={isSent ? 'solve' : 'primary'}
                          loading={isSending}
                          disabled={Boolean(sendingTargetId && !isSending) || isSent}
                          onClick={() =>
                            void sendToConversation(conv.conversation_id, key, label)
                          }
                          leftIcon={
                            isSent ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              <Send className="h-3.5 w-3.5" />
                            )
                          }
                          className="min-h-[44px] shrink-0 sm:min-h-[36px]"
                        >
                          {isSent ? 'Sent' : 'Send'}
                        </Button>
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
