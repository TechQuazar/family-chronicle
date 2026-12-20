import { describe, it, expect, beforeEach } from 'vitest';
import { localAdapter } from '@/adapters/local';

describe('localAdapter', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe('auth', () => {
    it('signs up, retrieves session, signs out, and signs back in', async () => {
      const signUpRes = await localAdapter.auth.signUp({
        email: 'alice@example.com',
        password: 'password123',
        displayName: 'Alice',
      });
      expect(signUpRes.error).toBeUndefined();
      expect(signUpRes.data?.user.email).toBe('alice@example.com');
      expect(signUpRes.data?.token).toBeTruthy();

      const sessionRes = await localAdapter.auth.getCurrentSession();
      expect(sessionRes.data?.user.id).toBe(signUpRes.data?.user.id);

      const signOutRes = await localAdapter.auth.signOut();
      expect(signOutRes.error).toBeUndefined();

      const afterSignOut = await localAdapter.auth.getCurrentSession();
      expect(afterSignOut.data).toBeNull();

      const signInRes = await localAdapter.auth.signIn({
        email: 'alice@example.com',
        password: 'password123',
      });
      expect(signInRes.error).toBeUndefined();
      expect(signInRes.data?.user.displayName).toBe('Alice');
    });

    it('rejects duplicate signUp and invalid signIn credentials', async () => {
      await localAdapter.auth.signUp({
        email: 'dup@example.com',
        password: 'secret',
        displayName: 'Dup',
      });

      const dupRes = await localAdapter.auth.signUp({
        email: 'dup@example.com',
        password: 'other',
        displayName: 'Dup2',
      });
      expect(dupRes.error?.code).toBe('USER_EXISTS');

      const badSignIn = await localAdapter.auth.signIn({
        email: 'dup@example.com',
        password: 'wrong',
      });
      expect(badSignIn.error?.code).toBe('INVALID_CREDENTIALS');
    });
  });

  describe('families', () => {
    it('creates a family with an auto-created owner member, updates, lists, and cascade deletes', async () => {
      const user = (
        await localAdapter.auth.signUp({
          email: 'owner@example.com',
          password: 'pw',
          displayName: 'Owner',
        })
      ).data!.user;

      const created = await localAdapter.families.createFamily({
        name: 'Maple Family',
        description: 'First tree',
        createdById: user.id,
      });
      expect(created.data).toBeDefined();
      const familyId = created.data!.id;

      // Auto-created owner member
      const members = await localAdapter.members.getFamilyMembers(familyId);
      expect(members.data).toHaveLength(1);
      expect(members.data![0].userId).toBe(user.id);
      expect(members.data![0].role).toBe('owner');
      expect(members.data![0].userName).toBe('Owner');

      // getFamiliesByUser
      const list = await localAdapter.families.getFamiliesByUser(user.id);
      expect(list.data).toHaveLength(1);
      expect(list.data![0].id).toBe(familyId);

      // updateFamily
      const updated = await localAdapter.families.updateFamily(familyId, {
        name: 'Maple Chronicle',
      });
      expect(updated.data?.name).toBe('Maple Chronicle');

      // Seed related entities for cascade delete verification
      const bud1 = (
        await localAdapter.buds.createBud({
          familyId,
          name: 'Bud One',
          position: { x: 0, y: 0 },
        })
      ).data!;
      const bud2 = (
        await localAdapter.buds.createBud({
          familyId,
          name: 'Bud Two',
          position: { x: 100, y: 0 },
        })
      ).data!;
      await localAdapter.connections.createConnection({
        familyId,
        fromBudId: bud1.id,
        toBudId: bud2.id,
        relationshipType: 'parent',
      });
      await localAdapter.messages.createMessage({
        budId: bud1.id,
        authorId: user.id,
        content: 'Hello future',
        isPublic: true,
      });
      await localAdapter.diary.createEntry({
        budId: bud1.id,
        content: 'Today was sunny',
        date: new Date('2026-01-01'),
      });
      await localAdapter.members.createInvite({
        familyId,
        email: 'guest@example.com',
        role: 'viewer',
        invitedBy: user.id,
      });

      // Delete family and verify cascade
      const delRes = await localAdapter.families.deleteFamily(familyId);
      expect(delRes.error).toBeUndefined();

      expect((await localAdapter.families.getFamily(familyId)).error?.code).toBe('NOT_FOUND');
      expect((await localAdapter.buds.getBudsByFamily(familyId)).data).toHaveLength(0);
      expect((await localAdapter.connections.getConnectionsByFamily(familyId)).data).toHaveLength(0);
      expect((await localAdapter.messages.getMessagesByBud(bud1.id)).data).toHaveLength(0);
      expect((await localAdapter.diary.getEntriesByBud(bud1.id)).data).toHaveLength(0);
      expect((await localAdapter.members.getFamilyMembers(familyId)).data).toHaveLength(0);
      expect((await localAdapter.members.getFamilyInvites(familyId)).data).toHaveLength(0);
    });
  });

  describe('members & invites', () => {
    it('creates an invite, accepts it once, rejects reuse, and removes a member', async () => {
      const owner = (
        await localAdapter.auth.signUp({
          email: 'o@example.com',
          password: 'pw',
          displayName: 'Owner',
        })
      ).data!.user;
      const guest = (
        await localAdapter.auth.signUp({
          email: 'g@example.com',
          password: 'pw',
          displayName: 'Guest',
        })
      ).data!.user;

      const family = (
        await localAdapter.families.createFamily({
          name: 'Pine Family',
          createdById: owner.id,
        })
      ).data!;

      const inviteRes = await localAdapter.members.createInvite({
        familyId: family.id,
        email: 'G@Example.com',
        role: 'editor',
        invitedBy: owner.id,
      });
      expect(inviteRes.data?.email).toBe('g@example.com');
      const token = inviteRes.data!.token;

      const acceptRes = await localAdapter.members.acceptInvite(token, guest.id);
      expect(acceptRes.error).toBeUndefined();
      expect(acceptRes.data?.userId).toBe(guest.id);
      expect(acceptRes.data?.role).toBe('editor');

      // Invite marked accepted
      const invites = await localAdapter.members.getFamilyInvites(family.id);
      expect(invites.data![0].acceptedAt).toBeInstanceOf(Date);

      // Reject reuse
      const reuseRes = await localAdapter.members.acceptInvite(token, guest.id);
      expect(reuseRes.error?.code).toBe('INVITE_ALREADY_ACCEPTED');

      // Member appears in list
      const membersBefore = await localAdapter.members.getFamilyMembers(family.id);
      expect(membersBefore.data).toHaveLength(2);

      // Remove member
      await localAdapter.members.removeFamilyMember(family.id, guest.id);
      const membersAfter = await localAdapter.members.getFamilyMembers(family.id);
      expect(membersAfter.data).toHaveLength(1);
      expect(membersAfter.data![0].userId).toBe(owner.id);
    });
  });

  describe('buds & connections', () => {
    it('creates, updates, repositions, connects, and cascade deletes a bud', async () => {
      const fam = (
        await localAdapter.families.createFamily({
          name: 'Birch Family',
          createdById: 'u1',
        })
      ).data!;

      const parent = (
        await localAdapter.buds.createBud({
          familyId: fam.id,
          name: 'Parent',
          position: { x: 10, y: 20 },
        })
      ).data!;
      const child = (
        await localAdapter.buds.createBud({
          familyId: fam.id,
          name: 'Child',
          position: { x: 50, y: 120 },
        })
      ).data!;

      const updated = await localAdapter.buds.updateBud(parent.id, { bio: 'Storyteller' });
      expect(updated.data?.bio).toBe('Storyteller');

      const moved = await localAdapter.buds.updateBudPosition(parent.id, 300, 400);
      expect(moved.data?.position).toEqual({ x: 300, y: 400 });
      expect(moved.data?.positionX).toBe(300);
      expect(moved.data?.positionY).toBe(400);

      const conn = await localAdapter.connections.createConnection({
        familyId: fam.id,
        fromBudId: parent.id,
        toBudId: child.id,
        relationshipType: 'parent',
      });
      expect(conn.data?.relationshipType).toBe('parent');

      await localAdapter.messages.createMessage({
        budId: parent.id,
        authorId: 'u1',
        content: 'Note',
        isPublic: false,
      });
      await localAdapter.diary.createEntry({
        budId: parent.id,
        content: 'Memory',
        date: new Date('2025-05-05'),
      });

      // Cascade delete parent
      await localAdapter.buds.deleteBud(parent.id);

      expect((await localAdapter.buds.getBud(parent.id)).error?.code).toBe('NOT_FOUND');
      expect((await localAdapter.buds.getBudsByFamily(fam.id)).data).toHaveLength(1);
      expect((await localAdapter.connections.getConnectionsByFamily(fam.id)).data).toHaveLength(0);
      expect((await localAdapter.messages.getMessagesByBud(parent.id)).data).toHaveLength(0);
      expect((await localAdapter.diary.getEntriesByBud(parent.id)).data).toHaveLength(0);
    });
  });

  describe('messages & diary entries', () => {
    it('supports CRUD on messages with unlockAt', async () => {
      const unlockAt = new Date('2035-06-01T00:00:00.000Z');
      const created = await localAdapter.messages.createMessage({
        budId: 'bud-1',
        authorId: 'u1',
        content: 'Open in 2035',
        isPublic: false,
        unlockAt,
      });
      expect(created.data?.unlockAt).toEqual(unlockAt);

      const updated = await localAdapter.messages.updateMessage(created.data!.id, {
        content: 'Updated capsule',
        isPublic: true,
      });
      expect(updated.data?.content).toBe('Updated capsule');
      expect(updated.data?.isPublic).toBe(true);

      const list = await localAdapter.messages.getMessagesByBud('bud-1');
      expect(list.data).toHaveLength(1);

      await localAdapter.messages.deleteMessage(created.data!.id);
      const afterDelete = await localAdapter.messages.getMessagesByBud('bud-1');
      expect(afterDelete.data).toHaveLength(0);
    });

    it('supports CRUD on diary entries with mood', async () => {
      const created = await localAdapter.diary.createEntry({
        budId: 'bud-1',
        content: 'Felt hopeful today',
        date: new Date('2026-03-10T00:00:00.000Z'),
        mood: 'hopeful',
      });
      expect(created.data?.mood).toBe('hopeful');

      const updated = await localAdapter.diary.updateEntry(created.data!.id, {
        content: 'Felt joyful today',
        mood: 'joyful',
      });
      expect(updated.data?.content).toBe('Felt joyful today');
      expect(updated.data?.mood).toBe('joyful');

      const list = await localAdapter.diary.getEntriesByBud('bud-1');
      expect(list.data).toHaveLength(1);

      await localAdapter.diary.deleteEntry(created.data!.id);
      const afterDelete = await localAdapter.diary.getEntriesByBud('bud-1');
      expect(afterDelete.data).toHaveLength(0);
    });
  });
});
