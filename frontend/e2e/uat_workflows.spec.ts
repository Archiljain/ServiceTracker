import fs from 'node:fs';
import path from 'node:path';
import { test, expect, type Page, type APIRequestContext } from '@playwright/test';

interface UatCreds {
  adminEmail: string;
  adminPassword: string;
  officeEmail: string;
  officePassword: string;
  tech1Email: string;
  tech1Password: string;
  tech2Email: string;
  tech2Password: string;
}

function loadUatCreds(): UatCreds {
  const credPath = path.resolve(process.cwd(), '..', 'backend', '.env.uat.credentials');
  const raw = fs.readFileSync(credPath, 'utf-8');
  const map: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx > 0) {
      map[trimmed.slice(0, idx)] = trimmed.slice(idx + 1);
    }
  }
  return {
    adminEmail: map.UAT_ADMIN_EMAIL,
    adminPassword: map.UAT_ADMIN_PASSWORD,
    officeEmail: map.UAT_OFFICE_EMAIL,
    officePassword: map.UAT_OFFICE_PASSWORD,
    tech1Email: map.UAT_TECH1_EMAIL,
    tech1Password: map.UAT_TECH1_PASSWORD,
    tech2Email: map.UAT_TECH2_EMAIL,
    tech2Password: map.UAT_TECH2_PASSWORD,
  };
}

const CREDS = loadUatCreds();
const SCREENSHOT_DIR = path.resolve(process.cwd(), 'test-results', 'uat-screenshots');
const STATE_FILE = path.resolve(process.cwd(), 'test-results', 'uat-state.json');

interface SrRef {
  id: string;
  serviceNumber: string;
  trackingToken: string;
}

interface UatState {
  runSuffix: string;
  cust1Mobile: string;
  cust2Mobile: string;
  sr1: SrRef;
  sr2: SrRef;
  sr3: SrRef;
  sr4: SrRef;
}

function saveUatState(state: UatState) {
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
}

function loadUatState(): UatState | null {
  if (!fs.existsSync(STATE_FILE)) return null;
  return JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8')) as UatState;
}

function ensureScreenshotDir() {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

async function loginViaUi(page: Page, email: string, password: string) {
  await page.goto('/login', { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  await page.goto('/login', { waitUntil: 'networkidle' });
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  let inFlight = 0;
  const onReq = (req: { url: () => string }) => {
    if (req.url().includes('/api/')) inFlight += 1;
  };
  const onDone = (req: { url: () => string }) => {
    if (req.url().includes('/api/')) inFlight = Math.max(0, inFlight - 1);
  };
  page.on('request', onReq);
  page.on('requestfinished', onDone);
  page.on('requestfailed', onDone);
  try {
    const landingDataPromise = page
      .waitForResponse(
        (r) =>
          (r.url().includes('/api/v1/office/queue') || r.url().includes('/api/v1/technician/jobs')) &&
          r.status() < 500,
        { timeout: 15_000 }
      )
      .catch(() => null);
    await page.getByRole('button', { name: /Sign In/i }).click();
    await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15_000 });
    await landingDataPromise;
    await expect.poll(() => inFlight, { timeout: 15_000 }).toBe(0);
    await page.waitForTimeout(150);
    await expect.poll(() => inFlight, { timeout: 15_000 }).toBe(0);
  } finally {
    page.off('request', onReq);
    page.off('requestfinished', onDone);
    page.off('requestfailed', onDone);
  }
}

async function apiLogin(request: APIRequestContext, email: string, password: string): Promise<string> {
  const res = await request.post('http://localhost:5173/api/auth/login', {
    data: { email, password },
  });
  expect(res.status()).toBe(200);
  const body = await res.json();
  return body.access_token as string;
}

interface Observability {
  consoleErrors: string[];
  pageErrors: string[];
  requestFailures: string[];
  unexpectedHttpErrors: string[];
}

function attachObservers(
  page: Page,
  allowedErrorStatuses: RegExp[] = [],
  allowedAbortedUrls: RegExp[] = []
): Observability {
  const obs: Observability = {
    consoleErrors: [],
    pageErrors: [],
    requestFailures: [],
    unexpectedHttpErrors: [],
  };
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (!allowedErrorStatuses.some((re) => re.test(txt))) {
        obs.consoleErrors.push(txt);
      }
    }
  });
  page.on('pageerror', (err) => obs.pageErrors.push(err.message));
  page.on('requestfailed', (req) => {
    const errText = req.failure()?.errorText ?? 'failed';
    if (errText === 'net::ERR_ABORTED' && allowedAbortedUrls.some((re) => re.test(req.url()))) {
      return;
    }
    obs.requestFailures.push(`${req.method()} ${req.url()} -> ${errText}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      const line = `${res.status()} ${res.request().method()} ${res.url()}`;
      if (!allowedErrorStatuses.some((re) => re.test(line))) {
        obs.unexpectedHttpErrors.push(line);
      }
    }
  });
  return obs;
}

function assertCleanObservers(obs: Observability) {
  expect(obs.pageErrors, `Uncaught page errors: ${obs.pageErrors.join(' | ')}`).toEqual([]);
  expect(obs.requestFailures, `Request failures: ${obs.requestFailures.join(' | ')}`).toEqual([]);
  expect(obs.unexpectedHttpErrors, `Unexpected HTTP >=400: ${obs.unexpectedHttpErrors.join(' | ')}`).toEqual([]);
  expect(obs.consoleErrors, `Browser console errors: ${obs.consoleErrors.join(' | ')}`).toEqual([]);
}

async function createServiceRequestViaUi(
  page: Page,
  opts: {
    customerMode: 'new' | 'existing';
    customerSearch?: string;
    customerType?: 'individual' | 'business';
    fullName?: string;
    mobile?: string;
    email?: string;
    companyName?: string;
    brand: string;
    model: string;
    serial: string;
    problem: string;
    urgency?: 'normal' | 'high' | 'critical';
    screenshotName?: string;
  }
): Promise<{ id: string; serviceNumber: string; trackingToken: string }> {
  await page.goto('/service-requests/new', { waitUntil: 'networkidle' });

  if (opts.customerMode === 'new') {
    await page.getByRole('button', { name: 'New Customer' }).click();
    if (opts.customerType === 'individual') {
      await page.locator('input[name="customerType"][value="individual"]').check();
    } else {
      await page.locator('input[name="customerType"][value="business"]').check();
    }
    await page.getByPlaceholder('e.g. Rajesh Verma').fill(opts.fullName!);
    await page.getByPlaceholder('e.g. +91 98201 44521').fill(opts.mobile!);
    if (opts.companyName) {
      await page.getByPlaceholder('e.g. Apex Precision Engineering Ltd').fill(opts.companyName);
    }
    if (opts.email) {
      await page.getByPlaceholder('e.g. contact@apexprecision.in').fill(opts.email);
    }
  } else {
    await page.getByRole('button', { name: 'Search Existing' }).click();
    await page.getByPlaceholder('Type to search (e.g. Verma, 98201, Apex)...').fill(opts.customerSearch!);
    const resultBtn = page.locator('button').filter({ hasText: opts.customerSearch! }).first();
    await expect(resultBtn).toBeVisible({ timeout: 10_000 });
    await resultBtn.click();
  }

  // Section B — Machine Identification
  const selects = page.locator('select');
  await selects.nth(0).selectOption('Other Industrial Machinery');
  await selects.nth(1).selectOption('Other / Custom');
  await page.getByPlaceholder('e.g. Ingersoll Rand Custom OEM').fill(opts.brand);
  await page.getByPlaceholder('e.g. GA 37 VSD+').fill(opts.model);
  await page.getByPlaceholder('e.g. APX-2024-8841').fill(opts.serial);
  await page.getByPlaceholder('e.g. Heavy oil deposition around drive housing; front gauge glass cracked').fill('Clean housing, motor cover intact');

  // Section C — Problem
  await page.getByPlaceholder(/Detailed symptoms as reported by customer/i).fill(opts.problem);

  // Section D — Accessory checkbox
  await page.getByText('Foot Pedal Controller').click();

  // Section E — Confirmation checkbox
  await page.locator('input[type="checkbox"]').last().check();

  // Intercept POST /service-requests response to capture id, service_number, one-time tracking_token
  const respPromise = page.waitForResponse(
    (res) => res.url().includes('/service-requests') && res.request().method() === 'POST'
  );
  await page.getByRole('button', { name: /Complete Machine Intake/i }).click();
  const resp = await respPromise;
  expect(resp.status()).toBe(201);
  const body = await resp.json();
  expect(body.tracking_token).toBeTruthy();

  await expect(page.getByText(body.service_number).first()).toBeVisible({ timeout: 10_000 });
  if (opts.screenshotName) {
    // Mask tracking URL/token in DOM before taking screenshot
    await page.evaluate(() => {
      document.querySelectorAll('code, input[readonly]').forEach((el) => {
        if (el instanceof HTMLInputElement) el.value = 'REDACTED_TOKEN';
        else el.textContent = el.textContent?.replace(/\/track\/[^\s]+/, '/track/[REDACTED]') ?? '';
      });
    });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, opts.screenshotName), fullPage: true });
  }

  return {
    id: body.id as string,
    serviceNumber: body.service_number as string,
    trackingToken: body.tracking_token as string,
  };
}

// Shared synthetic SR identifiers created through real UI in Workflow A
let runSuffix = Date.now().toString().slice(-6);
let cust1Mobile = `99${runSuffix}01`;
let cust2Mobile = `99${runSuffix}02`;

let sr1: SrRef; // Juki lockstitch (Workflow A & B)
let sr2: SrRef; // Brother overlock (Workflow C & D)
let sr3: SrRef; // Jack interlock (Workflow E & F)
let sr4: SrRef; // Typical buttonhole (Workflow G & H)

test.describe('Sprint 3C.4C.4 — Functional Browser UAT (A–H)', () => {
  test.setTimeout(90_000);
  test.beforeAll(() => {
    ensureScreenshotDir();
  });
  test.beforeEach(() => {
    const saved = loadUatState();
    if (saved) {
      runSuffix = saved.runSuffix;
      cust1Mobile = saved.cust1Mobile;
      cust2Mobile = saved.cust2Mobile;
      sr1 = saved.sr1;
      sr2 = saved.sr2;
      sr3 = saved.sr3;
      sr4 = saved.sr4;
    }
  });

  test('Workflow A — Service registration, intake, duplicate handling & one-time tracking token', async ({ page, request }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    const obs = attachObservers(page, [/409 .*customers/, /Failed to load resource.*409/]);

    await loginViaUi(page, CREDS.officeEmail, CREDS.officePassword);

    // 1. Register Customer 1 (Individual) + SR-1: Juki Lockstitch
    sr1 = await createServiceRequestViaUi(page, {
      customerMode: 'new',
      customerType: 'individual',
      fullName: `Asha Tailoring ${runSuffix}`,
      mobile: cust1Mobile,
      email: `asha.uat.${runSuffix}@example.com`,
      brand: 'Juki',
      model: 'DDL-8700-7',
      serial: `JUKI-${runSuffix}-01`,
      problem: 'Thread tension assembly slipping and needle bar timing drift under continuous load.',
      screenshotName: 'workflow_A_intake_success_masked.png',
    });

    // 2. Register Customer 2 (Business) + SR-2: Brother Overlock
    sr2 = await createServiceRequestViaUi(page, {
      customerMode: 'new',
      customerType: 'business',
      fullName: `Vikram Production Mgr ${runSuffix}`,
      mobile: cust2Mobile,
      companyName: `UAT Garment Exports ${runSuffix} Pvt Ltd`,
      email: `exports.uat.${runSuffix}@example.com`,
      brand: 'Brother',
      model: 'DB2-B737',
      serial: `BRO-${runSuffix}-02`,
      problem: 'Upper looper collision and erratic servo motor speed controller fault.',
    });

    // 3. Create SR-3 (Jack Interlock) selecting Existing Customer 2 via search
    sr3 = await createServiceRequestViaUi(page, {
      customerMode: 'existing',
      customerSearch: `UAT Garment Exports ${runSuffix}`,
      brand: 'Jack',
      model: 'JK-8569ADI',
      serial: `JACK-${runSuffix}-03`,
      problem: 'Differential feed dog wear causing puckering on knit fabric.',
    });

    // 4. Create SR-4 (Typical Buttonhole) selecting Existing Customer 1 via search
    sr4 = await createServiceRequestViaUi(page, {
      customerMode: 'existing',
      customerSearch: `Asha Tailoring ${runSuffix}`,
      brand: 'Typical',
      model: 'GT670',
      serial: `TYP-${runSuffix}-04`,
      problem: 'Buttonhole knife solenoid intermittent actuation.',
    });

    // Verify all 4 Service IDs are unique
    const ids = new Set([sr1.serviceNumber, sr2.serviceNumber, sr3.serviceNumber, sr4.serviceNumber]);
    expect(ids.size).toBe(4);

    // 5. Verify accidental duplicate customer (same full_name + mobile_number) returns 409 Conflict
    const officeTok = await apiLogin(request, CREDS.officeEmail, CREDS.officePassword);
    const dupRes = await request.post('http://localhost:5173/api/customers/', {
      headers: { Authorization: `Bearer ${officeTok}` },
      data: {
        full_name: `Asha Tailoring ${runSuffix}`,
        mobile_number: cust1Mobile,
        customer_type: 'individual',
      },
    });
    expect(dupRes.status()).toBe(409);

    // 6. Verify SR-1 detail page shows machine/customer/history and NEVER exposes raw tracking token
    await page.goto(`/service-requests/${sr1.id}`, { waitUntil: 'networkidle' });
    await expect(page.getByText(sr1.serviceNumber).first()).toBeVisible();
    await expect(page.getByText('Juki').first()).toBeVisible();
    await expect(page.getByText(`Asha Tailoring ${runSuffix}`).first()).toBeVisible();
    const detailBody = await page.locator('body').innerText();
    expect(detailBody).not.toContain(sr1.trackingToken);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'workflow_A_sr1_detail.png'), fullPage: true });

    console.log(`UAT_SRS_CREATED: SR1=${sr1.serviceNumber}, SR2=${sr2.serviceNumber}, SR3=${sr3.serviceNumber}, SR4=${sr4.serviceNumber}`);
    saveUatState({ runSuffix, cust1Mobile, cust2Mobile, sr1, sr2, sr3, sr4 });
    assertCleanObservers(obs);
  });

  test('Workflow B — Estimate creation, revision invalidation, rejection blocking & approval', async ({ page, request }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const obs = attachObservers(page, [
      /400 .*status/,
      /409 .*status/,
      /422 .*status/,
      /Failed to load resource.*40[09]/,
    ]);

    await loginViaUi(page, CREDS.officeEmail, CREDS.officePassword);
    await page.goto(`/service-requests/${sr1.id}`, { waitUntil: 'networkidle' });

    // 1. Assign Technician One to SR-1
    await page.getByRole('button', { name: /Assign Technician/i }).click();
    await page.locator('#technician-select').selectOption({ label: `UAT Technician One (${CREDS.tech1Email})` });
    await page.locator('#reassignment-reason').fill('Initial diagnostic assignment for Juki lockstitch');
    await page.locator('form button[type="submit"]').filter({ hasText: /Assign Technician/i }).click();
    await expect(page.getByText('UAT Technician One').first()).toBeVisible({ timeout: 10_000 });

    // 2. Technician One progresses SR-1 to diagnosing (via API as Tech 1 so Workflow B tests Office decision cleanly)
    const tech1Tok = await apiLogin(request, CREDS.tech1Email, CREDS.tech1Password);
    const diagRes = await request.patch(`http://localhost:5173/api/technician/jobs/${sr1.id}/work-update`, {
      headers: { Authorization: `Bearer ${tech1Tok}` },
      data: { status: 'diagnosing', technician_notes: 'Rotary hook timing off and tension spring fatigued.' },
    });
    expect(diagRes.status()).toBe(200);

    await page.reload({ waitUntil: 'networkidle' });

    // 3. Office creates initial estimate (3500.00)
    await page.getByRole('button', { name: /Create Estimate/i }).click();
    await page.locator('#est-cost').fill('3500.00');
    await page.locator('#est-customer-notes').fill('Rotary hook assembly replacement and calibration.');
    await page.getByRole('button', { name: /Save Estimate/i }).click();
    await expect(page.getByText('₹3500.00').first()).toBeVisible({ timeout: 10_000 });

    // 4. Office records customer APPROVAL of 3500.00 first, then revises estimate to verify approval invalidation
    await page.getByRole('button', { name: /Record Customer Decision/i }).click();
    await page.getByRole('button', { name: /^Approve/i }).click();
    await page.locator('#decision-notes').fill('Customer verbally approved initial quote.');
    await page.getByRole('button', { name: /Confirm Customer Approval/i }).click();
    await expect(page.getByText('Customer estimate approval recorded.')).toBeVisible({ timeout: 15_000 });

    // 5. Revise estimate to 4200.00 -> previous approval must be invalidated (back to Pending + invalidated in history)
    await page.getByRole('button', { name: /Edit Estimate/i }).click();
    await expect(page.locator('#est-cost')).toBeVisible({ timeout: 10_000 });
    await page.locator('#est-cost').fill('4200.00');
    await page.locator('#est-customer-notes').fill('Additional needle bar bushing wear discovered.');
    await page.getByRole('button', { name: /Save Revised Estimate/i }).click();
    await expect(page.getByText('₹4200.00').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/invalidated/i).first()).toBeVisible({ timeout: 15_000 });

    // 6. Record customer REJECTION of 4200.00
    await page.getByRole('button', { name: /Record Customer Decision/i }).click();
    await page.getByRole('button', { name: /^Reject/i }).click();
    await page.locator('#decision-notes').fill('Customer declined 4200 quote, asked for lower-cost option.');
    await page.getByRole('button', { name: /Confirm Customer Rejection/i }).click();
    await expect(page.getByText(/Customer estimate rejection recorded/i)).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'workflow_B_estimate_rejected.png'), fullPage: true });

    // 7. Verify Technician CANNOT move rejected estimate to repairing
    const blockedRepairRes = await request.patch(`http://localhost:5173/api/technician/jobs/${sr1.id}/work-update`, {
      headers: { Authorization: `Bearer ${tech1Tok}` },
      data: { status: 'repairing', technician_notes: 'Trying to repair without approval' },
    });
    expect([400, 409, 422]).toContain(blockedRepairRes.status());

    // 8. Revise estimate to 3800.00 and record customer APPROVAL
    await page.getByRole('button', { name: /Edit Estimate/i }).click();
    await expect(page.locator('#est-cost')).toBeVisible({ timeout: 10_000 });
    await page.locator('#est-cost').fill('3800.00');
    await page.locator('#est-customer-notes').fill('Standard OEM rotary hook option.');
    await page.getByRole('button', { name: /Save Revised Estimate/i }).click();
    await expect(page.getByText('₹3800.00').first()).toBeVisible({ timeout: 15_000 });

    await page.getByRole('button', { name: /Record Customer Decision/i }).click();
    await page.getByRole('button', { name: /^Approve/i }).click();
    await page.locator('#decision-notes').fill('Customer approved 3800.00 revised quote.');
    await page.getByRole('button', { name: /Confirm Customer Approval/i }).click();
    await expect(page.getByText('Customer estimate approval recorded.')).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'workflow_B_estimate_approved.png'), fullPage: true });

    // 9. Verify approved work can proceed to repairing
    const okRepairRes = await request.patch(`http://localhost:5173/api/technician/jobs/${sr1.id}/work-update`, {
      headers: { Authorization: `Bearer ${tech1Tok}` },
      data: { status: 'repairing', technician_notes: 'Starting approved rotary hook replacement.' },
    });
    expect(okRepairRes.status()).toBe(200);

    assertCleanObservers(obs);
  });

  test('Workflow C — Technician repair workflow at 390px mobile width & restrictions', async ({ page, request }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const obs = attachObservers(page, [
      /400 .*/,
      /403 .*/,
      /422 .*/,
      /Failed to load resource.*40[03]/,
    ]);

    // Prepare SR-2 (Brother overlock): assign Tech 1, create & approve estimate via Office API
    const officeTok = await apiLogin(request, CREDS.officeEmail, CREDS.officePassword);
    const techsRes = await request.get('http://localhost:5173/api/office/technicians', {
      headers: { Authorization: `Bearer ${officeTok}` },
    });
    const techs = await techsRes.json();
    const tech1 = techs.find((t: any) => t.email === CREDS.tech1Email);
    expect(tech1).toBeTruthy();

    expect((await request.patch(`http://localhost:5173/api/office/requests/${sr2.id}/assign`, {
      headers: { Authorization: `Bearer ${officeTok}` },
      data: { technician_id: tech1.id },
    })).status()).toBe(200);

    // Log in as Technician One in mobile browser
    await loginViaUi(page, CREDS.tech1Email, CREDS.tech1Password);
    await expect(page).toHaveURL(/\/technician/);
    const switchEnQueue = page.getByRole('button', { name: /English में देखें/i });
    if (await switchEnQueue.isVisible().catch(() => false)) {
      await switchEnQueue.click();
    }
    await expect(page.getByText(sr2.serviceNumber).first()).toBeVisible({ timeout: 10_000 });
    // Unassigned SR-4 must NOT appear in Technician One's queue
    await expect(page.getByText(sr4.serviceNumber)).toHaveCount(0);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'workflow_C_tech_queue_mobile.png'), fullPage: true });

    // Open SR-2 job detail via card button
    const sr2Card = page.locator('div.bg-white').filter({ hasText: sr2.serviceNumber }).first();
    await sr2Card.getByRole('button', { name: /View Job|काम देखें/i }).click();
    await expect(page).toHaveURL(new RegExp(`/technician/jobs/${sr2.id}`));

    const switchEnDetail = page.locator('header button').filter({ hasText: /^हिंदी$/ });
    if (await switchEnDetail.isVisible().catch(() => false)) {
      await switchEnDetail.click();
    }

    // Add diagnosis notes & advance to diagnosing
    await page.locator('#diag-notes').fill('Upper looper timing shifted; servo encoder misaligned.');
    await page.locator('#work-notes').fill('Disassembled looper drive and inspected shaft.');
    await page.locator('#parts-input').fill('Upper Looper, Servo Encoder Sensor');

    await page.getByRole('button', { name: /Diagnosing|Start Diagnosis|जाँच शुरू/i }).first().click();
    await page.getByRole('button', { name: /Submit Work Details|जानकारी जमा करें/i }).click();
    await page.getByRole('button', { name: /Yes, Submit Info|हाँ, जानकारी भेजें/i }).click();
    await expect(page.getByText(/Work information submitted successfully|काम की जानकारी सफलतापूर्वक जमा हो गई/i)).toBeVisible({ timeout: 15_000 });

    // Office creates and approves estimate for SR-2 so Tech 1 can repair -> testing
    expect((await request.patch(`http://localhost:5173/api/office/requests/${sr2.id}/estimate`, {
      headers: { Authorization: `Bearer ${officeTok}` },
      data: { estimated_cost: 5200, customer_visible_notes: 'Looper and servo sensor replacement.' },
    })).status()).toBe(200);
    expect((await request.post(`http://localhost:5173/api/office/requests/${sr2.id}/estimate-decision`, {
      headers: { Authorization: `Bearer ${officeTok}` },
      data: { decision: 'approved', communication_method: 'phone', notes: 'Approved by plant manager.' },
    })).status()).toBe(200);

    await page.reload({ waitUntil: 'networkidle' });
    if (await switchEnDetail.isVisible().catch(() => false)) await switchEnDetail.click();

    // Advance SR-2 to repairing via UI (will expose missing 'approved' case in TechnicianJobDetailPage)
    await page.getByRole('button', { name: /Repairing|Start Repair|मरम्मत/i }).first().click({ timeout: 10_000 });
    await page.locator('#work-notes').fill('Replaced upper looper and recalibrated servo encoder.');
    await page.getByRole('button', { name: /Submit Work Details|जानकारी जमा करें/i }).click();
    await page.getByRole('button', { name: /Yes, Submit Info|हाँ, जानकारी भेजें/i }).click();
    await expect(page.getByText(/Work information submitted successfully|काम की जानकारी सफलतापूर्वक जमा हो गई/i)).toBeVisible({ timeout: 15_000 });

    // Advance SR-2 to testing via UI
    await page.getByRole('button', { name: /Testing|Complete Repair|टेस्टिंग/i }).first().click();
    await page.locator('#work-notes').fill('Completed 30-min overlock stitch test at 4500 RPM.');
    await page.getByRole('button', { name: /Submit Work Details|जानकारी जमा करें/i }).click();
    await page.getByRole('button', { name: /Yes, Submit Info|हाँ, जानकारी भेजें/i }).click();
    await expect(page.getByText(/Work information submitted successfully|काम की जानकारी सफलतापूर्वक जमा हो गई/i)).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'workflow_C_tech_testing_mobile.png'), fullPage: true });

    // Verify invalid transition & prohibited technician actions via backend API
    const tech1Tok = await apiLogin(request, CREDS.tech1Email, CREDS.tech1Password);
    // Cannot jump from testing directly to delivered or ready_for_delivery
    const invalidReady = await request.patch(`http://localhost:5173/api/technician/jobs/${sr2.id}/work-update`, {
      headers: { Authorization: `Bearer ${tech1Tok}` },
      data: { status: 'ready_for_delivery' },
    });
    expect([400, 403, 422]).toContain(invalidReady.status());

    // Cannot publish customer updates, modify estimates, or verify repair
    expect((await request.post(`http://localhost:5173/api/office/requests/${sr2.id}/customer-update`, {
      headers: { Authorization: `Bearer ${tech1Tok}` },
      data: { customer_visible_notes: 'Forbidden tech update' },
    })).status()).toBe(403);
    expect((await request.patch(`http://localhost:5173/api/office/requests/${sr2.id}/estimate`, {
      headers: { Authorization: `Bearer ${tech1Tok}` },
      data: { estimated_cost: 1000 },
    })).status()).toBe(403);
    expect((await request.post(`http://localhost:5173/api/office/requests/${sr2.id}/verify`, {
      headers: { Authorization: `Bearer ${tech1Tok}` },
      data: { final_charges: 1000 },
    })).status()).toBe(403);

    assertCleanObservers(obs);
  });

  test('Workflow D — Office verification, final charges, delivery gating & post-delivery lock', async ({ page, request }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const obs = attachObservers(page, [/400 .*/, /409 .*/, /422 .*/, /Failed to load resource.*40[09]/]);

    const officeTok = await apiLogin(request, CREDS.officeEmail, CREDS.officePassword);
    const tech1Tok = await apiLogin(request, CREDS.tech1Email, CREDS.tech1Password);

    // Ensure SR-2 reaches 'testing' via Technician API (decoupled from Workflow C UI defect on 'approved' status)
    const sr2State = await (await request.get(`http://localhost:5173/api/service-requests/${sr2.id}`, {
      headers: { Authorization: `Bearer ${officeTok}` },
    })).json();
    if (sr2State.status === 'approved') {
      expect((await request.patch(`http://localhost:5173/api/technician/jobs/${sr2.id}/work-update`, {
        headers: { Authorization: `Bearer ${tech1Tok}` },
        data: { status: 'repairing', technician_notes: 'Replaced upper looper and recalibrated servo encoder.' },
      })).status()).toBe(200);
      expect((await request.patch(`http://localhost:5173/api/technician/jobs/${sr2.id}/work-update`, {
        headers: { Authorization: `Bearer ${tech1Tok}` },
        data: { status: 'testing', technician_notes: 'Completed 30-min overlock stitch test at 4500 RPM.' },
      })).status()).toBe(200);
    }

    // 1. Verify delivery is rejected BEFORE office verification (while SR-2 is in testing)
    const preVerifyDeliver = await request.post(`http://localhost:5173/api/office/requests/${sr2.id}/deliver`, {
      headers: { Authorization: `Bearer ${officeTok}` },
      data: { customer_visible_notes: 'Premature delivery attempt' },
    });
    expect([400, 409, 422]).toContain(preVerifyDeliver.status());

    // 2. Office opens SR-2 detail page, records final charges (5200.00) & verifies repair
    await loginViaUi(page, CREDS.officeEmail, CREDS.officePassword);
    await page.goto(`/service-requests/${sr2.id}`, { waitUntil: 'networkidle' });

    await page.getByRole('button', { name: /Verify Repair & Mark Ready for Delivery/i }).click();
    await page.locator('#verify-final-charges').fill('5200.00');
    await page.locator('#verify-internal').fill('Verified Brother DB2-B737 stitch uniformity.');
    await page.locator('form').filter({ has: page.locator('#verify-final-charges') }).locator('button[type="submit"]').click();
    await expect(page.getByText(/Ready for Delivery/i).first()).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'workflow_D_verified_ready.png'), fullPage: true });

    // 3. Record full payment (5200.00) so delivery gate passes
    await page.getByRole('button', { name: /Record Payment/i }).click();
    await page.locator('#pay-amount').fill('5200.00');
    await page.locator('#pay-method').selectOption('upi');
    await page.locator('#pay-ref').fill(`UAT-UPI-${runSuffix}`);
    await page.locator('form').filter({ has: page.locator('#pay-amount') }).locator('button[type="submit"]').click();
    await expect(page.getByText(/Paid/i).first()).toBeVisible({ timeout: 10_000 });

    // 4. Complete delivery through UI
    await page.getByRole('button', { name: /Confirm Delivery to Customer/i }).click();
    await page.locator('#deliver-internal-notes').fill('Handed over to UAT Garment Exports representative.');
    await page.getByRole('button', { name: /Mark as Delivered/i }).click();
    await expect(page.getByText(/Delivered/i).first()).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'workflow_D_delivered.png'), fullPage: true });

    // 5. Verify delivered job cannot be casually reopened or modified
    const reopenTech = await request.patch(`http://localhost:5173/api/technician/jobs/${sr2.id}/work-update`, {
      headers: { Authorization: `Bearer ${await apiLogin(request, CREDS.tech1Email, CREDS.tech1Password)}` },
      data: { status: 'repairing' },
    });
    expect([400, 403, 409, 422]).toContain(reopenTech.status());

    const postDeliverEst = await request.patch(`http://localhost:5173/api/office/requests/${sr2.id}/estimate`, {
      headers: { Authorization: `Bearer ${officeTok}` },
      data: { estimated_cost: 9999 },
    });
    expect([400, 409, 422]).toContain(postDeliverEst.status());

    assertCleanObservers(obs);
  });

  test('Workflow E — Payment, partial payment, overpayment block, waiver rules & balance sync', async ({ page, request }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const obs = attachObservers(page, [/400 .*/, /403 .*/, /409 .*/, /422 .*/, /Failed to load resource.*40[039]/]);

    const officeTok = await apiLogin(request, CREDS.officeEmail, CREDS.officePassword);
    const adminTok = await apiLogin(request, CREDS.adminEmail, CREDS.adminPassword);

    // 1. Verify payment BEFORE estimate approval is rejected on SR-3 (Jack interlock)
    const preApprovalPay = await request.post(`http://localhost:5173/api/office/requests/${sr3.id}/payments`, {
      headers: { Authorization: `Bearer ${officeTok}` },
      data: { amount: 500, payment_method: 'cash', notes: 'Too early' },
    });
    expect([400, 409, 422]).toContain(preApprovalPay.status());

    // Progress SR-3 through assign -> diagnosing -> estimate (4000.00) -> approve -> repairing -> testing -> verify (final_charges=4000.00)
    const techs = await (await request.get('http://localhost:5173/api/office/technicians', {
      headers: { Authorization: `Bearer ${officeTok}` },
    })).json();
    const tech1 = techs.find((t: any) => t.email === CREDS.tech1Email);
    const tech1Tok = await apiLogin(request, CREDS.tech1Email, CREDS.tech1Password);

    expect((await request.patch(`http://localhost:5173/api/office/requests/${sr3.id}/assign`, {
      headers: { Authorization: `Bearer ${officeTok}` },
      data: { technician_id: tech1.id },
    })).status()).toBe(200);
    expect((await request.patch(`http://localhost:5173/api/technician/jobs/${sr3.id}/work-update`, {
      headers: { Authorization: `Bearer ${tech1Tok}` },
      data: { status: 'diagnosing', technician_notes: 'Feed dog worn.' },
    })).status()).toBe(200);
    expect((await request.patch(`http://localhost:5173/api/office/requests/${sr3.id}/estimate`, {
      headers: { Authorization: `Bearer ${officeTok}` },
      data: { estimated_cost: 4000, customer_visible_notes: 'Feed dog kit & timing.' },
    })).status()).toBe(200);
    expect((await request.post(`http://localhost:5173/api/office/requests/${sr3.id}/estimate-decision`, {
      headers: { Authorization: `Bearer ${officeTok}` },
      data: { decision: 'approved', communication_method: 'phone', notes: 'Approved 4000.' },
    })).status()).toBe(200);
    expect((await request.patch(`http://localhost:5173/api/technician/jobs/${sr3.id}/work-update`, {
      headers: { Authorization: `Bearer ${tech1Tok}` },
      data: { status: 'repairing', technician_notes: 'Replacing feed dog.' },
    })).status()).toBe(200);
    expect((await request.patch(`http://localhost:5173/api/technician/jobs/${sr3.id}/work-update`, {
      headers: { Authorization: `Bearer ${tech1Tok}` },
      data: { status: 'testing', technician_notes: 'Stitch testing.' },
    })).status()).toBe(200);
    expect((await request.post(`http://localhost:5173/api/office/requests/${sr3.id}/verify`, {
      headers: { Authorization: `Bearer ${officeTok}` },
      data: { final_charges: 4000 },
    })).status()).toBe(200);

    // 2. Log in as Office UI, record partial payment 1500.00 (CASH)
    await loginViaUi(page, CREDS.officeEmail, CREDS.officePassword);
    await page.goto(`/service-requests/${sr3.id}`, { waitUntil: 'networkidle' });

    await page.getByRole('button', { name: /Record Payment/i }).click();
    await page.locator('#pay-amount').fill('1500.00');
    await page.locator('#pay-method').selectOption('cash');
    await page.locator('#pay-notes').fill('Partial cash advance');
    await page.locator('form').filter({ has: page.locator('#pay-amount') }).locator('button[type="submit"]').click();
    await expect(page.getByText('₹1500.00').first()).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('₹2500.00').first()).toBeVisible({ timeout: 10_000 }); // Balance due = 2500

    // 3. Verify payment exceeding remaining authorized balance (3000 > 2500) is rejected
    const overPayRes = await request.post(`http://localhost:5173/api/office/requests/${sr3.id}/payments`, {
      headers: { Authorization: `Bearer ${officeTok}` },
      data: { amount: 3000, payment_method: 'cash', notes: 'Overpayment test' },
    });
    expect([400, 422]).toContain(overPayRes.status());

    // 4. Record remaining partial payment 1500.00 (NEFT) -> total paid = 3000.00, balance = 1000.00
    await page.getByRole('button', { name: /Record Payment/i }).click();
    await page.locator('#pay-amount').fill('1500.00');
    await page.locator('#pay-method').selectOption('neft');
    await page.locator('#pay-notes').fill('Second installment');
    await page.locator('form').filter({ has: page.locator('#pay-amount') }).locator('button[type="submit"]').click();
    await expect(page.getByText('₹3000.00').first()).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('₹1000.00').first()).toBeVisible({ timeout: 10_000 });

    // 5. Verify waiver WITHOUT a reason is rejected
    const emptyWaiver = await request.post(`http://localhost:5173/api/office/requests/${sr3.id}/waiver`, {
      headers: { Authorization: `Bearer ${adminTok}` },
      data: { amount: 1000, reason: '   ' },
    });
    expect([400, 422]).toContain(emptyWaiver.status());

    // 6. Log in as Admin UI and record valid waiver of remaining 1000.00
    await loginViaUi(page, CREDS.adminEmail, CREDS.adminPassword);
    await page.goto(`/service-requests/${sr3.id}`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Issue Fee Waiver/i }).click();
    await page.locator('#waiver-amount').fill('1000.00');
    await page.locator('#waiver-reason').fill('Goodwill discount for repeat business account');
    await page.getByRole('button', { name: /Review Waiver/i }).click();
    const waiverRespPromise = page.waitForResponse(
      (res) => res.url().includes('/waiver') && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /Confirm & Record Waiver/i }).click();
    expect((await waiverRespPromise).status()).toBe(200);

    await expect(page.getByText('Goodwill discount for repeat business account').first()).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'workflow_E_payment_and_waiver_totals.png'), fullPage: true });

    // Verify backend summary explicitly separates total_paid (3000.00) from total_waived (1000.00)
    const paySum = await (await request.get(`http://localhost:5173/api/office/requests/${sr3.id}/payments`, {
      headers: { Authorization: `Bearer ${adminTok}` },
    })).json();
    expect(Number(paySum.total_paid)).toBe(3000);
    expect(Number(paySum.total_waived)).toBe(1000);
    expect(Number(paySum.balance_due)).toBe(0);
    expect(paySum.payment_status).toBe('paid');

    assertCleanObservers(obs);
  });

  test('Workflow F — Public customer tracking, privacy masking & zero token storage', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const obs = attachObservers(page, [/404 .*public\/track/, /Failed to load resource.*404/]);

    // 1. Office publishes a customer-visible progress update with separate internal note on SR-3
    await loginViaUi(page, CREDS.officeEmail, CREDS.officePassword);
    await page.goto(`/service-requests/${sr3.id}`, { waitUntil: 'networkidle' });

    const publicMsg = `Jack interlock stitch calibration verified (${runSuffix}).`;
    const internalSecret = `INTERNAL_ONLY_MARGIN_CHECK_${runSuffix}`;
    await page.locator('#pub-cust-update').fill(publicMsg);
    await page.locator('#pub-internal-note').fill(internalSecret);
    const updateSaved = page.waitForResponse(
      (r) => r.request().method() === 'POST' && r.url().includes(sr3.id) && r.status() === 200,
      { timeout: 15_000 }
    );
    await page.getByRole('button', { name: /Publish Customer Update/i }).click();
    await updateSaved;
    await expect(page.getByText(publicMsg).first()).toBeVisible({ timeout: 10_000 });

    // 2. Open fresh unauthenticated context at mobile width (390px) for public tracking
    const pubContext = await page.context().browser()!.newContext({ viewport: { width: 390, height: 844 } });
    const pubPage = await pubContext.newPage();
    const pubObs = attachObservers(
      pubPage,
      [/404 .*public\/track/, /Failed to load resource.*404/],
      [/\/api\/public\/track\//]
    );

    await pubPage.goto(`/track/${sr3.trackingToken}`, { waitUntil: 'networkidle' });
    await expect(pubPage.getByText(sr3.serviceNumber).first()).toBeVisible({ timeout: 10_000 });
    await expect(pubPage.getByText(publicMsg).first()).toBeVisible({ timeout: 10_000 });

    const pubText = await pubPage.locator('body').innerText();
    // Internal technician/office notes, financial numbers, staff names/emails, and full mobile must NEVER appear
    expect(pubText).not.toContain(internalSecret);
    expect(pubText).not.toContain('Feed dog worn.');
    expect(pubText).not.toContain('4000');
    expect(pubText).not.toContain('3000');
    expect(pubText).not.toContain('uat.office@servicetrack.internal');
    expect(pubText).not.toContain('UAT Technician One');
    expect(pubText).not.toContain(cust2Mobile); // Full mobile masked

    // Verify raw tracking token is NOT persisted in localStorage or sessionStorage
    const storageDump = await pubPage.evaluate(() => ({
      ls: JSON.stringify(window.localStorage),
      ss: JSON.stringify(window.sessionStorage),
    }));
    expect(storageDump.ls).not.toContain(sr3.trackingToken);
    expect(storageDump.ss).not.toContain(sr3.trackingToken);

    await pubPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'workflow_F_public_tracking_mobile.png'), fullPage: true });

    // 3. Invalid tracking token returns intended error UI
    await pubPage.goto('/track/invalid_token_uat_check_000', { waitUntil: 'networkidle' });
    await expect(pubPage.getByText(/not found|invalid|unavailable|unable/i).first()).toBeVisible({ timeout: 10_000 });

    assertCleanObservers(pubObs);
    await pubContext.close();
    assertCleanObservers(obs);
  });

  test('Workflow G — Role isolation, backend authorization & technician privacy across all 4 roles', async ({ page, request }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const obs = attachObservers(page, [/403 .*/, /401 .*/, /Failed to load resource.*40[13]/]);

    const adminTok = await apiLogin(request, CREDS.adminEmail, CREDS.adminPassword);
    const officeTok = await apiLogin(request, CREDS.officeEmail, CREDS.officePassword);
    const tech1Tok = await apiLogin(request, CREDS.tech1Email, CREDS.tech1Password);
    const tech2Tok = await apiLogin(request, CREDS.tech2Email, CREDS.tech2Password);

    // 1. Admin can access user management & office operations
    expect((await request.get('http://localhost:5173/api/users/', { headers: { Authorization: `Bearer ${adminTok}` } })).status()).toBe(200);
    expect((await request.get(`http://localhost:5173/api/office/requests/${sr1.id}/payments`, { headers: { Authorization: `Bearer ${adminTok}` } })).status()).toBe(200);

    // 2. Office user can access office queue, denied admin-only /api/users/
    expect((await request.get('http://localhost:5173/api/office/queue', { headers: { Authorization: `Bearer ${officeTok}` } })).status()).toBe(200);
    expect((await request.get('http://localhost:5173/api/users/', { headers: { Authorization: `Bearer ${officeTok}` } })).status()).toBe(403);

    // 3. Technician Two CANNOT access Technician One's job (SR-1) (returns 404 non-enumeration or 403)
    expect([403, 404]).toContain((await request.get(`http://localhost:5173/api/technician/jobs/${sr1.id}`, { headers: { Authorization: `Bearer ${tech2Tok}` } })).status());

    // 4. Technician One job detail API response must NOT contain customer phone or email
    const t1JobRes = await request.get(`http://localhost:5173/api/technician/jobs/${sr1.id}`, {
      headers: { Authorization: `Bearer ${tech1Tok}` },
    });
    expect(t1JobRes.status()).toBe(200);
    const t1JobBody = JSON.stringify(await t1JobRes.json());
    expect(t1JobBody).not.toContain(cust1Mobile);
    expect(t1JobBody).not.toContain(`asha.uat.${runSuffix}@example.com`);
    expect(t1JobBody).not.toContain('mobile_number');

    // 5. Technician cannot access office financial/queue endpoints
    expect((await request.get('http://localhost:5173/api/office/queue', { headers: { Authorization: `Bearer ${tech1Tok}` } })).status()).toBe(403);
    expect((await request.get(`http://localhost:5173/api/office/requests/${sr1.id}/payments`, { headers: { Authorization: `Bearer ${tech1Tok}` } })).status()).toBe(403);

    // 6. Unauthenticated public users get 401 on protected endpoints
    expect((await request.get('http://localhost:5173/api/office/queue')).status()).toBe(401);
    expect((await request.get('http://localhost:5173/api/technician/jobs')).status()).toBe(401);

    // 7. Technician UI isolation: logging in as Tech 1 and navigating to /service-requests shows Access Restricted
    await loginViaUi(page, CREDS.tech1Email, CREDS.tech1Password);
    await page.goto('/service-requests', { waitUntil: 'networkidle' });
    await expect(page.getByText(/Access Restricted/i)).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'workflow_G_tech_route_isolation.png'), fullPage: true });

    assertCleanObservers(obs);
  });

  test('Workflow H — Unassigned assignment, reassignment reason, same-tech block & failure resilience', async ({ page, request }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const obs = attachObservers(page, [/400 .*/, /422 .*/, /Failed to load resource.*400/]);

    const officeTok = await apiLogin(request, CREDS.officeEmail, CREDS.officePassword);
    const techs = await (await request.get('http://localhost:5173/api/office/technicians', {
      headers: { Authorization: `Bearer ${officeTok}` },
    })).json();
    const tech1 = techs.find((t: any) => t.email === CREDS.tech1Email);
    const tech2 = techs.find((t: any) => t.email === CREDS.tech2Email);

    await loginViaUi(page, CREDS.officeEmail, CREDS.officePassword);
    await page.goto(`/service-requests/${sr4.id}`, { waitUntil: 'networkidle' });

    // 1. Assign initially unassigned SR-4 (Typical buttonhole) to Tech 1 without needing reassignment reason
    await page.getByRole('button', { name: /Assign Technician/i }).click();
    await page.locator('#technician-select').selectOption(tech1.id);
    await page.locator('form button[type="submit"]').filter({ hasText: /Assign Technician/i }).click();
    await expect(page.getByText('UAT Technician One').first()).toBeVisible({ timeout: 10_000 });

    // 2. Verify same-technician reassignment is rejected by backend
    const sameTechRes = await request.patch(`http://localhost:5173/api/office/requests/${sr4.id}/assign`, {
      headers: { Authorization: `Bearer ${officeTok}` },
      data: { technician_id: tech1.id, reassignment_reason: 'Same tech attempt' },
    });
    expect([400, 422]).toContain(sameTechRes.status());

    // 3. Verify blank/whitespace reassignment reason is rejected by backend when changing to Tech 2
    const blankReasonRes = await request.patch(`http://localhost:5173/api/office/requests/${sr4.id}/assign`, {
      headers: { Authorization: `Bearer ${officeTok}` },
      data: { technician_id: tech2.id, reassignment_reason: '   ' },
    });
    expect([400, 422]).toContain(blankReasonRes.status());

    // 4. Reassign SR-4 from Tech 1 to Tech 2 with valid mandatory reason through UI
    await page.getByRole('button', { name: /Reassign Technician/i }).click();
    await page.locator('#technician-select').selectOption(tech2.id);
    await page.locator('#reassignment-reason').fill('Tech 1 occupied with Brother overlock; balancing buttonhole load.');
    await page.locator('form button[type="submit"]').filter({ hasText: /Confirm Reassignment/i }).click();
    await expect(page.getByText('UAT Technician Two').first()).toBeVisible({ timeout: 10_000 });

    // 5. Verify assignment history preserves both original assignment & reassignment
    const histRes = await request.get(`http://localhost:5173/api/office/requests/${sr4.id}/assignments`, {
      headers: { Authorization: `Bearer ${officeTok}` },
    });
    expect(histRes.status()).toBe(200);
    const hist = await histRes.json();
    expect(hist.length).toBe(2);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'workflow_H_reassignment_history.png'), fullPage: true });

    // 6. Simulate failed network request on customer update and verify saved status is NOT corrupted
    await page.route(`**/api/office/requests/${sr4.id}/customer-update`, (route) => route.abort('failed'));
    await page.locator('#pub-cust-update').fill('Simulated network drop update');
    await page.getByRole('button', { name: /Publish Customer Update/i }).click();
    await expect(page.locator('#pub-cust-update')).toHaveValue('Simulated network drop update');
    await page.unroute(`**/api/office/service-requests/${sr4.id}/customer-update`);

    const sr4After = await (await request.get(`http://localhost:5173/api/service-requests/${sr4.id}`, {
      headers: { Authorization: `Bearer ${officeTok}` },
    })).json();
    expect(sr4After.status).toBe('received');

    assertCleanObservers(obs);
  });
});
