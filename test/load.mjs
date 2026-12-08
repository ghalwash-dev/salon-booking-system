import { spawn } from 'child_process';
import fs from 'fs';
import autocannon from 'autocannon';

try { fs.unlinkSync('/tmp/salon-load.db'); } catch {}
const srv = spawn('node', ['server.js'], { cwd: new URL('..', import.meta.url).pathname,
  env: { ...process.env, PORT: 3103, DB_PATH: '/tmp/salon-load.db' }, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 1200));

const run = (url) => autocannon({ url, connections: 1000, duration: 8, timeout: 10 });
const pages = await run('http://127.0.0.1:3103/');
const avail = await run('http://127.0.0.1:3103/api/availability?barberId=1&serviceId=1&date=2026-12-12');

// mixed write load: 500 bookings on distinct slots across barbers/days via autocannon requests
const days = await (await fetch('http://127.0.0.1:3103/api/days')).json();
const reqs = [];
let i = 0;
for (const d of days.slice(0, 5)) {
  for (let barber = 1; barber <= 3; barber++) {
    for (let s = 0; s < 20 && i < 500; s++, i++) {
      reqs.push({ method: 'POST', path: '/api/bookings', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serviceId: 1, barberId: barber, date: d.date, time: `1${s % 3}:${String((s * 30) % 60).padStart(2,'0')}`, name: 'ضغط', phone: '05' + String(10000000 + i) }) });
    }
  }
}
const writes = await autocannon({ url: 'http://127.0.0.1:3103', connections: 50, amount: reqs.length, timeout: 10, requests: reqs });
srv.kill();
const fmt = r => ({ requests: r.requests.total, errors: r.errors, timeouts: r.timeouts, avgMs: +r.latency.average.toFixed(1), p99Ms: +r.latency.p99.toFixed(1), reqPerSec: +r.requests.average.toFixed(0), non2xx: r.non2xx, '5xx': r['5xx'] });
console.log(JSON.stringify({ homepage: fmt(pages), availability: fmt(avail), bookingWrites: fmt(writes) }, null, 2));
