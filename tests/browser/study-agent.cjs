const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
// Local node_modules can mask missing files in the serverless route bundles.
for (const route of ['chat', 'parse-pdf', 'documents/parse']) {
  const manifest = require('node:path').resolve(
    process.env.DIST_DIR || '.next',
    'server/app/api',
    route,
    'route.js.nft.json'
  );
  const { files } = require(manifest);
  for (const asset of [
    'tesseract.js/src/worker-script/node/index.js',
    'tesseract.js-core/tesseract-core-lstm.wasm',
    'tesseract.js-core/tesseract-core-simd-lstm.wasm',
    '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  ]) {
    assert.ok(
      files.some((file) => file.endsWith(asset)),
      route + ' missing ' + asset
    );
  }
}

// Run against an isolated local production build with fixture data only.
const errors = [];
const server = spawn(
  process.execPath,
  [
    '-r',
    __dirname + '/provider.cjs',
    'node_modules/next/dist/bin/next',
    'start',
    '--hostname',
    '127.0.0.1',
    '-p',
    '41291',
  ],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'local-build-fixture',
      EMATE_GUEST_LEDGER: 'false',
      SUPABASE_SERVICE_ROLE_KEY: '',
      OPENROUTER_SERVER_FREE_KEY: 'local-fixture-only',
    },
  }
);
const url = 'http://127.0.0.1:41291';
let browser, page;
async function run() {
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ acceptDownloads: true });
  await context.route('**/*', (route) =>
    route.request().url().startsWith(url) ? route.continue() : route.abort()
  );
  await context.addCookies([
    { name: 'guest_mode', value: 'true', url },
    { name: 'is_guest_user', value: 'true', url },
  ]);
  await context.addInitScript(() => {
    localStorage.setItem('nk-guide-completed', 'true');
    localStorage.setItem('nk-cookie-consent-v1', 'necessary');
  });
  page = await context.newPage();
  page.setDefaultTimeout(16000);
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('response', (r) => {
    if (r.url().includes('/api/')) console.log(r.status(), r.url().split('/api/')[1].slice(0, 60));
  });
  for (let i = 0; i < 30; i++) {
    try {
      await page.goto(url + '/ai-topper-chat', { waitUntil: 'domcontentloaded' });
      break;
    } catch {
      await page.waitForTimeout(400);
    }
  }
  await page.waitForTimeout(1600);
  const input = page.locator('textarea:visible').first();
  await input.fill(
    'Create 1 flashcard, 1 quiz and a 2-day study plan on Optics as PDF, DOCX, CSV and PPTX'
  );
  await input.press('Enter');
  await page.getByText('Optics.pdf', { exact: true }).first().waitFor({ timeout: 30000 });
  const state = await page.evaluate(() => ({
    files: JSON.parse(localStorage.getItem('nk-library-items')).map((f) => f.fileName),
    deck: JSON.parse(localStorage.getItem('emate_flashcard_decks_v1'))[0].title,
    days: JSON.parse(localStorage.getItem('emate-study-plan')).structured.weeklyRoadmap.length,
    credits: localStorage.getItem('nk-guest-credits'),
  }));
  console.log('SAVED', state);
  assert.equal(state.files.length, 4);
  assert.equal(state.days, 2);
  assert.equal(state.credits, '49');
  for (const file of state.files) {
    const dl = page.waitForEvent('download');
    await page.getByText(file, { exact: true }).first().click();
    const download = await dl;
    const bytes = require('fs').statSync(await download.path()).size;
    console.log('DOWNLOAD', file, bytes);
    assert.ok(bytes > 10);
  }
  const body = await page.locator('body').innerText();
  console.log(
    'QUIZ?',
    body.includes('Which is a wave?'),
    'saving status?',
    body.includes('Saving study materials')
  );
  assert.ok(body.includes('Which is a wave?'));
  assert.ok(!body.includes('Saving study materials'));
  const quiz = page.getByRole('region', { name: /practice quiz/i }).first();
  await quiz.getByRole('radio').first().click();
  await quiz.getByText('Check Answer').first().click();
  await quiz.getByText('Correct.', { exact: false }).first().waitFor({ state: 'visible' });
  const quizDownload = page.waitForEvent('download');
  await quiz.locator('select').first().selectOption('xls');
  console.log('QUIZ EXPORT', (await quizDownload).suggestedFilename());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  console.log('RELOAD', await page.getByText('Optics.pdf', { exact: true }).count());
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByText('Optics.pdf', { exact: true }).first().waitFor();
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.goto(url + '/ai-study-planner');
  const planner = page.getByLabel('Export study material').first();
  await planner.waitFor();
  const schedule = page.waitForEvent('download');
  await planner.selectOption('md');
  console.log('PLANNER EXPORT', (await schedule).suggestedFilename());
  await page.goto(url + '/ai-flashcard-generator');
  await page.getByRole('button', { name: /^All \(/ }).click();
  await page.getByText('Optics', { exact: true }).first().click();
  await page.getByRole('button', { name: 'Study', exact: true }).first().click();
  const deck = page.getByLabel('Export study material').first();
  await deck.waitFor();
  const cards = page.waitForEvent('download');
  await deck.selectOption('csv');
  console.log('DECK EXPORT', (await cards).suggestedFilename());
  await page.goto(url + '/ai-topper-chat');
  await page.waitForTimeout(1500);
  await input.fill('/verify Is light a wave?');
  await input.press('Enter');
  await page.getByText('This answer was checked.', { exact: false }).first().waitFor();
  await page.locator('button[title="Settings"]:visible').first().click();
  const search = page.getByLabel('Search settings');
  await search.fill('General');
  await page.getByText('General', { exact: true }).first().waitFor();
  await page.getByLabel('Close Settings').click();
  await input.waitFor();
  console.log('SETTINGS');
  await page.goto(url + '/sign-up-login-screen');
  const email = page.locator('input[type=email]:visible').first();
  await email.fill('fixture@example.invalid');
  assert.equal(await email.inputValue(), 'fixture@example.invalid');
  console.log('AUTH FORM');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('nk-guest-credits', '2');
  });
  await page.goto(url + '/ai-topper-chat');
  await page.getByRole('button', { name: 'Select model. Current: e-Mate' }).click();
  const fresh = page.getByRole('button', { name: 'Sample New', exact: true });
  await fresh.waitFor();
  assert.equal(await page.getByText('Sample Paid', { exact: true }).count(), 0);
  await fresh.click();
  await page.getByRole('button', { name: 'Select model. Current: Sample New' }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: 'Select model. Current: Sample New' }).waitFor();
  await input.fill('Catalog fixture');
  await input.press('Enter');
  await page.getByText('New model reached.', { exact: false }).first().waitFor({ timeout: 30000 });
  await page.waitForFunction(() => localStorage.getItem('nk-guest-credits') === '1');
  console.log('Dynamic guest model selection, persistence and single credit verified');
  await require('./image-drop.cjs')(page, url, true);
  await require('./image-drop.cjs')(page, url);
  assert.deepEqual(errors, []);
  console.log('VERIFIED');
}
run()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close();
    server.kill();
  });
