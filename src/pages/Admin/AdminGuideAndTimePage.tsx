import { useEffect, useState, type FormEvent } from 'react';
import { BookOpen, Clock, Pencil, Plus, Sliders, Trash2 } from 'lucide-react';
import {
  TUTORIAL_CATEGORIES,
  helpGuideService,
  type HelpTutorial,
  type TutorialCategory,
} from '@/services/helpGuideService';
import {
  activityTimeService,
  type AdminUserTimeSummary,
} from '@/services/activityTimeService';
import { postTypeService, type PostTypeSettingRow } from '@/services/postTypeService';
import { formatDurationHms } from '@/lib/readingTime';
import { ActivityTimeCalendar } from '@/components/social/ActivityTimeCalendar';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  Input,
  Skeleton,
  Textarea,
  useToast,
} from '@/components/ui';
import { cn } from '@/lib/utilities';

type AdminTab = 'time' | 'tutorials' | 'post_types';

export function AdminGuideAndTimePage() {
  const { push } = useToast();
  const [tab, setTab] = useState<AdminTab>('time');

  // Post type toggles state
  const [postTypes, setPostTypes] = useState<PostTypeSettingRow[]>([]);
  const [ptBusy, setPtBusy] = useState<string | null>(null);

  // Time tracking state
  const [timeRows, setTimeRows] = useState<AdminUserTimeSummary[]>([]);
  const [timeLoading, setTimeLoading] = useState(true);
  const [timeError, setTimeError] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<AdminUserTimeSummary | null>(null);

  // Tutorials CRUD state
  const [tutorials, setTutorials] = useState<HelpTutorial[]>([]);
  const [tutLoading, setTutLoading] = useState(false);
  const [tutError, setTutError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<HelpTutorial | null>(null);
  const [saving, setSaving] = useState(false);

  const [category, setCategory] = useState<TutorialCategory>('getting_started');
  const [titleEn, setTitleEn] = useState('');
  const [titleHi, setTitleHi] = useState('');
  const [summaryEn, setSummaryEn] = useState('');
  const [summaryHi, setSummaryHi] = useState('');
  const [tryRoute, setTryRoute] = useState('');
  const [stepTitleEn, setStepTitleEn] = useState('');
  const [stepTitleHi, setStepTitleHi] = useState('');
  const [stepBodyEn, setStepBodyEn] = useState('');
  const [stepBodyHi, setStepBodyHi] = useState('');

  const loadTutorials = async () => {
    setTutLoading(true);
    setTutError(null);
    const res = await helpGuideService.listDbTutorialsForAdmin();
    if (!res.ok) {
      setTutError(res.error.message);
      setTutorials([]);
    } else {
      setTutorials(res.data);
    }
    setTutLoading(false);
  };

  useEffect(() => {
    let active = true;
    void Promise.all([
      activityTimeService.adminListUserTimeTotals(30),
      helpGuideService.listDbTutorialsForAdmin(),
      postTypeService.listSettings(),
    ]).then(([timeRes, tutRes, ptRes]) => {
      if (!active) return;
      if (!timeRes.ok) {
        setTimeError(timeRes.error.message);
        setTimeRows([]);
      } else {
        setTimeRows(timeRes.data);
      }
      setTimeLoading(false);

      if (!tutRes.ok) {
        setTutError(tutRes.error.message);
        setTutorials([]);
      } else {
        setTutorials(tutRes.data);
      }
      setTutLoading(false);

      if (ptRes.ok) setPostTypes(ptRes.data);
    });
    return () => {
      active = false;
    };
  }, []);

  const openCreate = () => {
    setEditing(null);
    setCategory('getting_started');
    setTitleEn('');
    setTitleHi('');
    setSummaryEn('');
    setSummaryHi('');
    setTryRoute('');
    setStepTitleEn('');
    setStepTitleHi('');
    setStepBodyEn('');
    setStepBodyHi('');
    setDialogOpen(true);
  };

  const openEdit = (t: HelpTutorial) => {
    setEditing(t);
    setCategory(t.category);
    setTitleEn(t.title_en);
    setTitleHi(t.title_hi);
    setSummaryEn(t.summary_en);
    setSummaryHi(t.summary_hi);
    setTryRoute(t.try_route ?? '');
    const first = t.steps?.[0];
    setStepTitleEn(first?.title_en ?? '');
    setStepTitleHi(first?.title_hi ?? '');
    setStepBodyEn(first?.body_en ?? '');
    setStepBodyHi(first?.body_hi ?? '');
    setDialogOpen(true);
  };

  const handleSaveTutorial = async (e: FormEvent) => {
    e.preventDefault();
    if (!titleEn.trim() || !titleHi.trim()) {
      push({ variant: 'error', title: 'Both English and Hindi titles are required.' });
      return;
    }
    setSaving(true);
    const steps =
      stepTitleEn.trim() || stepBodyEn.trim() || stepTitleHi.trim() || stepBodyHi.trim()
        ? [
            {
              title_en: stepTitleEn.trim() || titleEn.trim(),
              title_hi: stepTitleHi.trim() || titleHi.trim(),
              body_en: stepBodyEn.trim() || summaryEn.trim(),
              body_hi: stepBodyHi.trim() || summaryHi.trim(),
            },
            ...(editing?.steps?.slice(1) ?? []),
          ]
        : editing?.steps ?? [];

    const res = await helpGuideService.upsertTutorial({
      id: editing?.id,
      category,
      title_en: titleEn,
      title_hi: titleHi,
      summary_en: summaryEn,
      summary_hi: summaryHi,
      icon_name: editing?.icon_name || 'book',
      try_route: tryRoute || null,
      try_label_en: editing?.try_label_en || 'Try It Now',
      try_label_hi: editing?.try_label_hi || 'अभी ट्राई करें',
      steps,
      sort_order: editing?.sort_order ?? tutorials.length + 1,
      is_published: editing?.is_published ?? true,
    });
    setSaving(false);

    if (!res.ok) {
      push({ variant: 'error', title: 'Save failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: editing ? 'Tutorial updated' : 'Tutorial added' });
    setDialogOpen(false);
    await loadTutorials();
  };

  const handleDelete = async (id: string) => {
    const res = await helpGuideService.deleteTutorial(id);
    if (!res.ok) {
      push({ variant: 'error', title: 'Delete failed', description: res.error.message });
      return;
    }
    push({ variant: 'success', title: 'Tutorial deleted' });
    await loadTutorials();
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">
            User Time & Help Guide
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Track exact screen time (hours, minutes, seconds) and manage Hindi/English tutorials.
          </p>
        </div>

        <div className="inline-flex rounded-full border border-[var(--color-border-subtle)] bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('time')}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold',
              tab === 'time' ? 'bg-[#1D6BFF] text-white' : 'text-[var(--color-text-secondary)]',
            )}
          >
            <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Screen Time
          </button>
          <button
            type="button"
            onClick={() => setTab('tutorials')}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold',
              tab === 'tutorials' ? 'bg-[#1D6BFF] text-white' : 'text-[var(--color-text-secondary)]',
            )}
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" /> Help Tutorials
          </button>
          <button
            type="button"
            onClick={() => setTab('post_types')}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold',
              tab === 'post_types' ? 'bg-[#1D6BFF] text-white' : 'text-[var(--color-text-secondary)]',
            )}
          >
            <Sliders className="h-3.5 w-3.5" aria-hidden="true" /> Post Types
          </button>
        </div>
      </div>

      {tab === 'post_types' && (
        <div className="flex flex-col gap-3">
          <p className="text-xs text-[var(--color-text-secondary)]">
            Enable or disable individual Create (+) publishing options. Disabled options disappear automatically from the Create bottom sheet (requires Migration 018).
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {postTypes.map((pt) => (
              <Card key={pt.post_type} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-bold text-[var(--color-text-primary)]">{pt.label}</p>
                    <Badge tone={pt.is_enabled ? 'success' : 'neutral'}>
                      {pt.is_enabled ? 'Enabled' : 'Disabled'}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">{pt.description}</p>
                </div>
                <Button
                  size="sm"
                  variant={pt.is_enabled ? 'secondary' : 'primary'}
                  disabled={ptBusy === pt.post_type}
                  onClick={() => {
                    setPtBusy(pt.post_type);
                    const next = !pt.is_enabled;
                    void postTypeService.setEnabled(pt.post_type, next).then((res) => {
                      setPtBusy(null);
                      if (!res.ok) {
                        push({ variant: 'error', title: 'Update failed', description: res.error.message });
                        return;
                      }
                      setPostTypes((prev) =>
                        prev.map((x) => (x.post_type === pt.post_type ? { ...x, is_enabled: next } : x)),
                      );
                      push({
                        variant: 'success',
                        title: `${pt.label} ${next ? 'enabled' : 'disabled'}`,
                      });
                    });
                  }}
                >
                  {pt.is_enabled ? 'Disable' : 'Enable'}
                </Button>
              </Card>
            ))}
          </div>
        </div>
      )}

      {tab === 'time' && (
        <div className="flex flex-col gap-4">
          {timeError && (
            <Alert variant="warning">
              Run Migration 017 (`202612290017_help_tutorials_and_time_tracking.sql`) in Supabase to activate time tracking ({timeError}).
            </Alert>
          )}

          {selectedUser && (
            <ActivityTimeCalendar
              userId={selectedUser.user_id}
              title={`@${selectedUser.username} — Activity Time Calendar`}
              subtitle="Click any day box to inspect exact hours, minutes, seconds, and open count."
            />
          )}

          {timeLoading ? (
            <Skeleton className="h-48 w-full rounded-2xl" />
          ) : timeRows.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-6 w-6" />}
              title="No screen-time data yet"
              description="Once Migration 017 is active and users browse the app, their exact time appears here."
            />
          ) : (
            <Card className="overflow-x-auto p-0">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead className="border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] text-[var(--color-text-muted)]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">User</th>
                    <th className="px-4 py-3 font-semibold">Today</th>
                    <th className="px-4 py-3 font-semibold">30-Day Total</th>
                    <th className="px-4 py-3 font-semibold">Active Days</th>
                    <th className="px-4 py-3 font-semibold text-right">Calendar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)]">
                  {timeRows.map((u) => (
                    <tr key={u.user_id} className="hover:bg-[var(--color-bg-ice)]/40">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar name={u.display_name} src={u.avatar_url ?? undefined} size="sm" />
                          <div>
                            <p className="font-bold text-[var(--color-text-primary)]">{u.display_name}</p>
                            <p className="text-[11px] text-[var(--color-text-muted)]">@{u.username}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-semibold text-[var(--color-accent-blue)]">
                        {formatDurationHms(u.today_seconds)}
                      </td>
                      <td className="px-4 py-3 font-bold text-[var(--color-text-primary)]">
                        {formatDurationHms(u.total_seconds)}
                      </td>
                      <td className="px-4 py-3">{u.active_days} days</td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant={selectedUser?.user_id === u.user_id ? 'primary' : 'secondary'}
                          onClick={() => setSelectedUser(u)}
                        >
                          View Calendar
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      )}

      {tab === 'tutorials' && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[var(--color-text-secondary)]">
              Add custom bilingual tutorials. If this list is empty, the 6 built-in Crowd Solve guides are shown automatically.
            </p>
            <Button size="sm" variant="primary" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add Tutorial
            </Button>
          </div>

          {tutError && (
            <Alert variant="warning">
              Run Migration 017 in Supabase to manage custom tutorials ({tutError}).
            </Alert>
          )}

          {tutLoading ? (
            <Skeleton className="h-36 w-full rounded-2xl" />
          ) : tutorials.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="h-6 w-6" />}
              title="No custom tutorials saved yet"
              description="Click Add Tutorial to publish your first admin-managed Hindi/English guide."
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {tutorials.map((t) => (
                <Card key={t.id} className="flex flex-col justify-between gap-3">
                  <div>
                    <Badge tone="blue">{t.category.replace('_', ' ')}</Badge>
                    <h3 className="mt-1.5 text-sm font-bold text-[var(--color-text-primary)]">{t.title_en}</h3>
                    <p className="text-xs text-[var(--color-text-secondary)]">{t.title_hi}</p>
                  </div>
                  <div className="flex items-center justify-end gap-1.5 border-t border-[var(--color-border-subtle)] pt-2">
                    <Button size="sm" variant="ghost" onClick={() => openEdit(t)}>
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void handleDelete(t.id)}>
                      <Trash2 className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" /> Delete
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editing ? 'Edit Tutorial' : 'New Bilingual Tutorial'}
        className="max-w-lg"
      >
        <form onSubmit={(e) => void handleSaveTutorial(e)} className="flex flex-col gap-3">
          <label className="text-xs font-semibold text-[var(--color-text-secondary)]">
            Category
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as TutorialCategory)}
              className="mt-1 h-10 w-full rounded-xl border border-[var(--color-border-subtle)] bg-white px-3 text-sm text-[var(--color-text-primary)]"
            >
              {TUTORIAL_CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label_en} ({c.label_hi})
                </option>
              ))}
            </select>
          </label>
          <Input label="Title (English)" value={titleEn} onChange={(e) => setTitleEn(e.target.value)} required />
          <Input label="Title (Hindi)" value={titleHi} onChange={(e) => setTitleHi(e.target.value)} required />
          <Textarea label="Summary (English)" value={summaryEn} onChange={(e) => setSummaryEn(e.target.value)} rows={2} />
          <Textarea label="Summary (Hindi)" value={summaryHi} onChange={(e) => setSummaryHi(e.target.value)} rows={2} />
          <Input label="Try It Now Route (optional)" placeholder="/problems/create" value={tryRoute} onChange={(e) => setTryRoute(e.target.value)} />
          <Input label="Step 1 Title (English)" value={stepTitleEn} onChange={(e) => setStepTitleEn(e.target.value)} />
          <Input label="Step 1 Title (Hindi)" value={stepTitleHi} onChange={(e) => setStepTitleHi(e.target.value)} />
          <Textarea label="Step 1 Instructions (English)" value={stepBodyEn} onChange={(e) => setStepBodyEn(e.target.value)} rows={2} />
          <Textarea label="Step 1 Instructions (Hindi)" value={stepBodyHi} onChange={(e) => setStepBodyHi(e.target.value)} rows={2} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Tutorial'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
