// JSON backup / restore for the local (localStorage) backend.
//
// Buds stores the whole chronicle in the browser under the `buds_` prefix
// (see src/adapters/local/storage.ts). Clearing site data deletes it with
// no other copy anywhere, so this module exports everything that matters
// to a single downloadable JSON file and imports it back.
//
// Deliberately NOT exported:
// - `users`    — contains passwordHash values (demo-grade hashes); a backup
//                of the family data must never double as a credential leak.
// - `session`  — a live auth token; restoring it makes no sense.
// Families keep their `createdById`, so after importing on a fresh browser
// the user signs in with the same account and their trees reappear.

import { getFromStorage, setToStorage, STORAGE_KEYS } from '@/adapters/local/storage';
import { familyInviteSchema, familyMemberSchema } from '@/schemas/domain';
import type {
  Bud,
  BudConnection,
  DiaryEntry,
  Family,
  FamilyInvite,
  FamilyMember,
  MessageToFuture,
} from '@/types/models';
import { z } from 'zod';

export const BACKUP_VERSION = 1;
export const BACKUP_APP = 'buds-family-chronicle';

export interface BudsBackupData {
  families: Family[];
  buds: Bud[];
  connections: BudConnection[];
  messages: MessageToFuture[];
  diary_entries: DiaryEntry[];
  familyMembers: FamilyMember[];
  familyInvites: FamilyInvite[];
}

export interface BudsBackup {
  app: typeof BACKUP_APP;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  data: BudsBackupData;
}

// Storage keys, matching the constants in src/adapters/local/storage.ts
const REQUIRED_DATA_KEYS = ['families', 'buds', 'connections', 'messages', 'diary_entries'] as const;

const familyMembersArraySchema = z.array(familyMemberSchema);
const familyInvitesArraySchema = z.array(familyInviteSchema);

export function buildBackup(): BudsBackup {
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      families: getFromStorage<Family[]>(STORAGE_KEYS.FAMILIES) || [],
      buds: getFromStorage<Bud[]>(STORAGE_KEYS.BUDS) || [],
      connections: getFromStorage<BudConnection[]>(STORAGE_KEYS.CONNECTIONS) || [],
      messages: getFromStorage<MessageToFuture[]>(STORAGE_KEYS.MESSAGES) || [],
      diary_entries: getFromStorage<DiaryEntry[]>(STORAGE_KEYS.DIARY_ENTRIES) || [],
      familyMembers: getFromStorage<FamilyMember[]>(STORAGE_KEYS.FAMILY_MEMBERS) || [],
      familyInvites: getFromStorage<FamilyInvite[]>(STORAGE_KEYS.FAMILY_INVITES) || [],
    },
  };
}

export function backupFilename(now = new Date()): string {
  return `buds-backup-${now.toISOString().slice(0, 10)}.json`;
}

export function downloadBackup(): void {
  const blob = new Blob([JSON.stringify(buildBackup(), null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = backupFilename();
  a.click();
  URL.revokeObjectURL(url);
}

/** Parse and validate backup file text. Throws Error with a user-facing message. */
export function parseBackup(text: string): BudsBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON.');
  }

  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('That file is not a Buds backup.');
  }
  const backup = parsed as Record<string, unknown>;
  if (backup.app !== BACKUP_APP) {
    throw new Error('That file is not a Buds backup.');
  }
  if (backup.version !== BACKUP_VERSION) {
    throw new Error(`Unsupported backup version: ${String(backup.version)}`);
  }
  if (typeof backup.data !== 'object' || backup.data === null || Array.isArray(backup.data)) {
    throw new Error('Backup is missing its data section.');
  }

  const rawData = backup.data as Record<string, unknown>;
  for (const key of REQUIRED_DATA_KEYS) {
    if (!Array.isArray(rawData[key])) {
      throw new Error(`Backup is missing the "${key}" list.`);
    }
  }

  // Backward compatibility: older backups omit membership/invite lists, and
  // schema-envelope backups may use snake_case keys.
  const rawMembers = rawData.familyMembers ?? rawData.family_members ?? [];
  if (!Array.isArray(rawMembers)) {
    throw new Error('Backup has an invalid "familyMembers" list.');
  }
  const membersResult = familyMembersArraySchema.safeParse(rawMembers);
  if (!membersResult.success) {
    throw new Error('Backup has invalid entries in "familyMembers".');
  }

  const rawInvites = rawData.familyInvites ?? rawData.family_invites ?? [];
  if (!Array.isArray(rawInvites)) {
    throw new Error('Backup has an invalid "familyInvites" list.');
  }
  const invitesResult = familyInvitesArraySchema.safeParse(rawInvites);
  if (!invitesResult.success) {
    throw new Error('Backup has invalid entries in "familyInvites".');
  }

  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: typeof backup.exportedAt === 'string' ? backup.exportedAt : new Date().toISOString(),
    data: {
      families: rawData.families as Family[],
      buds: rawData.buds as Bud[],
      connections: rawData.connections as BudConnection[],
      messages: rawData.messages as MessageToFuture[],
      diary_entries: rawData.diary_entries as DiaryEntry[],
      familyMembers: membersResult.data as FamilyMember[],
      familyInvites: invitesResult.data as FamilyInvite[],
    },
  };
}

/** Overwrite the local chronicle with the backup's contents. */
export function importBackup(backup: BudsBackup): void {
  for (const key of REQUIRED_DATA_KEYS) {
    setToStorage(key, backup.data[key]);
  }
  setToStorage(STORAGE_KEYS.FAMILY_MEMBERS, backup.data.familyMembers ?? []);
  setToStorage(STORAGE_KEYS.FAMILY_INVITES, backup.data.familyInvites ?? []);
}

export function backupCounts(backup: BudsBackup): string {
  const d = backup.data;
  const base = `${d.families.length} families, ${d.buds.length} buds, ${d.connections.length} connections, ${d.messages.length} messages, ${d.diary_entries.length} diary entries`;
  const members = d.familyMembers?.length ?? 0;
  const invites = d.familyInvites?.length ?? 0;
  const extras: string[] = [];
  if (members > 0) extras.push(`${members} members`);
  if (invites > 0) extras.push(`${invites} invites`);
  return extras.length > 0 ? `${base}, ${extras.join(', ')}` : base;
}
