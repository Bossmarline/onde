import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowUpRight,
  Check,
  CheckCheck,
  CornerUpLeft,
  FileText,
  Film,
  Flag,
  ImagePlus,
  Loader2,
  Maximize2,
  MessageSquare,
  MoreVertical,
  Paperclip,
  Pencil,
  Search,
  Send,
  ShieldBan,
  SquarePen,
  Trash2,
  User,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ROUTES } from '@/constants';
import {
  messagingService,
  privacyService,
  profileService,
  reportService,
  type ChatMessage,
  type ChatUserOption,
  type ConversationSummary,
  type FollowUserSummary,
  type PostMediaRecord,
  type PresenceController,
} from '@/services';
import { useAuth } from '@/hooks/useAuth';
import { usePreferences } from '@/app/providers/PreferencesContext';
import { useTranslation } from '@/lib/i18n';
import {
  compressImageFile,
  extractVideoMetadataAndThumbnail,
} from '@/lib/media/compression';
import { MediaLightbox, VerifiedBadge } from '@/components/social';
import { MotionBadge } from '@/components/common';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  ConfirmationDialog,
  Dialog,
  EmptyState,
  Input,
  Skeleton,
  Tabs,
  Textarea,
  useToast,
} from '@/components/ui';
import { cn, formatRelativeTime } from '@/lib/utilities';

type InboxTab = 'chats' | 'requests' | 'archived';

interface PendingMediaDraft {
  file: File;
  previewUrl: string;
  mediaType: 'image' | 'video';
  originalBytes: number;
  compressedBytes: number;
  isCompressing: boolean;
}

const ONLINE_WINDOW_MS = 5 * 60 * 1000;
const MESSAGE_PAGE_SIZE = 60;

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatMessageTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  return new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function isRecentlyOnline(lastSeenIso: string | null | undefined, nowMs: number): boolean {
  if (!lastSeenIso) return false;
  const ts = Date.parse(lastSeenIso);
  if (!Number.isFinite(ts)) return false;
  return nowMs - ts >= 0 && nowMs - ts <= ONLINE_WINDOW_MS;
}

interface SharedContentLink {
  kind: 'post' | 'video' | 'reel';
  id: string;
  to: string;
  label: string;
  cta: string;
}

const SHARED_CONTENT_PATTERN =
  /(?:https?:\/\/[^\s/]+)?\/(problem|video)\/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})|(?:https?:\/\/[^\s/]+)?\/reels\?(?:[^\s]*&)?id=([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/gi;

function extractSharedContentLinks(body: string): SharedContentLink[] {
  if (!body) return [];
  const results: SharedContentLink[] = [];
  const seen = new Set<string>();
  SHARED_CONTENT_PATTERN.lastIndex = 0;

  let match: RegExpExecArray | null = SHARED_CONTENT_PATTERN.exec(body);
  while (match !== null) {
    const pathKind = match[1]?.toLowerCase();
    const pathId = match[2];
    const reelId = match[3];

    if (pathKind === 'problem' && pathId) {
      const key = `post:${pathId.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        results.push({
          kind: 'post',
          id: pathId,
          to: `/problem/${encodeURIComponent(pathId)}`,
          label: 'CrowdSolve Post',
          cta: 'Open Post',
        });
      }
    } else if (pathKind === 'video' && pathId) {
      const key = `video:${pathId.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        results.push({
          kind: 'video',
          id: pathId,
          to: `/video/${encodeURIComponent(pathId)}`,
          label: 'CrowdSolve Video',
          cta: 'Watch Video',
        });
      }
    } else if (reelId) {
      const key = `reel:${reelId.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        results.push({
          kind: 'reel',
          id: reelId,
          to: `/reels?id=${encodeURIComponent(reelId)}`,
          label: 'CrowdSolve Reel',
          cta: 'Watch Reel',
        });
      }
    }

    match = SHARED_CONTENT_PATTERN.exec(body);
  }

  return results.slice(0, 3);
}

function SharedContentPreviewCard({
  link,
  isMine,
}: {
  link: SharedContentLink;
  isMine: boolean;
}) {
  const Icon = link.kind === 'reel' ? Film : link.kind === 'video' ? Video : FileText;
  return (
    <Link
      to={link.to}
      className={cn(
        'mt-2 flex min-h-[48px] min-w-0 items-center justify-between gap-2.5 rounded-[var(--radius-md)] border px-3 py-2 text-left no-underline transition-colors',
        isMine
          ? 'border-white/30 bg-white/15 text-white hover:bg-white/25'
          : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] hover:border-[var(--color-accent-blue-border)] hover:bg-[var(--color-accent-blue-soft)]/50',
      )}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span
          className={cn(
            'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
            isMine
              ? 'bg-white/20 text-white'
              : 'bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]',
          )}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-xs font-semibold leading-tight">{link.label}</span>
          <span
            className={cn(
              'block truncate text-[11px] font-medium leading-tight',
              isMine ? 'text-white/85' : 'text-[var(--color-accent-blue)]',
            )}
          >
            {link.cta}
          </span>
        </span>
      </span>
      <ArrowUpRight className="h-4 w-4 shrink-0 opacity-85" aria-hidden="true" />
    </Link>
  );
}

export function MessagesPage() {
  const { conversationId: paramConversationId } = useParams<{ conversationId?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { preferences } = usePreferences();
  const { t } = useTranslation();
  const { push } = useToast();

  const queryConvId = searchParams.get('conversation');
  const queryUsername = searchParams.get('user');
  const routeConversationId = paramConversationId ?? queryConvId ?? null;

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [loadingInbox, setLoadingInbox] = useState<boolean>(true);
  const [migrationMissing, setMigrationMissing] = useState<boolean>(false);
  const [inboxError, setInboxError] = useState<string | null>(null);
  const [tab, setTab] = useState<InboxTab>('chats');
  const [filterText, setFilterText] = useState('');

  const [activeId, setActiveId] = useState<string | null>(routeConversationId);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState<boolean>(false);
  const [loadingOlder, setLoadingOlder] = useState<boolean>(false);
  const [hasOlder, setHasOlder] = useState<boolean>(false);
  const [onlineIds, setOnlineIds] = useState<string[]>([]);
  const [typingIds, setTypingIds] = useState<string[]>([]);

  const [composerText, setComposerText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [pendingMedia, setPendingMedia] = useState<PendingMediaDraft | null>(null);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ChatMessage | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [blockConfirmOpen, setBlockConfirmOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [searchResults, setSearchResults] = useState<ChatUserOption[]>([]);
  const [followedUsers, setFollowedUsers] = useState<FollowUserSummary[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [startingChatId, setStartingChatId] = useState<string | null>(null);

  const [lightboxMedia, setLightboxMedia] = useState<PostMediaRecord[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [syncedRouteId, setSyncedRouteId] = useState<string | null>(routeConversationId);

  const handledQueryUserRef = useRef<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const endOfListRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const presenceRef = useRef<PresenceController | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  if (routeConversationId !== syncedRouteId) {
    setSyncedRouteId(routeConversationId);
    setActiveId(routeConversationId);
    setReplyTo(null);
    setEditingId(null);
    setMenuOpen(false);
  }

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    previewUrlRef.current = pendingMedia?.previewUrl ?? null;
  }, [pendingMedia]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current?.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
      }
    };
  }, []);

  const loadInbox = useCallback(async () => {
    if (!user) return;
    const res = await messagingService.listConversations({ includeArchived: true });
    if (!res.ok) {
      if (res.error.code === 'MIGRATION_REQUIRED') {
        setMigrationMissing(true);
        setInboxError(null);
      } else {
        setInboxError(res.error.message);
      }
      setLoadingInbox(false);
      return;
    }
    setMigrationMissing(false);
    setInboxError(null);
    setConversations(res.data);
    setLoadingInbox(false);
  }, [user]);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;

    const init = async () => {
      const res = await messagingService.listConversations({ includeArchived: true });
      if (!active) return;
      if (!res.ok) {
        if (res.error.code === 'MIGRATION_REQUIRED') {
          setMigrationMissing(true);
          setInboxError(null);
        } else {
          setInboxError(res.error.message);
        }
        setLoadingInbox(false);
        return;
      }
      setMigrationMissing(false);
      setInboxError(null);
      setConversations(res.data);
      setLoadingInbox(false);
    };

    void init();
    const unsub = messagingService.subscribeToInbox(user.id, () => {
      if (active) void loadInbox();
    });

    return () => {
      active = false;
      unsub();
    };
  }, [user?.id, loadInbox]);

  // Handle ?user=<username> auto-open / creation
  useEffect(() => {
    if (!user?.id || !queryUsername) return;
    const normalized = queryUsername.trim().toLowerCase();
    if (!normalized || handledQueryUserRef.current === normalized) return;
    handledQueryUserRef.current = normalized;

    let active = true;
    const openByUsername = async () => {
      const profRes = await profileService.getByUsername(normalized);
      if (!active) return;
      if (!profRes.ok || !profRes.data) {
        push({
          variant: 'error',
          title: 'Member not found',
          description: `Could not find "@${normalized}" to start a conversation.`,
        });
        return;
      }
      if (profRes.data.id === user.id) {
        push({
          variant: 'info',
          title: 'That is your own profile',
          description: 'Select another member to send a direct message.',
        });
        navigate(ROUTES.MESSAGES, { replace: true });
        return;
      }

      const convRes = await messagingService.getOrCreateDirectConversation(profRes.data.id);
      if (!active) return;
      if (!convRes.ok) {
        if (convRes.error.code === 'MIGRATION_REQUIRED') {
          setMigrationMissing(true);
        } else {
          push({
            variant: 'error',
            title: 'Unable to open chat',
            description: convRes.error.message,
          });
        }
        return;
      }
      await loadInbox();
      setActiveId(convRes.data);
      navigate(`/messages/${encodeURIComponent(convRes.data)}`, { replace: true });
    };

    void openByUsername();
    return () => {
      active = false;
    };
  }, [user?.id, queryUsername, navigate, loadInbox, push]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    window.setTimeout(() => {
      endOfListRef.current?.scrollIntoView({ behavior, block: 'end' });
    }, 30);
  }, []);

  // Load messages + subscribe to Realtime + presence for active conversation
  useEffect(() => {
    if (!user?.id || !activeId) return;
    let active = true;

    const loadThread = async () => {
      setLoadingMessages(true);
      const res = await messagingService.listMessages(activeId, { limit: MESSAGE_PAGE_SIZE });
      if (!active) return;
      if (!res.ok) {
        if (res.error.code === 'MIGRATION_REQUIRED') setMigrationMissing(true);
        else push({ variant: 'error', title: 'Could not load messages', description: res.error.message });
        setMessages([]);
        setHasOlder(false);
        setLoadingMessages(false);
        return;
      }
      setMessages(res.data);
      setHasOlder(res.data.length >= MESSAGE_PAGE_SIZE);
      setLoadingMessages(false);
      scrollToBottom('auto');

      void messagingService.markRead(activeId).then(() => {
        if (!active) return;
        setConversations((prev) =>
          prev.map((c) => (c.conversation_id === activeId ? { ...c, unread_count: 0 } : c)),
        );
      });
    };

    void loadThread();

    const unsubMessages = messagingService.subscribeToConversation(activeId, {
      onMessage: (incoming, eventType) => {
        if (!active) return;
        setMessages((prev) => {
          const exists = prev.some((m) => m.id === incoming.id);
          if (eventType === 'UPDATE' || exists) {
            return prev.map((m) => (m.id === incoming.id ? incoming : m));
          }
          return [...prev, incoming];
        });
        if (eventType === 'INSERT') {
          if (incoming.sender_id !== user.id) {
            void messagingService.markRead(activeId);
          }
          const container = scrollContainerRef.current;
          const nearBottom =
            !container ||
            container.scrollHeight - container.scrollTop - container.clientHeight < 180;
          if (nearBottom || incoming.sender_id === user.id) {
            scrollToBottom('smooth');
          }
        }
      },
    });

    const presence = messagingService.createPresenceChannel(`conv-${activeId}`, user.id, {
      onOnlineChange: (ids) => {
        if (active) setOnlineIds(ids);
      },
      onTypingChange: (ids) => {
        if (active) setTypingIds(ids);
      },
    });
    presenceRef.current = presence;

    return () => {
      active = false;
      unsubMessages();
      presence.unsubscribe();
      presenceRef.current = null;
      setOnlineIds([]);
      setTypingIds([]);
    };
  }, [user?.id, activeId, scrollToBottom, push]);

  // Outside click / Escape for actions menu
  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  // Load followed users & debounced search when New Chat dialog is open
  useEffect(() => {
    if (!newChatOpen || !user?.id) return;
    let active = true;

    const loadFollowing = async () => {
      const res = await profileService.getFollowingList(user.id, 30);
      if (active && res.ok) setFollowedUsers(res.data);
    };
    void loadFollowing();

    return () => {
      active = false;
    };
  }, [newChatOpen, user?.id]);

  useEffect(() => {
    if (!newChatOpen) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      const q = userSearch.trim();
      if (!q) {
        setSearchResults([]);
        setSearchingUsers(false);
        return;
      }
      setSearchingUsers(true);
      const res = await messagingService.searchUsersToChat(q, 15);
      if (!active) return;
      if (res.ok) setSearchResults(res.data);
      setSearchingUsers(false);
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [newChatOpen, userSearch]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.conversation_id === activeId) ?? null,
    [conversations, activeId],
  );

  const requestsCount = useMemo(
    () =>
      conversations.filter((c) => !c.my_is_archived && c.my_request_status === 'pending').length,
    [conversations],
  );

  const filteredConversations = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return conversations.filter((c) => {
      if (tab === 'archived') {
        if (!c.my_is_archived) return false;
      } else if (tab === 'requests') {
        if (c.my_is_archived || c.my_request_status !== 'pending') return false;
      } else {
        if (c.my_is_archived || c.my_request_status !== 'accepted') return false;
      }
      if (!q) return true;
      return (
        (c.other_display_name ?? '').toLowerCase().includes(q) ||
        (c.other_username ?? '').toLowerCase().includes(q) ||
        (c.title ?? '').toLowerCase().includes(q) ||
        (c.last_message_preview ?? '').toLowerCase().includes(q)
      );
    });
  }, [conversations, tab, filterText]);

  const messageMap = useMemo(() => {
    const map = new Map<string, ChatMessage>();
    for (const m of messages) map.set(m.id, m);
    return map;
  }, [messages]);

  const selectConversation = (convId: string) => {
    setActiveId(convId);
    setReplyTo(null);
    setEditingId(null);
    setMenuOpen(false);
    navigate(`/messages/${encodeURIComponent(convId)}`);
  };

  const handleBackToList = () => {
    setActiveId(null);
    setMenuOpen(false);
    navigate(ROUTES.MESSAGES);
  };

  const handleStartChatWithUser = async (targetUserId: string) => {
    setStartingChatId(targetUserId);
    const res = await messagingService.getOrCreateDirectConversation(targetUserId);
    setStartingChatId(null);
    if (!res.ok) {
      if (res.error.code === 'MIGRATION_REQUIRED') setMigrationMissing(true);
      push({ variant: 'error', title: 'Could not start chat', description: res.error.message });
      return;
    }
    setNewChatOpen(false);
    setUserSearch('');
    await loadInbox();
    setTab('chats');
    selectConversation(res.data);
  };

  const handleLoadOlder = async () => {
    if (!activeId || messages.length === 0 || loadingOlder) return;
    const oldest = messages[0];
    if (!oldest) return;
    setLoadingOlder(true);
    const res = await messagingService.listMessages(activeId, {
      limit: MESSAGE_PAGE_SIZE,
      before: oldest.created_at,
    });
    setLoadingOlder(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Unable to load history', description: res.error.message });
      return;
    }
    setHasOlder(res.data.length >= MESSAGE_PAGE_SIZE);
    setMessages((prev) => {
      const existingIds = new Set(prev.map((m) => m.id));
      const uniqueOlder = res.data.filter((m) => !existingIds.has(m.id));
      return [...uniqueOlder, ...prev];
    });
  };

  const clearPendingMedia = () => {
    if (pendingMedia?.previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(pendingMedia.previewUrl);
    }
    setPendingMedia(null);
    setUploadProgress(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handlePickMedia = async (file: File | undefined) => {
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    const isImage = file.type.startsWith('image/');
    if (!isVideo && !isImage) {
      push({
        variant: 'error',
        title: 'Unsupported file',
        description: 'Choose a JPEG, PNG, WebP, GIF image or MP4/WebM video.',
      });
      return;
    }

    if (pendingMedia?.previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(pendingMedia.previewUrl);
    }

    const tempUrl = URL.createObjectURL(file);
    setPendingMedia({
      file,
      previewUrl: tempUrl,
      mediaType: isVideo ? 'video' : 'image',
      originalBytes: file.size,
      compressedBytes: file.size,
      isCompressing: true,
    });

    if (isImage) {
      const compressed = await compressImageFile(file, { maxDimension: 1440, quality: 0.8 });
      const nextPreview =
        compressed.file !== file ? URL.createObjectURL(compressed.file) : tempUrl;
      if (nextPreview !== tempUrl) URL.revokeObjectURL(tempUrl);
      setPendingMedia({
        file: compressed.file,
        previewUrl: nextPreview,
        mediaType: 'image',
        originalBytes: file.size,
        compressedBytes: compressed.file.size,
        isCompressing: false,
      });
    } else {
      const meta = await extractVideoMetadataAndThumbnail(file);
      const nextPreview = meta.thumbnailBlob ? URL.createObjectURL(meta.thumbnailBlob) : tempUrl;
      if (nextPreview !== tempUrl) URL.revokeObjectURL(tempUrl);
      setPendingMedia({
        file,
        previewUrl: nextPreview,
        mediaType: 'video',
        originalBytes: file.size,
        compressedBytes: file.size,
        isCompressing: false,
      });
    }
  };

  const broadcastTyping = (isTyping: boolean) => {
    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    void presenceRef.current?.setTyping(isTyping);
    if (isTyping) {
      typingTimerRef.current = window.setTimeout(() => {
        void presenceRef.current?.setTyping(false);
        typingTimerRef.current = null;
      }, 2200);
    }
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeId || !user || sending || pendingMedia?.isCompressing) return;
    if (activeConversation?.my_request_status === 'declined') return;

    const clean = composerText.trim();
    if (!clean && !pendingMedia) return;

    setSending(true);
    broadcastTyping(false);

    if (pendingMedia) {
      setUploadProgress(5);
      const res = await messagingService.sendMediaMessage({
        conversationId: activeId,
        file: pendingMedia.file,
        caption: clean,
        replyToId: replyTo?.id ?? null,
        onProgress: (pct) => setUploadProgress(pct),
      });
      setSending(false);
      setUploadProgress(null);
      if (!res.ok) {
        push({ variant: 'error', title: 'Upload failed', description: res.error.message });
        return;
      }
      setMessages((prev) =>
        prev.some((m) => m.id === res.data.id) ? prev : [...prev, res.data],
      );
      setComposerText('');
      setReplyTo(null);
      clearPendingMedia();
      scrollToBottom('smooth');
      void loadInbox();
      return;
    }

    const res = await messagingService.sendMessage({
      conversationId: activeId,
      body: clean,
      messageType: 'text',
      replyToId: replyTo?.id ?? null,
    });
    setSending(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Message not sent', description: res.error.message });
      return;
    }
    setMessages((prev) => (prev.some((m) => m.id === res.data.id) ? prev : [...prev, res.data]));
    setComposerText('');
    setReplyTo(null);
    scrollToBottom('smooth');
    void loadInbox();
  };

  const handleComposerKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
      formRef.current?.requestSubmit();
    }
  };

  const handleSaveEdit = async () => {
    if (!editingId || savingEdit) return;
    const clean = editingText.trim();
    if (!clean) return;
    setSavingEdit(true);
    const res = await messagingService.editMessage(editingId, clean);
    setSavingEdit(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Edit failed', description: res.error.message });
      return;
    }
    setMessages((prev) => prev.map((m) => (m.id === editingId ? { ...m, ...res.data } : m)));
    setEditingId(null);
    setEditingText('');
  };

  const handleConfirmDeleteMessage = async () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    setDeleteTarget(null);
    const res = await messagingService.deleteMessage(targetId);
    if (!res.ok) {
      push({ variant: 'error', title: 'Delete failed', description: res.error.message });
      return;
    }
    setMessages((prev) =>
      prev.map((m) =>
        m.id === targetId ? { ...m, body: '', deleted_at: new Date().toISOString() } : m,
      ),
    );
  };

  const handleAcceptRequest = async () => {
    if (!activeId) return;
    const res = await messagingService.acceptRequest(activeId);
    if (!res.ok) {
      push({ variant: 'error', title: 'Failed to accept', description: res.error.message });
      return;
    }
    setConversations((prev) =>
      prev.map((c) => (c.conversation_id === activeId ? { ...c, my_request_status: 'accepted' } : c)),
    );
    setTab('chats');
    push({ variant: 'success', title: 'Message request accepted' });
  };

  const handleDeclineRequest = async () => {
    if (!activeId) return;
    const res = await messagingService.declineRequest(activeId);
    if (!res.ok) {
      push({ variant: 'error', title: 'Failed to decline', description: res.error.message });
      return;
    }
    setConversations((prev) => prev.filter((c) => c.conversation_id !== activeId));
    handleBackToList();
    push({ variant: 'info', title: 'Message request declined' });
  };

  const handleToggleMute = async () => {
    if (!activeConversation) return;
    const next = !activeConversation.my_is_muted;
    setMenuOpen(false);
    const res = await messagingService.setMuted(activeConversation.conversation_id, next);
    if (!res.ok) {
      push({ variant: 'error', title: 'Update failed', description: res.error.message });
      return;
    }
    setConversations((prev) =>
      prev.map((c) =>
        c.conversation_id === activeConversation.conversation_id ? { ...c, my_is_muted: next } : c,
      ),
    );
    push({ variant: 'success', title: next ? 'Conversation muted' : 'Conversation unmuted' });
  };

  const handleToggleArchive = async () => {
    if (!activeConversation) return;
    const next = !activeConversation.my_is_archived;
    setMenuOpen(false);
    const res = await messagingService.setArchived(activeConversation.conversation_id, next);
    if (!res.ok) {
      push({ variant: 'error', title: 'Update failed', description: res.error.message });
      return;
    }
    setConversations((prev) =>
      prev.map((c) =>
        c.conversation_id === activeConversation.conversation_id
          ? { ...c, my_is_archived: next }
          : c,
      ),
    );
    push({ variant: 'success', title: next ? 'Conversation archived' : 'Moved back to inbox' });
    if (next) handleBackToList();
  };

  const handleBlockUser = async () => {
    setBlockConfirmOpen(false);
    const targetId = activeConversation?.other_user_id;
    if (!targetId) return;
    const res = await privacyService.blockUser(targetId);
    if (!res.ok) {
      push({ variant: 'error', title: 'Block failed', description: res.error.message });
      return;
    }
    push({
      variant: 'success',
      title: 'User blocked',
      description: 'They can no longer send you direct messages.',
    });
    setConversations((prev) =>
      prev.filter((c) => c.conversation_id !== activeConversation.conversation_id),
    );
    handleBackToList();
  };

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    const targetId = activeConversation?.other_user_id;
    if (!targetId || reportBusy) return;
    setReportBusy(true);
    const res = await reportService.submitReport({
      targetType: 'profile',
      targetId,
      reason: reportReason,
      details: `[Conversation ${activeConversation.conversation_id}] ${reportDetails}`.trim(),
    });
    setReportBusy(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Report failed', description: res.error.message });
      return;
    }
    setReportOpen(false);
    setReportReason('');
    setReportDetails('');
    push({
      variant: 'success',
      title: 'Report submitted',
      description: 'Moderators will review this conversation.',
    });
  };

  const openLightboxForMessage = (msg: ChatMessage) => {
    if (!msg.media_signed_url) return;
    const record: PostMediaRecord = {
      id: msg.id,
      storage_bucket: 'message-media',
      storage_path: msg.media_signed_url,
      media_type: msg.message_type === 'video' ? 'video' : 'image',
      mime_type: msg.message_type === 'video' ? 'video/mp4' : 'image/webp',
      thumbnail_path: msg.thumbnail_signed_url ?? null,
      alt_text: msg.body || 'Message attachment',
      sort_order: 0,
    };
    setLightboxMedia([record]);
    setLightboxIndex(0);
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={<MessageSquare className="h-6 w-6" />}
          title="Sign in to message members"
          description="Send real-time direct messages, share screenshots or videos, and manage message requests securely."
          action={
            <Link to={ROUTES.LOGIN}>
              <Button>{t('nav.signIn')}</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const recipientOnline = Boolean(
    activeConversation?.other_user_id &&
      (onlineIds.includes(activeConversation.other_user_id) ||
        isRecentlyOnline(activeConversation.other_last_seen_at, nowMs)),
  );
  const recipientTyping = Boolean(
    activeConversation?.other_user_id && typingIds.includes(activeConversation.other_user_id),
  );
  const recipientLabel =
    activeConversation?.other_display_name ?? activeConversation?.title ?? 'Conversation';

  return (
    <div className="flex flex-col gap-3">
      {migrationMissing && (
        <Alert variant="warning" title="Messaging setup required">
          Direct messages require Supabase Migration 009 (<code>202612260009</code>) to be applied
          to your database. Once applied, real-time conversations, requests, and media sharing
          activate automatically.
        </Alert>
      )}
      {inboxError && <Alert variant="error">{inboxError}</Alert>}

      <section
        aria-label="Direct messages workspace"
        className="cs-surface grid h-[calc(100dvh-164px)] min-h-[480px] w-full overflow-hidden rounded-[var(--radius-xl)] md:grid-cols-[310px_minmax(0,1fr)] lg:h-[calc(100dvh-106px)] lg:grid-cols-[340px_minmax(0,1fr)]"
      >
        {/* Left Pane: Conversations */}
        <aside
          aria-label="Conversation list"
          className={cn(
            'flex min-h-0 flex-col border-[var(--color-border-subtle)] bg-[var(--color-surface-glass)] md:border-r',
            activeId ? 'hidden md:flex' : 'flex',
          )}
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] px-4 py-3">
            <h1 className="text-lg font-bold text-[var(--color-text-primary)]">
              {t('messages.title')}
            </h1>
            <Button
              size="sm"
              onClick={() => setNewChatOpen(true)}
              aria-label="Start new chat"
              className="gap-1.5"
            >
              <SquarePen className="h-4 w-4" aria-hidden="true" />
              <span>New Chat</span>
            </Button>
          </div>

          <div className="flex flex-col gap-2.5 border-b border-[var(--color-border-subtle)] p-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Search conversations..."
                aria-label="Search conversations"
                className="h-10 w-full rounded-full border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] pl-9 pr-3 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-blue)] focus:outline-none"
              />
            </div>

            <Tabs
              ariaLabel="Conversation folders"
              value={tab}
              onChange={(v) => setTab(v as InboxTab)}
              items={[
                { value: 'chats', label: 'Chats' },
                { value: 'requests', label: t('tabs.requests'), count: requestsCount },
                { value: 'archived', label: t('tabs.archived') },
              ]}
            />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {loadingInbox ? (
              <div className="flex flex-col gap-2 p-1">
                <Skeleton className="h-16 w-full rounded-[var(--radius-md)]" />
                <Skeleton className="h-16 w-full rounded-[var(--radius-md)]" />
                <Skeleton className="h-16 w-full rounded-[var(--radius-md)]" />
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center p-6 text-center">
                <MessageSquare
                  className="mb-2 h-8 w-8 text-[var(--color-text-muted)]"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                  {tab === 'requests'
                    ? 'No message requests'
                    : tab === 'archived'
                      ? 'No archived chats'
                      : 'No conversations yet'}
                </p>
                <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                  {tab === 'chats'
                    ? 'Start a real-time chat with any CrowdSolve member.'
                    : tab === 'requests'
                      ? 'Messages from people you do not follow appear here.'
                      : 'Archived conversations stay tucked away here.'}
                </p>
                {tab === 'chats' && (
                  <Button size="sm" className="mt-4" onClick={() => setNewChatOpen(true)}>
                    <SquarePen className="h-4 w-4" aria-hidden="true" />
                    New Chat
                  </Button>
                )}
              </div>
            ) : (
              <ul className="flex flex-col gap-1">
                {filteredConversations.map((conv) => {
                  const isActive = conv.conversation_id === activeId;
                  const online = isRecentlyOnline(conv.other_last_seen_at, nowMs);
                  const rowName = conv.other_display_name ?? conv.title ?? 'Member';
                  return (
                    <li key={conv.conversation_id}>
                      <button
                        type="button"
                        onClick={() => selectConversation(conv.conversation_id)}
                        className={cn(
                          'flex w-full cursor-pointer items-center gap-3 rounded-[var(--radius-md)] px-3 py-2.5 text-left transition-colors',
                          isActive
                            ? 'bg-[var(--color-accent-blue-soft)] ring-1 ring-[var(--color-accent-blue-border)]'
                            : 'hover:bg-[var(--color-surface-muted)]',
                        )}
                      >
                        <Avatar
                          name={rowName}
                          src={conv.other_avatar_url ?? undefined}
                          size="md"
                          online={online ? true : undefined}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex min-w-0 items-center gap-1">
                              <span className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
                                {rowName}
                              </span>
                              {conv.other_is_verified && <VerifiedBadge className="h-3.5 w-3.5" />}
                              {conv.my_is_muted && (
                                <VolumeX
                                  className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)]"
                                  aria-label="Muted"
                                />
                              )}
                            </span>
                            {conv.last_message_at && (
                              <span className="shrink-0 text-[11px] text-[var(--color-text-muted)]">
                                {formatRelativeTime(conv.last_message_at)}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center justify-between gap-2">
                            <p className="truncate text-xs text-[var(--color-text-secondary)]">
                              {conv.last_message_preview || 'No messages yet'}
                            </p>
                            {conv.unread_count > 0 && (
                              <MotionBadge
                                count={conv.unread_count}
                                tone="blue"
                                size="sm"
                                className="shrink-0 ring-0"
                              />
                            )}
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* Right Pane: Thread */}
        <div
          className={cn(
            'flex min-h-0 flex-col bg-[var(--color-bg-surface)]',
            !activeId ? 'hidden md:flex' : 'flex',
          )}
        >
          {!activeId ? (
            <div className="flex h-full flex-col items-center justify-center p-8 text-center">
              <div className="mb-3 inline-flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]">
                <MessageSquare className="h-7 w-7" aria-hidden="true" />
              </div>
              <h2 className="text-lg font-bold text-[var(--color-text-primary)]">
                Select a conversation
              </h2>
              <p className="mt-1 max-w-sm text-sm text-[var(--color-text-secondary)]">
                Choose a thread on the left or start a new direct chat to collaborate privately in
                real time.
              </p>
              <Button className="mt-5" onClick={() => setNewChatOpen(true)}>
                <SquarePen className="h-4 w-4" aria-hidden="true" />
                Start New Chat
              </Button>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <header className="flex items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-glass)] px-3 py-2.5 sm:px-4">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleBackToList}
                    aria-label="Back to conversations"
                    className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--color-text-primary)] hover:bg-[var(--color-surface-muted)] md:hidden"
                  >
                    <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                  </button>

                  {activeConversation ? (
                    <Link
                      to={
                        activeConversation.other_username
                          ? `/profile/${activeConversation.other_username}`
                          : ROUTES.MESSAGES
                      }
                      className="flex min-w-0 items-center gap-2.5 no-underline"
                    >
                      <Avatar
                        name={recipientLabel}
                        src={activeConversation.other_avatar_url ?? undefined}
                        size="md"
                        online={recipientOnline ? true : undefined}
                      />
                      <div className="min-w-0">
                        <p className="flex items-center gap-1 truncate text-sm font-bold text-[var(--color-text-primary)]">
                          <span className="truncate">{recipientLabel}</span>
                          {activeConversation.other_is_verified && (
                            <VerifiedBadge className="h-4 w-4" />
                          )}
                        </p>
                        <p className="truncate text-xs text-[var(--color-text-muted)]">
                          {recipientTyping ? (
                            <span className="font-medium text-[var(--color-accent-blue)]">
                              {t('messages.typing', { name: recipientLabel })}
                            </span>
                          ) : recipientOnline ? (
                            <span className="text-[var(--color-accent-green)]">
                              {t('common.online')}
                            </span>
                          ) : activeConversation.other_username ? (
                            `@${activeConversation.other_username}`
                          ) : (
                            'Direct chat'
                          )}
                        </p>
                      </div>
                    </Link>
                  ) : (
                    <div className="flex items-center gap-2.5">
                      <Skeleton className="h-10 w-10 rounded-full" />
                      <Skeleton className="h-4 w-28" />
                    </div>
                  )}
                </div>

                {activeConversation && (
                  <div ref={menuRef} className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setMenuOpen((o) => !o)}
                      aria-label="Conversation actions"
                      aria-expanded={menuOpen}
                      className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text-primary)]"
                    >
                      <MoreVertical className="h-5 w-5" aria-hidden="true" />
                    </button>

                    {menuOpen && (
                      <div
                        role="menu"
                        className="cs-floating-glass absolute right-0 top-12 z-30 w-52 overflow-hidden rounded-[var(--radius-md)] p-1.5 shadow-[var(--shadow-lg)]"
                      >
                        {activeConversation.other_username && (
                          <Link
                            role="menuitem"
                            to={`/profile/${activeConversation.other_username}`}
                            onClick={() => setMenuOpen(false)}
                            className="flex w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-sm text-[var(--color-text-primary)] no-underline hover:bg-[var(--color-surface-muted)]"
                          >
                            <User className="h-4 w-4 text-[var(--color-text-muted)]" />
                            View Profile
                          </Link>
                        )}
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void handleToggleMute()}
                          className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-left text-sm text-[var(--color-text-primary)] hover:bg-[var(--color-surface-muted)]"
                        >
                          {activeConversation.my_is_muted ? (
                            <Volume2 className="h-4 w-4 text-[var(--color-text-muted)]" />
                          ) : (
                            <VolumeX className="h-4 w-4 text-[var(--color-text-muted)]" />
                          )}
                          {activeConversation.my_is_muted ? t('common.unmute') : t('common.mute')}
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void handleToggleArchive()}
                          className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-left text-sm text-[var(--color-text-primary)] hover:bg-[var(--color-surface-muted)]"
                        >
                          {activeConversation.my_is_archived ? (
                            <ArchiveRestore className="h-4 w-4 text-[var(--color-text-muted)]" />
                          ) : (
                            <Archive className="h-4 w-4 text-[var(--color-text-muted)]" />
                          )}
                          {activeConversation.my_is_archived ? 'Unarchive' : 'Archive'}
                        </button>
                        {activeConversation.other_user_id && (
                          <>
                            <div className="my-1 border-t border-[var(--color-border-subtle)]" />
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setMenuOpen(false);
                                setBlockConfirmOpen(true);
                              }}
                              className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-left text-sm text-[var(--color-accent-rose)] hover:bg-[var(--color-accent-rose-soft)]"
                            >
                              <ShieldBan className="h-4 w-4" />
                              Block User
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setMenuOpen(false);
                                setReportOpen(true);
                              }}
                              className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-left text-sm text-[var(--color-accent-amber)] hover:bg-[var(--color-accent-amber-soft)]"
                            >
                              <Flag className="h-4 w-4" />
                              Report Conversation
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </header>

              {/* Pending Message Request Banner */}
              {activeConversation?.my_request_status === 'pending' && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-accent-blue-border)] bg-[var(--color-accent-blue-soft)] px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                      Message request from {recipientLabel}
                    </p>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      Accept to move this chat to your inbox and reply.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="secondary" onClick={() => void handleDeclineRequest()}>
                      {t('messages.decline')}
                    </Button>
                    <Button size="sm" onClick={() => void handleAcceptRequest()}>
                      {t('messages.accept')}
                    </Button>
                  </div>
                </div>
              )}

              {/* Messages Feed */}
              <div
                ref={scrollContainerRef}
                className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-5"
              >
                {loadingMessages ? (
                  <div className="flex flex-col gap-3">
                    <Skeleton className="h-14 w-2/3 rounded-2xl" />
                    <Skeleton className="ml-auto h-14 w-1/2 rounded-2xl" />
                    <Skeleton className="h-20 w-3/4 rounded-2xl" />
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {hasOlder && (
                      <div className="flex justify-center pb-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={loadingOlder}
                          onClick={() => void handleLoadOlder()}
                        >
                          Load older messages
                        </Button>
                      </div>
                    )}

                    {messages.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-14 text-center">
                        <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                          No messages yet
                        </p>
                        <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                          {t('empty.messageHistory')}
                        </p>
                      </div>
                    ) : (
                      messages.map((msg) => {
                        const isMine = msg.sender_id === user.id;
                        const quoted = msg.reply_to_id ? messageMap.get(msg.reply_to_id) : undefined;
                        const isEditing = editingId === msg.id;
                        const isReadByOther = Boolean(
                          isMine &&
                            preferences.show_read_receipts &&
                            activeConversation?.other_last_read_at &&
                            Date.parse(activeConversation.other_last_read_at) >=
                              Date.parse(msg.created_at),
                        );

                        return (
                          <div
                            key={msg.id}
                            className={cn(
                              'group flex items-end gap-2',
                              isMine ? 'justify-end' : 'justify-start',
                            )}
                          >
                            {!isMine && activeConversation && (
                              <Avatar
                                name={recipientLabel}
                                src={activeConversation.other_avatar_url ?? undefined}
                                size="xs"
                                className="mb-1 shrink-0"
                              />
                            )}

                            <div
                              className={cn(
                                'flex max-w-[82%] flex-col gap-1 sm:max-w-[70%]',
                                isMine ? 'items-end' : 'items-start',
                              )}
                            >
                              <div
                                className={cn(
                                  'rounded-[18px] px-3.5 py-2 text-sm shadow-[var(--shadow-xs)]',
                                  isMine
                                    ? 'rounded-br-md bg-gradient-to-br from-[var(--color-btn-primary-start)] to-[var(--color-btn-primary-end)] text-[var(--color-text-inverse)]'
                                    : 'rounded-bl-md border border-[var(--color-border-subtle)] bg-[var(--color-bg-ice)] text-[var(--color-text-primary)]',
                                )}
                              >
                                {msg.deleted_at ? (
                                  <p className="italic opacity-75">{t('messages.deleted')}</p>
                                ) : (
                                  <>
                                    {msg.reply_to_id && (
                                      <div
                                        className={cn(
                                          'mb-2 rounded-[var(--radius-sm)] border-l-2 px-2.5 py-1 text-xs',
                                          isMine
                                            ? 'border-white/70 bg-white/15 text-white/90'
                                            : 'border-[var(--color-accent-blue)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)]',
                                        )}
                                      >
                                        <p className="line-clamp-2">
                                          {quoted
                                            ? quoted.deleted_at
                                              ? t('messages.deleted')
                                              : quoted.body || `[${quoted.message_type}]`
                                            : 'Replied message'}
                                        </p>
                                      </div>
                                    )}

                                    {msg.message_type === 'image' && msg.media_signed_url && (
                                      <button
                                        type="button"
                                        onClick={() => openLightboxForMessage(msg)}
                                        aria-label="Open image in lightbox"
                                        className="mb-1.5 block cursor-pointer overflow-hidden rounded-[var(--radius-md)]"
                                      >
                                        <img
                                          src={msg.media_signed_url}
                                          alt={msg.body || 'Shared image'}
                                          loading="lazy"
                                          className="max-h-72 w-full rounded-[var(--radius-md)] object-cover"
                                        />
                                      </button>
                                    )}

                                    {msg.message_type === 'video' && msg.media_signed_url && (
                                      <div className="relative mb-1.5 overflow-hidden rounded-[var(--radius-md)] bg-black/90">
                                        <video
                                          src={msg.media_signed_url}
                                          poster={msg.thumbnail_signed_url ?? undefined}
                                          controls
                                          playsInline
                                          preload="metadata"
                                          className="max-h-72 w-full"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => openLightboxForMessage(msg)}
                                          aria-label="Expand video"
                                          className="absolute right-2 top-2 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/75"
                                        >
                                          <Maximize2 className="h-4 w-4" aria-hidden="true" />
                                        </button>
                                      </div>
                                    )}

                                    {isEditing ? (
                                      <div className="flex min-w-[200px] flex-col gap-2">
                                        <input
                                          type="text"
                                          value={editingText}
                                          onChange={(e) => setEditingText(e.target.value)}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Escape') {
                                              setEditingId(null);
                                            } else if (e.key === 'Enter') {
                                              e.preventDefault();
                                              if (e.nativeEvent.isComposing || e.keyCode === 229) {
                                                return;
                                              }
                                              void handleSaveEdit();
                                            }
                                          }}
                                          aria-label="Edit message text"
                                          className="rounded-[var(--radius-sm)] border border-white/40 bg-white/95 px-2.5 py-1.5 text-sm text-[#0d1526] focus:outline-none"
                                          autoFocus
                                        />
                                        <div className="flex justify-end gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => setEditingId(null)}
                                            className="cursor-pointer rounded-md bg-white/20 px-2 py-1 text-xs font-medium text-white hover:bg-white/30"
                                          >
                                            Cancel
                                          </button>
                                          <button
                                            type="button"
                                            disabled={savingEdit}
                                            onClick={() => void handleSaveEdit()}
                                            className="cursor-pointer rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-[#005ef0] hover:bg-white/90"
                                          >
                                            Save
                                          </button>
                                        </div>
                                      </div>
                                    ) : (
                                      msg.body && (
                                        <>
                                          <p className="whitespace-pre-wrap break-words leading-relaxed">
                                            {msg.body}
                                          </p>
                                          {extractSharedContentLinks(msg.body).map((card) => (
                                            <SharedContentPreviewCard
                                              key={`${card.kind}-${card.id}`}
                                              link={card}
                                              isMine={isMine}
                                            />
                                          ))}
                                        </>
                                      )
                                    )}
                                  </>
                                )}
                              </div>

                              {/* Meta + Quick actions */}
                              <div className="flex items-center gap-1.5 px-1 text-[11px] text-[var(--color-text-muted)]">
                                <span>{formatMessageTime(msg.created_at)}</span>
                                {msg.edited_at && !msg.deleted_at && (
                                  <span>• {t('messages.edited')}</span>
                                )}
                                {isMine && preferences.show_read_receipts && !msg.deleted_at && (
                                  isReadByOther ? (
                                    <CheckCheck
                                      className="h-3.5 w-3.5 text-[var(--color-accent-blue)]"
                                      aria-label="Read"
                                    />
                                  ) : (
                                    <Check className="h-3.5 w-3.5" aria-label="Sent" />
                                  )
                                )}

                                {!msg.deleted_at && (
                                  <span className="ml-1 inline-flex items-center gap-0.5 opacity-80 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                                    <button
                                      type="button"
                                      aria-label="Reply to message"
                                      onClick={() => setReplyTo(msg)}
                                      className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text-primary)]"
                                    >
                                      <CornerUpLeft className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                    {isMine && msg.message_type === 'text' && (
                                      <button
                                        type="button"
                                        aria-label="Edit message"
                                        onClick={() => {
                                          setEditingId(msg.id);
                                          setEditingText(msg.body);
                                        }}
                                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text-primary)]"
                                      >
                                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                      </button>
                                    )}
                                    {isMine && (
                                      <button
                                        type="button"
                                        aria-label="Delete message"
                                        onClick={() => setDeleteTarget(msg)}
                                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--color-accent-rose-soft)] hover:text-[var(--color-accent-rose)]"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                      </button>
                                    )}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}

                    <div ref={endOfListRef} />
                  </div>
                )}
              </div>

              {/* Sticky Composer */}
              <div className="border-t border-[var(--color-border-subtle)] bg-[var(--color-surface-glass)] px-3 py-2.5 sm:px-4">
                {replyTo && (
                  <div className="mb-2 flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border-l-2 border-[var(--color-accent-blue)] bg-[var(--color-bg-ice)] px-3 py-1.5 text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold text-[var(--color-accent-blue)]">
                        Replying to
                      </span>
                      <p className="truncate text-[var(--color-text-secondary)]">
                        {replyTo.body || `[${replyTo.message_type}]`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyTo(null)}
                      aria-label="Cancel reply"
                      className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--color-bg-subtle)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {pendingMedia && (
                  <div className="mb-2 flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-2">
                    <img
                      src={pendingMedia.previewUrl}
                      alt="Attachment preview"
                      className="h-12 w-12 shrink-0 rounded-[var(--radius-sm)] object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                        {pendingMedia.file.name}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        {pendingMedia.isCompressing
                          ? 'Optimizing media...'
                          : pendingMedia.mediaType === 'image' &&
                              pendingMedia.compressedBytes < pendingMedia.originalBytes
                            ? `${formatBytes(pendingMedia.originalBytes)} → ${formatBytes(pendingMedia.compressedBytes)}`
                            : formatBytes(pendingMedia.compressedBytes)}
                      </p>
                      {uploadProgress !== null && (
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-bg-ice)]">
                          <div
                            className="h-full rounded-full bg-[var(--color-accent-blue)] transition-[width] duration-150"
                            style={{ width: `${Math.min(100, Math.max(0, uploadProgress))}%` }}
                          />
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={clearPendingMedia}
                      disabled={sending}
                      aria-label="Remove attachment"
                      className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--color-bg-ice)]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {activeConversation?.my_request_status === 'pending' ? (
                  <p className="py-1.5 text-center text-xs text-[var(--color-text-secondary)]">
                    Accept this message request above before replying.
                  </p>
                ) : (
                  <form ref={formRef} onSubmit={(e) => void handleSend(e)} className="flex items-end gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
                      className="sr-only"
                      onChange={(e) => void handlePickMedia(e.target.files?.[0])}
                    />
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => fileInputRef.current?.click()}
                      aria-label={t('messages.attachMedia')}
                      className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-ice)] hover:text-[var(--color-accent-blue)] disabled:opacity-50"
                    >
                      {pendingMedia ? (
                        <ImagePlus className="h-5 w-5 text-[var(--color-accent-blue)]" aria-hidden="true" />
                      ) : (
                        <Paperclip className="h-5 w-5" aria-hidden="true" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <label htmlFor="chat-message-input" className="sr-only">
                        Write a message
                      </label>
                      <textarea
                        id="chat-message-input"
                        rows={1}
                        value={composerText}
                        onChange={(e) => {
                          setComposerText(e.target.value);
                          broadcastTyping(e.target.value.trim().length > 0);
                        }}
                        onBlur={() => broadcastTyping(false)}
                        onKeyDown={handleComposerKeyDown}
                        placeholder={t('messages.typeMessage')}
                        className="max-h-32 min-h-[44px] w-full resize-none rounded-[22px] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 py-2.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-blue)] focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={
                        sending ||
                        Boolean(pendingMedia?.isCompressing) ||
                        (!composerText.trim() && !pendingMedia)
                      }
                      aria-label={t('common.send')}
                      className="cs-btn-primary inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-gradient-to-br from-[var(--color-btn-primary-start)] to-[var(--color-btn-primary-end)] text-[var(--color-text-inverse)] shadow-[var(--shadow-btn-primary)] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {sending ? (
                        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Send className="h-5 w-5" aria-hidden="true" />
                      )}
                    </button>
                  </form>
                )}
              </div>
            </>
          )}
        </div>
      </section>

      {/* New Chat Dialog */}
      <Dialog
        open={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        title="New Chat"
        description="Search any CrowdSolve member or pick someone you follow."
      >
        <div className="flex flex-col gap-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder={t('messages.searchUsers')}
              aria-label="Search people to message"
              className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] pl-9 pr-3 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-blue)] focus:outline-none"
              autoFocus
            />
          </div>

          {searchingUsers ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-14 w-full rounded-[var(--radius-md)]" />
              <Skeleton className="h-14 w-full rounded-[var(--radius-md)]" />
            </div>
          ) : userSearch.trim() ? (
            searchResults.length === 0 ? (
              <p className="py-6 text-center text-sm text-[var(--color-text-secondary)]">
                No members found matching "{userSearch.trim()}".
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {searchResults.map((person) => (
                  <li key={person.id}>
                    <button
                      type="button"
                      disabled={startingChatId === person.id}
                      onClick={() => void handleStartChatWithUser(person.id)}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 py-2.5 text-left transition-colors hover:bg-[var(--color-bg-ice)] disabled:opacity-60"
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <Avatar
                          name={person.display_name}
                          src={person.avatar_url ?? undefined}
                          size="sm"
                        />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1 text-sm font-semibold text-[var(--color-text-primary)]">
                            <span className="truncate">{person.display_name}</span>
                            {person.is_verified && <VerifiedBadge className="h-3.5 w-3.5" />}
                          </span>
                          <span className="block truncate text-xs text-[var(--color-text-muted)]">
                            @{person.username}
                          </span>
                        </span>
                      </span>
                      <Badge tone="blue">Message</Badge>
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : (
            <div className="flex flex-col gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                People you follow
              </p>
              {followedUsers.length === 0 ? (
                <p className="py-4 text-center text-sm text-[var(--color-text-secondary)]">
                  Type a username above to find anyone on CrowdSolve.
                </p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {followedUsers.map((person) => (
                    <li key={person.id}>
                      <button
                        type="button"
                        disabled={startingChatId === person.id}
                        onClick={() => void handleStartChatWithUser(person.id)}
                        className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 py-2.5 text-left transition-colors hover:bg-[var(--color-bg-ice)] disabled:opacity-60"
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <Avatar
                            name={person.display_name}
                            src={person.avatar_url ?? undefined}
                            size="sm"
                          />
                          <span className="min-w-0">
                            <span className="flex items-center gap-1 text-sm font-semibold text-[var(--color-text-primary)]">
                              <span className="truncate">{person.display_name}</span>
                              {person.is_verified && <VerifiedBadge className="h-3.5 w-3.5" />}
                            </span>
                            <span className="block truncate text-xs text-[var(--color-text-muted)]">
                              @{person.username}
                            </span>
                          </span>
                        </span>
                        <Badge tone="neutral">Chat</Badge>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </Dialog>

      {/* Delete message confirm */}
      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDeleteMessage()}
        title="Delete message?"
        description="This message will be removed from the conversation for everyone."
        confirmLabel="Delete"
        destructive
      />

      {/* Block user confirm */}
      <ConfirmationDialog
        open={blockConfirmOpen}
        onCancel={() => setBlockConfirmOpen(false)}
        onConfirm={() => void handleBlockUser()}
        title={`Block ${recipientLabel}?`}
        description="They will no longer be able to send you direct messages or view your activity."
        confirmLabel="Block User"
        destructive
      />

      {/* Report conversation dialog */}
      <Dialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title="Report conversation"
        description="Flag abusive, spam, or unsafe behavior for moderator review."
      >
        <form onSubmit={(e) => void handleSubmitReport(e)} className="flex flex-col gap-4">
          <Input
            label="Reason"
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            placeholder="Spam, harassment, impersonation..."
            required
          />
          <Textarea
            label="Details (optional)"
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="Describe what happened so moderators can review."
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setReportOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" size="sm" loading={reportBusy}>
              Submit Report
            </Button>
          </div>
        </form>
      </Dialog>

      <MediaLightbox
        media={lightboxMedia}
        initialIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
      />
    </div>
  );
}
