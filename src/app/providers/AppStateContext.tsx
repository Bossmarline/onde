import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

/**
 * Temporary frontend-only UI state for Stage 03 demonstrations.
 * Clearly separated from future Stage 04 Supabase Auth & persistence.
 */
interface AppStateContextValue {
  savedProblemIds: string[];
  savedSolutionIds: string[];
  savedDiscussionIds: string[];
  toggleSaveProblem: (id: string) => void;
  toggleSaveSolution: (id: string) => void;
  toggleSaveDiscussion: (id: string) => void;
  isProblemSaved: (id: string) => boolean;
  isSolutionSaved: (id: string) => boolean;
  recentSearches: string[];
  addRecentSearch: (term: string) => void;
  clearRecentSearches: () => void;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [savedProblemIds, setSavedProblemIds] = useState<string[]>(['prob-1', 'prob-3']);
  const [savedSolutionIds, setSavedSolutionIds] = useState<string[]>(['sol-1']);
  const [savedDiscussionIds, setSavedDiscussionIds] = useState<string[]>(['disc-1']);
  const [recentSearches, setRecentSearches] = useState<string[]>([
    'rainwater',
    'bus signage',
    'code review',
  ]);

  const toggleId = (setter: React.Dispatch<React.SetStateAction<string[]>>, id: string) => {
    setter((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const toggleSaveProblem = useCallback((id: string) => toggleId(setSavedProblemIds, id), []);
  const toggleSaveSolution = useCallback((id: string) => toggleId(setSavedSolutionIds, id), []);
  const toggleSaveDiscussion = useCallback(
    (id: string) => toggleId(setSavedDiscussionIds, id),
    [],
  );

  const isProblemSaved = useCallback(
    (id: string) => savedProblemIds.includes(id),
    [savedProblemIds],
  );
  const isSolutionSaved = useCallback(
    (id: string) => savedSolutionIds.includes(id),
    [savedSolutionIds],
  );

  const addRecentSearch = useCallback((term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setRecentSearches((prev) => [clean, ...prev.filter((t) => t !== clean)].slice(0, 6));
  }, []);

  const clearRecentSearches = useCallback(() => setRecentSearches([]), []);

  return (
    <AppStateContext.Provider
      value={{
        savedProblemIds,
        savedSolutionIds,
        savedDiscussionIds,
        toggleSaveProblem,
        toggleSaveSolution,
        toggleSaveDiscussion,
        isProblemSaved,
        isSolutionSaved,
        recentSearches,
        addRecentSearch,
        clearRecentSearches,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used inside AppStateProvider');
  }
  return ctx;
}
