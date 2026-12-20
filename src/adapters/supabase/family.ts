// Supabase user, family, and membership adapters

import type { UserAdapter, FamilyAdapter, MembershipAdapter } from '@/adapters/types';
import type { User, Family, FamilyMember, FamilyInvite, ApiResponse } from '@/types/models';
import { getSupabaseClient } from './client';
import {
  mapUser,
  mapFamily,
  mapFamilyMember,
  mapFamilyInvite,
  toApiError,
  type UserRow,
  type FamilyRow,
  type FamilyMemberRow,
  type FamilyInviteRow,
} from './mappers';

function generateInviteToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '');
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export const supabaseUserAdapter: UserAdapter = {
  async getUser(id): Promise<ApiResponse<User>> {
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', id)
        .single();

      if (error) {
        return { error: toApiError(error, 'NOT_FOUND') };
      }

      return { data: mapUser(data as UserRow) };
    } catch (error) {
      return { error: toApiError(error, 'USER_FETCH_ERROR') };
    }
  },

  async updateUser(id, data): Promise<ApiResponse<User>> {
    try {
      const supabase = getSupabaseClient();
      const payload: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };

      if (data.displayName !== undefined) payload.name = data.displayName;
      if (data.email !== undefined) payload.email = data.email;
      if (data.avatarUrl !== undefined) payload.avatar_url = data.avatarUrl;

      const { data: updated, error } = await supabase
        .from('users')
        .update(payload)
        .eq('id', id)
        .select('*')
        .single();

      if (error) {
        return { error: toApiError(error, 'USER_UPDATE_ERROR') };
      }

      return { data: mapUser(updated as UserRow) };
    } catch (error) {
      return { error: toApiError(error, 'USER_UPDATE_ERROR') };
    }
  },
};

export const supabaseFamilyAdapter: FamilyAdapter = {
  async createFamily(data): Promise<ApiResponse<Family>> {
    try {
      const supabase = getSupabaseClient();
      const { data: created, error } = await supabase
        .from('families')
        .insert({
          name: data.name,
          description: data.description ?? null,
          created_by: data.createdById,
        })
        .select('*')
        .single();

      if (error) {
        return { error: toApiError(error, 'FAMILY_CREATE_ERROR') };
      }

      const family = mapFamily(created as FamilyRow);

      // Ensure the creator is recorded as the owner member
      await supabase.from('family_members').upsert(
        {
          family_id: family.id,
          user_id: data.createdById,
          role: 'owner',
        },
        { onConflict: 'family_id,user_id' }
      );

      return { data: family };
    } catch (error) {
      return { error: toApiError(error, 'FAMILY_CREATE_ERROR') };
    }
  },

  async getFamily(id): Promise<ApiResponse<Family>> {
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('families')
        .select('*')
        .eq('id', id)
        .single();

      if (error) {
        return { error: toApiError(error, 'NOT_FOUND') };
      }

      return { data: mapFamily(data as FamilyRow) };
    } catch (error) {
      return { error: toApiError(error, 'FAMILY_FETCH_ERROR') };
    }
  },

  async getFamiliesByUser(userId): Promise<ApiResponse<Family[]>> {
    try {
      const supabase = getSupabaseClient();

      // Look up families through membership first, and also include any created directly by userId
      const [memberRes, ownedRes] = await Promise.all([
        supabase.from('family_members').select('family_id').eq('user_id', userId),
        supabase.from('families').select('*').eq('created_by', userId),
      ]);

      if (ownedRes.error) {
        return { error: toApiError(ownedRes.error, 'FAMILY_FETCH_ERROR') };
      }

      const familyMap = new Map<string, Family>();
      for (const row of (ownedRes.data ?? []) as FamilyRow[]) {
        familyMap.set(row.id, mapFamily(row));
      }

      if (!memberRes.error && memberRes.data && memberRes.data.length > 0) {
        const missingIds = memberRes.data
          .map(r => (r as { family_id: string }).family_id)
          .filter(id => !familyMap.has(id));

        if (missingIds.length > 0) {
          const { data: extraFamilies, error: extraError } = await supabase
            .from('families')
            .select('*')
            .in('id', missingIds);

          if (extraError) {
            return { error: toApiError(extraError, 'FAMILY_FETCH_ERROR') };
          }

          for (const row of (extraFamilies ?? []) as FamilyRow[]) {
            familyMap.set(row.id, mapFamily(row));
          }
        }
      }

      return { data: Array.from(familyMap.values()) };
    } catch (error) {
      return { error: toApiError(error, 'FAMILY_FETCH_ERROR') };
    }
  },

  async updateFamily(id, data): Promise<ApiResponse<Family>> {
    try {
      const supabase = getSupabaseClient();
      const payload: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };

      if (data.name !== undefined) payload.name = data.name;
      if (data.description !== undefined) payload.description = data.description;
      if (data.createdById !== undefined) payload.created_by = data.createdById;

      const { data: updated, error } = await supabase
        .from('families')
        .update(payload)
        .eq('id', id)
        .select('*')
        .single();

      if (error) {
        return { error: toApiError(error, 'FAMILY_UPDATE_ERROR') };
      }

      return { data: mapFamily(updated as FamilyRow) };
    } catch (error) {
      return { error: toApiError(error, 'FAMILY_UPDATE_ERROR') };
    }
  },

  async deleteFamily(id): Promise<ApiResponse<void>> {
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.from('families').delete().eq('id', id);

      if (error) {
        return { error: toApiError(error, 'FAMILY_DELETE_ERROR') };
      }

      return { data: undefined };
    } catch (error) {
      return { error: toApiError(error, 'FAMILY_DELETE_ERROR') };
    }
  },
};

export const supabaseMembershipAdapter: MembershipAdapter = {
  async getFamilyMembers(familyId): Promise<ApiResponse<FamilyMember[]>> {
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('family_members')
        .select('id, family_id, user_id, role, joined_at, users(name, email)')
        .eq('family_id', familyId)
        .order('joined_at', { ascending: true });

      if (error) {
        return { error: toApiError(error, 'MEMBER_FETCH_ERROR') };
      }

      const rows = (data ?? []) as unknown as FamilyMemberRow[];
      return { data: rows.map(mapFamilyMember) };
    } catch (error) {
      return { error: toApiError(error, 'MEMBER_FETCH_ERROR') };
    }
  },

  async createInvite(data): Promise<ApiResponse<FamilyInvite>> {
    try {
      const supabase = getSupabaseClient();
      const expiresAt = data.expiresAt ?? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      const { data: created, error } = await supabase
        .from('family_invites')
        .insert({
          family_id: data.familyId,
          email: data.email,
          role: data.role,
          token: generateInviteToken(),
          invited_by: data.invitedBy,
          expires_at: expiresAt.toISOString(),
        })
        .select('*')
        .single();

      if (error) {
        return { error: toApiError(error, 'INVITE_CREATE_ERROR') };
      }

      return { data: mapFamilyInvite(created as FamilyInviteRow) };
    } catch (error) {
      return { error: toApiError(error, 'INVITE_CREATE_ERROR') };
    }
  },

  async getFamilyInvites(familyId): Promise<ApiResponse<FamilyInvite[]>> {
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('family_invites')
        .select('*')
        .eq('family_id', familyId)
        .order('created_at', { ascending: false });

      if (error) {
        return { error: toApiError(error, 'INVITE_FETCH_ERROR') };
      }

      return { data: ((data ?? []) as FamilyInviteRow[]).map(mapFamilyInvite) };
    } catch (error) {
      return { error: toApiError(error, 'INVITE_FETCH_ERROR') };
    }
  },

  async acceptInvite(token, userId): Promise<ApiResponse<FamilyMember>> {
    try {
      const supabase = getSupabaseClient();
      const { data: inviteData, error: inviteError } = await supabase
        .from('family_invites')
        .select('*')
        .eq('token', token)
        .single();

      if (inviteError) {
        return { error: toApiError(inviteError, 'NOT_FOUND') };
      }

      const invite = mapFamilyInvite(inviteData as FamilyInviteRow);

      if (invite.acceptedAt) {
        return { error: { code: 'INVITE_ALREADY_ACCEPTED', message: 'Invite has already been accepted' } };
      }

      if (invite.expiresAt < new Date()) {
        return { error: { code: 'INVITE_EXPIRED', message: 'Invite has expired' } };
      }

      const { data: memberData, error: memberError } = await supabase
        .from('family_members')
        .upsert(
          {
            family_id: invite.familyId,
            user_id: userId,
            role: invite.role,
          },
          { onConflict: 'family_id,user_id' }
        )
        .select('*')
        .single();

      if (memberError) {
        return { error: toApiError(memberError, 'MEMBER_CREATE_ERROR') };
      }

      await supabase
        .from('family_invites')
        .update({ accepted_at: new Date().toISOString() })
        .eq('id', invite.id);

      return { data: mapFamilyMember(memberData as FamilyMemberRow) };
    } catch (error) {
      return { error: toApiError(error, 'INVITE_ACCEPT_ERROR') };
    }
  },

  async removeFamilyMember(familyId, userId): Promise<ApiResponse<void>> {
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from('family_members')
        .delete()
        .eq('family_id', familyId)
        .eq('user_id', userId);

      if (error) {
        return { error: toApiError(error, 'MEMBER_REMOVE_ERROR') };
      }

      return { data: undefined };
    } catch (error) {
      return { error: toApiError(error, 'MEMBER_REMOVE_ERROR') };
    }
  },
};
