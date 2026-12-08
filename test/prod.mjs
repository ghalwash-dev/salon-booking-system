// Production-mode boot tests: env enforcement, headers, rate limits, health.
import { spawn } from 'child_process';
import fs from 'fs';

let pass = 0, fail = 0; const fails = [];
const t = (name, c) => { c ? pass++ : (fail++, fails.push(name)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 1) production boot WITHOUT ADMIN_PASSWORD must fail
try { fs.unlinkSync('/tmp/salon-prod1.db'); } catch {}
const bad = spawn('node', ['server.js'], { cwd: new URL('..', import.meta.url).pathname,
  env: { ...process.env, NODE_ENV: 'production', PORT: '3400', DB_PATH: '/tmp/salon-prod1.db' } });
let badErr = '';
bad.stderr.on('data', d => badErr += d);
const badCode = await new Promise(r => bad.on('exit', r));
t('prod boot fails without ADMIN_PASSWORD', badCode !== 0 && badErr.includes('ADMIN_PASSWORD'));

// 2) production boot WITH env vars
try { fs.unlinkSync('/tmp/salon-prod2.db'); } catch {}
const srv = spawn('node', ['server.js'], { cwd: new URL('..', import.meta.url).pathname,
  env: { ...process.env, NODE_ENV: 'production', PORT: '3401', DB_PATH: '/tmp/salon-prod2.db',
    ADMIN_PASSWORD: 'prod-secret-xyz', STAFF_SEED: 'fahad:1:real-pass-1', LOGIN_RATE_LIMIT: '4', RATE_LIMIT: '100000' } });
await sleep(900);
const B = 'http://127.0.0.1:3401';
const j = (u, o = {}) => fetch(B + u, o).then(async r => ({ s: r.status, h: r.headers, b: await r.json().catch(() => null) }));

const health = await j('/healthz');
t('healthz returns ok', health.s === 200 && health.b && health.b.ok === true);

const home = await fetch(B + '/');
t('security headers on static', home.headers.get('x-content-type-options') === 'nosniff'
  && home.headers.get('x-frame-options') === 'DENY'
  && (home.headers.get('strict-transport-security') || '').includes('max-age'));
t('CSP present', !!home.headers.get('content-security-policy'));

// demo passwords must NOT work in prod
const demoLogin = await j('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'demo-admin-2026' }) });
t('demo admin password rejected in prod', demoLogin.s === 401);
const demoStaff = await j('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'mahmoud', password: 'barber-demo-2' }) });
t('demo staff password rejected in prod', demoStaff.s === 401);

// env passwords work
const okLogin = await j('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'prod-secret-xyz' }) });
t('env admin password works', okLogin.s === 200 && okLogin.b.role === 'owner');
const okStaff = await j('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'fahad', password: 'real-pass-1' }) });
t('env staff password works', okStaff.s === 200 && okStaff.b.role === 'barber');

// login rate limit: limit=3, we used 4 attempts already (demo x2 + ok x2) -> next must be 429
const limited = await j('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'x' }) });
t('login rate limited after 4 per 15min', limited.s === 429);

// api JSON responses carry security headers
t('security headers on API', health.h.get('x-content-type-options') === 'nosniff');

const stt = await j('/api/settings');
t('demo_mode off in prod', stt.b && stt.b.demo_mode === '0');

console.log(JSON.stringify({ pass, fail, fails }));
srv.kill();
process.exit(fail ? 1 : 0);
