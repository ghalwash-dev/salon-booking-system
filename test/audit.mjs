import { spawn } from 'child_process';
import fs from 'fs';
import puppeteer from 'puppeteer-core';
try { fs.unlinkSync('/tmp/salon-audit.db'); } catch {}
const srv = spawn('node', ['server.js'], { cwd: new URL('..', import.meta.url).pathname,
  env: { ...process.env, PORT: 3108, DB_PATH: '/tmp/salon-audit.db', ADMIN_PASSWORD: 'demo-admin-2026' }, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 1200));
const B = 'http://127.0.0.1:3108';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
const page = await browser.newPage();

// contrast calc
function lum(hex){ const c = hex.replace('#',''); const [r,g,b] = [0,2,4].map(i=>parseInt(c.slice(i,i+2),16)/255).map(v=>v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)); return 0.2126*r+0.7152*g+0.0722*b; }
const ratio = (a,b)=>{ const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p); return +((x+0.05)/(y+0.05)).toFixed(2); };
console.log('contrast gold-on-bg', ratio('#c9a24b','#0f1113'), '| muted-on-bg', ratio('#9aa0a6','#0f1113'), '| btnText-on-gold', ratio('#111111','#c9a24b'), '| err-on-bg', ratio('#ff7b7b','#0f1113'));

for (const vp of [{width:1280,height:900,name:'desktop'},{width:390,height:844,name:'mobile'}]) {
  await page.setViewport(vp);
  await page.goto(B + '/', { waitUntil: 'networkidle0' });
  const tap = await page.evaluate(() => {
    const els = [...document.querySelectorAll('#tabs button, .card, input, .btn')];
    return els.map(e => { const r = e.getBoundingClientRect(); return { tag: e.tagName, cls: e.className.slice(0,20), w: Math.round(r.width), h: Math.round(r.height) }; });
  });
  const small = tap.filter(e => e.h < 44);
  console.log(vp.name, 'interactive elements below 44px height:', small.length, JSON.stringify(small.slice(0,6)));
  // slots tap size
  await page.$eval('#pick-service .card', c => c.click());
  await page.$eval('#pick-barber .card', c => c.click());
  await page.waitForSelector('#pick-slot .slot');
  const slotH = await page.$eval('#pick-slot .slot', e => Math.round(e.getBoundingClientRect().height));
  console.log(vp.name, 'slot button height:', slotH);
  // keyboard: can you Tab to a service card and activate with Enter?
  await page.goto(B + '/', { waitUntil: 'networkidle0' });
  const focusableCards = await page.evaluate(() => {
    const c = document.querySelector('#pick-service .card');
    return { tabindex: c.getAttribute('tabindex'), role: c.getAttribute('role'), tag: c.tagName };
  });
  console.log(vp.name, 'service card semantics:', JSON.stringify(focusableCards));
  // focus outline
  await page.focus('#name').catch(()=>{});
  const outline = await page.evaluate(() => { const i = document.querySelector('#phone'); i.focus(); const s = getComputedStyle(i); return s.outlineStyle + ' ' + s.outlineColor; });
  console.log(vp.name, 'input focus outline:', outline);
  // back navigation between steps?
  const hasBack = await page.$('.back-btn');
  console.log(vp.name, 'has back button between steps:', !!hasBack);
  // overflow
  const ow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log(vp.name, 'horizontal overflow px:', ow);
}
// admin on mobile
await page.setViewport({ width: 390, height: 844 });
await page.goto(B + '/admin.html', { waitUntil: 'networkidle0' });
await page.type('#pass', 'demo-admin-2026');
await page.keyboard.press('Enter');
await new Promise(r => setTimeout(r, 700));
const adminLogged = await page.$eval('#panel', el => getComputedStyle(el).display !== 'none');
console.log('admin Enter-key login works:', adminLogged);
const adminOw = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
console.log('admin mobile horizontal overflow px:', adminOw);
// confirmation date format
await page.goto(B + '/', { waitUntil: 'networkidle0' });
await page.$eval('#pick-service .card', c => c.click());
await page.$eval('#pick-barber .card', c => c.click());
await page.waitForSelector('#pick-slot .slot:not(.off)');
await page.$eval('#pick-slot .slot:not(.off)', s => s.click());
const sum = await page.$eval('#summary', e => e.textContent);
console.log('summary line format:', sum);
await browser.close(); srv.kill();
