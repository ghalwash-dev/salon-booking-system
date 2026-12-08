import { spawn } from 'child_process';
import fs from 'fs';

try { fs.unlinkSync('/tmp/salon-loadw.db'); } catch {}
const srv = spawn('node', ['server.js'], { cwd: new URL('..', import.meta.url).pathname,
  env: { ...process.env, PORT: 3104, DB_PATH: '/tmp/salon-loadw.db', RATE_LIMIT: '1000000', ADMIN_PASSWORD: 'test-pass' }, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 1200));
const B = 'http://127.0.0.1:3104';

const days = await (await fetch(B + '/api/days')).json();
const jobs = [];
for (const d of days) {
  for (let barber = 1; barber <= 3; barber++) {
    const av = await (await fetch(`${B}/api/availability?barberId=${barber}&serviceId=1&date=${d.date}`)).json();
    for (const s of av.slots || []) jobs.push({ barberId: barber, date: d.date, time: s.time });
  }
}
const t0 = Date.now();
const lat = [];
let idx = 0;
async function worker() {
  while (idx < jobs.length) {
    const j = jobs[idx++];
    const s = Date.now();
    const r = await fetch(B + '/api/bookings', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serviceId: 1, barberId: j.barberId, date: j.date, time: j.time, name: 'ضغط', phone: '05' + String(10000000 + idx) }) });
    lat.push(Date.now() - s);
    j.status = r.status;
  }
}
await Promise.all(Array.from({ length: 100 }, worker));
const total = Date.now() - t0;

const login = await (await fetch(B + '/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'test-pass' }) })).json();
const all = await (await fetch(B + '/api/admin/bookings', { headers: { Authorization: 'Bearer ' + login.token } })).json();
const active = all.filter(b => b.status === 'active');
const keys = new Set(active.map(b => b.barber + '|' + b.date + '|' + b.time));
const codes = {}; jobs.forEach(j => codes[j.status] = (codes[j.status] || 0) + 1);
lat.sort((a, b) => a - b);
srv.kill();
console.log(JSON.stringify({ planned: jobs.length, codes, wallMs: total,
  avgMs: +(lat.reduce((a, b) => a + b, 0) / lat.length).toFixed(1), p99Ms: lat[Math.floor(lat.length * 0.99)],
  dbActiveRows: active.length, distinctSlots: keys.size, integrityOk: active.length === keys.size && codes[201] === jobs.length }, null, 2));
