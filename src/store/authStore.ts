import { create } from 'zustand';

import {
  clearAuthJwt,
  issueSevenDayJwt,
  verifyStoredJwt,
  type AuthUser,
} from '@/services/jwtService';
import { getSupabaseClient } from '@/services/supabaseClient';
import {
  checkEmailExistsInSupabase,
  syncAppUserRecord,
} from '@/services/userLibraryService';
import { usePlayerStore } from '@/store/playerStore';

export type SignInResult =
  | { status: 'signed_in'; message: string }
  | { status: 'not_found'; message: string }
  | { status: 'invalid_password'; message: string }
  | { status: 'error'; message: string };

export type SignUpResult =
  | { status: 'signed_in'; message: string }
  | { status: 'already_exists'; message: string }
  | { status: 'error'; message: string };

export interface AuthState {
  jwtToken: string | null;
  tokenExpiresAt: number | null;
  user: AuthUser | null;
  isInitialized: boolean;
  isLoading: boolean;
  initialize: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<SignInResult>;
  signUpWithEmail: (params: {
    fullName: string;
    email: string;
    password: string;
  }) => Promise<SignUpResult>;
  signOut: () => Promise<void>;
}

let initPromise: Promise<void> | null = null;
let authListenerBound = false;

function extractAuthUser(supabaseUser: {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
}): AuthUser {
  const rawName = supabaseUser.user_metadata?.full_name;
  return {
    id: supabaseUser.id,
    email: (supabaseUser.email ?? '').trim().toLowerCase(),
    fullName: typeof rawName === 'string' ? rawName.trim() : '',
  };
}

export const useAuthStore = create<AuthState>((set, get) => {
  const activateSession = async (
    accessToken: string,
    authUser: AuthUser
  ): Promise<void> => {
    await syncAppUserRecord(authUser.id, {
      email: authUser.email,
      fullName: authUser.fullName,
    });

    const verified = await issueSevenDayJwt(accessToken, authUser);
    set({
      jwtToken: verified.token,
      tokenExpiresAt: verified.expiresAt,
      user: verified.user,
    });

    await usePlayerStore.getState().syncUserIdentity(verified.user.id);
  };

  return {
    jwtToken: null,
    tokenExpiresAt: null,
    user: null,
    isInitialized: false,
    isLoading: false,

    initialize: async () => {
      if (get().isInitialized) return;
      if (initPromise) return initPromise;

      initPromise = (async () => {
        try {
          const verified = await verifyStoredJwt();
          if (verified) {
            set({
              jwtToken: verified.token,
              tokenExpiresAt: verified.expiresAt,
              user: verified.user,
              isInitialized: true,
            });
            await syncAppUserRecord(verified.user.id, {
              email: verified.user.email,
              fullName: verified.user.fullName,
            });
            await usePlayerStore.getState().syncUserIdentity(verified.user.id);
          } else {
            const supabase = getSupabaseClient();
            if (supabase) {
              const { data } = await supabase.auth.getSession();
              const session = data.session;
              if (session?.access_token && session.user) {
                await activateSession(
                  session.access_token,
                  extractAuthUser(session.user)
                );
              }
            }
            set({ isInitialized: true });
          }

          const supabase = getSupabaseClient();
          if (supabase && !authListenerBound) {
            authListenerBound = true;
            supabase.auth.onAuthStateChange((event, session) => {
              if (event === 'SIGNED_OUT') {
                void clearAuthJwt();
                set({
                  jwtToken: null,
                  tokenExpiresAt: null,
                  user: null,
                });
                return;
              }

              if (
                (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') &&
                session?.access_token &&
                session.user &&
                !get().jwtToken
              ) {
                void activateSession(
                  session.access_token,
                  extractAuthUser(session.user)
                );
              }
            });
          }
        } catch {
          set({
            jwtToken: null,
            tokenExpiresAt: null,
            user: null,
            isInitialized: true,
          });
        } finally {
          initPromise = null;
        }
      })();

      return initPromise;
    },

    signInWithEmail: async (rawEmail, password) => {
      const email = rawEmail.trim().toLowerCase();
      const supabase = getSupabaseClient();
      if (!supabase) {
        return {
          status: 'error',
          message:
            'Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.',
        };
      }

      set({ isLoading: true });
      try {
        const lookup = await checkEmailExistsInSupabase(email);
        if (lookup === 'not_found') {
          return {
            status: 'not_found',
            message:
              'This email is not registered in Supabase. Please sign up first.',
          };
        }

        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) {
          const msgLower = error.message.toLowerCase();
          if (msgLower.includes('invalid login credentials')) {
            if (lookup === 'exists') {
              return {
                status: 'invalid_password',
                message: 'Incorrect password. Please check and try again.',
              };
            }
            return {
              status: 'not_found',
              message:
                'No matching account found in Supabase or invalid credentials. If you have not signed up yet, please sign up.',
            };
          }

          return { status: 'error', message: error.message };
        }

        if (!data.session?.access_token || !data.user) {
          return {
            status: 'error',
            message: 'Unable to establish an authenticated session.',
          };
        }

        await activateSession(data.session.access_token, extractAuthUser(data.user));
        return { status: 'signed_in', message: 'Signed in successfully.' };
      } catch (err) {
        return {
          status: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to sign in. Please try again.',
        };
      } finally {
        set({ isLoading: false });
      }
    },

    signUpWithEmail: async ({ fullName, email: rawEmail, password }) => {
      const email = rawEmail.trim().toLowerCase();
      const cleanName = fullName.trim();
      const supabase = getSupabaseClient();
      if (!supabase) {
        return {
          status: 'error',
          message:
            'Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.',
        };
      }

      set({ isLoading: true });
      try {
        const lookup = await checkEmailExistsInSupabase(email);
        if (lookup === 'exists') {
          return {
            status: 'already_exists',
            message:
              'This email is already registered in Supabase. Please sign in instead.',
          };
        }

        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: cleanName,
            },
          },
        });

        if (error) {
          const msgLower = error.message.toLowerCase();
          if (
            msgLower.includes('already registered') ||
            msgLower.includes('already exists') ||
            error.code === 'user_already_exists'
          ) {
            return {
              status: 'already_exists',
              message:
                'This email is already registered in Supabase. Please sign in instead.',
            };
          }
          return { status: 'error', message: error.message };
        }

        if (
          data.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0
        ) {
          return {
            status: 'already_exists',
            message:
              'This email is already registered in Supabase. Please sign in instead.',
          };
        }

        let session = data.session;
        let user = data.user;

        // If signUp did not immediately attach a session, attempt immediate sign-in
        if (!session?.access_token) {
          const signInRes = await supabase.auth.signInWithPassword({
            email,
            password,
          });
          if (signInRes.error) {
            return {
              status: 'error',
              message: signInRes.error.message,
            };
          }
          session = signInRes.data.session;
          user = signInRes.data.user;
        }

        if (!session?.access_token || !user) {
          return {
            status: 'error',
            message: 'Unable to start an authenticated session after sign up.',
          };
        }

        await activateSession(session.access_token, extractAuthUser(user));
        return {
          status: 'signed_in',
          message: 'Account created and signed in.',
        };
      } catch (err) {
        return {
          status: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to create account. Please try again.',
        };
      } finally {
        set({ isLoading: false });
      }
    },

    signOut: async () => {
      set({ isLoading: true });
      try {
        await clearAuthJwt();
        const supabase = getSupabaseClient();
        if (supabase) {
          await supabase.auth.signOut();
        }
      } catch {
        // Ignore signOut network failures and clear local auth state regardless
      } finally {
        set({
          jwtToken: null,
          tokenExpiresAt: null,
          user: null,
          isLoading: false,
        });
      }
    },
  };
});
