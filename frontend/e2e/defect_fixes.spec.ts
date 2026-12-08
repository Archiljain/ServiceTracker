import { test, expect } from '@playwright/test';

const TECH_USER = {
  id: 'tech-1',
  email: 'uat.tech1@servicetrack.internal',
  full_name: 'UAT Technician One',
  role: 'technician',
  is_active: true,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

function makeTechJob(overrides: Record<string, unknown>) {
  return {
    id: 'job-123',
    service_number: 'SR-2026-9901',
    customer: { full_name: 'Asha Tailoring', company_name: null },
    machine_brand: 'Juki',
    machine_model: 'DDL-8700-7',
    machine_category: 'Other Industrial Machinery',
    machine_serial_number: 'JUKI-9901',
    reported_problem: 'Thread tension slipping',
    accessories_received: 'Foot Pedal',
    condition_notes: 'Intact',
    urgency: 'normal',
    status: 'approved',
    estimate_approval_status: 'approved',
    technician_notes: 'Rotary hook worn',
    required_parts: ['Rotary Hook'],
    customer_progress_update: null,
    status_history: [],
    created_at: '2026-12-01T08:00:00Z',
    updated_at: '2026-12-01T09:00:00Z',
    ...overrides,
  };
}

test.describe('Sprint 3C.4D — Defect 1: Technician Status Transitions', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('access_token', 'mock-tech-jwt');
    });
    await page.route('**/api/**/auth/me', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TECH_USER) })
    );
  });

  test('Approved job displays 1-click Start Repair and submits repairing without notes', async ({ page }) => {
    let submittedPayload: any = null;
    await page.route('**/api/**/technician/jobs/job-123', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(makeTechJob({ status: 'approved', estimate_approval_status: 'approved' })),
      })
    );
    await page.route('**/api/**/technician/jobs/job-123/work-update', async (route) => {
      submittedPayload = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(makeTechJob({ status: 'repairing', estimate_approval_status: 'approved' })),
      });
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/technician/jobs/job-123', { waitUntil: 'networkidle' });

    await page.locator('header button').filter({ hasText: /^हिंदी$/ }).click();
    await expect(page.getByRole('button', { name: /^Start Repair$/i })).toBeVisible();
    await page.getByRole('button', { name: /^Start Repair$/i }).click();

    await expect(page.getByText(/Work information submitted successfully/i)).toBeVisible();
    expect(submittedPayload?.status).toBe('repairing');
  });

  test('Estimated (pending/rejected) job waits for office & customer approval', async ({ page }) => {
    await page.route('**/api/**/technician/jobs/job-123', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(makeTechJob({ status: 'estimated', estimated_cost: 1500 })),
      })
    );

    await page.goto('/technician/jobs/job-123', { waitUntil: 'networkidle' });
    await page.locator('header button').filter({ hasText: /^हिंदी$/ }).click();

    await expect(page.getByText(/Waiting for Office & Customer Approval/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /^Start Repair$/i })).toHaveCount(0);
  });

  test('Diagnosis -> Estimate and Repairing -> Completed 1-click flow works cleanly', async ({ page }) => {
    let diagPayload: any = null;
    await page.route('**/api/**/technician/jobs/job-123', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(makeTechJob({ status: 'received' })),
      })
    );
    await page.route('**/api/**/technician/jobs/job-123/diagnosis-estimate', async (route) => {
      diagPayload = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(makeTechJob({ status: 'estimated', estimated_cost: 1500 })),
      });
    });

    await page.goto('/technician/jobs/job-123', { waitUntil: 'networkidle' });
    await page.locator('header button').filter({ hasText: /^हिंदी$/ }).click();

    await page.locator('#diag-notes').fill('Rotary hook worn');
    await page.getByPlaceholder('e.g. Rotary Hook, Bearing').fill('Rotary Hook');
    await page.locator('input[type="number"]').first().fill('2');
    await page.locator('#estimate-amount').fill('1500');
    await page.getByRole('button', { name: /Submit Diagnosis & Estimate/i }).click();

    expect(diagPayload?.diagnosis_notes).toBe('Rotary hook worn');
    expect(diagPayload?.required_parts).toEqual([{ part_name: 'Rotary Hook', qty: 2 }]);
    expect(diagPayload?.estimated_cost).toBe(1500);
    await expect(page.getByText(/Waiting for Office & Customer Approval/i)).toBeVisible();

    // Repairing -> 1-click Completed
    await page.unroute('**/api/**/technician/jobs/job-123');
    await page.route('**/api/**/technician/jobs/job-123', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(makeTechJob({ status: 'repairing' })),
      })
    );
    await page.goto('/technician/jobs/job-123', { waitUntil: 'networkidle' });
    const hiToggle = page.locator('header button').filter({ hasText: /^हिंदी$/ });
    if (await hiToggle.isVisible().catch(() => false)) await hiToggle.click();
    await expect(page.getByRole('button', { name: /^Completed$/i })).toBeVisible();
  });
});

test.describe('Sprint 3C.4D — Defect 2: Live Public Tracking Page', () => {
  test('Valid token displays live masked service info without internal/financial fields or demo links', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route('**/api/public/track/trk_live_valid_12345*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          service_number: 'SR-2026-8801',
          machine_brand: 'Jack',
          machine_model: 'JK-8569ADI',
          machine_category: 'Other Industrial Machinery',
          machine_serial_number: 'JACK-8801',
          created_at: '2026-12-01T10:00:00Z',
          status: 'repairing',
          customer_progress_update: 'Feed dog calibrated and stitch test scheduled.',
          customer_name: 'UAT Garment Exports',
          masked_mobile_number: '998***6602',
          timeline: [
            { status: 'received', message: 'Machine received at our service centre.', timestamp: '2026-12-01T10:00:00Z' },
            { status: 'repairing', message: 'Feed dog calibrated and stitch test scheduled.', timestamp: '2026-12-01T12:00:00Z' },
          ],
        }),
      })
    );

    await page.goto('/track/trk_live_valid_12345', { waitUntil: 'networkidle' });
    await expect(page.getByText('SR-2026-8801').first()).toBeVisible();
    await expect(page.getByText('Jack').first()).toBeVisible();
    await expect(page.getByText('998***6602').first()).toBeVisible();
    await expect(page.getByText('Feed dog calibrated and stitch test scheduled.').first()).toBeVisible();

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('Reviewer Quick-Links');
    expect(bodyText).not.toContain('Try Sample Tracking Links');
    expect(bodyText).not.toContain('trk_diag_48a9c2');
    expect(bodyText).not.toContain('₹');
  });

  test('Invalid token renders safe not-found state without demo records', async ({ page }) => {
    await page.route('**/api/public/track/trk_invalid_99999*', (route) =>
      route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Service tracking record not found.' }),
      })
    );

    await page.goto('/track/trk_invalid_99999', { waitUntil: 'networkidle' });
    await expect(page.getByText('Service Request Not Found')).toBeVisible();
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('Try Sample Tracking Links');
    expect(bodyText).not.toContain('View Demo Record');
  });

  test('Loading and network failure states render cleanly with retry', async ({ page }) => {
    let shouldFail = true;
    let releaseFirstRequest!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirstRequest = resolve;
    });

    await page.route('**/api/public/track/trk_retry_test_123*', async (route) => {
      if (shouldFail) {
        await firstGate;
        await route.abort('failed');
      } else {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            service_number: 'SR-2026-8802',
            machine_brand: 'Typical',
            machine_model: 'GT670',
            machine_category: 'Other Industrial Machinery',
            created_at: '2026-12-01T10:00:00Z',
            status: 'received',
            customer_progress_update: null,
            customer_name: 'Asha Tailoring',
            masked_mobile_number: '998***6601',
            timeline: [],
          }),
        });
      }
    });

    await page.goto('/track/trk_retry_test_123', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/Loading live service status/i)).toBeVisible({ timeout: 10_000 });
    releaseFirstRequest();
    await expect(page.getByText(/Connection Error/i)).toBeVisible({ timeout: 10_000 });
    shouldFail = false;
    await page.getByRole('button', { name: /Try Again/i }).click();
    await expect(page.getByText('SR-2026-8802').first()).toBeVisible({ timeout: 10_000 });
  });
});

test.describe('Sprint 3C.4E — Task 3: Sidebar Active Badge Removal', () => {
  test('Office sidebar does not render fabricated 68 active badge', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('access_token', 'mock-office-jwt');
    });
    await page.route('**/api/v1/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
    );
    await page.route('**/api/**/auth/me', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'office-1',
          email: 'uat.office@servicetrack.internal',
          full_name: 'UAT Office',
          role: 'office',
          is_active: true,
          created_at: '2026-12-01T00:00:00Z',
          updated_at: '2026-12-01T00:00:00Z',
        }),
      })
    );
    await page.route('**/api/**/health', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'online', service: 'ServiceTrack API', environment: 'uat', database: 'healthy' }),
      })
    );
    await page.route('**/api/**/office/queue*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
    );

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/service-requests', { waitUntil: 'networkidle' });
    await expect(page.getByRole('link', { name: 'Service Requests' })).toBeVisible();
    await expect(page.getByText('68 active')).toHaveCount(0);
  });

  test('Live dashboard, locked sidebar/tabs, technician login option, and staff creation modal', async ({ page }) => {
    // 1. Login page offers Technician portal option
    await page.goto('/login', { waitUntil: 'networkidle' });
    await expect(page.getByRole('tab', { name: 'Office / Admin' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Technician' })).toBeVisible();
    await page.getByRole('tab', { name: 'Technician' }).click();
    await expect(page.getByRole('button', { name: /Sign In to Technician Portal/i })).toBeVisible();

    // 2. Authenticated Admin sees live zeroed dashboard & locked sidebar items
    await page.addInitScript(() => {
      window.localStorage.setItem('access_token', 'mock-admin-jwt');
    });
    await page.route('**/api/v1/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
    );
    await page.route('**/api/**/auth/me', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'admin-1',
          email: 'admin@servicetrack.internal',
          full_name: 'Admin User',
          role: 'admin',
          is_active: true,
          created_at: '2026-12-01T00:00:00Z',
          updated_at: '2026-12-01T00:00:00Z',
        }),
      })
    );
    await page.route('**/api/**/health', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'online', service: 'ServiceTrack API', environment: 'production', database: 'healthy' }),
      })
    );
    await page.route('**/api/**/service-requests/metrics*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ total_active: 0, in_diagnosis: 0, under_repair: 0, ready_for_delivery: 0 }),
      })
    );
    await page.route('**/api/**/office/queue*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
    );

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });

    // Hardcoded mock values are gone
    await expect(page.getByText('Ramesh Rao')).toHaveCount(0);
    await expect(page.getByText('28 (41%)')).toHaveCount(0);
    await expect(page.getByText('No recent workshop activity yet.')).toBeVisible();

    // Sidebar: Technicians tab removed, Customers/Reports/Settings locked (not links)
    await expect(page.getByRole('link', { name: 'Technicians' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Customers' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Reports' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Settings' })).toHaveCount(0);
    await expect(page.locator('aside [aria-disabled="true"]')).toHaveCount(3);

    // 3. Staff Management modal creates office/technician user
    await page.route('**/api/**/users/', async (route) => {
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON();
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 'new-tech-1',
            full_name: body.full_name,
            email: body.email,
            role: body.role,
            is_active: true,
            created_at: '2026-12-07T00:00:00Z',
          }),
        });
      } else {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
      }
    });

    await page.getByRole('link', { name: 'Staff Management' }).click();
    await page.getByRole('button', { name: 'Create Staff Account' }).click();
    await page.locator('#staff-full-name').fill('Vikram Tech');
    await page.locator('#staff-email').fill('vikram@servicetrack.internal');
    await page.locator('#staff-password').fill('Secret123');
    await page.locator('#staff-role').selectOption('technician');
    await page.getByRole('button', { name: 'Create Account' }).click();
    await expect(page.getByText(/Created technician account for Vikram Tech/i)).toBeVisible();
  });
});
