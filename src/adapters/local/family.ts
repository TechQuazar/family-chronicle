// Local family adapter

import type { FamilyAdapter } from '@/adapters/types';
import type {
  Bud,
  BudConnection,
  DiaryEntry,
  Family,
  FamilyInvite,
  FamilyMember,
  MessageToFuture,
  ApiResponse,
} from '@/types/models';
import { getFromStorage, setToStorage, generateId, STORAGE_KEYS } from './storage';

const FAMILIES_KEY = STORAGE_KEYS.FAMILIES;
const FAMILY_MEMBERS_KEY = STORAGE_KEYS.FAMILY_MEMBERS;
const FAMILY_INVITES_KEY = STORAGE_KEYS.FAMILY_INVITES;
const BUDS_KEY = STORAGE_KEYS.BUDS;
const CONNECTIONS_KEY = STORAGE_KEYS.CONNECTIONS;
const MESSAGES_KEY = STORAGE_KEYS.MESSAGES;
const DIARY_KEY = STORAGE_KEYS.DIARY_ENTRIES;

export const localFamilyAdapter: FamilyAdapter = {
  async createFamily(data): Promise<ApiResponse<Family>> {
    const families = getFromStorage<Family[]>(FAMILIES_KEY) || [];
    
    const now = new Date();
    const newFamily: Family = {
      ...data,
      id: generateId(),
      createdAt: now,
      updatedAt: now,
    };

    families.push(newFamily);
    setToStorage(FAMILIES_KEY, families);

    const members = getFromStorage<FamilyMember[]>(FAMILY_MEMBERS_KEY) || [];
    const ownerMember: FamilyMember = {
      id: generateId(),
      familyId: newFamily.id,
      userId: newFamily.createdById,
      role: 'owner',
      joinedAt: now,
    };
    members.push(ownerMember);
    setToStorage(FAMILY_MEMBERS_KEY, members);

    return { data: newFamily };
  },

  async getFamily(id): Promise<ApiResponse<Family>> {
    const families = getFromStorage<Family[]>(FAMILIES_KEY) || [];
    const family = families.find(f => f.id === id);

    if (!family) {
      return { error: { code: 'NOT_FOUND', message: 'Family not found' } };
    }

    return { data: family };
  },

  async getFamiliesByUser(userId): Promise<ApiResponse<Family[]>> {
    const families = getFromStorage<Family[]>(FAMILIES_KEY) || [];
    const members = getFromStorage<FamilyMember[]>(FAMILY_MEMBERS_KEY) || [];
    const memberFamilyIds = new Set(
      members.filter(m => m.userId === userId).map(m => m.familyId)
    );
    const userFamilies = families.filter(
      f => f.createdById === userId || memberFamilyIds.has(f.id)
    );
    
    return { data: userFamilies };
  },

  async updateFamily(id, data): Promise<ApiResponse<Family>> {
    const families = getFromStorage<Family[]>(FAMILIES_KEY) || [];
    const index = families.findIndex(f => f.id === id);

    if (index === -1) {
      return { error: { code: 'NOT_FOUND', message: 'Family not found' } };
    }

    families[index] = {
      ...families[index],
      ...data,
      updatedAt: new Date(),
    };

    setToStorage(FAMILIES_KEY, families);
    return { data: families[index] };
  },

  async deleteFamily(id): Promise<ApiResponse<void>> {
    const buds = getFromStorage<Bud[]>(BUDS_KEY) || [];
    const familyBudIds = new Set(buds.filter(b => b.familyId === id).map(b => b.id));
    setToStorage(BUDS_KEY, buds.filter(b => b.familyId !== id));

    const connections = getFromStorage<BudConnection[]>(CONNECTIONS_KEY) || [];
    setToStorage(
      CONNECTIONS_KEY,
      connections.filter(
        c => c.familyId !== id && !familyBudIds.has(c.fromBudId) && !familyBudIds.has(c.toBudId)
      )
    );

    const messages = getFromStorage<MessageToFuture[]>(MESSAGES_KEY) || [];
    setToStorage(MESSAGES_KEY, messages.filter(m => !familyBudIds.has(m.budId)));

    const diaryEntries = getFromStorage<DiaryEntry[]>(DIARY_KEY) || [];
    setToStorage(DIARY_KEY, diaryEntries.filter(e => !familyBudIds.has(e.budId)));

    const members = getFromStorage<FamilyMember[]>(FAMILY_MEMBERS_KEY) || [];
    setToStorage(FAMILY_MEMBERS_KEY, members.filter(m => m.familyId !== id));

    const invites = getFromStorage<FamilyInvite[]>(FAMILY_INVITES_KEY) || [];
    setToStorage(FAMILY_INVITES_KEY, invites.filter(i => i.familyId !== id));

    const families = getFromStorage<Family[]>(FAMILIES_KEY) || [];
    setToStorage(FAMILIES_KEY, families.filter(f => f.id !== id));

    return { data: undefined };
  },
};
