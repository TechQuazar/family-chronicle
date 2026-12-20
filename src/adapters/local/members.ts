// Local family membership and invites adapter

import type { MembershipAdapter } from '@/adapters/types';
import type { ApiResponse, Family, FamilyInvite, FamilyMember, User } from '@/types/models';
import { getFromStorage, setToStorage, generateId, STORAGE_KEYS } from './storage';

const FAMILY_MEMBERS_KEY = STORAGE_KEYS.FAMILY_MEMBERS;
const FAMILY_INVITES_KEY = STORAGE_KEYS.FAMILY_INVITES;
const FAMILIES_KEY = STORAGE_KEYS.FAMILIES;
const USERS_KEY = STORAGE_KEYS.USERS;

interface StoredUser extends User {
  passwordHash: string;
}

function enrichMember(member: FamilyMember, users: StoredUser[]): FamilyMember {
  const user = users.find(u => u.id === member.userId);
  if (!user) return member;
  return {
    ...member,
    userName: user.displayName,
    userEmail: user.email,
  };
}

function generateToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${generateId()}-${generateId()}`;
}

export const localMembershipAdapter: MembershipAdapter = {
  async getFamilyMembers(familyId): Promise<ApiResponse<FamilyMember[]>> {
    const allMembers = getFromStorage<FamilyMember[]>(FAMILY_MEMBERS_KEY) || [];
    const users = getFromStorage<StoredUser[]>(USERS_KEY) || [];
    let familyMembers = allMembers.filter(m => m.familyId === familyId);

    // Fallback for pre-existing families created before membership records were introduced.
    if (familyMembers.length === 0) {
      const families = getFromStorage<Family[]>(FAMILIES_KEY) || [];
      const family = families.find(f => f.id === familyId);
      if (family) {
        const ownerMember: FamilyMember = {
          id: `owner-${family.id}-${family.createdById}`,
          familyId: family.id,
          userId: family.createdById,
          role: 'owner',
          joinedAt: family.createdAt,
        };
        allMembers.push(ownerMember);
        setToStorage(FAMILY_MEMBERS_KEY, allMembers);
        familyMembers = [ownerMember];
      }
    }

    return { data: familyMembers.map(member => enrichMember(member, users)) };
  },

  async createInvite({ familyId, email, role, invitedBy, expiresAt }): Promise<ApiResponse<FamilyInvite>> {
    const families = getFromStorage<Family[]>(FAMILIES_KEY) || [];
    if (!families.some(f => f.id === familyId)) {
      return { error: { code: 'NOT_FOUND', message: 'Family not found' } };
    }

    const invites = getFromStorage<FamilyInvite[]>(FAMILY_INVITES_KEY) || [];
    const now = new Date();
    const invite: FamilyInvite = {
      id: generateId(),
      familyId,
      email: email.trim().toLowerCase(),
      role,
      token: generateToken(),
      invitedBy,
      expiresAt: expiresAt ?? new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
      createdAt: now,
    };

    invites.push(invite);
    setToStorage(FAMILY_INVITES_KEY, invites);

    return { data: invite };
  },

  async getFamilyInvites(familyId): Promise<ApiResponse<FamilyInvite[]>> {
    const invites = getFromStorage<FamilyInvite[]>(FAMILY_INVITES_KEY) || [];
    return { data: invites.filter(i => i.familyId === familyId) };
  },

  async acceptInvite(token, userId): Promise<ApiResponse<FamilyMember>> {
    const invites = getFromStorage<FamilyInvite[]>(FAMILY_INVITES_KEY) || [];
    const inviteIndex = invites.findIndex(i => i.token === token);

    if (inviteIndex === -1) {
      return { error: { code: 'NOT_FOUND', message: 'Invite not found' } };
    }

    const invite = invites[inviteIndex];
    if (invite.acceptedAt) {
      return { error: { code: 'INVITE_ALREADY_ACCEPTED', message: 'Invite has already been accepted' } };
    }

    if (new Date(invite.expiresAt) < new Date()) {
      return { error: { code: 'INVITE_EXPIRED', message: 'Invite has expired' } };
    }

    const now = new Date();
    invites[inviteIndex] = { ...invite, acceptedAt: now };
    setToStorage(FAMILY_INVITES_KEY, invites);

    const members = getFromStorage<FamilyMember[]>(FAMILY_MEMBERS_KEY) || [];
    const users = getFromStorage<StoredUser[]>(USERS_KEY) || [];
    const existing = members.find(m => m.familyId === invite.familyId && m.userId === userId);
    if (existing) {
      return { data: enrichMember(existing, users) };
    }

    const newMember: FamilyMember = {
      id: generateId(),
      familyId: invite.familyId,
      userId,
      role: invite.role,
      joinedAt: now,
    };

    members.push(newMember);
    setToStorage(FAMILY_MEMBERS_KEY, members);

    return { data: enrichMember(newMember, users) };
  },

  async removeFamilyMember(familyId, userId): Promise<ApiResponse<void>> {
    const members = getFromStorage<FamilyMember[]>(FAMILY_MEMBERS_KEY) || [];
    const filtered = members.filter(m => !(m.familyId === familyId && m.userId === userId));
    setToStorage(FAMILY_MEMBERS_KEY, filtered);
    return { data: undefined };
  },
};
