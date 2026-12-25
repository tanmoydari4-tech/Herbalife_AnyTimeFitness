import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { auth, BOOTSTRAP_ADMIN_EMAIL } from '../firebase';
import {
  Language,
  MemberProfile,
  UserRoleType,
  PortalRole,
  AdminSettings,
  DEFAULT_ADMIN_SETTINGS,
  NotificationItem,
} from '../types';
import {
  getAdminSettings,
  getOrCreateProfile,
  listMemberNotifications,
} from '../services/firestoreService';
import { apiGetMemberBundle } from '../services/portalApi';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

export interface LocalSessionState {
  token: string;
  role: 'member' | 'coach_admin';
  profile: MemberProfile;
  coachUserId?: string;
}

interface AppContextValue {
  user: User | null;
  isAuthenticated: boolean;
  authSource: 'firebase' | 'local' | null;
  authReady: boolean;
  profile: MemberProfile | null;
  role: UserRoleType;
  portalRole: PortalRole;
  isMainAdmin: boolean;
  isCoachAdmin: boolean;
  isAdmin: boolean;
  coachUserId?: string;
  language: Language;
  setLanguage: (lang: Language) => void;
  settings: AdminSettings;
  refreshSettings: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  setLocalSession: (session: LocalSessionState | null) => Promise<void>;
  updateLocalProfile: (nextProfile: MemberProfile) => void;
  getBearerToken: () => Promise<string | null>;
  notifications: NotificationItem[];
  setNotifications: React.Dispatch<React.SetStateAction<NotificationItem[]>>;
  refreshNotifications: () => Promise<void>;
  unreadCount: number;
  logout: () => Promise<void>;
  toast: ToastMessage | null;
  showToast: (text: string, type?: 'success' | 'error' | 'info') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  // Bearer session for Email/Password Members & Coach Admins is held ONLY in React memory.
  const [localSession, setLocalSessionState] = useState<LocalSessionState | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [fbProfile, setFbProfile] = useState<MemberProfile | null>(null);
  const [fbRole, setFbRole] = useState<UserRoleType>('member');
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('hc_lang');
    return saved === 'bn' ? 'bn' : 'en';
  });
  const [settings, setSettings] = useState<AdminSettings>(DEFAULT_ADMIN_SETTINGS);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((text: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now();
    setToast({ id, type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4200);
  }, []);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('hc_lang', lang);
  }, []);

  const refreshSettings = useCallback(async () => {
    const loaded = await getAdminSettings();
    setSettings(loaded);
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (localSession) {
      try {
        const bundle = await apiGetMemberBundle(localSession.token);
        setNotifications(bundle.notifications || []);
      } catch {
        // Ignore transient errors
      }
      return;
    }
    if (!auth.currentUser) {
      setNotifications([]);
      return;
    }
    try {
      const items = await listMemberNotifications(auth.currentUser.uid);
      setNotifications(items);
    } catch {
      // Ignore if rules/user not yet initialized
    }
  }, [localSession]);

  const loadUserProfile = useCallback(
    async (firebaseUser: User, currentSettings: AdminSettings) => {
      try {
        const res = await getOrCreateProfile({
          uid: firebaseUser.uid,
          email: firebaseUser.email || '',
          fullName: firebaseUser.displayName || undefined,
          photoUrl: firebaseUser.photoURL || undefined,
          requireApproval: currentSettings.requireMemberApproval,
        });
        setFbProfile(res.profile);
        setFbRole(res.role);
      } catch (err) {
        console.error('Failed loading member profile:', err);
        const isBoot =
          (firebaseUser.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
        setFbRole(isBoot ? 'admin' : 'member');
      }
    },
    [],
  );

  const refreshProfile = useCallback(async () => {
    if (localSession) return;
    if (!auth.currentUser) return;
    await loadUserProfile(auth.currentUser, settings);
  }, [loadUserProfile, settings, localSession]);

  const setLocalSession = useCallback(async (session: LocalSessionState | null) => {
    if (session && auth.currentUser) {
      try {
        await signOut(auth);
      } catch {
        // noop
      }
    }
    setLocalSessionState(session);
    if (!session) {
      setNotifications([]);
    }
  }, []);

  const updateLocalProfile = useCallback((nextProfile: MemberProfile) => {
    setLocalSessionState((prev) => (prev ? { ...prev, profile: nextProfile } : prev));
  }, []);

  const getBearerToken = useCallback(async (): Promise<string | null> => {
    if (localSession) return localSession.token;
    if (auth.currentUser) {
      return await auth.currentUser.getIdToken();
    }
    return null;
  }, [localSession]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      const loadedSettings = await getAdminSettings();
      if (active) setSettings(loadedSettings);

      const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
        if (!active) return;
        setUser(firebaseUser);
        if (firebaseUser) {
          setLocalSessionState(null);
          await loadUserProfile(firebaseUser, loadedSettings);
          try {
            const notifs = await listMemberNotifications(firebaseUser.uid);
            if (active) setNotifications(notifs);
          } catch {
            // noop
          }
        } else {
          setFbProfile(null);
          setFbRole('member');
        }
        setAuthReady(true);
      });
      return unsub;
    };

    let unsubFn: (() => void) | undefined;
    init().then((fn) => {
      unsubFn = fn;
    });

    return () => {
      active = false;
      if (unsubFn) unsubFn();
    };
  }, [loadUserProfile]);

  const logout = useCallback(async () => {
    setLocalSessionState(null);
    if (auth.currentUser) {
      await signOut(auth);
    }
    setFbProfile(null);
    setFbRole('member');
    setNotifications([]);
    showToast(language === 'bn' ? 'সফলভাবে সাইন আউট হয়েছে।' : 'Signed out securely.', 'info');
  }, [language, showToast]);

  const authSource: 'firebase' | 'local' | null = localSession
    ? 'local'
    : user
      ? 'firebase'
      : null;

  const isAuthenticated = Boolean(localSession || user);
  const profile = localSession ? localSession.profile : fbProfile;

  let portalRole: PortalRole = 'member';
  if (localSession) {
    portalRole = localSession.role;
  } else if (user) {
    const isBootstrapMain =
      (user.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
    if (isBootstrapMain) {
      portalRole = 'main_admin';
    } else if (fbRole === 'admin') {
      portalRole = 'coach_admin';
    }
  }

  const isMainAdmin = portalRole === 'main_admin';
  const isCoachAdmin = portalRole === 'coach_admin';
  const isAdmin = isMainAdmin || isCoachAdmin;
  const role: UserRoleType = isAdmin ? 'admin' : 'member';
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <AppContext.Provider
      value={{
        user,
        isAuthenticated,
        authSource,
        authReady,
        profile,
        role,
        portalRole,
        isMainAdmin,
        isCoachAdmin,
        isAdmin,
        coachUserId: localSession?.coachUserId,
        language,
        setLanguage,
        settings,
        refreshSettings,
        refreshProfile,
        setLocalSession,
        updateLocalProfile,
        getBearerToken,
        notifications,
        setNotifications,
        refreshNotifications,
        unreadCount,
        logout,
        toast,
        showToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
