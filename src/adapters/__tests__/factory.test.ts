import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getAdapter, getAdapterType, setAdapter, resetAdapter } from '@/adapters';
import { localAdapter } from '@/adapters/local';

describe('adapter factory', () => {
  beforeEach(() => {
    resetAdapter();
    vi.restoreAllMocks();
  });

  it('defaults to localAdapter when no adapter env var is set', () => {
    expect(getAdapterType()).toBe('local');
    expect(getAdapter()).toBe(localAdapter);
  });

  it('falls back to localAdapter when setAdapter("supabase") is called without Supabase env vars', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    setAdapter('supabase');

    expect(getAdapterType()).toBe('local');
    expect(getAdapter()).toBe(localAdapter);
    expect(warnSpy).toHaveBeenCalledOnce();
  });

  it('resetAdapter clears cached state and re-enables initialization warning', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    setAdapter('supabase');
    expect(warnSpy).toHaveBeenCalledTimes(1);

    resetAdapter();
    expect(getAdapterType()).toBe('local');

    setAdapter('supabase');
    expect(warnSpy).toHaveBeenCalledTimes(2);
  });
});
