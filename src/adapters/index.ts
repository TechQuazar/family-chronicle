// Backend adapter factory - allows switching between different backend implementations

import type { BackendAdapter, AdapterType } from './types';
import { localAdapter } from './local';
import { supabaseAdapter, isSupabaseConfigured } from './supabase';

const SUPPORTED_ADAPTER_TYPES: ReadonlySet<AdapterType> = new Set([
  'local',
  'supabase',
  'http',
  'aws',
  'azure',
]);

let hasWarnedSupabaseUnconfigured = false;

function readEnvAdapterType(): AdapterType {
  const raw = (import.meta.env.VITE_BACKEND_ADAPTER as string | undefined)?.trim().toLowerCase();
  if (raw && SUPPORTED_ADAPTER_TYPES.has(raw as AdapterType)) {
    return raw as AdapterType;
  }
  return 'local';
}

function resolveAdapter(type: AdapterType): { adapterType: AdapterType; adapter: BackendAdapter } {
  switch (type) {
    case 'local':
      return { adapterType: 'local', adapter: localAdapter };

    case 'supabase':
      if (isSupabaseConfigured()) {
        return { adapterType: 'supabase', adapter: supabaseAdapter };
      }
      if (!hasWarnedSupabaseUnconfigured) {
        hasWarnedSupabaseUnconfigured = true;
        console.warn(
          'VITE_BACKEND_ADAPTER is set to "supabase", but VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY is missing. Falling back to local adapter.'
        );
      }
      return { adapterType: 'local', adapter: localAdapter };

    // Pluggable future adapters:
    case 'http':
      // Future: REST / GraphQL HTTP backend adapter
      console.warn('HTTP adapter not yet implemented, falling back to local adapter.');
      return { adapterType: 'local', adapter: localAdapter };

    case 'aws':
      // Future: AWS Amplify / AppSync / DynamoDB adapter
      console.warn('AWS adapter not yet implemented, falling back to local adapter.');
      return { adapterType: 'local', adapter: localAdapter };

    case 'azure':
      // Future: Azure Functions / Cosmos DB adapter
      console.warn('Azure adapter not yet implemented, falling back to local adapter.');
      return { adapterType: 'local', adapter: localAdapter };

    default:
      return { adapterType: 'local', adapter: localAdapter };
  }
}

let currentAdapterType: AdapterType | null = null;
let currentAdapter: BackendAdapter | null = null;

function ensureInitialized(): void {
  if (currentAdapter && currentAdapterType) {
    return;
  }
  const resolved = resolveAdapter(readEnvAdapterType());
  currentAdapterType = resolved.adapterType;
  currentAdapter = resolved.adapter;
}

export function getAdapter(): BackendAdapter {
  ensureInitialized();
  return currentAdapter as BackendAdapter;
}

export function getAdapterType(): AdapterType {
  ensureInitialized();
  return currentAdapterType as AdapterType;
}

export function setAdapter(type: AdapterType): void {
  const resolved = resolveAdapter(type);
  currentAdapterType = resolved.adapterType;
  currentAdapter = resolved.adapter;
}

export function resetAdapter(): void {
  currentAdapterType = null;
  currentAdapter = null;
  hasWarnedSupabaseUnconfigured = false;
}

// Re-export types
export type { BackendAdapter, AdapterType } from './types';
