// Supabase adapter - combines all Supabase adapters into a single backend adapter

import type { BackendAdapter } from '@/adapters/types';
import { supabaseAuthAdapter } from './auth';
import {
  supabaseUserAdapter,
  supabaseFamilyAdapter,
  supabaseMembershipAdapter,
} from './family';
import { supabaseBudAdapter, supabaseConnectionAdapter } from './bud';
import { supabaseMessageAdapter, supabaseDiaryAdapter } from './messages';

export { isSupabaseConfigured } from './client';

export const supabaseAdapter: BackendAdapter = {
  auth: supabaseAuthAdapter,
  users: supabaseUserAdapter,
  families: supabaseFamilyAdapter,
  members: supabaseMembershipAdapter,
  buds: supabaseBudAdapter,
  connections: supabaseConnectionAdapter,
  messages: supabaseMessageAdapter,
  diary: supabaseDiaryAdapter,
};
