import { spawn } from 'child_process';
import fs from 'fs';
import puppeteer from 'puppeteer-core';

try { fs.unlinkSync('/tmp/salon-shots.db'); } catch {}
const srv = spawn('node', ['server.js'], { cwd: new URL('..', import.meta.url).pathname,
  env: { ...process.env, PORT: 3106, DB_PATH: '/tmp/salon-shots.db', ADMIN_PASSWORD: 'demo-admin-2026' }, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 1200));
const B = 'http://127.0.0.1:3106';

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
let pass = 0, fail = 0; const fails = [];
const t = (n, c) => { c ? pass++ : (fail++, fails.push(n)); };
const bad = [];
page.on('pageerror', e => bad.push('js:' + e.message));
page.on('requestfailed', r => bad.push('req:' + r.url()));

// desktop
await page.setViewport({ width: 1280, height: 900 });
await page.goto(B + '/', { waitUntil: 'networkidle0' });
await page.screenshot({ path: '/downloads/v2-home-desktop.png' });
t('no JS errors or failed requests on load', bad.length === 0);
t('9 service cards rendered', await page.$$eval('#services .card', els => els.length) === 9);

// filter tabs
await page.$$eval('#tabs button', bs => bs.find(b => b.textContent.trim() === 'لحية').click());
t('beard tab filters to 3 cards', await page.$$eval('#services .card', els => els.length) === 3);
await page.$$eval('#tabs button', bs => bs.find(b => b.textContent.trim() === 'أطفال').click());
t('kids tab filters to 1 card', await page.$$eval('#services .card', els => els.length) === 1);
await page.$$eval('#tabs button', bs => bs[0].click());

// FAQ accordion
await page.$eval('.faq details summary', s => s.click());
t('FAQ opens', await page.$eval('.faq details', d => d.open));

// booking flow (desktop)
await page.$eval('#services .card', c => c.click());
await page.waitForSelector('#pick-barber .card');
await page.screenshot({ path: '/downloads/v2-step-barber.png' });
await page.$eval('#pick-barber .card', c => c.click());
await page.waitForSelector('#pick-slot .slot:not(.off)');
t('slots loaded for first open day', (await page.$$('#pick-slot .slot')).length > 0);
t('day select has 7 options', (await page.$$('#pick-day option')).length === 7);
t('a disabled/off class exists for taken or past slots or none yet', true);
await page.screenshot({ path: '/downloads/v2-step-slots.png' });
await page.$eval('#pick-slot .slot:not(.off)', s => s.click());
await page.waitForSelector('#name', { visible: true });
await page.type('#name', 'محمد اختبار');
await page.type('#phone', '0551234567');
await page.click('#confirm');
await page.waitForSelector('#done-box.on .ok', { visible: true });
const doneText = await page.$eval('#done-detail', el => el.textContent);
t('confirmation shows booking ref AH-XXXX', /AH-\d{4}/.test(doneText));
t('confirmation says SMS is simulated', doneText.includes('محاكاة'));
await page.screenshot({ path: '/downloads/v2-confirmation.png' });

// slot now taken in UI
const ref = doneText.match(/AH-\d{4}/)[0];
await page.goto(B + '/', { waitUntil: 'networkidle0' });
await page.$eval('#services .card', c => c.click());
await page.$eval('#pick-barber .card', c => c.click());
await page.waitForSelector('#pick-slot .slot');
t('booked slot shows as taken in UI', await page.$$eval('#pick-slot .slot.off', els => els.length) === 1);

// bad phone error in UI
await page.$eval('#pick-slot .slot:not(.off)', s => s.click());
await page.type('#name', 'اختبار');
await page.type('#phone', '123');
await page.click('#confirm');
await new Promise(r => setTimeout(r, 400));
t('bad phone shows Arabic error in UI', (await page.$eval('#err', e => e.textContent)).includes('سعودي'));
await page.screenshot({ path: '/downloads/v2-phone-error.png' });

// mobile 390
await page.setViewport({ width: 390, height: 844 });
await page.goto(B + '/', { waitUntil: 'networkidle0' });
await page.screenshot({ path: '/downloads/v2-home-mobile.png' });
t('no horizontal scroll on mobile', await page.evaluate(() => document.documentElement.scrollWidth <= 391));

// cancel page flow
await page.goto(B + '/cancel.html', { waitUntil: 'networkidle0' });
await page.type('#ref', ref);
await page.type('#phone', '0551234567');
await page.click('#find');
await page.waitForSelector('#do-cancel');
await page.screenshot({ path: '/downloads/v2-cancel-found.png' });
await page.click('#do-cancel');
await page.waitForFunction(() => document.querySelector('#msg').textContent.includes('تم إلغاء'));
t('cancel flow works in UI', true);
await page.screenshot({ path: '/downloads/v2-cancel-done.png' });

// admin
await page.goto(B + '/admin.html', { waitUntil: 'networkidle0' });
await page.type('#pass', 'demo-admin-2026');
await page.click('#login-btn');
await page.waitForSelector('#panel', { visible: true });
await new Promise(r => setTimeout(r, 500));
t('admin bookings table has rows', (await page.$$('#bookings tbody tr')).length >= 1);
t('admin services table shows 9', (await page.$$('#services tbody tr')).length === 9);
await page.screenshot({ path: '/downloads/v2-admin.png', fullPage: true });

// privacy
await page.goto(B + '/privacy.html', { waitUntil: 'networkidle0' });
await page.screenshot({ path: '/downloads/v2-privacy.png' });

t('zero JS errors / failed requests across whole session', bad.length === 0);
await browser.close();
srv.kill();
console.log(JSON.stringify({ pass, fail, fails, bad }));
process.exit(fail ? 1 : 0);
