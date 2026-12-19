import { expect, test } from '@playwright/test';

const PASSWORD_A = 'e2e-strong-password-alpha-123';
const PASSWORD_B = 'e2e-strong-password-bravo-456';

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}@example.com`;
}

test.describe('Task Manager E2E', () => {
  test('register -> login -> create -> edit -> status change -> delete -> logout', async ({
    page,
  }) => {
    const email = uniqueEmail('alice');
    const title = `E2E task ${Date.now()}`;
    const updatedTitle = `${title} (updated)`;

    // Register
    await page.goto('/register');
    await page.getByLabel(/display name/i).fill('Alice E2E');
    await page.getByLabel(/^email/i).fill(email);
    await page.getByLabel(/^password/i).fill(PASSWORD_A);
    await page.getByLabel(/confirm password/i).fill(PASSWORD_A);
    await page.getByRole('button', { name: /create account/i }).click();

    await expect(page.getByRole('heading', { name: /sign in to task manager/i })).toBeVisible();

    // Login
    await page.getByLabel(/email/i).fill(email);
    await page.getByLabel(/password/i).fill(PASSWORD_A);
    await page.getByRole('button', { name: /^sign in$/i }).click();

    await expect(page.getByRole('heading', { name: /my tasks/i })).toBeVisible();

    // Create task
    await page.getByRole('button', { name: /new task|create task/i }).first().click();
    await page.getByLabel(/title/i).fill(title);
    await page.getByLabel(/description/i).fill('Created by Playwright E2E test');
    await page.getByRole('button', { name: /create task/i }).click();

    await expect(page.getByText(title)).toBeVisible();

    // Edit task
    await page.getByRole('button', { name: /^edit$/i }).click();
    const titleInput = page.getByLabel(/title/i);
    await titleInput.clear();
    await titleInput.fill(updatedTitle);
    await page.getByRole('button', { name: /save changes/i }).click();

    await expect(page.getByText(updatedTitle)).toBeVisible();

    // Quick status change
    await page.getByLabel(`Status for ${updatedTitle}`).selectOption('DONE');
    await expect(page.getByText('Done')).toBeVisible();

    // Delete task
    await page.getByRole('button', { name: /^delete$/i }).click();
    await expect(page.getByText('No tasks yet')).toBeVisible();

    // Logout
    await page.getByRole('button', { name: /sign out/i }).click();
    await expect(page.getByRole('heading', { name: /sign in to task manager/i })).toBeVisible();
  });

  test('cross-user isolation returns 404 for another user task', async ({ browser }) => {
    const emailA = uniqueEmail('owner');
    const emailB = uniqueEmail('other');

    const contextA = await browser.newContext();
    const pageA = await contextA.newPage();

    // Alice registers and logs in via UI
    await pageA.goto('/register');
    await pageA.getByLabel(/^email/i).fill(emailA);
    await pageA.getByLabel(/^password/i).fill(PASSWORD_A);
    await pageA.getByLabel(/confirm password/i).fill(PASSWORD_A);
    await pageA.getByRole('button', { name: /create account/i }).click();

    await pageA.getByLabel(/email/i).fill(emailA);
    await pageA.getByLabel(/password/i).fill(PASSWORD_A);
    await pageA.getByRole('button', { name: /^sign in$/i }).click();
    await expect(pageA.getByRole('heading', { name: /my tasks/i })).toBeVisible();

    // Create task and capture its ID from POST /api/tasks response
    const createResponsePromise = pageA.waitForResponse(
      (res) => res.url().endsWith('/api/tasks') && res.request().method() === 'POST',
    );
    await pageA.getByRole('button', { name: /new task|create task/i }).first().click();
    await pageA.getByLabel(/title/i).fill('Alice Secret Task');
    await pageA.getByRole('button', { name: /create task/i }).click();
    const createResponse = await createResponsePromise;
    expect(createResponse.status()).toBe(201);
    const createdTask = (await createResponse.json()) as { id: number };

    // Bob logs in with a separate browser context
    const contextB = await browser.newContext();
    const pageB = await contextB.newPage();

    await pageB.goto('/register');
    await pageB.getByLabel(/^email/i).fill(emailB);
    await pageB.getByLabel(/^password/i).fill(PASSWORD_B);
    await pageB.getByLabel(/confirm password/i).fill(PASSWORD_B);
    await pageB.getByRole('button', { name: /create account/i }).click();

    await pageB.getByLabel(/email/i).fill(emailB);
    await pageB.getByLabel(/password/i).fill(PASSWORD_B);
    await pageB.getByRole('button', { name: /^sign in$/i }).click();
    await expect(pageB.getByRole('heading', { name: /my tasks/i })).toBeVisible();

    // Bob cannot see Alice's task in UI
    await expect(pageB.getByText('Alice Secret Task')).toHaveCount(0);

    // Bob gets 404 (never 403) when accessing Alice's task directly via API
    const getStatus = await pageB.evaluate(async (id) => {
      const res = await fetch(`/api/tasks/${id}`, { credentials: 'same-origin' });
      return res.status;
    }, createdTask.id);
    expect(getStatus).toBe(404);

    const xsrf = (await contextB.cookies()).find((c) => c.name === 'XSRF-TOKEN')?.value ?? '';
    const patchStatus = await pageB.evaluate(
      async ({ id, csrf }) => {
        const res = await fetch(`/api/tasks/${id}`, {
          method: 'PATCH',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            'X-XSRF-TOKEN': decodeURIComponent(csrf),
          },
          body: JSON.stringify({ title: 'Tampered', version: 0 }),
        });
        return res.status;
      },
      { id: createdTask.id, csrf: xsrf },
    );
    expect(patchStatus).toBe(404);

    const deleteStatus = await pageB.evaluate(
      async ({ id, csrf }) => {
        const res = await fetch(`/api/tasks/${id}`, {
          method: 'DELETE',
          credentials: 'same-origin',
          headers: { 'X-XSRF-TOKEN': decodeURIComponent(csrf) },
        });
        return res.status;
      },
      { id: createdTask.id, csrf: xsrf },
    );
    expect(deleteStatus).toBe(404);

    await contextA.close();
    await contextB.close();
  });
});
