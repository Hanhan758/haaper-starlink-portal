// Optional browser regression: install Playwright, then run `node scripts/test_pages.cjs`.
// Use BROWSER_PATH for a system Chromium, or `npx playwright install chromium`.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');

const root = path.resolve(process.env.PORTAL_ROOT || path.join(__dirname, '..'));
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + path.sep)) throw Error('outside root');
    const bytes = await fs.readFile(file);
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'text/plain' });
    res.end(bytes);
  } catch (_) { res.writeHead(404); res.end('not found'); }
});
const read = async name => JSON.parse(await fs.readFile(path.join(root, 'data', name + '.json')));

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : {}) });
  try {
    const [sat, members, schedule] = await Promise.all(['satellites', 'contributors', 'schedule'].map(read));
    const pages = {
      'index.html': { '#quest-list > li': 4, '#sat-list > li': sat.satellites.length, '#member-pills > button': members.contributors.length },
      'satellites.html': { '#sat-cards > article': sat.satellites.length },
      'wall.html': { '#wall-cards > article': members.contributors.length, '#growth-ladder > article': members.levels.length },
      'stage.html': { '#stage-cards > article': schedule.stages.length, '#session-list > div': schedule.sessions.length },
      'roadmap.html': { '#gate-cards > article': schedule.gates.length, '#gantt-list > div': schedule.weeks.length, '#evo-ladder > article': schedule.evolution.length },
    };
    for (const width of [1280, 390]) {
      const context = await browser.newContext({ viewport: { width, height: 844 } });
      try {
        for (const [file, counts] of Object.entries(pages)) {
          const page = await context.newPage();
          const errors = [];
          page.on('pageerror', error => errors.push(error.message));
          const response = await page.goto(`${origin}/${file}`);
          assert.equal(response.status(), 200);
          for (const [selector, count] of Object.entries(counts)) {
            await page.waitForFunction(([selector, count]) => document.querySelectorAll(selector).length === count, [selector, count], { timeout: 5000 });
          }
          assert.equal(new URL(page.url()).pathname, '/' + file, 'direct URLs must remain usable');
          assert.deepEqual(errors, [], `${file} JavaScript errors`);
          const overflow = await page.evaluate(() => [...document.querySelectorAll('main > *, .topbar-inner > *, .footer-links')]
            .filter(el => { const r = el.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth + 1); }).map(el => el.className));
          assert.deepEqual(overflow, [], `${file} horizontal overflow at ${width}px`);
          await page.locator('[data-theme-mode="dark"]').click();
          assert.equal(await page.locator('html').getAttribute('data-talos-theme'), 'dark');
          if (file === 'index.html') {
            await page.locator('[data-tab="stage"]').click();
            assert.equal(await page.locator('#panel-stage').isVisible(), true);
            await page.locator('[data-tab="wall"]').click();
            await page.locator('#member-pills button').first().click();
            assert.equal(await page.locator('#member-modal').isVisible(), true);
            await page.locator('#modal-close').click();
          }
          if (file === 'wall.html') {
            await page.locator('#track-filters [data-filter="guardian"]').click();
            assert.equal(await page.locator('#wall-cards > article').count(), members.contributors.filter(m => m.tracks.includes('guardian')).length);
            await page.locator('#wall-cards button').first().click();
            assert.equal(await page.locator('#member-modal').isVisible(), true);
            assert.equal(await page.locator('#modal-contribs li').count(), members.contributors.find(m => m.tracks.includes('guardian')).contributions.length);
            await page.keyboard.press('Escape');
            assert.equal(await page.locator('#member-modal').isVisible(), false);
            await page.locator('nav a[href="stage.html"]').click();
            await page.waitForSelector('body[data-loaded="true"]');
            assert.equal(await page.locator('html').getAttribute('data-talos-theme'), 'dark');
          }
          console.log(`PASS ${file} ${width}px`);
          await page.close();
        }
      } finally { await context.close(); }
    }
    for (const invalidJson of [false, true]) {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/data/schedule.json', route => invalidJson
        ? route.fulfill({ status: 200, body: '{invalid', contentType: 'application/json' })
        : route.fulfill({ status: 503, body: 'unavailable' }));
      await page.goto(origin + '/stage.html');
      await page.waitForSelector('[role="alert"]');
      assert.deepEqual(errors, []);
      assert.equal(await page.locator('nav a[href="index.html"]').isVisible(), true);
      console.log(`PASS visible failure state (${invalidJson ? 'invalid JSON' : 'HTTP 503'})`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => server.close());
