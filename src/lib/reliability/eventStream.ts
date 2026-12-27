/**
 * Lightweight typed in-process event bus + optional Supabase Realtime bridge
 * for `public.platform_events`.
 */

import { getSupabaseClient } from '@/lib/supabase';

export interface PlatformEventPayload {
  id?: string;
  event_type: string;
  topic: string;
  payload: Record<string, unknown>;
  created_at?: string;
}

type EventHandler = (event: PlatformEventPayload) => void;

const topicListeners = new Map<string, Set<EventHandler>>();

export function subscribeEventTopic(topic: string, handler: EventHandler): () => void {
  let listeners = topicListeners.get(topic);
  if (!listeners) {
    listeners = new Set();
    topicListeners.set(topic, listeners);
  }
  listeners.add(handler);
  return () => {
    listeners?.delete(handler);
    if (listeners && listeners.size === 0) {
      topicListeners.delete(topic);
    }
  };
}

export function publishLocalEvent(event: PlatformEventPayload): void {
  const exact = topicListeners.get(event.topic);
  if (exact) {
    for (const handler of exact) handler(event);
  }
  const wildcard = topicListeners.get('*');
  if (wildcard) {
    for (const handler of wildcard) handler(event);
  }
}

export function subscribePlatformEventsRealtime(
  onEvent: EventHandler,
  options?: { topic?: string },
): () => void {
  const client = getSupabaseClient();
  if (!client) {
    return () => undefined;
  }

  const filter = options?.topic ? `topic=eq.${options.topic}` : undefined;
  const channelName = options?.topic ? `platform-events:${options.topic}` : 'platform-events:all';

  const channel = client
    .channel(channelName)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'platform_events',
        ...(filter ? { filter } : {}),
      },
      (change) => {
        const row = change.new as Partial<PlatformEventPayload> | null;
        if (!row || typeof row.event_type !== 'string' || typeof row.topic !== 'string') {
          return;
        }
        const event: PlatformEventPayload = {
          id: typeof row.id === 'string' ? row.id : undefined,
          event_type: row.event_type,
          topic: row.topic,
          payload:
            row.payload && typeof row.payload === 'object'
              ? (row.payload as Record<string, unknown>)
              : {},
          created_at: typeof row.created_at === 'string' ? row.created_at : undefined,
        };
        onEvent(event);
        publishLocalEvent(event);
      },
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}
