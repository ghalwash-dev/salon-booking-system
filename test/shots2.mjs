import { spawn } from 'child_process';
import fs from 'fs';
import puppeteer from 'puppeteer-core';
try { fs.unlinkSync('/tmp/salon-shots2.db'); } catch {}
const srv = spawn('node', ['server.js'], { cwd: new URL('..', import.meta.url).pathname,
  env: { ...process.env, PORT: 3107, DB_PATH: '/tmp/salon-shots2.db', ADMIN_PASSWORD: 'demo-admin-2026' }, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 1200));
const B = 'http://127.0.0.1:3107';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.goto(B + '/admin.html', { waitUntil: 'networkidle0' });
await page.type('#pass', 'demo-admin-2026');
await page.click('#login-btn');
await page.waitForSelector('#panel', { visible: true });
await new Promise(r => setTimeout(r, 600));
await page.screenshot({ path: '/downloads/v2-admin.png', fullPage: true });
await browser.close(); srv.kill(); console.log('done');
