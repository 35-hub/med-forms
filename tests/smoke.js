// Smoke test with synthetic data only. Run: node tests/smoke.js
const { chromium, devices } = require('playwright');
const path = require('path');
const shots = process.argv[2] || path.join(__dirname, 'out');
(async () => {
  const fs = require('fs'); fs.mkdirSync(shots, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Galaxy S9+'], permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  // stub share API (no real Android share sheet in headless) to capture payload
  await page.addInitScript(() => { window.__shared = null; navigator.share = async d => { window.__shared = { text: d.text, files: (d.files||[]).map(f => f.name) }; }; navigator.canShare = () => true; });
  await page.goto('file://' + path.resolve(__dirname, '../index.html'));
  const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok  ', m); };
  ok(await page.locator('.big').count() === 6, 'home has 6 buttons');
  await page.screenshot({ path: shots + '/1-home.png', fullPage: true });
  await page.click('text=1. קבלת דייר חדש'); ok(await page.isVisible('#v-soon'), 'pending questionnaire screen'); await page.click('#homeBtn');
  await page.click('text=6. סקירת טיפול תרופתי');
  for (const [sec, opt] of [['sleep','יקיצות בלילה'],['alert','מנמנם ביום'],['behavior','אי שקט'],['nutrition','ירידה במשקל'],['falls','חוזרות'],['bowel','עצירות'],['admin','ריסוק']])
    await page.click(`#sec_${sec} .chip:text-is("${opt}")`);
  ok(await page.isVisible('#fw_wloss') && await page.isVisible('#fw_falldate') && await page.isVisible('#fw_constTx'), 'follow-up questions appear');
  ok(!(await page.isVisible('#fw_painInfo')), 'irrelevant follow-up hidden');
  await page.fill('#f_wloss', '3 ק"ג ב-3 חודשים'); await page.fill('#f_falldate', '2026-11-20'); await page.fill('#f_fallcount', '2 בחודש');
  await page.fill('#f_constTx', 'Lactulose 15ml'); await page.fill('#v_sys', '105'); await page.fill('#v_dia', '60'); await page.fill('#v_pulse', '58');
  await page.fill('#notes', 'נתון סינתטי לבדיקה');
  // synthetic images
  const img = await page.screenshot();
  await page.setInputFiles('#gal_meds', [{ name: 'a.png', mimeType: 'image/png', buffer: img }, { name: 'b.png', mimeType: 'image/png', buffer: img }]);
  await page.setInputFiles('#cam_labs', [{ name: 'c.png', mimeType: 'image/png', buffer: img }]);
  await page.waitForFunction(() => document.querySelectorAll('#th_meds img').length === 2 && document.querySelectorAll('#th_labs img').length === 1);
  ok(true, '3 photos attached with previews');
  ok(await page.inputValue('#notes') === 'נתון סינתטי לבדיקה', 'answers kept after photo attach');
  await page.click('#th_meds .thumb:first-child button'); ok(await page.locator('#th_meds img').count() === 1, 'single photo delete');
  await page.click('#th_labs img'); ok(await page.isVisible('#overlay'), 'photo enlarge'); await page.click('#overlay');
  ok(await page.isDisabled('#shareBtn'), 'share disabled before consent');
  await page.check('#consent'); await page.click('#shareBtn'); await page.waitForFunction(() => window.__shared);
  const sh = await page.evaluate(() => window.__shared);
  ok(sh && sh.files.join() === 'request.txt,meds_1.jpg,labs_1.jpg', 'share payload files: ' + (sh && sh.files));
  ok(sh && sh.text.includes('שינה: יקיצות בלילה') && sh.text.includes('כאבים: לא נמסר') && sh.text.includes('פענוח רשימת התרופות'), 'share text has answers + protocol');
  ok((await page.evaluate(() => navigator.clipboard.readText())) === sh.text, 'prompt copied to clipboard');
  await page.click('#draftBtn'); const draft = await page.inputValue('#report'); fs.writeFileSync(shots + '/draft.txt', draft);
  ok(draft.startsWith('סקירת תרופות שגרתית') && draft.includes('עצירות – עצירות'), 'local draft built');
  await page.fill('#report', '## סיכום\n**התנהגות** – אי שקט\n\n- שינה – יקיצות  בלילה\n');
  await page.click('#cleanBtn'); ok(await page.inputValue('#report') === 'סיכום\nהתנהגות – אי שקט\nשינה – יקיצות בלילה', 'clean formatting');
  await page.click('#copyReportBtn'); ok((await page.evaluate(() => navigator.clipboard.readText())).startsWith('סיכום'), 'copy report');
  await page.screenshot({ path: shots + '/2-med.png', fullPage: true });
  ok(await page.evaluate(() => localStorage.length === 0 && document.cookie === ''), 'nothing in localStorage/cookies');
  const sw = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  ok(sw, 'no horizontal overflow on phone width');
  await page.click('#finishBtn'); await page.click('#dlgNo'); ok(await page.locator('#th_meds img').count() === 1, 'finish cancel keeps data');
  await page.click('#finishBtn'); await page.click('#dlgYes'); await page.waitForSelector('#v-home', {state:'visible'});
  ok(await page.isVisible('#v-home'), 'back to home after finish');
  ok(await page.locator('#v-med .chip[aria-pressed=true]').count() === 0 && await page.locator('#v-med img').count() === 0 && await page.inputValue('#report') === '' && !(await page.isChecked('#consent')), 'all data cleared');
  ok(errors.length === 0, 'no JS errors ' + errors.join(';'));
  await browser.close();
})();
