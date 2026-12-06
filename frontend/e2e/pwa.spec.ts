import { test, expect } from '@playwright/test';
import http from 'http';
import fs from 'fs';
import path from 'path';

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

test.describe('ServiceTrack PWA Verification (Production dist build)', () => {
  let server: http.Server | null = null;
  let baseUrl = '';
  let swVersion = 1;

  test.beforeAll(async () => {
    server = http.createServer((req, res) => {
      const reqPath = (req.url || '/').split('?')[0];
      if (reqPath === '/sw.js') {
        const swContent = fs.readFileSync(path.join(DIST_DIR, 'sw.js'), 'utf-8');
        res.writeHead(200, {
          'Content-Type': 'application/javascript; charset=utf-8',
          'Cache-Control': 'no-cache',
        });
        res.end(swVersion > 1 ? `${swContent}\n// pwa-e2e-update-v${swVersion}\n` : swContent);
        return;
      }

      const relPath = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
      let filePath = path.join(DIST_DIR, relPath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        // Render-style SPA fallback to index.html for non-file routes
        filePath = path.join(DIST_DIR, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });

    await new Promise<void>((resolve) => {
      server!.listen(0, '127.0.0.1', () => {
        const addr = server!.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  test.afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    }
  });

  for (const vp of [
    { name: 'desktop', width: 1440, height: 900 },
    { name: 'mobile', width: 390, height: 844 },
  ]) {
    test(`Manifest, icons, SW registration, routing, and zero API caching (${vp.name})`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => pageErrors.push(err.message));

      // Mock public tracking API at context level (intercepts Service Worker NetworkOnly fetch too)
      await page.context().route('**/api/public/track/trk_pwa_nocache_test*', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            service_number: 'SR-2026-PWA1',
            machine_brand: 'Juki',
            machine_model: 'DDL-8700',
            machine_category: 'Other Industrial Machinery',
            created_at: '2026-12-01T10:00:00Z',
            status: 'diagnosing',
            customer_progress_update: 'PWA live API response.',
            customer_name: 'PWA Test Customer',
            masked_mobile_number: '998***0001',
            timeline: [],
          }),
        })
      );

      // 1. Load /login and verify HTML + iOS metadata
      await page.goto(`${baseUrl}/login`, { waitUntil: 'networkidle' });
      await expect(page).toHaveTitle('ServiceTrack');
      await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');
      await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', '/apple-touch-icon.png');
      await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#2563eb');
      await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes');
      await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', 'ServiceTrack');

      // 2. Verify manifest.webmanifest accessibility and required fields
      const manifestRes = await page.request.get(`${baseUrl}/manifest.webmanifest`);
      expect(manifestRes.status()).toBe(200);
      const manifest = await manifestRes.json();
      expect(manifest.name).toBe('ServiceTrack');
      expect(manifest.short_name).toBe('ServiceTrack');
      expect(manifest.display).toBe('standalone');
      expect(manifest.start_url).toBe('/');
      expect(manifest.scope).toBe('/');
      expect(manifest.theme_color).toBe('#2563eb');
      expect(manifest.background_color).toBe('#f8fafc');
      expect(manifest.icons).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' }),
          expect.objectContaining({ src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' }),
          expect.objectContaining({ src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }),
        ])
      );

      // 3. Verify all icon files load 200 OK with exact pixel dimensions
      const iconDims = await page.evaluate(async () => {
        const checks = [
          { src: '/pwa-192x192.png', w: 192, h: 192 },
          { src: '/pwa-512x512.png', w: 512, h: 512 },
          { src: '/pwa-maskable-512x512.png', w: 512, h: 512 },
          { src: '/apple-touch-icon.png', w: 180, h: 180 },
        ];
        const results = [];
        for (const item of checks) {
          const img = new Image();
          await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject(new Error(`Failed to load ${item.src}`));
            img.src = item.src;
          });
          results.push({ src: item.src, naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight, expectedW: item.w, expectedH: item.h });
        }
        return results;
      });
      for (const dim of iconDims) {
        expect(dim.naturalWidth).toBe(dim.expectedW);
        expect(dim.naturalHeight).toBe(dim.expectedH);
      }

      // 4. Verify Service Worker registers and activates
      const swRes = await page.request.get(`${baseUrl}/sw.js`);
      expect(swRes.status()).toBe(200);
      const swState = await page.evaluate(async () => {
        const reg = await navigator.serviceWorker.ready;
        return {
          scope: reg.scope,
          activeScript: reg.active?.scriptURL || null,
          state: reg.active?.state || null,
        };
      });
      expect(swState.activeScript).toContain('/sw.js');
      expect(swState.state).toBe('activated');

      // 5. Verify SPA deep link & page refresh on /track/:token
      await page.goto(`${baseUrl}/track/trk_pwa_nocache_test`, { waitUntil: 'networkidle' });
      await expect(page.getByText('SR-2026-PWA1').first()).toBeVisible();
      await page.reload({ waitUntil: 'networkidle' });
      await expect(page.getByText('SR-2026-PWA1').first()).toBeVisible();

      // 6. Verify ZERO /api/ URLs are stored in CacheStorage
      const cachedUrls = await page.evaluate(async () => {
        const names = await caches.keys();
        const urls: string[] = [];
        for (const name of names) {
          const cache = await caches.open(name);
          const keys = await cache.keys();
          for (const req of keys) urls.push(req.url);
        }
        return urls;
      });
      expect(cachedUrls.length).toBeGreaterThan(0);
      expect(cachedUrls.filter((u) => u.includes('/api/'))).toEqual([]);

      expect(pageErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);
    });
  }

  test('Prompt update lifecycle: waiting SW shows banner without auto-reload, Reload now activates it', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    await page.addInitScript(() => {
      window.localStorage.setItem('access_token', 'mock-office-jwt');
    });
    await page.context().route('**/api/v1/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
    );
    await page.context().route('**/api/**/auth/me', (route) =>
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
    await page.context().route('**/api/**/health', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'online', service: 'ServiceTrack API', environment: 'uat', database: 'healthy' }),
      })
    );

    swVersion = 1;
    await page.goto(`${baseUrl}/service-requests`, { waitUntil: 'networkidle' });
    await page.evaluate(() => navigator.serviceWorker.ready);
    // Reload once so the v1 service worker actively controls the page (real user session)
    await page.reload({ waitUntil: 'networkidle' });
    const hasController = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
    expect(hasController).toBe(true);

    // Normal use: when no update is available, banner is NOT shown
    await expect(page.getByText('A new version of ServiceTrack is available.')).toHaveCount(0);

    // User has unsaved input on the page
    const searchInput = page.locator('input').first();
    await searchInput.fill('Unsaved Juki Work');

    // Serve sw.js v2 from HTTP server and trigger update check
    swVersion = 2;
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      await reg?.update();
    });

    // Prompt banner appears, waiting worker is present, and NO automatic reload occurs
    await expect(page.getByText('A new version of ServiceTrack is available.')).toBeVisible({ timeout: 10_000 });
    const hasWaiting = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration('/');
      return Boolean(reg?.waiting);
    });
    expect(hasWaiting).toBe(true);
    await expect(searchInput).toHaveValue('Unsaved Juki Work');

    // Clicking "Reload now" sends SKIP_WAITING, activates the waiting worker, and reloads
    await page.getByRole('button', { name: 'Reload now' }).click();

    await expect
      .poll(
        () =>
          page
            .evaluate(async () => {
              const reg = await navigator.serviceWorker.ready;
              return { waiting: Boolean(reg.waiting), state: reg.active?.state };
            })
            .catch(() => ({ waiting: true, state: 'reloading' })),
        { timeout: 10_000 }
      )
      .toEqual({ waiting: false, state: 'activated' });
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('A new version of ServiceTrack is available.')).toHaveCount(0);
  });
});
