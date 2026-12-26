import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Bell, FolderTree, Home, MessagesSquare, Plus, Send, Trash2 } from 'lucide-react';
import {
  adminService,
  type AdminBannerRow,
  type AdminCategoryRow,
} from '@/services';
import { Badge, Button, Card, EmptyState, Input, Skeleton, Textarea, useToast } from '@/components/ui';
import { formatRelativeTime } from '@/lib/utilities';

export function AdminCategoriesPage() {
  const { push } = useToast();
  const [rows, setRows] = useState<AdminCategoryRow[]>([]);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('cpu');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const res = await adminService.listCategories();
    if (res.ok) setRows(res.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const derivedSlug = (slug.trim() || name.trim()).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const res = await adminService.upsertCategory({
      name,
      slug: derivedSlug,
      description,
      icon,
      sort_order: rows.length + 1,
      is_active: true,
    });
    if (!res.ok) {
      push({ variant: 'error', title: 'Save failed', description: res.error.message });
      return;
    }
    setName('');
    setSlug('');
    setDescription('');
    push({ variant: 'success', title: 'Category saved' });
    void load();
  };

  const toggleActive = async (c: AdminCategoryRow) => {
    const res = await adminService.upsertCategory({ ...c, description: c.description ?? '', icon: c.icon ?? 'tag', is_active: !c.is_active });
    if (!res.ok) {
      push({ variant: 'error', title: 'Update failed', description: res.error.message });
      return;
    }
    void load();
  };

  const handleDelete = async (id: string) => {
    const res = await adminService.deleteCategory(id);
    if (!res.ok) {
      push({ variant: 'error', title: 'Cannot delete', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: 'Category deleted' });
    void load();
  };

  return (
    <div className="flex flex-col gap-5">
      <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">
        <FolderTree className="h-5 w-5 text-[#1D6BFF]" /> Categories Management
      </h1>

      <Card padding="md" className="rounded-2xl">
        <form onSubmit={(e) => void handleAdd(e)} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name (e.g. Robotics)" required />
          <Input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="slug (optional)" />
          <Input value={icon} onChange={(e) => setIcon(e.target.value)} placeholder="Icon name" />
          <Button type="submit">
            <Plus className="h-4 w-4" /> Add Category
          </Button>
          <div className="sm:col-span-4">
            <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short category description..." />
          </div>
        </form>
      </Card>

      {loading ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {rows.map((c) => (
            <Card key={c.id} padding="md" className="flex items-center justify-between gap-2 rounded-2xl">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-bold text-[#0F1E33]">
                  <span className="truncate">{c.name}</span>
                  <Badge tone={c.is_active ? 'success' : 'neutral'}>{c.is_active ? 'Active' : 'Disabled'}</Badge>
                </p>
                <p className="truncate text-xs text-[var(--color-text-muted)]">/{c.slug} • order {c.sort_order}</p>
              </div>
              <div className="flex shrink-0 gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => void toggleActive(c)}>
                  {c.is_active ? 'Disable' : 'Enable'}
                </Button>
                <Button size="sm" variant="danger" onClick={() => void handleDelete(c.id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminHomepagePage() {
  const { push } = useToast();
  const [banners, setBanners] = useState<AdminBannerRow[]>([]);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [tone, setTone] = useState('info');

  const load = useCallback(async () => {
    const res = await adminService.listBanners();
    if (res.ok) setBanners(res.data);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const res = await adminService.createBanner({ title, message, tone, is_pinned: true });
    if (!res.ok) {
      push({ variant: 'error', title: 'Failed', description: res.error.message });
      return;
    }
    setTitle('');
    setMessage('');
    push({ variant: 'success', title: 'Homepage banner created' });
    void load();
  };

  return (
    <div className="flex flex-col gap-5">
      <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">
        <Home className="h-5 w-5 text-[#1D6BFF]" /> Homepage Management
      </h1>

      <Card padding="md" className="rounded-2xl">
        <form onSubmit={(e) => void handleCreate(e)} className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Banner title" required />
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="h-10 rounded-xl border border-[var(--color-border-subtle)] bg-white px-3 text-sm"
            >
              <option value="info">Info</option>
              <option value="success">Success</option>
              <option value="warning">Warning</option>
            </select>
            <Button type="submit">Publish Banner</Button>
          </div>
          <Textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Announcement message..." rows={2} required />
        </form>
      </Card>

      {banners.length === 0 ? (
        <EmptyState title="No homepage banners" description="Create a pinned announcement or banner above." />
      ) : (
        <div className="flex flex-col gap-2.5">
          {banners.map((b) => (
            <Card key={b.id} padding="md" className="flex items-center justify-between gap-2 rounded-2xl">
              <div>
                <p className="text-sm font-bold text-[#0F1E33]">{b.title}</p>
                <p className="text-xs text-[var(--color-text-secondary)]">{b.message}</p>
              </div>
              <Button size="sm" variant="danger" onClick={() => void adminService.deleteBanner(b.id).then(() => load())}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminNotificationsPage() {
  const { push } = useToast();
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [targetMode, setTargetMode] = useState<'all' | 'group'>('all');
  const [targetGroup, setTargetGroup] = useState('verified');
  const [history, setHistory] = useState<Array<{ id: string; title: string; message: string; target_mode: string; target_count: number; status: string; created_at: string }>>([]);
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    const res = await adminService.listAnnouncements(30);
    if (res.ok) setHistory(res.data);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    setSending(true);
    const res = await adminService.broadcastNotification({
      title,
      message,
      targetMode,
      targetGroup: targetMode === 'group' ? targetGroup : undefined,
    });
    setSending(false);
    if (!res.ok) {
      push({ variant: 'error', title: 'Broadcast failed', description: res.error.message });
      return;
    }
    setTitle('');
    setMessage('');
    push({ variant: 'success', title: `Sent to ${res.data.sent_count} users` });
    void load();
  };

  return (
    <div className="flex flex-col gap-5">
      <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">
        <Bell className="h-5 w-5 text-[#1D6BFF]" /> Notifications &amp; Announcements
      </h1>

      <Card padding="md" className="rounded-2xl">
        <form onSubmit={(e) => void handleSend(e)} className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Important update..." required />
            <div className="flex items-end gap-2">
              <select
                value={targetMode}
                onChange={(e) => setTargetMode(e.target.value as 'all' | 'group')}
                className="h-10 flex-1 rounded-xl border border-[var(--color-border-subtle)] bg-white px-3 text-sm"
              >
                <option value="all">All Registered Users</option>
                <option value="group">Specific Group</option>
              </select>
              {targetMode === 'group' && (
                <select
                  value={targetGroup}
                  onChange={(e) => setTargetGroup(e.target.value)}
                  className="h-10 rounded-xl border border-[var(--color-border-subtle)] bg-white px-3 text-sm"
                >
                  <option value="verified">Verified Users</option>
                  <option value="suspended">Suspended Users</option>
                </select>
              )}
            </div>
          </div>
          <Textarea label="Message" value={message} onChange={(e) => setMessage(e.target.value)} rows={3} required />
          <div className="flex justify-end">
            <Button type="submit" loading={sending}>
              <Send className="h-3.5 w-3.5" /> Send Broadcast
            </Button>
          </div>
        </form>
      </Card>

      <Card padding="md" className="rounded-2xl">
        <h2 className="mb-3 text-sm font-bold text-[#0F1E33]">Announcement History</h2>
        {history.length === 0 ? (
          <p className="text-xs text-[var(--color-text-muted)]">No announcements sent yet.</p>
        ) : (
          <div className="divide-y divide-[var(--color-border-subtle)]">
            {history.map((h) => (
              <div key={h.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                <div>
                  <p className="font-semibold text-[#0F1E33]">{h.title}</p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {h.target_mode} • {h.target_count} recipients
                  </p>
                </div>
                <span className="text-xs text-[var(--color-text-muted)]">{formatRelativeTime(h.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export function AdminMessagesPage() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-[-0.025em] text-[#0F1E33]">
        <MessagesSquare className="h-5 w-5 text-[#1D6BFF]" /> Messaging Safety
      </h1>
      <EmptyState
        icon={<MessagesSquare className="h-6 w-6" />}
        title="Private DM backend pending"
        description="User privacy is strictly protected. Once direct messaging launches, abuse reports and DM restriction controls appear here."
      />
    </div>
  );
}
