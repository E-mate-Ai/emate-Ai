// Run only with a disposable production build using the loopback Supabase fixture.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const http = require('node:http');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const url = 'http://127.0.0.1:41292';
const account = {
  id: '12345678-1234-4234-8234-123456789abc',
  email: 'fixture@example.invalid',
  email_confirmed_at: new Date().toISOString(),
  role: 'authenticated',
  app_metadata: {},
  user_metadata: {},
};
const session = {
  user: account,
  access_token: 'local-test-only',
  refresh_token: 'local-test-only',
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  token_type: 'bearer',
};
const backend = http.createServer((req, res) => {
  res.setHeader('Content-Type', 'application/json');
  const path = req.url.split('?')[0];
  if (path === '/auth/v1/user' && req.headers.authorization === 'Bearer ' + session.access_token)
    return res.end(JSON.stringify(account));
  if (path === '/rest/v1/rpc/download_allowed') return res.end('true');
  if (
    ['/rest/v1/chat_sessions', '/rest/v1/user_notebooks', '/rest/v1/user_subjects'].includes(path)
  )
    return res.end('[]');
  if (path === '/rest/v1/app_releases') return res.end('[]');
  if (path === '/rest/v1/rpc/download_summary')
    return res.end('{"total":0,"today":0,"week":0,"month":0}');
  res.writeHead(404);
  res.end('{}');
});
let app, browser;
async function run() {
  backend.listen(54321, '127.0.0.1');
  await once(backend, 'listening');
  app = spawn(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '41292'],
    {
      stdio: 'inherit',
      env: {
        ...process.env,
        ADMIN_EMAILS: account.email,
        ADMIN_API_KEY: '',
        NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'local-build-fixture',
        SUPABASE_SERVICE_ROLE_KEY: 'fixture-only',
        DOWNLOAD_PUBLIC_ORIGIN: url,
      },
    }
  );
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  await context.route('**/*', (route) =>
    route.request().url().startsWith(url) ? route.continue() : route.abort()
  );
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(14000);
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(url + '/api/admin/downloads/releases');
      assert.equal(res.status, 403);
      break;
    } catch (e) {
      if (i === 39 || e instanceof assert.AssertionError) throw e;
      await page.waitForTimeout(300);
    }
  }
  for (const p of ['windows', 'macos', 'android']) {
    const res = await fetch(url + '/download/' + p);
    assert.equal(res.status, 404);
  }
  await context.addCookies([
    {
      url,
      name: 'sb-127-auth-token',
      value: 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url'),
    },
  ]);
  await context.addInitScript(() => localStorage.setItem('nk-cookie-consent-v1', 'necessary'));
  page.on('response', (r) => {
    if (r.url().includes('/downloads')) console.log(r.status(), r.url().split('?')[0]);
  });
  await page.goto(url + '/admin/downloads');
  await page.getByRole('heading', { name: 'Download Manager' }).waitFor();
  await page.getByText('API Integration', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Upload application' }).count(), 3);
  await page.getByRole('button', { name: 'Upload application' }).first().click();
  await page.getByPlaceholder('1.0.0').fill('1.0.1');
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'bad.apk',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from('fixture'),
    });
  await page.getByRole('button', { name: 'Upload', exact: true }).click();
  await page.getByText('Invalid installer name, type or size').waitFor();
  // Exercise the actual browser slice/hash/retry logic independently of the S3 service test.
  const bytes = Buffer.from('test fixture bytes');
  let attempts = 0,
    received;
  const captured = [];
  const base = url + '/api/admin/downloads/';
  await page.route(base + 'upload/init', (r) =>
    r.fulfill({ json: { id: 'fixture', partSize: 12 } })
  );
  await page.route(base + 'upload/parts', (r) =>
    r.fulfill({ json: { urls: [url + '/test-part', url + '/test-part'] } })
  );
  await page.route(url + '/test-part', (r) => {
    if (++attempts === 1) return r.abort();
    captured.push(r.request().postDataBuffer());
    return r.fulfill({ status: 200, headers: { etag: 'tag' + attempts }, body: '' });
  });
  await page.route(base + 'upload/complete', (r) => {
    received = r.request().postDataJSON();
    return r.fulfill({ json: { success: true } });
  });
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({ name: 'test.exe', mimeType: 'application/octet-stream', buffer: bytes });
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await page.getByText('Upload received. Verification queued.').first().waitFor();
  assert.equal(attempts, 3);
  assert.deepEqual(Buffer.concat(captured), bytes);
  assert.deepEqual(received.etags, ['tag2', 'tag3']);
  assert.equal(
    received.sha256,
    require('node:crypto').createHash('sha256').update(bytes).digest('hex')
  );
  const removed = page.waitForRequest(
    (r) => r.url() === base + 'releases/fixture' && r.method() === 'DELETE'
  );
  await page.route(base + 'releases/fixture', (r) => r.fulfill({ json: { success: true } }));
  await page.route(url + '/test-part', async (r) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await r.abort().catch(() => {});
  });
  await page.getByRole('button', { name: 'Upload application' }).first().click();
  await page.getByPlaceholder('1.0.0').fill('1.0.2');
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({ name: 'test.exe', mimeType: 'application/octet-stream', buffer: bytes });
  const started = page.waitForRequest(url + '/test-part');
  await page.getByRole('button', { name: 'Upload', exact: true }).click();
  await started;
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await removed;
  console.log('Browser SHA-256, part order, retry and cancellation OK');
  await page.getByRole('button', { name: 'Android', exact: true }).click();
  await page.getByRole('button', { name: 'Test metadata API' }).click();
  await page.getByText(/HTTP 404/).waitFor();
  await page.setViewportSize({ width: 390, height: 840 });
  await page.waitForTimeout(300);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log(
    'Manager UI, authorization, invalid upload, API playground, mobile and empty routes OK'
  );
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close();
    app?.kill();
    backend.close();
  });
