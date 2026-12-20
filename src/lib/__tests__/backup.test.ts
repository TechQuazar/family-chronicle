import { describe, it, expect, beforeEach } from 'vitest';
import {
  BACKUP_APP,
  BACKUP_VERSION,
  buildBackup,
  parseBackup,
  importBackup,
  backupCounts,
} from '@/lib/backup';
import { getFromStorage, setToStorage, STORAGE_KEYS } from '@/adapters/local/storage';

describe('backup utilities', () => {
  const now = '2026-02-01T10:00:00.000Z';

  const sampleFamily = {
    id: 'fam-1',
    name: 'Cedar Family',
    createdById: 'user-1',
    createdAt: new Date(now),
    updatedAt: new Date(now),
  };

  const sampleBud = {
    id: 'bud-1',
    familyId: 'fam-1',
    name: 'Eleanor',
    position: { x: 10, y: 20 },
    createdAt: new Date(now),
    updatedAt: new Date(now),
  };

  const sampleMember = {
    id: 'mem-1',
    familyId: 'fam-1',
    userId: 'user-1',
    role: 'owner' as const,
    joinedAt: new Date(now),
  };

  const sampleInvite = {
    id: 'inv-1',
    familyId: 'fam-1',
    email: 'rel@example.com',
    role: 'viewer' as const,
    token: 'tok-123',
    invitedBy: 'user-1',
    expiresAt: new Date('2026-02-08T10:00:00.000Z'),
    createdAt: new Date(now),
  };

  beforeEach(() => {
    localStorage.clear();
  });

  it('buildBackup exports all chronicle tables and excludes users/session', () => {
    setToStorage(STORAGE_KEYS.USERS, [{ id: 'u1', passwordHash: 'secret' }]);
    setToStorage(STORAGE_KEYS.SESSION, { token: 'live-token' });
    setToStorage(STORAGE_KEYS.FAMILIES, [sampleFamily]);
    setToStorage(STORAGE_KEYS.BUDS, [sampleBud]);
    setToStorage(STORAGE_KEYS.FAMILY_MEMBERS, [sampleMember]);
    setToStorage(STORAGE_KEYS.FAMILY_INVITES, [sampleInvite]);

    const backup = buildBackup();
    expect(backup.app).toBe(BACKUP_APP);
    expect(backup.version).toBe(BACKUP_VERSION);
    expect(backup.data.families).toHaveLength(1);
    expect(backup.data.buds).toHaveLength(1);
    expect(backup.data.familyMembers).toHaveLength(1);
    expect(backup.data.familyInvites).toHaveLength(1);
    expect('users' in backup.data).toBe(false);
    expect('session' in backup.data).toBe(false);
  });

  it('parseBackup accepts current schema backups', () => {
    const raw = JSON.stringify({
      app: BACKUP_APP,
      version: BACKUP_VERSION,
      exportedAt: now,
      data: {
        families: [sampleFamily],
        buds: [sampleBud],
        connections: [],
        messages: [],
        diary_entries: [],
        familyMembers: [sampleMember],
        familyInvites: [sampleInvite],
      },
    });

    const parsed = parseBackup(raw);
    expect(parsed.data.families).toHaveLength(1);
    expect(parsed.data.familyMembers).toHaveLength(1);
    expect(parsed.data.familyInvites).toHaveLength(1);
    expect(parsed.data.familyMembers[0].joinedAt).toBeInstanceOf(Date);
  });

  it('parseBackup accepts legacy backups omitting familyMembers and familyInvites', () => {
    const raw = JSON.stringify({
      app: BACKUP_APP,
      version: BACKUP_VERSION,
      exportedAt: now,
      data: {
        families: [sampleFamily],
        buds: [sampleBud],
        connections: [],
        messages: [],
        diary_entries: [],
      },
    });

    const parsed = parseBackup(raw);
    expect(parsed.data.familyMembers).toEqual([]);
    expect(parsed.data.familyInvites).toEqual([]);
  });

  it('parseBackup rejects invalid JSON and wrong app/version', () => {
    expect(() => parseBackup('not-json')).toThrow(/not valid JSON/i);
    expect(() => parseBackup(JSON.stringify({ app: 'other', version: 1, data: {} }))).toThrow(
      /not a Buds backup/i
    );
    expect(() => parseBackup(JSON.stringify({ app: BACKUP_APP, version: 99, data: {} }))).toThrow(
      /Unsupported backup version/i
    );
  });

  it('importBackup overwrites local storage and preserves members/invites', () => {
    const parsed = parseBackup(
      JSON.stringify({
        app: BACKUP_APP,
        version: BACKUP_VERSION,
        exportedAt: now,
        data: {
          families: [sampleFamily],
          buds: [sampleBud],
          connections: [],
          messages: [],
          diary_entries: [],
          familyMembers: [sampleMember],
          familyInvites: [sampleInvite],
        },
      })
    );

    importBackup(parsed);

    expect(getFromStorage(STORAGE_KEYS.FAMILIES)).toHaveLength(1);
    expect(getFromStorage(STORAGE_KEYS.BUDS)).toHaveLength(1);
    expect(getFromStorage(STORAGE_KEYS.FAMILY_MEMBERS)).toHaveLength(1);
    expect(getFromStorage(STORAGE_KEYS.FAMILY_INVITES)).toHaveLength(1);
  });

  it('backupCounts formats base counts and appends members/invites when present', () => {
    const baseBackup = parseBackup(
      JSON.stringify({
        app: BACKUP_APP,
        version: BACKUP_VERSION,
        exportedAt: now,
        data: {
          families: [sampleFamily],
          buds: [sampleBud],
          connections: [],
          messages: [],
          diary_entries: [],
        },
      })
    );
    expect(backupCounts(baseBackup)).toBe(
      '1 families, 1 buds, 0 connections, 0 messages, 0 diary entries'
    );

    const fullBackup = {
      ...baseBackup,
      data: {
        ...baseBackup.data,
        familyMembers: [sampleMember],
        familyInvites: [sampleInvite],
      },
    };
    expect(backupCounts(fullBackup)).toBe(
      '1 families, 1 buds, 0 connections, 0 messages, 0 diary entries, 1 members, 1 invites'
    );
  });
});
