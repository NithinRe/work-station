import { expect, test } from '@playwright/test';
import { seedWorkItem, uniqueTitle, gotoDetail } from './helpers';

// D50: end-to-end journeys mirroring the approved flowcharts. Each test creates
// only the data it needs (via the API when the UI path itself isn't the subject)
// so tests stay independent despite sharing one backend/database for the run.

test.describe('(a) first visit, create, links', () => {
  test('empty state -> create with validation errors, then success -> lands on detail; add a local and a web link', async ({
    page,
  }) => {
    // This test always runs first (file order, one worker, one shared database
    // per run — see playwright.config.ts) so the database is genuinely empty here.
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'New work item' })).toBeVisible();
    await expect(page.getByText('No work items yet')).toBeVisible();

    await page.getByRole('button', { name: 'New work item' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'New work item' })).toBeVisible();

    // Submit blank: required-field errors appear, dialog stays open.
    await dialog.getByRole('button', { name: 'Create work item' }).click();
    await expect(dialog.getByText('Title is required.')).toBeVisible();
    await expect(dialog).toBeVisible();

    const title = uniqueTitle('Tariff review');
    await dialog.getByLabel('Title').fill(title);
    await dialog.getByLabel('Work type').click();
    await page.getByRole('option', { name: 'Research' }).click();
    await dialog.getByLabel('Requester').fill('Facilities manager');
    // Native <input type="date"> — Playwright's fill() needs ISO (yyyy-MM-dd)
    // regardless of the locale the browser displays it in.
    await dialog.getByLabel('Due date').fill('2027-12-01');
    await dialog.getByLabel('Next action').fill('Pull last 12 months of bills');
    await dialog.getByLabel('Current context').fill('Facilities thinks the tariff changed.');

    await dialog.getByRole('button', { name: 'Create work item' }).click();

    // Lands on the new item's detail page (D51).
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await expect(page).toHaveURL(/\/items\//);

    // Add a local-path link: shows a Copy path button, not an external-open link.
    await page.getByRole('button', { name: 'Add link' }).click();
    const linkDialog = page.getByRole('dialog');
    await linkDialog.getByLabel('Name').fill('Local notes');
    await linkDialog.getByLabel('Web link or file path').fill('~/Documents/notes.txt');
    await linkDialog.getByRole('button', { name: 'Add link' }).click();
    await expect(page.getByText('Local notes')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Copy path' })).toBeVisible();

    // Add a web link: opens in a new tab (target=_blank) instead of a copy button.
    await page.getByRole('button', { name: 'Add link' }).click();
    const linkDialog2 = page.getByRole('dialog');
    await linkDialog2.getByLabel('Name').fill('Vendor SOW');
    await linkDialog2.getByLabel('Web link or file path').fill('https://example.com/sow');
    await linkDialog2.getByRole('button', { name: 'Add link' }).click();
    const openLink = page.getByRole('link', { name: 'Open Vendor SOW' });
    await expect(openLink).toBeVisible();
    await expect(openLink).toHaveAttribute('target', '_blank');
  });
});

test.describe('(b) update: status + due date change join into one history entry', () => {
  test('Waiting -> Active with a due date change adds a joined Status/Due date entry, and refreshes context/next action', async ({
    page,
    request,
  }) => {
    const item = await seedWorkItem(request, {
      status: 'Waiting',
      due_date: '2027-04-01',
      current_understanding: 'Before update',
      next_action: 'Before next action',
    });
    await gotoDetail(page, item.work_item_id);

    await page.getByRole('button', { name: 'Update' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: 'Update' }).click();
    await dialog.getByLabel('Summary').fill('Vendor confirmed new date');
    await dialog.getByLabel('Current context').fill('After update: vendor confirmed.');
    await dialog.getByLabel('Next action').fill('After next action: confirm test dates');
    await dialog.getByRole('radio', { name: 'Active' }).click();
    await dialog.getByLabel('Due date').fill('2027-05-01');
    await dialog.getByRole('button', { name: /Save update/ }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByText('After update: vendor confirmed.')).toBeVisible();
    await expect(page.getByText('After next action: confirm test dates')).toBeVisible();

    const detail = await (await request.get(`/api/work-items/${item.work_item_id}`)).json();
    expect(detail.status).toBe('Active');
    expect(detail.due_date).toBe('2027-05-01');
    const joined = detail.events.find(
      (e: { summary: string }) => /Status/.test(e.summary) && /Due date/.test(e.summary),
    );
    expect(joined, 'expected one event summary joining the Status and Due date change').toBeTruthy();
  });
});

test.describe('(c) pause / resume', () => {
  test('Pause without a reason is blocked; with a reason the item is Paused, dimmed and never overdue', async ({
    page,
    request,
  }) => {
    const item = await seedWorkItem(request, {
      status: 'Active',
      due_date: '2020-01-01', // clearly in the past
      priority: 1,
    });
    await gotoDetail(page, item.work_item_id);

    await page.getByRole('button', { name: 'Update' }).click();
    let dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: 'Pause' }).click();
    await dialog.getByLabel('Summary').fill('Pausing for now');
    await dialog.getByRole('button', { name: /Save update/ }).click();

    // Blocked: no reason given, dialog stays open, the reason field's label makes
    // it required, and the save never happened (still on the summary text, not
    // navigated away).
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel(/required to pause/i)).toBeVisible();

    await dialog.getByLabel(/required to pause/i).fill('Waiting on budget approval');
    await dialog.getByRole('button', { name: /Save update/ }).click();
    await expect(dialog).toBeHidden();

    await expect(page.locator('app-status-tag').getByText('Paused', { exact: true })).toBeVisible();

    // Paused view: dimmed row, "N days late" never shown despite the past due date.
    await page.goto('/view/paused');
    const row = page.getByRole('row', { name: new RegExp(item.title) });
    await expect(row).toBeVisible();
    await expect(row).toHaveClass(/table-row--paused/);
    await expect(row).not.toHaveClass(/table-row--overdue/);
    await expect(row.getByText(/days late/)).toHaveCount(0);

    const detail = await (await request.get(`/api/work-items/${item.work_item_id}`)).json();
    expect(detail.status).toBe('Paused');
    expect(detail.is_overdue).toBe(false);

    // Resume is offered now (Pause is not).
    await gotoDetail(page, item.work_item_id);
    await page.getByRole('button', { name: 'Update' }).click();
    dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('radio', { name: 'Resume' })).toBeVisible();
    await expect(dialog.getByRole('radio', { name: 'Pause' })).toHaveCount(0);
    await dialog.getByRole('radio', { name: 'Resume' }).click();
    await dialog.getByLabel('Summary').fill('Budget approved, resuming');
    await dialog.getByLabel(/Why\?/).fill('Budget approved');
    await dialog.getByRole('button', { name: /Save update/ }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('app-status-tag').getByText('Active', { exact: true })).toBeVisible();
  });
});

test.describe('(d) done / reopen', () => {
  test('Mark done clears next action; Reopen requires a next action and returns to Active', async ({
    page,
    request,
  }) => {
    const item = await seedWorkItem(request, { status: 'Active' });
    await gotoDetail(page, item.work_item_id);

    await page.getByRole('button', { name: 'Mark done' }).click();
    const doneDialog = page.getByRole('dialog');
    await doneDialog.getByLabel(/What was delivered/).fill('Shipped it');
    await doneDialog.getByRole('button', { name: 'Mark done' }).click();
    await expect(doneDialog).toBeHidden();

    await page.goto('/view/done');
    await expect(page.getByRole('row', { name: new RegExp(item.title) })).toBeVisible();

    const afterDone = await (await request.get(`/api/work-items/${item.work_item_id}`)).json();
    expect(afterDone.status).toBe('Done');
    expect(afterDone.next_action).toBeNull();

    await gotoDetail(page, item.work_item_id);
    await page.getByRole('button', { name: 'Reopen' }).click();
    const reopenDialog = page.getByRole('dialog');
    await reopenDialog.getByRole('button', { name: 'Reopen' }).click();
    // Blocked without a next action.
    await expect(reopenDialog).toBeVisible();

    await reopenDialog.getByLabel('Next action').fill('Follow up next quarter');
    await reopenDialog.getByRole('button', { name: 'Reopen' }).click();
    await expect(reopenDialog).toBeHidden();

    const afterReopen = await (await request.get(`/api/work-items/${item.work_item_id}`)).json();
    expect(afterReopen.status).toBe('Active');
    expect(afterReopen.next_action).toBe('Follow up next quarter');
    expect(afterReopen.events.some((e: { summary: string }) => /Reopened/i.test(e.summary))).toBe(true);
  });
});

test.describe('(e) cancel', () => {
  test('Cancel requires a reason and moves the item to the Cancelled view', async ({ page, request }) => {
    const item = await seedWorkItem(request, { status: 'Active' });
    await gotoDetail(page, item.work_item_id);

    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Mark cancelled' }).click();
    const dialog = page.getByRole('dialog');
    const confirmBtn = dialog.getByRole('button', { name: 'Mark cancelled' });
    await expect(confirmBtn).toBeDisabled();

    await dialog.getByLabel(/Why is this being cancelled/).fill('Client dropped the request');
    await expect(confirmBtn).toBeEnabled();
    await confirmBtn.click();
    await expect(dialog).toBeHidden();

    await page.goto('/view/cancelled');
    await expect(page.getByRole('row', { name: new RegExp(item.title) })).toBeVisible();
  });
});

test.describe('(f) delete', () => {
  test('step 1 off-ramp: Mark cancelled instead', async ({ page, request }) => {
    const item = await seedWorkItem(request, { status: 'Active' });
    await gotoDetail(page, item.work_item_id);

    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    const step1 = page.getByRole('dialog');
    await expect(step1.getByRole('heading', { name: /Delete/ })).toBeVisible();
    await step1.getByRole('button', { name: 'Mark cancelled instead' }).click();

    const cancelDialog = page.getByRole('dialog');
    await cancelDialog.getByLabel(/Why is this being cancelled/).fill('Deciding to cancel instead of delete');
    await cancelDialog.getByRole('button', { name: 'Mark cancelled' }).click();
    await expect(cancelDialog).toBeHidden();

    const detail = await (await request.get(`/api/work-items/${item.work_item_id}`)).json();
    expect(detail.status).toBe('Cancelled');
  });

  test('step 2 unlocks only when the exact title is typed, then deletes the item', async ({ page, request }) => {
    const item = await seedWorkItem(request, { status: 'Active' });
    await gotoDetail(page, item.work_item_id);

    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    const step1 = page.getByRole('dialog');
    await step1.getByRole('button', { name: 'Continue to delete' }).click();

    const step2 = page.getByRole('dialog');
    const deleteBtn = step2.getByRole('button', { name: 'Delete permanently' });
    await expect(deleteBtn).toBeDisabled();

    await step2.getByLabel('Work item title').fill(item.title.slice(0, -1));
    await expect(deleteBtn).toBeDisabled();

    await step2.getByLabel('Work item title').fill(item.title);
    await expect(deleteBtn).toBeEnabled();
    await deleteBtn.click();
    await expect(step2).toBeHidden();

    const res = await request.get(`/api/work-items/${item.work_item_id}`);
    expect(res.status()).toBe(404);
  });
});

test.describe('(g) theme persistence', () => {
  test('Dark persists across a full page reload', async ({ page }) => {
    await page.goto('/settings');
    await page.getByRole('radio', { name: 'Dark' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    await page.reload();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await expect(page.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true');

    // Leave it as found for the rest of the suite.
    await page.getByRole('radio', { name: 'Light' }).click();
  });
});

test.describe('(j) sidebar collapse (D61)', () => {
  test('Collapse shrinks the sidebar to its icon rail and survives a reload', async ({ page }) => {
    await page.goto('/view/open');
    const sidebar = page.locator('aside.sidebar');
    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await expect(sidebar).toHaveClass(/sidebar--rail/);
    // The collapse slides (D68), so wait for it to finish rather than measuring mid-way.
    await expect.poll(async () => (await sidebar.boundingBox())!.width).toBeLessThanOrEqual(64);
    // Labels hide, but each row keeps its accessible name.
    await expect(page.getByRole('link', { name: /^Open \(/ })).toBeVisible();

    await page.reload();
    await expect(sidebar).toHaveClass(/sidebar--rail/);

    // Leave it as found for the rest of the suite.
    await page.getByRole('button', { name: 'Expand sidebar' }).click();
    await expect(sidebar).not.toHaveClass(/sidebar--rail/);
  });
});

test.describe('(h) keyboard shortcuts', () => {
  test('/ focuses search, n opens create, u opens Update, and shortcuts are inert while typing', async ({
    page,
    request,
  }) => {
    const item = await seedWorkItem(request, { status: 'Active' });

    await page.goto('/view/open');
    // Wait for the list (and its keydown listener) to actually be there before
    // pressing the shortcut, rather than racing the initial render.
    const searchBox = page.getByRole('searchbox', { name: 'Search work items' });
    await expect(searchBox).toBeVisible();
    await page.keyboard.press('/');
    await expect(searchBox).toBeFocused();

    // Typing in the search box must not trigger 'n' as a shortcut.
    await page.keyboard.type('n');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await searchBox.fill('');

    // Move focus out of the search box — otherwise 'n' still just types into it
    // (correctly inert, per the guard above), rather than exercising the actual
    // global shortcut this part of the test is about.
    await page.getByRole('heading', { name: 'Open' }).click();
    await page.keyboard.press('n');
    const createDialog = page.getByRole('dialog');
    await expect(createDialog.getByRole('heading', { name: 'New work item' })).toBeVisible();
    await createDialog.getByRole('button', { name: 'Discard' }).click();
    await expect(createDialog).toBeHidden();

    await gotoDetail(page, item.work_item_id);
    await expect(page.getByRole('button', { name: 'Update' })).toBeVisible();
    await page.keyboard.press('u');
    const updateDialog = page.getByRole('dialog');
    await expect(updateDialog.getByRole('heading', { name: 'Update' })).toBeVisible();
  });
});

test.describe('(i) error handling', () => {
  test('a failed save shows a snackbar and keeps the dialog open with what was typed', async ({
    page,
    request,
  }) => {
    const item = await seedWorkItem(request, { status: 'Active' });
    await gotoDetail(page, item.work_item_id);

    await page.route('**/api/work-items/*/updates', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Something broke on the server.' }),
      }),
    );

    await page.getByRole('button', { name: 'Update' }).click();
    const dialog = page.getByRole('dialog');
    const summaryText = 'This summary must survive the failed save';
    await dialog.getByLabel('Summary').fill(summaryText);
    await dialog.getByRole('button', { name: /Save update/ }).click();

    await expect(page.getByText('Something broke on the server.')).toBeVisible();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Summary')).toHaveValue(summaryText);
  });
});

test.describe('(k) settings: shortcuts, backups, about (D67)', () => {
  test('? opens the shortcuts overlay; Back up now adds a manual backup', async ({ page }) => {
    await page.goto('/view/open');
    await expect(page.getByRole('searchbox', { name: 'Search work items' })).toBeVisible();
    await page.keyboard.press('Shift+Slash');
    const overlay = page.getByRole('dialog');
    await expect(overlay.getByRole('heading', { name: 'Keyboard shortcuts' })).toBeVisible();
    await expect(overlay.getByText('New work item')).toBeVisible();
    await overlay.getByRole('button', { name: 'Close' }).click();
    await expect(overlay).toBeHidden();

    await page.goto('/settings');
    await expect(page.getByRole('heading', { name: 'Keyboard shortcuts' })).toBeVisible();
    const backupsKept = page.locator('.fact', { hasText: 'Backups kept' }).locator('dd');
    await expect(backupsKept).toBeVisible();
    const before = Number((await backupsKept.textContent())?.trim().split(' ')[0]);

    await page.getByRole('button', { name: 'Back up now' }).click();
    await expect(page.getByText('Backup saved.')).toBeVisible();
    await expect(page.locator('.fact', { hasText: 'Last backup' })).toContainText('(manual)');
    // Pruning caps the count at 14, so it grows by one only below the cap.
    await expect(backupsKept).toContainText(String(Math.min(before + 1, 14)));
    await expect(page.locator('.fact', { hasText: 'Version' })).toContainText(/\d+\.\d+\.\d+/);
  });
});

test.describe('(l) motion and feedback (D68)', () => {
  test('a save shows "Saved" in the button before the dialog closes; the item still updates', async ({
    page,
    request,
  }) => {
    const item = await seedWorkItem(request, { status: 'Active' });
    await gotoDetail(page, item.work_item_id);
    await page.getByRole('button', { name: 'Mark done', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Mark done' }).click();
    await expect(dialog.getByRole('status')).toHaveText(/Saved/);
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Done', { exact: true }).first()).toBeVisible();
  });

  test('Reduce motion is saved and switches animations off app-wide', async ({ page }) => {
    await page.goto('/settings');
    const motion = page.getByRole('radiogroup', { name: 'Motion' });
    await motion.getByRole('radio', { name: 'Reduce motion', exact: true }).click();
    await expect(page.locator('html')).toHaveClass(/reduce-motion/);
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/reduce-motion/);
    await motion.getByRole('radio', { name: 'Full motion', exact: true }).click();
    await expect(page.locator('html')).not.toHaveClass(/reduce-motion/);
  });

  test('the facts panel collapses to a rail that keeps status, and stays collapsed', async ({ page, request }) => {
    const item = await seedWorkItem(request, { status: 'Waiting' });
    await gotoDetail(page, item.work_item_id);
    await page.getByRole('button', { name: 'Hide details panel' }).click();
    await expect(page.getByRole('img', { name: 'Status: Waiting' })).toBeVisible();
    await expect(page.locator('.facts-list')).toBeHidden();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Show details panel' })).toBeVisible();
    // Leave it as found for the rest of the suite.
    await page.getByRole('button', { name: 'Show details panel' }).click();
    await expect(page.locator('.facts-list')).toBeVisible();
  });
});

test.describe('(m) work type section (D69)', () => {
  test('the WORK TYPE heading folds the list away and remembers it', async ({ page }) => {
    await page.goto('/view/open');
    const heading = page.getByRole('button', { name: 'WORK TYPE' });
    await expect(heading).toHaveAttribute('aria-expanded', 'true');
    await heading.click();
    await expect(heading).toHaveAttribute('aria-expanded', 'false');
    await page.reload();
    await expect(page.getByRole('button', { name: 'WORK TYPE' })).toHaveAttribute('aria-expanded', 'false');
    // Leave it as found for the rest of the suite.
    await page.getByRole('button', { name: 'WORK TYPE' }).click();
    await expect(page.getByRole('button', { name: 'WORK TYPE' })).toHaveAttribute('aria-expanded', 'true');
  });
});
