// Zod validation schemas for Buds domain models, inputs, and backups.

import { z } from 'zod';

// Coerce Date instances or valid ISO date strings into Date objects.
const dateSchema = z.coerce.date();

const encryptionMetaSchema = z.record(z.unknown());

export const familyRoleSchema = z.enum(['owner', 'editor', 'viewer']);

export const relationshipTypeSchema = z.enum([
  'parent',
  'child',
  'spouse',
  'sibling',
]);

export const userSchema = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  displayName: z.string().min(1).max(120),
  avatarUrl: z.string().url().optional(),
  createdAt: dateSchema,
  updatedAt: dateSchema,
});

export const familySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  description: z.string().max(1000).optional(),
  createdById: z.string().min(1),
  createdAt: dateSchema,
  updatedAt: dateSchema,
});

export const familyMemberSchema = z.object({
  id: z.string().min(1),
  familyId: z.string().min(1),
  userId: z.string().min(1),
  role: familyRoleSchema,
  joinedAt: dateSchema,
  userName: z.string().min(1).max(120).optional(),
  userEmail: z.string().email().optional(),
});

export const familyInviteSchema = z.object({
  id: z.string().min(1),
  familyId: z.string().min(1),
  email: z.string().email(),
  role: familyRoleSchema,
  token: z.string().min(1),
  invitedBy: z.string().min(1),
  expiresAt: dateSchema,
  acceptedAt: dateSchema.optional(),
  createdAt: dateSchema,
});

export const budPositionSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});

const hasValidLifespan = (data: { birthDate?: Date; deathDate?: Date }) => {
  if (!data.birthDate || !data.deathDate) return true;
  return data.deathDate.getTime() >= data.birthDate.getTime();
};

const lifespanRefineMessage = {
  message: 'Death date cannot be earlier than birth date.',
  path: ['deathDate'],
};

export const budSchema = z
  .object({
    id: z.string().min(1),
    familyId: z.string().min(1),
    userId: z.string().min(1).optional(),
    linkedUserId: z.string().min(1).optional(),
    name: z.string().min(1).max(120),
    birthDate: dateSchema.optional(),
    deathDate: dateSchema.optional(),
    bio: z.string().max(2000).optional(),
    avatarUrl: z.string().url().optional(),
    position: budPositionSchema,
    positionX: z.number().finite().optional(),
    positionY: z.number().finite().optional(),
    createdAt: dateSchema,
    updatedAt: dateSchema,
  })
  .refine(hasValidLifespan, lifespanRefineMessage);

export const budConnectionSchema = z
  .object({
    id: z.string().min(1),
    familyId: z.string().min(1),
    fromBudId: z.string().min(1),
    toBudId: z.string().min(1),
    relationshipType: relationshipTypeSchema,
    createdAt: dateSchema,
  })
  .refine((c) => c.fromBudId !== c.toBudId, {
    message: 'A bud cannot be connected to itself.',
    path: ['toBudId'],
  });

export const messageToFutureSchema = z.object({
  id: z.string().min(1),
  budId: z.string().min(1),
  authorId: z.string().min(1),
  content: z.string().min(1),
  isPublic: z.boolean(),
  unlockAt: dateSchema.optional(),
  isEncrypted: z.boolean().optional(),
  encryptionMeta: encryptionMetaSchema.optional(),
  createdAt: dateSchema,
  updatedAt: dateSchema,
});

export const diaryEntrySchema = z.object({
  id: z.string().min(1),
  budId: z.string().min(1),
  content: z.string().min(1),
  date: dateSchema,
  mood: z.string().max(64).optional(),
  isEncrypted: z.boolean().optional(),
  encryptionMeta: encryptionMetaSchema.optional(),
  createdAt: dateSchema,
  updatedAt: dateSchema,
});

export const diaryAccessKeySchema = z.object({
  id: z.string().min(1),
  budId: z.string().min(1),
  grantedToUserId: z.string().min(1),
  keyHash: z.string().min(1),
  createdAt: dateSchema,
  expiresAt: dateSchema.optional(),
});

// Input validation schemas

export const createFamilyInputSchema = z.object({
  name: z.string().trim().min(1, 'Family name is required.').max(120),
  description: z.string().trim().max(1000).optional(),
  createdById: z.string().min(1),
});

export const updateFamilyInputSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(1000).optional(),
});

export const createBudInputSchema = z
  .object({
    familyId: z.string().min(1),
    userId: z.string().min(1).optional(),
    linkedUserId: z.string().min(1).optional(),
    name: z.string().trim().min(1, 'Name is required.').max(120),
    birthDate: dateSchema.optional(),
    deathDate: dateSchema.optional(),
    bio: z.string().trim().max(2000).optional(),
    avatarUrl: z.string().url().optional(),
    position: budPositionSchema.default({ x: 0, y: 0 }),
    positionX: z.number().finite().optional(),
    positionY: z.number().finite().optional(),
  })
  .refine(hasValidLifespan, lifespanRefineMessage);

export const updateBudInputSchema = z
  .object({
    userId: z.string().min(1).optional(),
    linkedUserId: z.string().min(1).optional(),
    name: z.string().trim().min(1).max(120).optional(),
    birthDate: dateSchema.optional(),
    deathDate: dateSchema.optional(),
    bio: z.string().trim().max(2000).optional(),
    avatarUrl: z.string().url().optional(),
    position: budPositionSchema.optional(),
    positionX: z.number().finite().optional(),
    positionY: z.number().finite().optional(),
  })
  .refine(hasValidLifespan, lifespanRefineMessage);

export const createConnectionInputSchema = z
  .object({
    familyId: z.string().min(1),
    fromBudId: z.string().min(1),
    toBudId: z.string().min(1),
    relationshipType: relationshipTypeSchema,
  })
  .refine((c) => c.fromBudId !== c.toBudId, {
    message: 'A bud cannot be connected to itself.',
    path: ['toBudId'],
  });

export const createMessageInputSchema = z.object({
  budId: z.string().min(1),
  authorId: z.string().min(1),
  content: z.string().trim().min(1, 'Message content is required.'),
  isPublic: z.boolean().default(false),
  unlockAt: dateSchema.optional(),
  isEncrypted: z.boolean().optional(),
  encryptionMeta: encryptionMetaSchema.optional(),
});

export const updateMessageInputSchema = z.object({
  content: z.string().trim().min(1).optional(),
  isPublic: z.boolean().optional(),
  unlockAt: dateSchema.optional(),
  isEncrypted: z.boolean().optional(),
  encryptionMeta: encryptionMetaSchema.optional(),
});

export const createDiaryEntryInputSchema = z.object({
  budId: z.string().min(1),
  content: z.string().trim().min(1, 'Diary entry content is required.'),
  date: dateSchema,
  mood: z.string().trim().max(64).optional(),
  isEncrypted: z.boolean().optional(),
  encryptionMeta: encryptionMetaSchema.optional(),
});

export const updateDiaryEntryInputSchema = z.object({
  content: z.string().trim().min(1).optional(),
  date: dateSchema.optional(),
  mood: z.string().trim().max(64).optional(),
  isEncrypted: z.boolean().optional(),
  encryptionMeta: encryptionMetaSchema.optional(),
});

// Versioned backup envelope schema

export const backupDataSchema = z.object({
  families: z.array(familySchema),
  buds: z.array(budSchema),
  connections: z.array(budConnectionSchema),
  messages: z.array(messageToFutureSchema),
  diary_entries: z.array(diaryEntrySchema),
  family_members: z.array(familyMemberSchema).optional(),
  family_invites: z.array(familyInviteSchema).optional(),
});

export const backupEnvelopeSchema = z.object({
  app: z.string().optional(),
  schemaVersion: z.literal(1),
  exportedAt: z.string().datetime({ offset: true }).or(dateSchema),
  data: backupDataSchema,
});

// Inferred types
export type CreateFamilyInput = z.infer<typeof createFamilyInputSchema>;
export type UpdateFamilyInput = z.infer<typeof updateFamilyInputSchema>;
export type CreateBudInput = z.infer<typeof createBudInputSchema>;
export type UpdateBudInput = z.infer<typeof updateBudInputSchema>;
export type CreateConnectionInput = z.infer<typeof createConnectionInputSchema>;
export type CreateMessageInput = z.infer<typeof createMessageInputSchema>;
export type UpdateMessageInput = z.infer<typeof updateMessageInputSchema>;
export type CreateDiaryEntryInput = z.infer<typeof createDiaryEntryInputSchema>;
export type UpdateDiaryEntryInput = z.infer<typeof updateDiaryEntryInputSchema>;
export type BackupEnvelope = z.infer<typeof backupEnvelopeSchema>;
