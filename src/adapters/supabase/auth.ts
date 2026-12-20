// Supabase authentication adapter

import type { Session, User as SupabaseUser } from '@supabase/supabase-js';
import type { AuthAdapter } from '@/adapters/types';
import type { AuthSession, User, ApiResponse } from '@/types/models';
import { getSupabaseClient } from './client';
import { mapUser, toApiError, type UserRow } from './mappers';

function fallbackUserFromAuth(authUser: SupabaseUser): User {
  const metadata = authUser.user_metadata as Record<string, unknown> | undefined;
  const displayName =
    (typeof metadata?.display_name === 'string' && metadata.display_name) ||
    (typeof metadata?.name === 'string' && metadata.name) ||
    authUser.email?.split('@')[0] ||
    'User';
  const avatarUrl = typeof metadata?.avatar_url === 'string' ? metadata.avatar_url : undefined;
  const createdAt = authUser.created_at ? new Date(authUser.created_at) : new Date();
  const updatedAt = authUser.updated_at ? new Date(authUser.updated_at) : createdAt;

  return {
    id: authUser.id,
    email: authUser.email ?? '',
    displayName,
    avatarUrl,
    createdAt,
    updatedAt,
  };
}

async function resolveProfileUser(authUser: SupabaseUser): Promise<User> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('id', authUser.id)
    .maybeSingle();

  if (error || !data) {
    return fallbackUserFromAuth(authUser);
  }

  return mapUser(data as UserRow);
}

function toAuthSession(session: Session, user: User): AuthSession {
  const expiresAt = session.expires_at
    ? new Date(session.expires_at * 1000)
    : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  return {
    user,
    token: session.access_token,
    expiresAt,
  };
}

export const supabaseAuthAdapter: AuthAdapter = {
  async signUp({ email, password, displayName }): Promise<ApiResponse<AuthSession>> {
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            name: displayName,
            display_name: displayName,
          },
        },
      });

      if (error) {
        return { error: toApiError(error, 'SIGN_UP_ERROR') };
      }

      if (!data.user) {
        return { error: { code: 'SIGN_UP_ERROR', message: 'Failed to create user account' } };
      }

      // Best-effort profile upsert into public.users (DB triggers may already create it)
      const nowIso = new Date().toISOString();
      await supabase.from('users').upsert(
        {
          id: data.user.id,
          email: data.user.email ?? email,
          name: displayName,
          updated_at: nowIso,
        },
        { onConflict: 'id' }
      );

      if (!data.session) {
        return {
          error: {
            code: 'EMAIL_CONFIRMATION_REQUIRED',
            message: 'Please check your email to confirm your account before signing in.',
          },
        };
      }

      const user = await resolveProfileUser(data.user);
      return { data: toAuthSession(data.session, user) };
    } catch (error) {
      return { error: toApiError(error, 'SIGN_UP_ERROR') };
    }
  },

  async signIn({ email, password }): Promise<ApiResponse<AuthSession>> {
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });

      if (error) {
        return { error: toApiError(error, 'INVALID_CREDENTIALS') };
      }

      if (!data.session || !data.user) {
        return { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } };
      }

      const user = await resolveProfileUser(data.user);
      return { data: toAuthSession(data.session, user) };
    } catch (error) {
      return { error: toApiError(error, 'INVALID_CREDENTIALS') };
    }
  },

  async signOut(): Promise<ApiResponse<void>> {
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.auth.signOut();

      if (error) {
        return { error: toApiError(error, 'SIGN_OUT_ERROR') };
      }

      return { data: undefined };
    } catch (error) {
      return { error: toApiError(error, 'SIGN_OUT_ERROR') };
    }
  },

  async getCurrentSession(): Promise<ApiResponse<AuthSession | null>> {
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.auth.getSession();

      if (error) {
        return { error: toApiError(error, 'SESSION_ERROR') };
      }

      if (!data.session) {
        return { data: null };
      }

      const user = await resolveProfileUser(data.session.user);
      return { data: toAuthSession(data.session, user) };
    } catch (error) {
      return { error: toApiError(error, 'SESSION_ERROR') };
    }
  },

  onAuthStateChange(callback: (session: AuthSession | null) => void): () => void {
    const supabase = getSupabaseClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        callback(null);
        return;
      }

      // Immediately emit mapped auth user, then hydrate with profile row if different
      const fallbackUser = fallbackUserFromAuth(session.user);
      void resolveProfileUser(session.user)
        .then(user => {
          callback(toAuthSession(session, user));
        })
        .catch(() => {
          callback(toAuthSession(session, fallbackUser));
        });
    });

    return () => {
      subscription.unsubscribe();
    };
  },
};
