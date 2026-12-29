import type { RealtimeChannel } from '@supabase/supabase-js';
import type { ConversationRequestStatusDb, MessageTypeDb } from '@/types/database';
import { getSupabaseClient } from '@/lib/supabase';
import { attachmentService, getSignedMediaUrls } from './attachmentService';
import { fail, normalizeServiceError, notConfiguredResult, ok, type ServiceResult } from './errors';

let msgSubSeq = 0;

export interface ConversationSummary {
  conversation_id: string;
  is_group: boolean;
  title: string | null;
  last_message_at: string | null;
  last_message_preview: string | null;
  my_request_status: ConversationRequestStatusDb;
  my_is_muted: boolean;
  my_is_archived: boolean;
  my_last_read_at: string | null;
  unread_count: number;
  other_user_id: string | null;
  other_username: string | null;
  other_display_name: string | null;
  other_avatar_url: string | null;
  other_is_verified: boolean;
  other_last_seen_at: string | null;
  other_last_read_at: string | null;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  message_type: MessageTypeDb;
  body: string;
  media_url: string | null;
  media_signed_url?: string | null;
  thumbnail_url: string | null;
  thumbnail_signed_url?: string | null;
  reply_to_id: string | null;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
}

export interface ChatUserOption {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  is_verified: boolean;
  bio: string;
}

export interface PresenceController {
  setTyping: (isTyping: boolean) => Promise<void>;
  unsubscribe: () => void;
}

function isMissingM009Error(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  if (!e) return false;
  return (
    e.code === '42P01' ||
    e.code === '42883' ||
    e.code === 'PGRST202' ||
    e.code === 'PGRST205' ||
    /does not exist|could not find the function|schema cache/i.test(e.message ?? '')
  );
}

function migrationMissingError() {
  return fail(
    'MIGRATION_REQUIRED',
    'Messaging requires Supabase Migration 009. Apply migration 202612260009 to enable direct messages.',
    503,
  );
}

async function hydrateMessageMedia(rows: ChatMessage[]): Promise<ChatMessage[]> {
  const paths: string[] = [];
  for (const r of rows) {
    if (r.media_url) paths.push(r.media_url);
    if (r.thumbnail_url) paths.push(r.thumbnail_url);
  }
  if (paths.length === 0) return rows;
  const signedMap = await getSignedMediaUrls('message-media', paths, 3600);
  return rows.map((r) => ({
    ...r,
    media_signed_url: r.media_url ? (signedMap[r.media_url] ?? r.media_url) : null,
    thumbnail_signed_url: r.thumbnail_url ? (signedMap[r.thumbnail_url] ?? r.thumbnail_url) : null,
  }));
}

export const messagingService = {
  async listConversations(options?: {
    includeArchived?: boolean;
  }): Promise<ServiceResult<ConversationSummary[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await (client as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: ConversationSummary[] | null; error: unknown }>;
    }).rpc('get_my_conversations', {
      p_include_archived: Boolean(options?.includeArchived),
    });

    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to load conversations.') };
    }

    return ok(
      (data ?? []).map((row) => ({
        ...row,
        unread_count: Number(row.unread_count ?? 0),
        other_is_verified: Boolean(row.other_is_verified),
      })),
    );
  },

  async getOrCreateDirectConversation(targetUserId: string): Promise<ServiceResult<string>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data, error } = await client.rpc('get_or_create_direct_conversation', {
      p_target_user_id: targetUserId,
    });

    if (error || !data) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to start conversation.') };
    }
    return ok(data);
  },

  async listMessages(
    conversationId: string,
    options?: { limit?: number; before?: string },
  ): Promise<ServiceResult<ChatMessage[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const limit = Math.min(Math.max(options?.limit ?? 50, 1), 100);
    let query = client
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (options?.before) {
      query = query.lt('created_at', options.before);
    }

    const { data, error } = await query;
    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to load messages.') };
    }

    const ordered = [...(data ?? [])].reverse();
    const hydrated = await hydrateMessageMedia(ordered);
    return ok(hydrated);
  },

  async sendMessage(input: {
    conversationId: string;
    body?: string;
    messageType?: MessageTypeDb;
    mediaUrl?: string | null;
    thumbnailUrl?: string | null;
    replyToId?: string | null;
  }): Promise<ServiceResult<ChatMessage>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData, error: authErr } = await client.auth.getUser();
    if (authErr || !userData.user) {
      return fail('UNAUTHENTICATED', 'Please sign in to send messages.', 401);
    }

    const cleanBody = (input.body ?? '').trim();
    const messageType: MessageTypeDb = input.messageType ?? 'text';
    if (!cleanBody && !input.mediaUrl) {
      return fail('EMPTY_MESSAGE', 'Write a message or attach an image.', 400);
    }

    const { data, error } = await client
      .from('messages')
      .insert({
        conversation_id: input.conversationId,
        sender_id: userData.user.id,
        message_type: messageType,
        body: cleanBody,
        media_url: input.mediaUrl ?? null,
        thumbnail_url: input.thumbnailUrl ?? null,
        reply_to_id: input.replyToId ?? null,
      })
      .select('*')
      .single();

    if (error || !data) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to send message.') };
    }

    const [hydrated] = await hydrateMessageMedia([data]);
    return ok(hydrated ?? data);
  },

  async sendMediaMessage(input: {
    conversationId: string;
    file: File;
    caption?: string;
    replyToId?: string | null;
    onProgress?: (pct: number) => void;
  }): Promise<ServiceResult<ChatMessage>> {
    const uploadRes = await attachmentService.uploadMessageMedia(
      input.conversationId,
      input.file,
      input.onProgress,
    );
    if (!uploadRes.ok) return uploadRes;

    const sent = await this.sendMessage({
      conversationId: input.conversationId,
      body: input.caption ?? '',
      messageType: uploadRes.data.mediaType,
      mediaUrl: uploadRes.data.path,
      thumbnailUrl: uploadRes.data.thumbnailPath,
      replyToId: input.replyToId ?? null,
    });
    if (!sent.ok) return sent;

    return ok({
      ...sent.data,
      media_signed_url: uploadRes.data.signedUrl ?? sent.data.media_signed_url,
      thumbnail_signed_url: uploadRes.data.thumbnailSignedUrl ?? sent.data.thumbnail_signed_url,
    });
  },

  async editMessage(messageId: string, body: string): Promise<ServiceResult<ChatMessage>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const clean = body.trim();
    if (!clean) return fail('EMPTY_MESSAGE', 'Message cannot be empty.', 400);

    const { data, error } = await client
      .from('messages')
      .update({ body: clean, edited_at: new Date().toISOString() })
      .eq('id', messageId)
      .select('*')
      .single();

    if (error || !data) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to edit message.') };
    }
    return ok(data);
  },

  async deleteMessage(messageId: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { error } = await client
      .from('messages')
      .update({ body: '', deleted_at: new Date().toISOString() })
      .eq('id', messageId);

    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to delete message.') };
    }
    return ok(null);
  },

  async updateRequestStatus(
    conversationId: string,
    status: ConversationRequestStatusDb,
  ): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const { data: userData } = await client.auth.getUser();
    if (!userData.user) return fail('UNAUTHENTICATED', 'Sign in required.', 401);

    const { error } = await client
      .from('conversation_participants')
      .update({ request_status: status })
      .eq('conversation_id', conversationId)
      .eq('user_id', userData.user.id);

    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to update message request.') };
    }
    return ok(null);
  },

  async acceptRequest(conversationId: string): Promise<ServiceResult<null>> {
    return this.updateRequestStatus(conversationId, 'accepted');
  },

  async declineRequest(conversationId: string): Promise<ServiceResult<null>> {
    return this.updateRequestStatus(conversationId, 'declined');
  },

  async setMuted(conversationId: string, muted: boolean): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const { data: userData } = await client.auth.getUser();
    if (!userData.user) return fail('UNAUTHENTICATED', 'Sign in required.', 401);

    const { error } = await client
      .from('conversation_participants')
      .update({ is_muted: muted })
      .eq('conversation_id', conversationId)
      .eq('user_id', userData.user.id);

    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to update mute setting.') };
    }
    return ok(null);
  },

  async setArchived(conversationId: string, archived: boolean): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();
    const { data: userData } = await client.auth.getUser();
    if (!userData.user) return fail('UNAUTHENTICATED', 'Sign in required.', 401);

    const { error } = await client
      .from('conversation_participants')
      .update({ is_archived: archived })
      .eq('conversation_id', conversationId)
      .eq('user_id', userData.user.id);

    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to archive conversation.') };
    }
    return ok(null);
  },

  async markRead(conversationId: string): Promise<ServiceResult<null>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { error } = await client.rpc('mark_conversation_read', {
      p_conversation_id: conversationId,
    });

    if (error) {
      if (isMissingM009Error(error)) return migrationMissingError();
      return { ok: false, error: normalizeServiceError(error, 'Unable to mark conversation read.') };
    }
    return ok(null);
  },

  async getUnreadCount(): Promise<number> {
    const client = getSupabaseClient();
    if (!client) return 0;

    const { data, error } = await client.rpc('get_unread_message_count');
    if (error || data == null) return 0;
    return Number(data);
  },

  async searchUsersToChat(query: string, limit = 15): Promise<ServiceResult<ChatUserOption[]>> {
    const client = getSupabaseClient();
    if (!client) return notConfiguredResult();

    const { data: userData } = await client.auth.getUser();
    const term = query.trim();
    const max = Math.min(Math.max(limit, 1), 30);

    let req = client
      .from('profiles')
      .select('id, username, display_name, avatar_url, is_verified, bio')
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(max);

    if (userData.user) {
      req = req.neq('id', userData.user.id);
    }
    if (term) {
      const safe = term.replace(/[%,()]/g, '');
      req = req.or(`username.ilike.%${safe}%,display_name.ilike.%${safe}%`);
    }

    const { data, error } = await req;
    if (error) {
      return { ok: false, error: normalizeServiceError(error, 'Unable to search users.') };
    }
    return ok(
      (data ?? []).map((u) => ({
        id: u.id,
        username: u.username,
        display_name: u.display_name,
        avatar_url: u.avatar_url,
        is_verified: Boolean(u.is_verified),
        bio: u.bio ?? '',
      })),
    );
  },

  subscribeToConversation(
    conversationId: string,
    handlers: {
      onMessage: (message: ChatMessage, eventType: 'INSERT' | 'UPDATE') => void;
    },
  ): () => void {
    const client = getSupabaseClient();
    if (!client) return () => undefined;

    msgSubSeq += 1;
    let channel: RealtimeChannel | null = null;
    try {
      channel = client
        .channel(`conv-messages-${conversationId}-${msgSubSeq}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'messages',
            filter: `conversation_id=eq.${conversationId}`,
          },
          (payload) => {
            if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
              const row = payload.new as ChatMessage;
              if (!row?.id) return;
              void hydrateMessageMedia([row]).then(([hydrated]) => {
                handlers.onMessage(hydrated ?? row, payload.eventType as 'INSERT' | 'UPDATE');
              });
            }
          },
        )
        .subscribe();
    } catch {
      return () => undefined;
    }

    return () => {
      if (channel) {
        void client.removeChannel(channel);
      }
    };
  },

  subscribeToInbox(
    userId: string,
    onChange: () => void,
  ): () => void {
    const client = getSupabaseClient();
    if (!client || !userId) return () => undefined;

    msgSubSeq += 1;
    let channel: RealtimeChannel | null = null;
    try {
      channel = client
        .channel(`inbox-${userId}-${msgSubSeq}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'conversation_participants',
            filter: `user_id=eq.${userId}`,
          },
          () => onChange(),
        )
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'messages',
          },
          () => onChange(),
        )
        .subscribe();
    } catch {
      return () => undefined;
    }

    return () => {
      if (channel) {
        void client.removeChannel(channel);
      }
    };
  },

  createPresenceChannel(
    channelKey: string,
    userId: string,
    handlers: {
      onOnlineChange?: (onlineUserIds: string[]) => void;
      onTypingChange?: (typingUserIds: string[]) => void;
    },
  ): PresenceController {
    const client = getSupabaseClient();
    if (!client || !userId) {
      return { setTyping: async () => undefined, unsubscribe: () => undefined };
    }

    const channel = client.channel(`presence-${channelKey}`, {
      config: { presence: { key: userId } },
    });

    const emitState = () => {
      const state = channel.presenceState<{ typing?: boolean; userId?: string }>();
      const onlineIds = Object.keys(state);
      const typingIds: string[] = [];
      for (const [key, metas] of Object.entries(state)) {
        if (key !== userId && Array.isArray(metas) && metas.some((m) => m.typing)) {
          typingIds.push(key);
        }
      }
      handlers.onOnlineChange?.(onlineIds);
      handlers.onTypingChange?.(typingIds);
    };

    channel
      .on('presence', { event: 'sync' }, emitState)
      .on('presence', { event: 'join' }, emitState)
      .on('presence', { event: 'leave' }, emitState)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          void channel.track({ userId, typing: false, at: Date.now() });
        }
      });

    return {
      async setTyping(isTyping: boolean) {
        try {
          await channel.track({ userId, typing: isTyping, at: Date.now() });
        } catch {
          // ignore transient channel errors
        }
      },
      unsubscribe() {
        void client.removeChannel(channel);
      },
    };
  },
};
