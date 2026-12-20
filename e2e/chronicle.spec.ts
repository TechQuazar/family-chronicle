import { test, expect, type Page } from '@playwright/test';

async function signUp(page: Page, user: { name: string; email: string; password: string }) {
  await page.goto('/auth');
  await page.getByRole('button', { name: 'Sign up' }).click();
  await page.getByLabel('Your Name').fill(user.name);
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Password').fill(user.password);
  await page.getByRole('button', { name: 'Create Account' }).click();
  await expect(page.getByRole('heading', { name: 'Your Family Trees' })).toBeVisible();
}

async function createFamily(page: Page, name: string) {
  await page.getByText('Start a new tree').click();
  const dialog = page.getByRole('dialog', { name: 'Create a Family Tree' });
  await dialog.getByLabel('Family Name').fill(name);
  await dialog.getByRole('button', { name: 'Create Tree' }).click();
  await expect(page.getByText(name, { exact: true })).toBeVisible();
}

test.describe('Family Chronicle E2E', () => {
  let pageErrors: Error[];

  test.beforeEach(({ page }) => {
    pageErrors = [];
    page.on('pageerror', (error) => {
      pageErrors.push(error);
    });
  });

  test.afterEach(() => {
    expect(pageErrors, `Unexpected uncaught page errors: ${pageErrors.map((e) => e.message).join('; ')}`).toHaveLength(0);
  });

  test('auth sign up and session persistence across reload', async ({ page }) => {
    const user = {
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      password: 'password123',
    };

    await signUp(page, user);
    await expect(page.getByText(user.name)).toBeVisible();

    await page.reload();
    await expect(page).not.toHaveURL(/\/auth/);
    await expect(page.getByRole('heading', { name: 'Your Family Trees' })).toBeVisible();
    await expect(page.getByText(user.name)).toBeVisible();
  });

  test('family CRUD: create, edit name/description, delete', async ({ page }) => {
    await signUp(page, {
      name: 'Grace Hopper',
      email: 'grace@example.com',
      password: 'password123',
    });

    await createFamily(page, 'The Hopper Family');

    // Edit family name & description
    await page.getByRole('button', { name: 'Edit family' }).click();
    const editDialog = page.getByRole('dialog', { name: 'Edit Family Tree' });
    await editDialog.getByLabel('Family Name').fill('Hopper Lineage');
    await editDialog.getByLabel('Description').fill('Pioneers in computing history');
    await editDialog.getByRole('button', { name: 'Save Changes' }).click();
    await expect(editDialog).toBeHidden();

    await expect(page.getByText('Hopper Lineage', { exact: true })).toBeVisible();
    await expect(page.getByText('Pioneers in computing history')).toBeVisible();

    // Delete family
    await page.getByRole('button', { name: 'Delete family' }).click();
    const deleteDialog = page.getByRole('alertdialog');
    await deleteDialog.getByRole('button', { name: 'Delete Family' }).click();

    await expect(page.getByText('Hopper Lineage', { exact: true })).toBeHidden();
    await expect(page.getByText('No family trees yet')).toBeVisible();
  });

  test('members & invites: create invite token, sign out, join as second user', async ({ page }) => {
    await signUp(page, {
      name: 'Owner User',
      email: 'owner@example.com',
      password: 'password123',
    });

    await createFamily(page, 'Shared Chronicle');

    // Open Members & Invites and create an invite
    await page.getByRole('button', { name: 'Members & invites' }).click();
    const membersDialog = page.getByRole('dialog', { name: 'Members & Invites' });
    await membersDialog.getByPlaceholder('family@example.com').fill('guest@example.com');
    await membersDialog.getByRole('button', { name: 'Create Invite' }).click();

    const tokenEl = membersDialog.locator('code').first();
    await expect(tokenEl).toBeVisible();
    const token = (await tokenEl.textContent())?.trim();
    expect(token).toBeTruthy();

    await membersDialog.getByRole('button', { name: 'Close' }).click();
    await expect(membersDialog).toBeHidden();

    // Sign out
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/auth/);

    // Sign up as second user
    await signUp(page, {
      name: 'Guest User',
      email: 'guest@example.com',
      password: 'password123',
    });

    // Join via invite token
    await page.getByRole('button', { name: 'Join via Invite' }).click();
    const joinDialog = page.getByRole('dialog', { name: 'Join a Family Tree' });
    await joinDialog.getByLabel('Invite Token').fill(token!);
    await joinDialog.getByRole('button', { name: 'Join Tree' }).click();

    // Verify shared family appears on 2nd user's dashboard
    await expect(page.getByText('Shared Chronicle', { exact: true })).toBeVisible();
  });

  test('tree & bud CRUD, messages to future, diary entries, and bud deletion', async ({ page }) => {
    await signUp(page, {
      name: 'Alan Turing',
      email: 'alan@example.com',
      password: 'password123',
    });

    await createFamily(page, 'The Turing Tree');

    // Open tree
    await page.getByText('The Turing Tree', { exact: true }).click();
    await expect(page).toHaveURL(/\/tree\/[^/]+$/);

    // Add bud "Alice"
    await page.getByRole('button', { name: 'Add Bud' }).click();
    const addBudDialog = page.getByRole('dialog', { name: 'Add a New Bud' });
    await addBudDialog.getByLabel('Name').fill('Alice');
    await addBudDialog.getByRole('button', { name: 'Create Bud' }).click();

    const aliceNode = page.getByText('Alice', { exact: true });
    await expect(aliceNode).toBeVisible();
    await aliceNode.click();
    await expect(page).toHaveURL(/\/tree\/[^/]+\/bud\/[^/]+$/);

    // Edit bud details (name, bio, birthDate)
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    const editBudDialog = page.getByRole('dialog', { name: 'Edit Bud' });
    await editBudDialog.getByLabel('Name').fill('Alice Updated');
    await editBudDialog.getByLabel('Bio').fill('Curious storyteller');
    await editBudDialog.getByLabel('Birth date').fill('1990-05-15');
    await editBudDialog.getByRole('button', { name: 'Save Changes' }).click();

    await expect(page.getByRole('heading', { name: 'Alice Updated' })).toBeVisible();
    await expect(page.getByText('Curious storyteller')).toBeVisible();

    // Add a Message to Future with unlockDate 2030-01-01
    await page
      .getByPlaceholder('Share a memory, wish, or message for future generations...')
      .fill('Hello future Alice!');
    await page.getByLabel('Time-lock until (optional)').fill('2030-01-01');
    await page.getByRole('button', { name: 'Send to Future' }).click();

    await expect(page.getByText(/January 1, 2030|Jan 1, 2030/).first()).toBeVisible();

    // Edit message
    await page.getByRole('button', { name: 'Edit message' }).click();
    const editMsgDialog = page.getByRole('dialog', { name: 'Edit Message' });
    await editMsgDialog.getByLabel('Message').fill('Updated future note!');
    await editMsgDialog.getByLabel('Time-lock until (optional)').fill('');
    await editMsgDialog.getByRole('button', { name: 'Save Changes' }).click();
    await expect(editMsgDialog).toBeHidden();

    await expect(page.getByText('Updated future note!')).toBeVisible();

    // Delete message
    await page.getByRole('button', { name: 'Delete message' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText('Updated future note!')).toBeHidden();

    // Switch to Diary tab
    await page.getByRole('tab', { name: 'Diary' }).click();

    // Add Diary entry with mood "Grateful"
    await page
      .getByPlaceholder("What's on your mind today? Record your thoughts, feelings, and experiences...")
      .fill('A wonderful day with family.');
    await page.getByLabel('Mood (optional)').click();
    await page.getByRole('option', { name: /grateful/i }).click();
    await page.getByRole('button', { name: 'Save Entry' }).click();

    await expect(page.getByText('A wonderful day with family.')).toBeVisible();
    await expect(page.getByText('grateful', { exact: true })).toBeVisible();

    // Edit diary entry
    await page.getByRole('button', { name: 'Edit entry' }).click();
    const editEntryDialog = page.getByRole('dialog', { name: 'Edit Diary Entry' });
    await editEntryDialog.getByLabel('Entry').fill('An even better day with family.');
    await editEntryDialog.getByRole('button', { name: 'Save Changes' }).click();
    await expect(editEntryDialog).toBeHidden();

    await expect(page.getByText('An even better day with family.')).toBeVisible();

    // Delete diary entry
    await page.getByRole('button', { name: 'Delete entry' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText('An even better day with family.')).toBeHidden();

    // Delete bud and verify return to tree
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete Bud' }).click();

    await expect(page).toHaveURL(/\/tree\/[^/]+$/);
    await expect(page.getByText('Plant your first bud')).toBeVisible();
  });

  test('JSON backup download triggers a .json file', async ({ page }) => {
    await signUp(page, {
      name: 'Backup Tester',
      email: 'backup@example.com',
      password: 'password123',
    });

    await createFamily(page, 'Backup Family');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Backup' }).click(),
    ]);

    expect(download.suggestedFilename()).toMatch(/\.json$/i);
  });
});
