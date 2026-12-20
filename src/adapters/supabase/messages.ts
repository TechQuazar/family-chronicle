// Supabase messages-to-future and diary adapters

import type { MessageAdapter, DiaryAdapter } from '@/adapters/types';
import type { MessageToFuture, DiaryEntry, ApiResponse } from '@/types/models';
import { getSupabaseClient } from './client';
import {
  mapMessage,
  mapDiaryEntry,
  toApiError,
  type MessageToFutureRow,
  type DiaryEntryRow,
} from './mappers';

export const supabaseMessageAdapter: MessageAdapter = {
  async createMessage(data): Promise<ApiResponse<MessageToFuture>> {
    try {
      const supabase = getSupabaseClient();
      const { data: created, error } = await supabase
        .from('messages_to_future')
        .insert({
          bud_id: data.budId,
          author_id: data.authorId,
          content: data.content,
          is_public: data.isPublic,
          unlock_at: data.unlockAt ? data.unlockAt.toISOString() : null,
          is_encrypted: data.isEncrypted ?? false,
          encryption_meta: data.encryptionMeta ?? null,
        })
        .select('*')
        .single();

      if (error) {
        return { error: toApiError(error, 'MESSAGE_CREATE_ERROR') };
      }

      return { data: mapMessage(created as MessageToFutureRow) };
    } catch (error) {
      return { error: toApiError(error, 'MESSAGE_CREATE_ERROR') };
    }
  },

  async getMessagesByBud(budId): Promise<ApiResponse<MessageToFuture[]>> {
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('messages_to_future')
        .select('*')
        .eq('bud_id', budId)
        .order('created_at', { ascending: false });

      if (error) {
        return { error: toApiError(error, 'MESSAGE_FETCH_ERROR') };
      }

      return { data: ((data ?? []) as MessageToFutureRow[]).map(mapMessage) };
    } catch (error) {
      return { error: toApiError(error, 'MESSAGE_FETCH_ERROR') };
    }
  },

  async updateMessage(id, data): Promise<ApiResponse<MessageToFuture>> {
    try {
      const supabase = getSupabaseClient();
      const payload: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };

      if (data.content !== undefined) payload.content = data.content;
      if (data.isPublic !== undefined) payload.is_public = data.isPublic;
      if (data.unlockAt !== undefined) {
        payload.unlock_at = data.unlockAt ? data.unlockAt.toISOString() : null;
      }
      if (data.isEncrypted !== undefined) payload.is_encrypted = data.isEncrypted;
      if (data.encryptionMeta !== undefined) payload.encryption_meta = data.encryptionMeta;

      const { data: updated, error } = await supabase
        .from('messages_to_future')
        .update(payload)
        .eq('id', id)
        .select('*')
        .single();

      if (error) {
        return { error: toApiError(error, 'MESSAGE_UPDATE_ERROR') };
      }

      return { data: mapMessage(updated as MessageToFutureRow) };
    } catch (error) {
      return { error: toApiError(error, 'MESSAGE_UPDATE_ERROR') };
    }
  },

  async deleteMessage(id): Promise<ApiResponse<void>> {
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.from('messages_to_future').delete().eq('id', id);

      if (error) {
        return { error: toApiError(error, 'MESSAGE_DELETE_ERROR') };
      }

      return { data: undefined };
    } catch (error) {
      return { error: toApiError(error, 'MESSAGE_DELETE_ERROR') };
    }
  },
};

export const supabaseDiaryAdapter: DiaryAdapter = {
  async createEntry(data): Promise<ApiResponse<DiaryEntry>> {
    try {
      const supabase = getSupabaseClient();
      const { data: sessionData } = await supabase.auth.getSession();
      const authorId = sessionData.session?.user?.id ?? null;

      const payload: Record<string, unknown> = {
        bud_id: data.budId,
        author_id: authorId,
        content: data.content,
        mood: data.mood ?? null,
        is_encrypted: data.isEncrypted ?? false,
        encryption_meta: data.encryptionMeta ?? null,
      };

      if (data.date) {
        payload.created_at = data.date.toISOString();
      }

      const { data: created, error } = await supabase
        .from('diary_entries')
        .insert(payload)
        .select('*')
        .single();

      if (error) {
        return { error: toApiError(error, 'DIARY_CREATE_ERROR') };
      }

      return { data: mapDiaryEntry(created as DiaryEntryRow) };
    } catch (error) {
      return { error: toApiError(error, 'DIARY_CREATE_ERROR') };
    }
  },

  async getEntriesByBud(budId): Promise<ApiResponse<DiaryEntry[]>> {
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('diary_entries')
        .select('*')
        .eq('bud_id', budId)
        .order('created_at', { ascending: false });

      if (error) {
        return { error: toApiError(error, 'DIARY_FETCH_ERROR') };
      }

      return { data: ((data ?? []) as DiaryEntryRow[]).map(mapDiaryEntry) };
    } catch (error) {
      return { error: toApiError(error, 'DIARY_FETCH_ERROR') };
    }
  },

  async getEntry(id): Promise<ApiResponse<DiaryEntry>> {
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('diary_entries')
        .select('*')
        .eq('id', id)
        .single();

      if (error) {
        return { error: toApiError(error, 'NOT_FOUND') };
      }

      return { data: mapDiaryEntry(data as DiaryEntryRow) };
    } catch (error) {
      return { error: toApiError(error, 'DIARY_FETCH_ERROR') };
    }
  },

  async updateEntry(id, data): Promise<ApiResponse<DiaryEntry>> {
    try {
      const supabase = getSupabaseClient();
      const payload: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };

      if (data.content !== undefined) payload.content = data.content;
      if (data.mood !== undefined) payload.mood = data.mood;
      if (data.isEncrypted !== undefined) payload.is_encrypted = data.isEncrypted;
      if (data.encryptionMeta !== undefined) payload.encryption_meta = data.encryptionMeta;

      const { data: updated, error } = await supabase
        .from('diary_entries')
        .update(payload)
        .eq('id', id)
        .select('*')
        .single();

      if (error) {
        return { error: toApiError(error, 'DIARY_UPDATE_ERROR') };
      }

      return { data: mapDiaryEntry(updated as DiaryEntryRow) };
    } catch (error) {
      return { error: toApiError(error, 'DIARY_UPDATE_ERROR') };
    }
  },

  async deleteEntry(id): Promise<ApiResponse<void>> {
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.from('diary_entries').delete().eq('id', id);

      if (error) {
        return { error: toApiError(error, 'DIARY_DELETE_ERROR') };
      }

      return { data: undefined };
    } catch (error) {
      return { error: toApiError(error, 'DIARY_DELETE_ERROR') };
    }
  },
};
