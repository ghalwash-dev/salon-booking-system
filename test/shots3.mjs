import { spawn } from 'child_process';
import fs from 'fs';
import puppeteer from 'puppeteer-core';
try { fs.unlinkSync('/tmp/salon-s3.db'); } catch {}
const srv = spawn('node', ['server.js'], { cwd: new URL('..', import.meta.url).pathname,
  env: { ...process.env, PORT: 3110, DB_PATH: '/tmp/salon-s3.db', ADMIN_PASSWORD: 'demo-admin-2026', RATE_LIMIT: '100000' }, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 1200));
const B = 'http://127.0.0.1:3110';
const post = (u, body) => fetch(B + u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const { seedDemo } = await import('./seed-demo.mjs');
await seedDemo(B);
const days = await (await fetch(B + '/api/days')).json();
const d1 = days.find(d => !d.closed).date;
const d2 = days.filter(d => !d.closed)[1].date;

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const page = await browser.newPage();
let pass = 0, fail = 0; const fails = [];
const t = (name, c) => { c ? pass++ : (fail++, fails.push(name)); };
const bad = [];
page.on('pageerror', e => bad.push(e.message));
page.on('requestfailed', r => bad.push(r.url()));

// desktop home full page (reviews + sticky check)
await page.setViewport({ width: 1280, height: 900 });
await page.goto(B + '/', { waitUntil: 'networkidle0' });
t('reviews section rendered', (await page.$$('.review')).length === 3);
t('reviews labeled demo', (await page.$eval('body', b => b.textContent)).includes('تجريبية'));
t('sticky CTA hidden on desktop', await page.$eval('.cta', e => getComputedStyle(e).display === 'none'));
await page.screenshot({ path: '/downloads/v3-home-full.png', fullPage: true });

// mobile: sticky CTA
await page.setViewport({ width: 390, height: 844 });
await page.goto(B + '/', { waitUntil: 'networkidle0' });
t('sticky CTA visible on mobile', await page.$eval('.cta', e => getComputedStyle(e).display !== 'none'));
t('no mobile overflow', await page.evaluate(() => document.documentElement.scrollWidth <= 391));
await page.screenshot({ path: '/downloads/v3-mobile-cta.png' });

// booking confirmation with ICS link (barber 2, day1)
await page.setViewport({ width: 1280, height: 900 });
await page.goto(B + '/', { waitUntil: 'networkidle0' });
await page.$eval('#services .card', c => c.click());
await page.$$eval('#pick-barber .card', cs => cs[1].click());
await page.waitForSelector('#pick-slot .slot:not(.off)');
await page.$eval('#pick-slot .slot:not(.off)', s => s.click());
await page.type('#name', 'محمد اختبار'); await page.type('#phone', '0551234567');
await page.click('#confirm');
await page.waitForSelector('#done-box.on .ok');
const doneTxt = await page.$eval('#done-detail', e => e.textContent);
t('confirmation has calendar link', await page.$eval('#done-detail a[href$=".ics"]', a => !!a).catch(() => false));
t('confirmation shows Arabic weekday', /الأحد|الاثنين|الثلاثاء|الأربعاء|الخميس|الجمعة|السبت/.test(doneTxt));
await page.screenshot({ path: '/downloads/v3-confirmation.png' });

// admin dashboard new look
await page.goto(B + '/admin.html', { waitUntil: 'networkidle0' });
await page.type('#pass', 'demo-admin-2026');
await page.keyboard.press('Enter');
await page.waitForSelector('#panel', { visible: true });
await new Promise(r => setTimeout(r, 800));
t('KPI cards rendered', (await page.$$('#kpis .kpi')).length === 5);
t('today bookings KPI reflects seeded bookings', Number(await page.$eval('#kpis .kpi .v', e => e.textContent)) >= 3);
t('chart canvas has bars', await page.$eval('#chart', c => { const x = c.getContext('2d'); const d = x.getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) return true; return false; }));
t('waitlist row visible in admin', (await page.$eval('#waitlist', e => e.textContent)).includes('سليم البقمي'));
await page.screenshot({ path: '/downloads/v3-admin.png', fullPage: true });

// admin mobile
await page.setViewport({ width: 390, height: 844 });
await page.goto(B + '/admin.html', { waitUntil: 'networkidle0' });
await page.type('#pass', 'demo-admin-2026');
await page.keyboard.press('Enter');
await new Promise(r => setTimeout(r, 800));
t('admin mobile no page overflow', await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth <= 1));
await page.screenshot({ path: '/downloads/v3-admin-mobile.png', fullPage: true });

// fill barber 1 on d2 completely (waitlist demo), then waitlist UI
const avFull = await (await fetch(`${B}/api/availability?barberId=1&serviceId=1&date=${d2}`)).json();
let n = 0;
for (const sl of avFull.slots.filter(x => x.available)) await post('/api/bookings', { serviceId: 1, barberId: 1, date: d2, time: sl.time, name: 'ملء ' + (++n), phone: '050000' + String(2000 + n) });
await page.goto(B + '/', { waitUntil: 'networkidle0' });
await page.$eval('#services .card', c => c.click());
await page.$$eval('#pick-barber .card', cs => cs[0].click());
await page.waitForSelector('#pick-day');
await page.select('#pick-day', d2);
await new Promise(r => setTimeout(r, 600));
t('full day shows waitlist form', !!(await page.$('#wl-join')));
await page.type('#wl-name', 'منتظر جرب'); await page.type('#wl-phone', '0507778889');
await page.click('#wl-join');
await new Promise(r => setTimeout(r, 500));
t('waitlist join via UI works', (await page.$eval('#pick-slot', e => e.textContent)).includes('قائمة الانتظار'));
await page.screenshot({ path: '/downloads/v3-waitlist.png' });


t('zero JS errors / failed requests', bad.length === 0);
await browser.close(); srv.kill();
console.log(JSON.stringify({ pass, fail, fails, bad }));
process.exit(fail ? 1 : 0);
