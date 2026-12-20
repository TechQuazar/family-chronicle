// Row-to-model mappers and error normalization for the Supabase adapter

import type {
  User,
  Family,
  FamilyRole,
  FamilyMember,
  FamilyInvite,
  Bud,
  BudConnection,
  RelationshipType,
  MessageToFuture,
  DiaryEntry,
  ApiError,
} from '@/types/models';

export interface UserRow {
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface FamilyRow {
  id: string;
  name: string;
  description: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface FamilyMemberRow {
  id: string;
  family_id: string;
  user_id: string;
  role: FamilyRole;
  joined_at: string;
  users?: {
    name?: string | null;
    email?: string | null;
  } | null;
}

export interface FamilyInviteRow {
  id: string;
  family_id: string;
  email: string;
  role: FamilyRole;
  token: string;
  invited_by: string;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
}

export interface BudRow {
  id: string;
  family_id: string;
  name: string;
  bio: string | null;
  birth_date: string | null;
  death_date: string | null;
  avatar_url: string | null;
  position_x: number | null;
  position_y: number | null;
  linked_user_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface BudConnectionRow {
  id: string;
  family_id: string;
  from_bud_id: string;
  to_bud_id: string;
  type: RelationshipType;
  created_at: string;
}

export interface MessageToFutureRow {
  id: string;
  bud_id: string;
  author_id: string;
  title: string | null;
  content: string;
  is_public: boolean;
  unlock_at: string | null;
  is_encrypted: boolean | null;
  encryption_meta: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface DiaryEntryRow {
  id: string;
  bud_id: string;
  author_id: string | null;
  title: string | null;
  content: string;
  mood: string | null;
  is_encrypted: boolean | null;
  encryption_meta: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

function toDate(value: string): Date {
  return new Date(value);
}

function toOptionalDate(value: string | null | undefined): Date | undefined {
  return value ? new Date(value) : undefined;
}

export function mapUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    displayName: row.name,
    avatarUrl: row.avatar_url ?? undefined,
    createdAt: toDate(row.created_at),
    updatedAt: toDate(row.updated_at),
  };
}

export function mapFamily(row: FamilyRow): Family {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? undefined,
    createdById: row.created_by,
    createdAt: toDate(row.created_at),
    updatedAt: toDate(row.updated_at),
  };
}

export function mapFamilyMember(row: FamilyMemberRow): FamilyMember {
  return {
    id: row.id,
    familyId: row.family_id,
    userId: row.user_id,
    role: row.role,
    joinedAt: toDate(row.joined_at),
    userName: row.users?.name ?? undefined,
    userEmail: row.users?.email ?? undefined,
  };
}

export function mapFamilyInvite(row: FamilyInviteRow): FamilyInvite {
  return {
    id: row.id,
    familyId: row.family_id,
    email: row.email,
    role: row.role,
    token: row.token,
    invitedBy: row.invited_by,
    expiresAt: toDate(row.expires_at),
    acceptedAt: toOptionalDate(row.accepted_at),
    createdAt: toDate(row.created_at),
  };
}

export function mapBud(row: BudRow): Bud {
  const x = row.position_x ?? 0;
  const y = row.position_y ?? 0;
  const linkedUserId = row.linked_user_id ?? undefined;

  return {
    id: row.id,
    familyId: row.family_id,
    userId: linkedUserId,
    linkedUserId,
    name: row.name,
    bio: row.bio ?? undefined,
    birthDate: toOptionalDate(row.birth_date),
    deathDate: toOptionalDate(row.death_date),
    avatarUrl: row.avatar_url ?? undefined,
    position: { x, y },
    positionX: x,
    positionY: y,
    createdAt: toDate(row.created_at),
    updatedAt: toDate(row.updated_at),
  };
}

export function mapConnection(row: BudConnectionRow): BudConnection {
  return {
    id: row.id,
    familyId: row.family_id,
    fromBudId: row.from_bud_id,
    toBudId: row.to_bud_id,
    relationshipType: row.type,
    createdAt: toDate(row.created_at),
  };
}

export function mapMessage(row: MessageToFutureRow): MessageToFuture {
  return {
    id: row.id,
    budId: row.bud_id,
    authorId: row.author_id,
    content: row.content,
    isPublic: row.is_public,
    unlockAt: toOptionalDate(row.unlock_at),
    isEncrypted: row.is_encrypted ?? undefined,
    encryptionMeta: row.encryption_meta ?? undefined,
    createdAt: toDate(row.created_at),
    updatedAt: toDate(row.updated_at),
  };
}

export function mapDiaryEntry(row: DiaryEntryRow): DiaryEntry {
  return {
    id: row.id,
    budId: row.bud_id,
    content: row.content,
    date: toDate(row.created_at),
    mood: row.mood ?? undefined,
    isEncrypted: row.is_encrypted ?? undefined,
    encryptionMeta: row.encryption_meta ?? undefined,
    createdAt: toDate(row.created_at),
    updatedAt: toDate(row.updated_at),
  };
}

interface ErrorLike {
  code?: string;
  message?: string;
  status?: number;
}

export function toApiError(error: unknown, fallbackCode = 'SUPABASE_ERROR'): ApiError {
  if (error && typeof error === 'object') {
    const err = error as ErrorLike;
    const rawCode = typeof err.code === 'string' && err.code.length > 0 ? err.code : undefined;
    const code = rawCode === 'PGRST116' ? 'NOT_FOUND' : rawCode ?? fallbackCode;
    const message =
      typeof err.message === 'string' && err.message.length > 0
        ? err.message
        : 'An unexpected error occurred';
    return { code, message };
  }

  if (typeof error === 'string' && error.length > 0) {
    return { code: fallbackCode, message: error };
  }

  return { code: fallbackCode, message: 'An unexpected error occurred' };
}
