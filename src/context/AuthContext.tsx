import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, logOut, signInWithGoogle } from '../lib/firebase.ts';
import { syncSignedInUserProfile } from '../lib/firestore-service.ts';
import type { UserPrivateContact, UserProfile } from '../types/domain.ts';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  privateContact: UserPrivateContact | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  signIn: () => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateContact, setPrivateContact] = useState<UserPrivateContact | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadProfile = useCallback(async (user: User | null) => {
    if (!user) {
      setProfile(null);
      setPrivateContact(null);
      return;
    }
    try {
      const synced = await syncSignedInUserProfile(user);
      setProfile(synced.profile);
      setPrivateContact(synced.privateContact);
      setAuthError(null);
    } catch (err) {
      console.error('Failed to synchronize user profile:', err);
      setAuthError('Unable to load workspace profile. Please retry signing in.');
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      await loadProfile(user);
      setAuthReady(true);
    });
    return unsub;
  }, [loadProfile]);

  const signIn = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await signInWithGoogle();
      await loadProfile(res.user);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      console.error('Google sign-in error:', code || err);
      if (code === 'auth/popup-closed-by-user') {
        // User dismissed the popup intentionally
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `This domain (${window.location.hostname}) is not authorized in Firebase Auth. Add it under Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Sign-in popup was blocked by the browser. Please allow popups for this site and try again.');
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError('Google sign-in is not enabled for this Firebase project.');
      } else if (code === 'auth/network-request-failed') {
        setAuthError('Network error during sign-in. Check your internet connection and try again.');
      } else if (code === 'auth/cancelled-popup-request') {
        // Superseded by another sign-in request
      } else {
        setAuthError(
          code
            ? `Sign-in failed (${code}). Check the browser console for details.`
            : 'Sign-in could not be completed. Please try again.'
        );
      }
    } finally {
      setAuthBusy(false);
    }
  }, [loadProfile]);

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    try {
      await logOut();
      setProfile(null);
      setPrivateContact(null);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    await loadProfile(auth.currentUser);
  }, [loadProfile]);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        privateContact,
        authReady,
        authBusy,
        authError,
        signIn,
        signOutUser,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
