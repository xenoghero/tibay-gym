"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { auth, clearLocalFirestore } from "@/lib/firebase";

interface AuthState {
  /** The signed-in admin, or `null` when signed out. */
  user: User | null;
  /** `true` until Firebase has resolved the initial auth state. */
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    return onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setLoading(false);
    });
  }, []);

  const value = useMemo<AuthState>(
    () => ({ user, loading, signOut: async () => {
      await signOut(auth);
      // Cached member data must not outlive the session on a shared front-desk computer.
      await clearLocalFirestore();
      window.location.replace("/login"); // The cleared Firestore instance only works again after a reload.
    } }),
    [user, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an <AuthProvider>");
  return ctx;
}
