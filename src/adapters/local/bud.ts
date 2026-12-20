// Local bud adapter

import type { BudAdapter, ConnectionAdapter } from '@/adapters/types';
import type { Bud, BudConnection, DiaryEntry, MessageToFuture, ApiResponse } from '@/types/models';
import { getFromStorage, setToStorage, generateId, STORAGE_KEYS } from './storage';

const BUDS_KEY = STORAGE_KEYS.BUDS;
const CONNECTIONS_KEY = STORAGE_KEYS.CONNECTIONS;
const MESSAGES_KEY = STORAGE_KEYS.MESSAGES;
const DIARY_KEY = STORAGE_KEYS.DIARY_ENTRIES;

export const localBudAdapter: BudAdapter = {
  async createBud(data): Promise<ApiResponse<Bud>> {
    const buds = getFromStorage<Bud[]>(BUDS_KEY) || [];
    
    const now = new Date();
    const newBud: Bud = {
      ...data,
      id: generateId(),
      createdAt: now,
      updatedAt: now,
    };

    buds.push(newBud);
    setToStorage(BUDS_KEY, buds);

    return { data: newBud };
  },

  async getBud(id): Promise<ApiResponse<Bud>> {
    const buds = getFromStorage<Bud[]>(BUDS_KEY) || [];
    const bud = buds.find(b => b.id === id);

    if (!bud) {
      return { error: { code: 'NOT_FOUND', message: 'Bud not found' } };
    }

    return { data: bud };
  },

  async getBudsByFamily(familyId): Promise<ApiResponse<Bud[]>> {
    const buds = getFromStorage<Bud[]>(BUDS_KEY) || [];
    const familyBuds = buds.filter(b => b.familyId === familyId);
    
    return { data: familyBuds };
  },

  async getBudByUserId(userId): Promise<ApiResponse<Bud | null>> {
    const buds = getFromStorage<Bud[]>(BUDS_KEY) || [];
    const bud = buds.find(b => b.userId === userId);
    
    return { data: bud || null };
  },

  async updateBud(id, data): Promise<ApiResponse<Bud>> {
    const buds = getFromStorage<Bud[]>(BUDS_KEY) || [];
    const index = buds.findIndex(b => b.id === id);

    if (index === -1) {
      return { error: { code: 'NOT_FOUND', message: 'Bud not found' } };
    }

    buds[index] = {
      ...buds[index],
      ...data,
      updatedAt: new Date(),
    };

    setToStorage(BUDS_KEY, buds);
    return { data: buds[index] };
  },

  async updateBudPosition(id, x, y): Promise<ApiResponse<Bud>> {
    const buds = getFromStorage<Bud[]>(BUDS_KEY) || [];
    const index = buds.findIndex(b => b.id === id);

    if (index === -1) {
      return { error: { code: 'NOT_FOUND', message: 'Bud not found' } };
    }

    buds[index] = {
      ...buds[index],
      position: { x, y },
      positionX: x,
      positionY: y,
      updatedAt: new Date(),
    };

    setToStorage(BUDS_KEY, buds);
    return { data: buds[index] };
  },

  async deleteBud(id): Promise<ApiResponse<void>> {
    const buds = getFromStorage<Bud[]>(BUDS_KEY) || [];
    setToStorage(BUDS_KEY, buds.filter(b => b.id !== id));

    const connections = getFromStorage<BudConnection[]>(CONNECTIONS_KEY) || [];
    setToStorage(
      CONNECTIONS_KEY,
      connections.filter(c => c.fromBudId !== id && c.toBudId !== id)
    );

    const messages = getFromStorage<MessageToFuture[]>(MESSAGES_KEY) || [];
    setToStorage(MESSAGES_KEY, messages.filter(m => m.budId !== id));

    const diaryEntries = getFromStorage<DiaryEntry[]>(DIARY_KEY) || [];
    setToStorage(DIARY_KEY, diaryEntries.filter(e => e.budId !== id));

    return { data: undefined };
  },
};

export const localConnectionAdapter: ConnectionAdapter = {
  async createConnection(data): Promise<ApiResponse<BudConnection>> {
    const connections = getFromStorage<BudConnection[]>(CONNECTIONS_KEY) || [];
    
    const newConnection: BudConnection = {
      ...data,
      id: generateId(),
      createdAt: new Date(),
    };

    connections.push(newConnection);
    setToStorage(CONNECTIONS_KEY, connections);

    return { data: newConnection };
  },

  async getConnectionsByFamily(familyId): Promise<ApiResponse<BudConnection[]>> {
    const connections = getFromStorage<BudConnection[]>(CONNECTIONS_KEY) || [];
    const familyConnections = connections.filter(c => c.familyId === familyId);
    
    return { data: familyConnections };
  },

  async deleteConnection(id): Promise<ApiResponse<void>> {
    const connections = getFromStorage<BudConnection[]>(CONNECTIONS_KEY) || [];
    const filtered = connections.filter(c => c.id !== id);
    setToStorage(CONNECTIONS_KEY, filtered);
    return { data: undefined };
  },
};
