import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  Bell,
  Bookmark,
  BookOpen,
  Clapperboard,
  Compass,
  FileEdit,
  Film,
  FolderKanban,
  HelpCircle,
  Home,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  MessageCircle,
  MessageSquare,
  Moon,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Sun,
  Trophy,
  User,
  Users,
  Video,
  X,
} from 'lucide-react';
import { ROUTES } from '@/constants';
import { useAuth } from '@/hooks/useAuth';
import { usePreferences } from '@/app/providers/PreferencesContext';
import { searchService, type UnifiedSearchResult } from '@/services';
import { resetOnboardingTour } from './OnboardingTour';
import { cn } from '@/lib/utilities';

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

interface PaletteItem {
  id: string;
  group: 'Navigation' | 'Quick Actions' | 'Problems' | 'Solutions' | 'People';
  label: string;
  subtitle?: string;
  icon: ComponentType<{ className?: string }>;
  keywords?: string;
  onSelect: () => void;
}

const EMPTY_SEARCH: UnifiedSearchResult = {
  problems: [],
  users: [],
  solutions: [],
  topics: [],
};

/**
 * Accessible native `<dialog>` Command Palette opened via Ctrl+K / ⌘+K.
 * Includes instant navigation to all user routes (zero admin links),
 * live debounced deterministic search, and quick actions.
 */
export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { preferences, updatePreferences } = usePreferences();

  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const titleId = useId();

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResults, setSearchResults] = useState<UnifiedSearchResult>(EMPTY_SEARCH);

  const openRef = useRef(open);

  useEffect(() => {
    openRef.current = open;
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      window.setTimeout(() => inputRef.current?.focus(), 0);
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Debounced live deterministic search when query has 2+ chars
  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      const clearTimer = window.setTimeout(() => {
        setSearchResults(EMPTY_SEARCH);
        setSearchLoading(false);
      }, 0);
      return () => window.clearTimeout(clearTimer);
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      setSearchLoading(true);
      void searchService
        .searchAll(trimmed, 5)
        .then((res) => {
          if (cancelled) return;
          setSearchResults(res.ok ? res.data : EMPTY_SEARCH);
        })
        .catch(() => {
          if (!cancelled) setSearchResults(EMPTY_SEARCH);
        })
        .finally(() => {
          if (!cancelled) setSearchLoading(false);
        });
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  const go = useCallback(
    (path: string) => {
      onClose();
      setQuery('');
      navigate(path);
    },
    [navigate, onClose],
  );

  const navItems = useMemo<PaletteItem[]>(
    () => [
      { id: 'nav-home', group: 'Navigation', label: 'Home', subtitle: 'Personalized feed', icon: Home, onSelect: () => go(ROUTES.HOME) },
      { id: 'nav-reels', group: 'Navigation', label: 'Reels', subtitle: 'Short-form vertical videos', icon: Film, keywords: 'video shorts clips feed', onSelect: () => go(ROUTES.REELS) },
      { id: 'nav-explore', group: 'Navigation', label: 'Explore', subtitle: 'Trending & discovery', icon: Compass, onSelect: () => go(ROUTES.EXPLORE) },
      { id: 'nav-problems', group: 'Navigation', label: 'Problems', subtitle: 'Browse open problems', icon: HelpCircle, onSelect: () => go(ROUTES.PROBLEMS) },
      { id: 'nav-create', group: 'Navigation', label: 'Create Post', subtitle: 'Share a new problem', icon: Plus, keywords: 'new ask post wizard', onSelect: () => go(ROUTES.PROBLEMS_CREATE) },
      { id: 'nav-upload-video', group: 'Navigation', label: 'Upload Video', subtitle: 'Publish a full-length video', icon: Video, keywords: 'video upload post media creator', onSelect: () => go(ROUTES.UPLOAD_VIDEO) },
      { id: 'nav-create-reel', group: 'Navigation', label: 'Create Reel', subtitle: 'Post a short vertical reel', icon: Clapperboard, keywords: 'reel short clip upload creator', onSelect: () => go(ROUTES.CREATE_REEL) },
      { id: 'nav-solutions', group: 'Navigation', label: 'Solutions', subtitle: 'Community solutions', icon: Lightbulb, onSelect: () => go(ROUTES.SOLUTIONS) },
      { id: 'nav-communities', group: 'Navigation', label: 'Communities', subtitle: 'Topic groups', icon: Users, onSelect: () => go(ROUTES.COMMUNITIES) },
      { id: 'nav-discussions', group: 'Navigation', label: 'Discussions', subtitle: 'Open threads', icon: MessageCircle, onSelect: () => go(ROUTES.DISCUSSIONS) },
      { id: 'nav-challenges', group: 'Navigation', label: 'Challenges', subtitle: 'Solve & compete', icon: Trophy, onSelect: () => go(ROUTES.CHALLENGES) },
      { id: 'nav-collaborate', group: 'Navigation', label: 'Collaborate', subtitle: 'Find teammates', icon: Users, onSelect: () => go(ROUTES.COLLABORATE) },
      { id: 'nav-projects', group: 'Navigation', label: 'Projects', subtitle: 'Collaborative builds', icon: FolderKanban, onSelect: () => go(ROUTES.PROJECTS) },
      { id: 'nav-leaderboard', group: 'Navigation', label: 'Leaderboard', subtitle: 'Top contributors', icon: Award, onSelect: () => go(ROUTES.LEADERBOARD) },
      { id: 'nav-saved', group: 'Navigation', label: 'Saved', subtitle: 'Bookmarks & collections', icon: Bookmark, onSelect: () => go(ROUTES.SAVED) },
      { id: 'nav-drafts', group: 'Navigation', label: 'Drafts', subtitle: 'Unpublished posts', icon: FileEdit, onSelect: () => go(ROUTES.DRAFTS) },
      { id: 'nav-dashboard', group: 'Navigation', label: 'Dashboard', subtitle: 'Your metrics & activity', icon: LayoutDashboard, onSelect: () => go(ROUTES.DASHBOARD) },
      { id: 'nav-knowledge', group: 'Navigation', label: 'Knowledge Library', subtitle: 'Accepted solutions archive', icon: BookOpen, onSelect: () => go(ROUTES.KNOWLEDGE) },
      { id: 'nav-messages', group: 'Navigation', label: 'Messages', subtitle: 'Direct inbox', icon: MessageSquare, onSelect: () => go(ROUTES.MESSAGES) },
      { id: 'nav-notifications', group: 'Navigation', label: 'Notifications', subtitle: 'Alerts & updates', icon: Bell, onSelect: () => go(ROUTES.NOTIFICATIONS) },
      { id: 'nav-settings', group: 'Navigation', label: 'Settings', subtitle: 'Account, theme & privacy', icon: Settings, onSelect: () => go(ROUTES.SETTINGS) },
    ],
    [go],
  );

  const actionItems = useMemo<PaletteItem[]>(() => {
    const isDark = preferences.theme === 'dark';
    const actions: PaletteItem[] = [
      {
        id: 'act-theme',
        group: 'Quick Actions',
        label: isDark ? 'Switch to Light theme' : 'Switch to Dark theme',
        subtitle: `Current: ${preferences.theme}`,
        icon: isDark ? Sun : Moon,
        keywords: 'theme mode dark light appearance',
        onSelect: () => {
          void updatePreferences({ theme: isDark ? 'light' : 'dark' });
          onClose();
          setQuery('');
        },
      },
      {
        id: 'act-tour',
        group: 'Quick Actions',
        label: 'Replay Onboarding Tour',
        subtitle: 'Walk through key CrowdSolve features',
        icon: RotateCcw,
        keywords: 'guide help tutorial tour',
        onSelect: () => {
          onClose();
          setQuery('');
          resetOnboardingTour();
        },
      },
    ];

    if (user) {
      actions.push({
        id: 'act-signout',
        group: 'Quick Actions',
        label: 'Sign Out',
        subtitle: user.email ?? 'End your session',
        icon: LogOut,
        keywords: 'logout exit account',
        onSelect: () => {
          onClose();
          setQuery('');
          void signOut().then(() => navigate(ROUTES.LANDING));
        },
      });
    }

    return actions;
  }, [preferences.theme, updatePreferences, onClose, user, signOut, navigate]);

  const items = useMemo<PaletteItem[]>(() => {
    const needle = query.trim().toLowerCase();
    const matchText = (item: PaletteItem) => {
      if (!needle) return true;
      return (
        item.label.toLowerCase().includes(needle) ||
        (item.subtitle?.toLowerCase().includes(needle) ?? false) ||
        (item.keywords?.toLowerCase().includes(needle) ?? false)
      );
    };

    const filteredNav = navItems.filter(matchText);
    const filteredActions = actionItems.filter(matchText);

    const liveItems: PaletteItem[] = [
      ...searchResults.problems.map((p) => ({
        id: `prob-${p.id}`,
        group: 'Problems' as const,
        label: p.title,
        subtitle: `${p.category_name} • @${p.author_username}`,
        icon: HelpCircle,
        onSelect: () => go(`/problem/${p.id}`),
      })),
      ...searchResults.solutions.map((s) => ({
        id: `sol-${s.id}`,
        group: 'Solutions' as const,
        label: s.title,
        subtitle: `Solution to ${s.problem_title}`,
        icon: Lightbulb,
        onSelect: () => go(`/problem/${s.problem_id}`),
      })),
      ...searchResults.users.map((u) => ({
        id: `usr-${u.id}`,
        group: 'People' as const,
        label: u.display_name,
        subtitle: `@${u.username}`,
        icon: User,
        onSelect: () => go(`/profile/${u.username}`),
      })),
    ];

    return [...liveItems, ...filteredNav, ...filteredActions];
  }, [query, navItems, actionItems, searchResults, go]);

  const safeActiveIndex = items.length === 0 ? -1 : Math.min(activeIndex, items.length - 1);

  const handleInputKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (items.length === 0) return;
      setActiveIndex((prev) => (prev + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (items.length === 0) return;
      setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
    } else if (e.key === 'Enter') {
      const selected = safeActiveIndex >= 0 ? items[safeActiveIndex] : undefined;
      if (selected) {
        e.preventDefault();
        selected.onSelect();
      } else if (query.trim()) {
        e.preventDefault();
        go(`${ROUTES.SEARCH}?q=${encodeURIComponent(query.trim())}`);
      }
    }
  };

  // Group items while preserving flat index
  const grouped = useMemo(() => {
    const map = new Map<PaletteItem['group'], Array<{ item: PaletteItem; index: number }>>();
    items.forEach((item, index) => {
      const arr = map.get(item.group) ?? [];
      arr.push({ item, index });
      map.set(item.group, arr);
    });
    return Array.from(map.entries());
  }, [items]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={() => {
        if (openRef.current) {
          onClose();
        }
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          onClose();
        }
      }}
      className="cs-floating-glass m-auto mt-[10dvh] w-[min(94dvw,38rem)] overflow-hidden rounded-[var(--radius-xl)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-0 text-[var(--color-text-primary)] shadow-[var(--shadow-lg)] backdrop:bg-black/45 backdrop:backdrop-blur-[2px]"
    >
      <h2 id={titleId} className="sr-only">
        Command Palette
      </h2>

      <div className="flex items-center gap-2.5 border-b border-[var(--color-border-subtle)] px-4 py-3">
        <Search className="h-4.5 w-4.5 shrink-0 text-[var(--color-text-muted)]" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={
            safeActiveIndex >= 0 && items[safeActiveIndex]
              ? `${listId}-${items[safeActiveIndex].id}`
              : undefined
          }
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={handleInputKeyDown}
          placeholder="Search problems, people, or jump to a page..."
          className="h-9 min-w-0 flex-1 bg-transparent text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setActiveIndex(0);
            }}
            aria-label="Clear command query"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        <kbd className="hidden shrink-0 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--color-text-muted)] sm:inline-block">
          Esc
        </kbd>
      </div>

      <div
        id={listId}
        role="listbox"
        aria-label="Command palette results"
        className="max-h-[min(60dvh,26rem)] overflow-y-auto p-2"
      >
        {searchLoading && (
          <p className="px-3 py-2 text-xs text-[var(--color-text-muted)]">Searching...</p>
        )}

        {items.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <p className="text-sm font-medium text-[var(--color-text-secondary)]">
              No matching pages or results
            </p>
            {query.trim() && (
              <button
                type="button"
                onClick={() => go(`${ROUTES.SEARCH}?q=${encodeURIComponent(query.trim())}`)}
                className="mt-2 min-h-[36px] cursor-pointer rounded-full bg-[var(--color-accent-blue-soft)] px-4 text-xs font-semibold text-[var(--color-accent-blue)] hover:underline"
              >
                Search CrowdSolve for &ldquo;{query.trim()}&rdquo;
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {grouped.map(([group, entries]) => (
              <div key={group} className="flex flex-col gap-0.5">
                <p className="px-2.5 pb-1 pt-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  {group}
                </p>
                {entries.map(({ item, index }) => {
                  const Icon = item.icon;
                  const active = index === safeActiveIndex;
                  return (
                    <button
                      key={item.id}
                      id={`${listId}-${item.id}`}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={item.onSelect}
                      className={cn(
                        'flex min-h-[42px] w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors motion-reduce:transition-none',
                        active
                          ? 'bg-[var(--color-accent-blue-soft)] text-[var(--color-accent-blue)]'
                          : 'text-[var(--color-text-primary)] hover:bg-[var(--color-surface-muted)]',
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-medium">{item.label}</p>
                        {item.subtitle && (
                          <p className="truncate text-[11.5px] text-[var(--color-text-muted)]">
                            {item.subtitle}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)]/60 px-4 py-2 text-[11px] text-[var(--color-text-muted)]">
        <span className="flex items-center gap-3">
          <span>↑↓ Navigate</span>
          <span>↵ Open</span>
          <span>Esc Close</span>
        </span>
        <span className="hidden sm:inline">Ctrl+K / ⌘+K</span>
      </div>
    </dialog>
  );
}
