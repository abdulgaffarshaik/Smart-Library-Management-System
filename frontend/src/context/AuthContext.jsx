import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile as fbUpdateProfile,
} from 'firebase/auth';
import { apiRequest } from '../utils/api';
import { auth, googleProvider } from '../utils/firebase';

const AuthContext = createContext(null);

// Manages Firebase auth state, backend user sync, session timeout, and theme
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [summary, setSummary] = useState({
    activeLoans: 0,
    pendingFines: 0,
    unreadNotifications: 0,
  });
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState(() => localStorage.getItem('shelfdesk_theme') || 'light');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('shelfdesk_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const syncWithBackend = async (fbUser, extra = {}) => {
    const idToken = await fbUser.getIdToken();
    localStorage.setItem('shelfdesk_token', idToken);
    const data = await apiRequest('/auth/firebase', {
      method: 'POST',
      body: JSON.stringify({
        idToken,
        name: extra.name || fbUser.displayName || '',
        loginRole: extra.loginRole || undefined,
      }),
    });
    if (data.sessionToken) {
      localStorage.setItem('shelfdesk_session_id', data.sessionToken);
    }
    setUser(data.user);
    return data.user;
  };

  const refreshProfile = async () => {
    try {
      const data = await apiRequest('/auth/me');
      setUser(data.user);
      if (data.summary) setSummary(data.summary);
    } catch {
      // ignore if signed out
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        localStorage.removeItem('shelfdesk_token');
        setUser(null);
        setLoading(false);
        return;
      }
      try {
        const idToken = await fbUser.getIdToken();
        localStorage.setItem('shelfdesk_token', idToken);
        const me = await apiRequest('/auth/me');
        setUser(me.user);
        if (me.summary) setSummary(me.summary);
      } catch {
        try {
          await syncWithBackend(fbUser);
          await refreshProfile();
        } catch {
          setUser(null);
        }
      } finally {
        setLoading(false);
      }
    });
    return () => unsub();
  }, []);

  const signInWithGoogle = async (loginRole) => {
    const cred = await signInWithPopup(auth, googleProvider);
    try {
      const synced = await syncWithBackend(cred.user, { loginRole });
      await refreshProfile();
      return synced;
    } catch (err) {
      await signOut(auth);
      localStorage.removeItem('shelfdesk_token');
      throw err;
    }
  };

  const signInWithEmail = async ({ email, password, loginRole }) => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    try {
      const synced = await syncWithBackend(cred.user, { loginRole });
      await refreshProfile();
      return synced;
    } catch (err) {
      await signOut(auth);
      localStorage.removeItem('shelfdesk_token');
      throw err;
    }
  };

  const registerWithEmail = async ({ name, email, password, loginRole }) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (name?.trim()) {
      await fbUpdateProfile(cred.user, { displayName: name.trim() });
    }
    const synced = await syncWithBackend(cred.user, { name: name.trim(), loginRole });
    await refreshProfile();
    return synced;
  };

  const resetPassword = async (email) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const updateUserProfile = async (payload) => {
    const data = await apiRequest('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore if token already expired
    }
    await signOut(auth);
    localStorage.removeItem('shelfdesk_token');
    localStorage.removeItem('shelfdesk_session_id');
    setUser(null);
  };

  useEffect(() => {
    const onRevoked = () => {
      logout();
    };
    window.addEventListener('shelfdesk:session-expired', onRevoked);
    return () => window.removeEventListener('shelfdesk:session-expired', onRevoked);
  }, []);

  // Auto-logout after 15 minutes of user inactivity
  useEffect(() => {
    if (!user) return;
    let idleTimer;
    const resetIdleTimer = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        logout();
      }, 15 * 60 * 1000);
    };

    const events = ['mousemove', 'keydown', 'click', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetIdleTimer));
    resetIdleTimer();

    return () => {
      clearTimeout(idleTimer);
      events.forEach((ev) => window.removeEventListener(ev, resetIdleTimer));
    };
  }, [user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        summary,
        loading,
        theme,
        toggleTheme,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        resetPassword,
        updateUserProfile,
        refreshProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// Hook to access auth context values
export function useAuth() {
  return useContext(AuthContext);
}
