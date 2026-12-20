// Supabase bud and connection adapters

import type { BudAdapter, ConnectionAdapter } from '@/adapters/types';
import type { Bud, BudConnection, ApiResponse } from '@/types/models';
import { getSupabaseClient } from './client';
import {
  mapBud,
  mapConnection,
  toApiError,
  type BudRow,
  type BudConnectionRow,
} from './mappers';

function serializeDate(value: Date | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  return value ? value.toISOString() : null;
}

export const supabaseBudAdapter: BudAdapter = {
  async createBud(data): Promise<ApiResponse<Bud>> {
    try {
      const supabase = getSupabaseClient();
      const { data: sessionData } = await supabase.auth.getSession();
      const createdBy = sessionData.session?.user?.id ?? null;

      const positionX = data.positionX ?? data.position?.x ?? 0;
      const positionY = data.positionY ?? data.position?.y ?? 0;
      const linkedUserId = data.linkedUserId ?? data.userId ?? null;

      const { data: created, error } = await supabase
        .from('buds')
        .insert({
          family_id: data.familyId,
          name: data.name,
          bio: data.bio ?? null,
          birth_date: data.birthDate ? data.birthDate.toISOString() : null,
          death_date: data.deathDate ? data.deathDate.toISOString() : null,
          avatar_url: data.avatarUrl ?? null,
          position_x: positionX,
          position_y: positionY,
          linked_user_id: linkedUserId,
          created_by: createdBy,
        })
        .select('*')
        .single();

      if (error) {
        return { error: toApiError(error, 'BUD_CREATE_ERROR') };
      }

      return { data: mapBud(created as BudRow) };
    } catch (error) {
      return { error: toApiError(error, 'BUD_CREATE_ERROR') };
    }
  },

  async getBud(id): Promise<ApiResponse<Bud>> {
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('buds')
        .select('*')
        .eq('id', id)
        .single();

      if (error) {
        return { error: toApiError(error, 'NOT_FOUND') };
      }

      return { data: mapBud(data as BudRow) };
    } catch (error) {
      return { error: toApiError(error, 'BUD_FETCH_ERROR') };
    }
  },

  async getBudsByFamily(familyId): Promise<ApiResponse<Bud[]>> {
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('buds')
        .select('*')
        .eq('family_id', familyId)
        .order('created_at', { ascending: true });

      if (error) {
        return { error: toApiError(error, 'BUD_FETCH_ERROR') };
      }

      return { data: ((data ?? []) as BudRow[]).map(mapBud) };
    } catch (error) {
      return { error: toApiError(error, 'BUD_FETCH_ERROR') };
    }
  },

  async getBudByUserId(userId): Promise<ApiResponse<Bud | null>> {
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('buds')
        .select('*')
        .eq('linked_user_id', userId)
        .maybeSingle();

      if (error) {
        return { error: toApiError(error, 'BUD_FETCH_ERROR') };
      }

      return { data: data ? mapBud(data as BudRow) : null };
    } catch (error) {
      return { error: toApiError(error, 'BUD_FETCH_ERROR') };
    }
  },

  async updateBud(id, data): Promise<ApiResponse<Bud>> {
    try {
      const supabase = getSupabaseClient();
      const payload: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };

      if (data.name !== undefined) payload.name = data.name;
      if (data.bio !== undefined) payload.bio = data.bio;
      if (data.birthDate !== undefined) payload.birth_date = serializeDate(data.birthDate);
      if (data.deathDate !== undefined) payload.death_date = serializeDate(data.deathDate);
      if (data.avatarUrl !== undefined) payload.avatar_url = data.avatarUrl;
      if (data.familyId !== undefined) payload.family_id = data.familyId;

      if (data.linkedUserId !== undefined) {
        payload.linked_user_id = data.linkedUserId;
      } else if (data.userId !== undefined) {
        payload.linked_user_id = data.userId;
      }

      if (data.positionX !== undefined) {
        payload.position_x = data.positionX;
      } else if (data.position?.x !== undefined) {
        payload.position_x = data.position.x;
      }

      if (data.positionY !== undefined) {
        payload.position_y = data.positionY;
      } else if (data.position?.y !== undefined) {
        payload.position_y = data.position.y;
      }

      const { data: updated, error } = await supabase
        .from('buds')
        .update(payload)
        .eq('id', id)
        .select('*')
        .single();

      if (error) {
        return { error: toApiError(error, 'BUD_UPDATE_ERROR') };
      }

      return { data: mapBud(updated as BudRow) };
    } catch (error) {
      return { error: toApiError(error, 'BUD_UPDATE_ERROR') };
    }
  },

  async updateBudPosition(id, x, y): Promise<ApiResponse<Bud>> {
    try {
      const supabase = getSupabaseClient();
      const { data: updated, error } = await supabase
        .from('buds')
        .update({
          position_x: x,
          position_y: y,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select('*')
        .single();

      if (error) {
        return { error: toApiError(error, 'BUD_UPDATE_ERROR') };
      }

      return { data: mapBud(updated as BudRow) };
    } catch (error) {
      return { error: toApiError(error, 'BUD_UPDATE_ERROR') };
    }
  },

  async deleteBud(id): Promise<ApiResponse<void>> {
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.from('buds').delete().eq('id', id);

      if (error) {
        return { error: toApiError(error, 'BUD_DELETE_ERROR') };
      }

      return { data: undefined };
    } catch (error) {
      return { error: toApiError(error, 'BUD_DELETE_ERROR') };
    }
  },
};

export const supabaseConnectionAdapter: ConnectionAdapter = {
  async createConnection(data): Promise<ApiResponse<BudConnection>> {
    try {
      const supabase = getSupabaseClient();
      const { data: created, error } = await supabase
        .from('bud_connections')
        .insert({
          family_id: data.familyId,
          from_bud_id: data.fromBudId,
          to_bud_id: data.toBudId,
          type: data.relationshipType,
        })
        .select('*')
        .single();

      if (error) {
        return { error: toApiError(error, 'CONNECTION_CREATE_ERROR') };
      }

      return { data: mapConnection(created as BudConnectionRow) };
    } catch (error) {
      return { error: toApiError(error, 'CONNECTION_CREATE_ERROR') };
    }
  },

  async getConnectionsByFamily(familyId): Promise<ApiResponse<BudConnection[]>> {
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('bud_connections')
        .select('*')
        .eq('family_id', familyId)
        .order('created_at', { ascending: true });

      if (error) {
        return { error: toApiError(error, 'CONNECTION_FETCH_ERROR') };
      }

      return { data: ((data ?? []) as BudConnectionRow[]).map(mapConnection) };
    } catch (error) {
      return { error: toApiError(error, 'CONNECTION_FETCH_ERROR') };
    }
  },

  async deleteConnection(id): Promise<ApiResponse<void>> {
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.from('bud_connections').delete().eq('id', id);

      if (error) {
        return { error: toApiError(error, 'CONNECTION_DELETE_ERROR') };
      }

      return { data: undefined };
    } catch (error) {
      return { error: toApiError(error, 'CONNECTION_DELETE_ERROR') };
    }
  },
};
