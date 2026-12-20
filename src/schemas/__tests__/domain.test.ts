import { describe, it, expect } from 'vitest';
import {
  createBudInputSchema,
  createConnectionInputSchema,
  createFamilyInputSchema,
  backupEnvelopeSchema,
} from '@/schemas/domain';

describe('domain schemas', () => {
  describe('createFamilyInputSchema', () => {
    it('accepts valid family input and trims whitespace', () => {
      const result = createFamilyInputSchema.safeParse({
        name: '  The Oak Family  ',
        description: '  Multi-generational chronicle  ',
        createdById: 'user-1',
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.name).toBe('The Oak Family');
        expect(result.data.description).toBe('Multi-generational chronicle');
      }
    });

    it('rejects empty or whitespace-only name', () => {
      const result = createFamilyInputSchema.safeParse({
        name: '   ',
        createdById: 'user-1',
      });
      expect(result.success).toBe(false);
    });

    it('rejects missing createdById', () => {
      const result = createFamilyInputSchema.safeParse({
        name: 'Oak Family',
        createdById: '',
      });
      expect(result.success).toBe(false);
    });
  });

  describe('createBudInputSchema', () => {
    it('accepts valid bud input with default position', () => {
      const result = createBudInputSchema.safeParse({
        familyId: 'fam-1',
        name: 'Alice',
        birthDate: '1980-05-10',
        deathDate: '2050-01-01',
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.position).toEqual({ x: 0, y: 0 });
        expect(result.data.birthDate).toBeInstanceOf(Date);
        expect(result.data.deathDate).toBeInstanceOf(Date);
      }
    });

    it('accepts deathDate equal to birthDate', () => {
      const result = createBudInputSchema.safeParse({
        familyId: 'fam-1',
        name: 'Alice',
        birthDate: '2000-01-01',
        deathDate: '2000-01-01',
      });
      expect(result.success).toBe(true);
    });

    it('rejects deathDate earlier than birthDate', () => {
      const result = createBudInputSchema.safeParse({
        familyId: 'fam-1',
        name: 'Alice',
        birthDate: '1990-06-15',
        deathDate: '1989-12-31',
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].path).toContain('deathDate');
        expect(result.error.issues[0].message).toMatch(/death date/i);
      }
    });

    it('rejects blank bud name', () => {
      const result = createBudInputSchema.safeParse({
        familyId: 'fam-1',
        name: '   ',
      });
      expect(result.success).toBe(false);
    });
  });

  describe('createConnectionInputSchema', () => {
    it('accepts valid connection between distinct buds', () => {
      const result = createConnectionInputSchema.safeParse({
        familyId: 'fam-1',
        fromBudId: 'bud-1',
        toBudId: 'bud-2',
        relationshipType: 'parent',
      });
      expect(result.success).toBe(true);
    });

    it('rejects self-connection (fromBudId === toBudId)', () => {
      const result = createConnectionInputSchema.safeParse({
        familyId: 'fam-1',
        fromBudId: 'bud-1',
        toBudId: 'bud-1',
        relationshipType: 'sibling',
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0].path).toContain('toBudId');
        expect(result.error.issues[0].message).toMatch(/itself/i);
      }
    });

    it('rejects invalid relationshipType', () => {
      const result = createConnectionInputSchema.safeParse({
        familyId: 'fam-1',
        fromBudId: 'bud-1',
        toBudId: 'bud-2',
        relationshipType: 'cousin',
      });
      expect(result.success).toBe(false);
    });
  });

  describe('backupEnvelopeSchema', () => {
    const now = '2026-01-15T12:00:00.000Z';

    it('validates a complete version 1 backup envelope', () => {
      const result = backupEnvelopeSchema.safeParse({
        app: 'buds-family-chronicle',
        schemaVersion: 1,
        exportedAt: now,
        data: {
          families: [
            {
              id: 'fam-1',
              name: 'Oak Family',
              createdById: 'user-1',
              createdAt: now,
              updatedAt: now,
            },
          ],
          buds: [
            {
              id: 'bud-1',
              familyId: 'fam-1',
              name: 'Alice',
              position: { x: 10, y: 20 },
              createdAt: now,
              updatedAt: now,
            },
          ],
          connections: [],
          messages: [],
          diary_entries: [],
          family_members: [
            {
              id: 'mem-1',
              familyId: 'fam-1',
              userId: 'user-1',
              role: 'owner',
              joinedAt: now,
            },
          ],
          family_invites: [],
        },
      });
      expect(result.success).toBe(true);
    });

    it('allows optional family_members and family_invites to be omitted', () => {
      const result = backupEnvelopeSchema.safeParse({
        schemaVersion: 1,
        exportedAt: now,
        data: {
          families: [],
          buds: [],
          connections: [],
          messages: [],
          diary_entries: [],
        },
      });
      expect(result.success).toBe(true);
    });

    it('rejects unsupported schemaVersion', () => {
      const result = backupEnvelopeSchema.safeParse({
        schemaVersion: 2,
        exportedAt: now,
        data: {
          families: [],
          buds: [],
          connections: [],
          messages: [],
          diary_entries: [],
        },
      });
      expect(result.success).toBe(false);
    });

    it('rejects envelopes containing invalid nested bud lifespan', () => {
      const result = backupEnvelopeSchema.safeParse({
        schemaVersion: 1,
        exportedAt: now,
        data: {
          families: [],
          buds: [
            {
              id: 'bud-bad',
              familyId: 'fam-1',
              name: 'Bad Dates',
              birthDate: '2020-01-01',
              deathDate: '2010-01-01',
              position: { x: 0, y: 0 },
              createdAt: now,
              updatedAt: now,
            },
          ],
          connections: [],
          messages: [],
          diary_entries: [],
        },
      });
      expect(result.success).toBe(false);
    });
  });
});
