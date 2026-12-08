import { spawn } from 'child_process';
import fs from 'fs';
import puppeteer from 'puppeteer-core';
try { fs.unlinkSync('/tmp/salon-s4.db'); } catch {}
const srv = spawn('node', ['server.js'], { cwd: new URL('..', import.meta.url).pathname,
  env: { ...process.env, PORT: 3111, DB_PATH: '/tmp/salon-s4.db', ADMIN_PASSWORD: 'demo-admin-2026', RATE_LIMIT: '100000' }, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 1200));
const B = 'http://127.0.0.1:3111';
const { seedDemo } = await import('./seed-demo.mjs');
await seedDemo(B);

// owner token for settings + discount setup
const login = await fetch(B + '/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'demo-admin-2026' }) }).then(r => r.json());
const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + login.token };
await fetch(B + '/api/admin/settings', { method: 'PUT', headers: H, body: JSON.stringify({
  whatsapp_number: '966500000000', instagram_url: 'https://instagram.com/aslalhaiba', maps_url: 'https://maps.google.com/?q=Jeddah' }) });
await fetch(B + '/api/admin/discounts', { method: 'POST', headers: H, body: JSON.stringify({ code: 'VIP10', percent: 10 }) });

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const page = await browser.newPage();
let pass = 0, fail = 0; const fails = [];
const t = (name, c) => { c ? pass++ : (fail++, fails.push(name)); };
const shot = (p) => page.screenshot({ path: '/downloads/' + p, fullPage: true, captureBeyondViewport: false });

// ---- public flow with coupon ----
await page.setViewport({ width: 1280, height: 900 });
await page.goto(B + '/', { waitUntil: 'networkidle0' });
await page.$eval('#services .card', c => c.click());
await page.$$eval('#pick-barber .card', cs => cs[0].click());
await page.waitForSelector('#pick-slot .slot:not(.off)');
await page.$eval('#pick-slot .slot:not(.off)', s => s.click());
await page.type('#name', 'عميل تجريبي'); await page.type('#phone', '0559876543');
await page.type('#coupon', 'VIP10');
await page.$eval('#apply-coupon', b => b.click());
await new Promise(r => setTimeout(r, 400));
t('coupon accepted', (await page.$eval('#coupon-msg', e => e.textContent)).includes('10%'));
await shot('v4-booking-coupon.png');
await page.$eval('#confirm', b => b.click());
await page.waitForSelector('#done-box.on .ok');
t('confirmation has WhatsApp link', await page.$eval('#done-detail a[href*="wa.me"]', a => !!a).catch(() => false));
await shot('v4-confirmation.png');

// ---- admin tabs ----
await page.goto(B + '/admin.html', { waitUntil: 'networkidle0' });
await page.type('#pass', 'demo-admin-2026');
await page.keyboard.press('Enter');
await page.waitForSelector('#panel', { visible: true });
await new Promise(r => setTimeout(r, 900));
await shot('v4-admin-dash.png');
const tab = async (k, wait) => { await page.$eval(`#tabs button[data-tab="${k}"]`, b => b.click()); await new Promise(r => setTimeout(r, wait || 500)); };
await tab('bookings'); await shot('v4-admin-bookings.png');
await tab('customers');
t('customers listed', (await page.$eval('#customers', e => e.textContent)).length > 20);
await page.$$eval('#customers button.ghost', bs => bs[0] && bs[0].click());
await new Promise(r => setTimeout(r, 500));
t('customer file opens', await page.$eval('#cust-detail', e => e.offsetParent !== null).catch(() => false));
await shot('v4-admin-crm.png');
await tab('reports');
t('reports tables filled', (await page.$eval('#rep-barber', e => e.textContent)).trim().length > 10);
await shot('v4-admin-reports.png');
await tab('team', 700); await shot('v4-admin-team.png');
await tab('discounts');
t('discount code listed', (await page.$eval('#discounts', e => e.textContent)).includes('VIP10'));
await shot('v4-admin-discounts.png');
await tab('settings', 700); await shot('v4-admin-settings.png');

// ---- staff login ----
await page.goto(B + '/admin.html', { waitUntil: 'networkidle0' });
await page.evaluate(() => { try { localStorage.clear(); } catch {} });
await page.reload({ waitUntil: 'networkidle0' });
await page.$eval('#lt-staff', b => b.click());
await page.type('#s-user', 'fahad'); await page.type('#s-pass', 'barber-demo-1');
await page.$eval('#login-btn', b => b.click());
await new Promise(r => setTimeout(r, 900));
t('staff sees only own bookings tab', (await page.$$('#tabs button')).length === 1);
await shot('v4-admin-staff.png');

// ---- mobile home (PWA) ----
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await page.goto(B + '/', { waitUntil: 'networkidle0' });
await shot('v4-mobile-home.png');

console.log(JSON.stringify({ pass, fail, fails }));
await browser.close(); srv.kill();
process.exit(fail ? 1 : 0);
