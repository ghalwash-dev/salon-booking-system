// Rate-limit + race-condition tests against fresh server instances.
import { spawn } from 'child_process';
import fs from 'fs';

let pass = 0, fail = 0; const fails = [];
const t = (n, c) => { c ? pass++ : (fail++, fails.push(n)); };

async function start(port, db, extra = {}) {
  try { fs.unlinkSync(db); } catch {}
  const srv = spawn('node', ['server.js'], { cwd: new URL('..', import.meta.url).pathname,
    env: { ...process.env, PORT: port, DB_PATH: db, ADMIN_PASSWORD: 'test-pass', ...extra }, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 1000));
  return srv;
}

// ---- rate limit: 5 bookings/hour/IP, 6th rejected ----
let srv = await start(3101, '/tmp/salon-rate.db');
const B = 'http://127.0.0.1:3101';
const days = await (await fetch(B + '/api/days')).json();
const sat = days.find(d => d.weekday === 6);
const av = await (await fetch(`${B}/api/availability?barberId=1&serviceId=1&date=${sat.date}`)).json();
const codes = [];
for (let i = 0; i < 7; i++) {
  const r = await fetch(B + '/api/bookings', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ serviceId: 1, barberId: 1, date: sat.date, time: av.slots[i].time, name: 'ضغط اختبار', phone: '05012345' + (10 + i) }) });
  codes.push(r.status);
}
t('first 5 bookings accepted', codes.slice(0, 5).every(c => c === 201));
t('6th and 7th rejected with 429', codes[5] === 429 && codes[6] === 429);
srv.kill();

// ---- race: 200 concurrent requests for the SAME slot, exactly one wins ----
srv = await start(3102, '/tmp/salon-race.db', { RATE_LIMIT: '100000' });
const B2 = 'http://127.0.0.1:3102';
const days2 = await (await fetch(B2 + '/api/days')).json();
const sat2 = days2.find(d => d.weekday === 6);
const av2 = await (await fetch(`${B2}/api/availability?barberId=1&serviceId=1&date=${sat2.date}`)).json();
const slot = av2.slots[3].time;
const results = await Promise.all(Array.from({ length: 200 }, (_, i) =>
  fetch(B2 + '/api/bookings', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ serviceId: 1, barberId: 1, date: sat2.date, time: slot, name: 'سباق ' + i, phone: '050' + String(1000000 + i) }) }).then(r => r.status)));
const wins = results.filter(c => c === 201).length;
const conflicts = results.filter(c => c === 409).length;
t('race: exactly one booking wins the slot', wins === 1);
t('race: everyone else got 409', conflicts === 199);
const avAfter = await (await fetch(`${B2}/api/availability?barberId=1&serviceId=1&date=${sat2.date}`)).json();
t('race: slot marked unavailable after race', avAfter.slots.find(s => s.time === slot).available === false);
srv.kill();

console.log(JSON.stringify({ pass, fail, fails }));
process.exit(fail ? 1 : 0);
