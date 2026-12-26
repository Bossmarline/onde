import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Check, FolderPlus, Lock, Globe, Plus } from 'lucide-react';
import { ROUTES } from '@/constants';
import {
  collectionService,
  type CollectionWithCount,
} from '@/services';
import { useAuth } from '@/hooks/useAuth';
import {
  Alert,
  Button,
  Dialog,
  Input,
  Skeleton,
  Toggle,
  useToast,
} from '@/components/ui';
import { cn } from '@/lib/utilities';

export interface SaveToCollectionDialogProps {
  open: boolean;
  onClose: () => void;
  problemId?: string;
  solutionId?: string;
  itemTitle?: string;
  onSaved?: () => void;
}

export function SaveToCollectionDialog({
  open,
  onClose,
  problemId,
  solutionId,
  itemTitle,
  onSaved,
}: SaveToCollectionDialogProps) {
  const { user } = useAuth();
  const { push } = useToast();

  const [collections, setCollections] = useState<CollectionWithCount[]>([]);
  const [containedMap, setContainedMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPrivate, setNewPrivate] = useState(true);
  const [creating, setCreating] = useState(false);

  const loadCollections = useCallback(async () => {
    if (!user || (!problemId && !solutionId)) return;
    setLoading(true);
    setError(null);

    const res = await collectionService.listMyCollections();
    if (!res.ok) {
      setCollections([]);
      setError(res.error.message);
      setLoading(false);
      return;
    }

    setCollections(res.data);

    // Inspect membership for up to 15 collections so checkmarks reflect real DB state
    const subset = res.data.slice(0, 15);
    const membershipEntries = await Promise.all(
      subset.map(async (col) => {
        const itemsRes = await collectionService.listCollectionItems(col.id);
        if (!itemsRes.ok) return null;
        const match = itemsRes.data.find((it) =>
          problemId ? it.problem_id === problemId : it.solution_id === solutionId,
        );
        return match ? ([col.id, match.id] as const) : null;
      }),
    );

    const nextMap: Record<string, string> = {};
    for (const entry of membershipEntries) {
      if (entry) nextMap[entry[0]] = entry[1];
    }
    setContainedMap(nextMap);
    setLoading(false);
  }, [user, problemId, solutionId]);

  useEffect(() => {
    if (!open || !user) return;
    const timer = window.setTimeout(() => {
      void loadCollections();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, user, loadCollections]);

  const handleToggleCollection = async (col: CollectionWithCount) => {
    if (!user || busyId) return;
    const existingItemId = containedMap[col.id];
    setBusyId(col.id);

    if (existingItemId) {
      const res = await collectionService.removeItem(existingItemId);
      setBusyId(null);
      if (!res.ok) {
        push({ variant: 'error', title: 'Could not remove', description: res.error.message });
        return;
      }
      setContainedMap((prev) =>
        Object.fromEntries(Object.entries(prev).filter(([key]) => key !== col.id)),
      );
      setCollections((prev) =>
        prev.map((c) => (c.id === col.id ? { ...c, items_count: Math.max(0, c.items_count - 1) } : c)),
      );
      push({ variant: 'success', title: `Removed from "${col.name}"` });
      return;
    }

    const res = problemId
      ? await collectionService.addProblemToCollection(col.id, problemId)
      : solutionId
        ? await collectionService.addSolutionToCollection(col.id, solutionId)
        : null;

    setBusyId(null);
    if (!res) return;

    if (!res.ok) {
      if (res.error.code === '23505' || /duplicate|unique/i.test(res.error.message)) {
        push({ variant: 'info', title: `Already in "${col.name}"` });
        return;
      }
      push({ variant: 'error', title: 'Could not save', description: res.error.message });
      return;
    }

    setContainedMap((prev) => ({ ...prev, [col.id]: res.data.id }));
    setCollections((prev) =>
      prev.map((c) => (c.id === col.id ? { ...c, items_count: c.items_count + 1 } : c)),
    );
    onSaved?.();
    push({ variant: 'success', title: `Saved to "${col.name}"` });
  };

  const handleCreateCollection = async (e: FormEvent) => {
    e.preventDefault();
    const clean = newName.trim();
    if (!clean) return;
    setCreating(true);
    const created = await collectionService.createCollection({
      name: clean,
      description: newDesc.trim(),
      isPrivate: newPrivate,
    });

    if (!created.ok) {
      setCreating(false);
      push({ variant: 'error', title: 'Could not create collection', description: created.error.message });
      return;
    }

    let addedItemId: string | null = null;
    if (problemId) {
      const addRes = await collectionService.addProblemToCollection(created.data.id, problemId);
      if (addRes.ok) addedItemId = addRes.data.id;
    } else if (solutionId) {
      const addRes = await collectionService.addSolutionToCollection(created.data.id, solutionId);
      if (addRes.ok) addedItemId = addRes.data.id;
    }

    setCreating(false);
    setNewName('');
    setNewDesc('');
    setShowCreate(false);
    setCollections((prev) => [
      { ...created.data, items_count: addedItemId ? 1 : 0 },
      ...prev,
    ]);
    if (addedItemId) {
      setContainedMap((prev) => ({ ...prev, [created.data.id]: addedItemId }));
      onSaved?.();
      push({ variant: 'success', title: `Created "${created.data.name}" and saved item` });
    } else {
      push({ variant: 'success', title: `Created "${created.data.name}"` });
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Save to Collection"
      description={itemTitle ? `Organize "${itemTitle}" in your personal lists.` : 'Organize this item in your personal collections.'}
      size="sm"
    >
      {!user ? (
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <p className="text-sm text-[var(--color-text-secondary)]">
            Sign in to organize posts and solutions into custom collections.
          </p>
          <Link to={ROUTES.LOGIN} onClick={onClose}>
            <Button>Sign In</Button>
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {error && (
            <Alert variant="warning" title="Collections unavailable">
              {error}
            </Alert>
          )}

          {loading ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-14 w-full rounded-xl" />
              <Skeleton className="h-14 w-full rounded-xl" />
            </div>
          ) : collections.length === 0 && !showCreate && !error ? (
            <p className="rounded-xl border border-dashed border-[var(--color-border-default)] bg-[var(--color-surface-muted)] px-4 py-6 text-center text-sm text-[var(--color-text-secondary)]">
              You haven&apos;t created any collections yet. Create one below to organize your bookmarks.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {collections.map((col) => {
                const isAdded = Boolean(containedMap[col.id]);
                const isBusy = busyId === col.id;
                return (
                  <li key={col.id}>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleCollection(col)}
                      className={cn(
                        'flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors',
                        isAdded
                          ? 'border-[var(--color-accent-blue-border)] bg-[var(--color-accent-blue-soft)]'
                          : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] hover:border-[var(--color-border-default)] hover:bg-[var(--color-bg-ice)]',
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
                            {col.name}
                          </span>
                          {col.is_private ? (
                            <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)]" aria-label="Private" />
                          ) : (
                            <Globe className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)]" aria-label="Public" />
                          )}
                        </div>
                        <p className="text-xs text-[var(--color-text-muted)]">
                          {col.items_count} {col.items_count === 1 ? 'item' : 'items'}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors',
                          isAdded
                            ? 'border-[var(--color-accent-blue)] bg-[var(--color-accent-blue)] text-[var(--color-text-inverse)]'
                            : 'border-[var(--color-border-default)] text-[var(--color-text-secondary)]',
                        )}
                        aria-hidden="true"
                      >
                        {isAdded ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {showCreate ? (
            <form
              onSubmit={(e) => void handleCreateCollection(e)}
              className="flex flex-col gap-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] p-3.5"
            >
              <Input
                label="Collection name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. System Design Gems"
                maxLength={80}
                required
                autoFocus
              />
              <Input
                label="Description (optional)"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="What belongs in this list?"
                maxLength={200}
              />
              <Toggle
                label="Private collection"
                description="Only you can view items in this collection."
                checked={newPrivate}
                onChange={setNewPrivate}
              />
              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="secondary" size="sm" onClick={() => setShowCreate(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" loading={creating} disabled={!newName.trim()}>
                  Create &amp; Save
                </Button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="min-h-[44px] sm:min-h-[36px]"
                onClick={() => setShowCreate(true)}
              >
                <FolderPlus className="h-4 w-4" aria-hidden="true" />
                <span>New Collection</span>
              </Button>
              <Link
                to="/saved?tab=collections"
                onClick={onClose}
                className="text-xs font-semibold text-[var(--color-accent-blue)] hover:underline"
              >
                Manage collections
              </Link>
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}
