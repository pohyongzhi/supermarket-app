'use client';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { getUser } from './api/account';
import { useRouter } from 'next/navigation';
import type { AccountUser } from './types';

type Role = 'guest' | 'user' | 'admin';

type AuthContextValue = {
	role: Role;
	user: AccountUser | null;
	loginAs: (role: Exclude<Role, 'guest'>, user?: AccountUser | null) => void;
	logout: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
	const [role, setRole] = useState<Role>('guest');
	const [user, setUser] = useState<AccountUser | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedRole = (localStorage.getItem('role') as Role) || 'guest';
      setRole(savedRole);
      try {
        const raw = localStorage.getItem('user');
        if (raw) setUser(JSON.parse(raw));
      } catch {}
      // If we have a userId but no user profile yet, hydrate from account-service
      try {
        const uid = localStorage.getItem('userId');
        if (uid && !user) {
          getUser(uid)
            .then((u) => {
              setUser(u);
              try { localStorage.setItem('user', JSON.stringify(u)); } catch {}
              if (!savedRole || savedRole === 'guest') {
                setRole('user');
                try { localStorage.setItem('role', 'user'); } catch {}
              }
            })
            .catch(() => {});
        }
      } catch {}
    }
  }, []);

	const router = useRouter();

	const value = useMemo<AuthContextValue>(() => ({
		role,
		user,
		loginAs: (r, u) => {
			setRole(r);
			setUser(u ?? null);
			if (typeof window !== 'undefined') {
				localStorage.setItem('role', r);
				if (u) {
					localStorage.setItem('user', JSON.stringify(u));
					localStorage.setItem('userId', u.userId);
				} else {
					localStorage.removeItem('user');
					localStorage.removeItem('userId');
				}
			}
			r === 'admin' ? router.push('/admin') : router.push('/home');
		},
		logout: () => {
			setRole('guest');
			setUser(null);
			if (typeof window !== 'undefined') {
				localStorage.removeItem('role');
				localStorage.removeItem('user');
				localStorage.removeItem('userId');
			}
			router.push('/login');
		}
	}), [role, user, router]);

	return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
	const ctx = useContext(AuthContext);
	if (!ctx) throw new Error('useAuth must be used within AuthProvider');
	return ctx;
}


