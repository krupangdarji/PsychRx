import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { PERMITTED_TEXTBOOKS_REGISTRY } from '@/src/data/permittedTextbooks';
import {
  checkIsUserAdmin,
  getUserPreferences,
  listAllDrugsAdmin,
  listAllEntriesAdmin,
  listAllTextbooksAdmin,
  listPublishedDrugs,
  listPublishedEntries,
  listPublishedTextbooks,
  listRevisionsAdmin,
  saveUserPreferences,
} from '@/src/lib/clinicalRepository';
import { auth, googleProvider } from '@/src/lib/firebase';
import type {
  ClinicalEntry,
  ClinicalRevision,
  DrugMonograph,
  PermittedTextbookRecord,
} from '@/src/types/clinical';

interface ClinicalContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  authError: string | null;

  loading: boolean;
  dataError: string | null;

  /** Public clinicians always see strictly published records */
  publishedDrugs: DrugMonograph[];
  publishedEntries: ClinicalEntry[];
  /** Admins additionally load all statuses (draft, pending_review, verified, published) */
  allDrugsAdmin: DrugMonograph[];
  allEntriesAdmin: ClinicalEntry[];
  textbooks: PermittedTextbookRecord[];
  revisions: ClinicalRevision[];

  favourites: string[];
  recentlyViewed: string[];
  toggleFavourite: (drugId: string) => void;
  recordRecentlyViewed: (drugId: string) => void;
  refreshData: () => Promise<void>;
}

const ClinicalContext = createContext<ClinicalContextValue | undefined>(undefined);

const LS_FAV_KEY = 'psychrx_favourites_v1';
const LS_RECENT_KEY = 'psychrx_recent_v1';
const LS_THEME_KEY = 'psychrx_theme_v1';

function readLocalList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export const ClinicalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem(LS_THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore storage errors
    }
    return 'light';
  });

  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  const [publishedDrugs, setPublishedDrugs] = useState<DrugMonograph[]>([]);
  const [publishedEntries, setPublishedEntries] = useState<ClinicalEntry[]>([]);
  const [allDrugsAdmin, setAllDrugsAdmin] = useState<DrugMonograph[]>([]);
  const [allEntriesAdmin, setAllEntriesAdmin] = useState<ClinicalEntry[]>([]);
  const [dbTextbooks, setDbTextbooks] = useState<PermittedTextbookRecord[]>([]);
  const [revisions, setRevisions] = useState<ClinicalRevision[]>([]);

  const [favourites, setFavourites] = useState<string[]>(() => readLocalList(LS_FAV_KEY));
  const [recentlyViewed, setRecentlyViewed] = useState<string[]>(() => readLocalList(LS_RECENT_KEY));

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(LS_THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        const adminStatus = await checkIsUserAdmin(
          firebaseUser.uid,
          firebaseUser.email,
          firebaseUser.emailVerified
        );
        setIsAdmin(adminStatus);
        try {
          const prefs = await getUserPreferences(firebaseUser.uid);
          if (prefs) {
            setFavourites(prefs.favourites || []);
            setRecentlyViewed(prefs.recentlyViewed || []);
          }
        } catch {
          // Fall back silently to local lists if preferences doc not yet initialized
        }
      } else {
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const refreshData = useCallback(async () => {
    setLoading(true);
    setDataError(null);
    try {
      const [pubDrugs, pubEntries, pubBooks] = await Promise.all([
        listPublishedDrugs().catch(() => []),
        listPublishedEntries().catch(() => []),
        listPublishedTextbooks().catch(() => []),
      ]);
      setPublishedDrugs(pubDrugs);
      setPublishedEntries(pubEntries);
      setDbTextbooks(pubBooks);

      if (isAdmin && user) {
        const [adminDrugs, adminEntries, adminBooks, adminRevs] = await Promise.all([
          listAllDrugsAdmin().catch(() => []),
          listAllEntriesAdmin().catch(() => []),
          listAllTextbooksAdmin().catch(() => []),
          listRevisionsAdmin().catch(() => []),
        ]);
        setAllDrugsAdmin(adminDrugs);
        setAllEntriesAdmin(adminEntries);
        if (adminBooks.length > 0) setDbTextbooks(adminBooks);
        setRevisions(adminRevs);
      } else {
        setAllDrugsAdmin([]);
        setAllEntriesAdmin([]);
        setRevisions([]);
      }
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Failed to load clinical database.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, user]);

  useEffect(() => {
    if (!authReady) return;
    void refreshData();
  }, [authReady, isAdmin, user?.uid, refreshData]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to complete sign-in.');
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const persistPrefs = useCallback(
    (nextFavs: string[], nextRecent: string[]) => {
      try {
        localStorage.setItem(LS_FAV_KEY, JSON.stringify(nextFavs));
        localStorage.setItem(LS_RECENT_KEY, JSON.stringify(nextRecent));
      } catch {
        // ignore
      }
      if (user) {
        void saveUserPreferences(user.uid, nextFavs, nextRecent, user.displayName || '').catch(
          () => {}
        );
      }
    },
    [user]
  );

  const toggleFavourite = useCallback(
    (drugId: string) => {
      setFavourites((prev) => {
        const exists = prev.includes(drugId);
        const next = exists ? prev.filter((id) => id !== drugId) : [drugId, ...prev].slice(0, 100);
        persistPrefs(next, recentlyViewed);
        return next;
      });
    },
    [persistPrefs, recentlyViewed]
  );

  const recordRecentlyViewed = useCallback(
    (drugId: string) => {
      setRecentlyViewed((prev) => {
        const next = [drugId, ...prev.filter((id) => id !== drugId)].slice(0, 30);
        persistPrefs(favourites, next);
        return next;
      });
    },
    [favourites, persistPrefs]
  );

  /** Merge default permitted textbook list with any developer-updated metadata stored in Firestore */
  const textbooks = useMemo(() => {
    const byId = new Map(dbTextbooks.map((b) => [b.id, b]));
    const merged = PERMITTED_TEXTBOOKS_REGISTRY.map((base) => {
      const override = byId.get(base.id);
      return override ? { ...base, ...override } : base;
    });
    for (const extra of dbTextbooks) {
      if (!PERMITTED_TEXTBOOKS_REGISTRY.some((b) => b.id === extra.id)) {
        merged.push(extra);
      }
    }
    return merged;
  }, [dbTextbooks]);

  const value = useMemo<ClinicalContextValue>(
    () => ({
      user,
      authReady,
      isAdmin,
      theme,
      toggleTheme,
      signInWithGoogle,
      signOutUser,
      authError,
      loading,
      dataError,
      publishedDrugs,
      publishedEntries,
      allDrugsAdmin,
      allEntriesAdmin,
      textbooks,
      revisions,
      favourites,
      recentlyViewed,
      toggleFavourite,
      recordRecentlyViewed,
      refreshData,
    }),
    [
      user,
      authReady,
      isAdmin,
      theme,
      toggleTheme,
      signInWithGoogle,
      signOutUser,
      authError,
      loading,
      dataError,
      publishedDrugs,
      publishedEntries,
      allDrugsAdmin,
      allEntriesAdmin,
      textbooks,
      revisions,
      favourites,
      recentlyViewed,
      toggleFavourite,
      recordRecentlyViewed,
      refreshData,
    ]
  );

  return <ClinicalContext.Provider value={value}>{children}</ClinicalContext.Provider>;
};

export function useClinical() {
  const ctx = useContext(ClinicalContext);
  if (!ctx) throw new Error('useClinical must be used within ClinicalProvider');
  return ctx;
}
