import { spawn } from 'child_process';
import fs from 'fs';
import puppeteer from 'puppeteer-core';
try { fs.unlinkSync('/tmp/salon-audit2.db'); } catch {}
const srv = spawn('node', ['server.js'], { cwd: new URL('..', import.meta.url).pathname,
  env: { ...process.env, PORT: 3109, DB_PATH: '/tmp/salon-audit2.db', ADMIN_PASSWORD: 'demo-admin-2026' }, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 1200));
const B = 'http://127.0.0.1:3109';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844 });
await page.goto(B + '/admin.html', { waitUntil: 'networkidle0' });
await page.type('#pass', 'demo-admin-2026');
await page.keyboard.press('Enter');
await new Promise(r => setTimeout(r, 800));
console.log('admin mobile overflow after wrap:', await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'px');
// real Tab focus test on home
await page.goto(B + '/', { waitUntil: 'networkidle0' });
for (let i = 0; i < 12; i++) await page.keyboard.press('Tab');
const f = await page.evaluate(() => { const e = document.activeElement; const s = getComputedStyle(e); return { cls: e.className.slice(0,25), outline: s.outlineStyle + ' ' + s.outlineWidth }; });
console.log('after Tabs, focused element + outline:', JSON.stringify(f));
// keyboard-activate a card with Enter
let tag = null;
for (let i = 0; i < 20; i++) {
  await page.keyboard.press('Tab');
  tag = await page.evaluate(() => document.activeElement.matches('#pick-service .card') ? 'card' : document.activeElement.className);
  if (tag === 'card') break;
}
if (tag === 'card') {
  await page.keyboard.press('Enter');
  await new Promise(r => setTimeout(r, 300));
  console.log('keyboard Enter on card moved to step 2:', await page.$eval('[data-step="1"]', e => e.classList.contains('on')));
} else console.log('card never reached by Tab! last:', tag);
// back button works
await page.click('.back');
await new Promise(r => setTimeout(r, 200));
console.log('back button returns to step 1:', await page.$eval('[data-step="0"]', e => e.classList.contains('on')));
// book-again button appears after a booking
await page.$eval('#pick-service .card', c => c.click());
await page.$eval('#pick-barber .card', c => c.click());
await page.waitForSelector('#pick-slot .slot:not(.off)');
await page.$eval('#pick-slot .slot:not(.off)', s => s.click());
await page.type('#name', 'اختبار لوحة'); await page.type('#phone', '0559876543');
await page.click('#confirm');
await page.waitForSelector('#done-box.on #again');
await page.click('#again');
await new Promise(r => setTimeout(r, 200));
console.log('book-again resets to step 1:', await page.$eval('[data-step="0"]', e => e.classList.contains('on')));
await browser.close(); srv.kill();
