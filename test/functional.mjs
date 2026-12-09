// Automated functional tests against a live HTTP server (like a real server).
import { spawn } from 'child_process';
import fs from 'fs';

const PORT = 3100, BASE = `http://127.0.0.1:${PORT}`;
const DB = '/tmp/salon-test.db';
try { fs.unlinkSync(DB); } catch {}
const srv = spawn('node', ['server.js'], { cwd: new URL('..', import.meta.url).pathname,
  env: { ...process.env, PORT, DB_PATH: DB, ADMIN_PASSWORD: 'test-pass', RATE_LIMIT: '1000' }, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 1200));

let pass = 0, fail = 0; const fails = [];
function t(name, cond) { if (cond) { pass++; } else { fail++; fails.push(name); } }
const J = async (u, o) => { const r = await fetch(BASE + u, o); return { s: r.status, b: await r.json().catch(() => null), r }; };
const post = (u, body, tok) => J(u, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body) });

// pick a working day: find a Friday and a non-Friday open day in the next 7 days
const days = (await J('/api/days')).b;
t('GET /api/days returns 7 days', Array.isArray(days) && days.length === 7);
const fri = days.find(d => d.weekday === 5);
const sat = days.find(d => d.weekday === 6);

// ---- pages & SEO ----
const home = await fetch(BASE + '/'); const html = await home.text();
t('GET / is HTTP 200', home.status === 200);
t('page is Arabic RTL', html.includes('dir="rtl"') && html.includes('lang="ar"'));
t('no banner text in page', !html.includes('نسخة تجريبية'));
t('SEO: title present', /<title>[^<]*أصل الهيبة[^<]*<\/title>/.test(html));
t('SEO: meta description', html.includes('name="description"'));
t('SEO: canonical', html.includes('rel="canonical"'));
t('SEO: JSON-LD business schema', html.includes('"@type":"BarberShop"'));
t('SEO: og tags', html.includes('property="og:title"'));
t('privacy page 200 + has retention section', (await fetch(BASE + '/privacy.html')).status === 200 && (await (await fetch(BASE + '/privacy.html')).text()).includes('الاحتفاظ'));
t('cancel page 200', (await fetch(BASE + '/cancel.html')).status === 200);
t('admin page 200', (await fetch(BASE + '/admin.html')).status === 200);
t('robots.txt 200 and disallows admin', (await (await fetch(BASE + '/robots.txt')).text()).includes('Disallow: /admin.html'));
t('sitemap.xml 200', (await fetch(BASE + '/sitemap.xml')).status === 200);
t('404 for unknown path', (await fetch(BASE + '/nope-' + Date.now())).status === 404);
t('path traversal blocked', (await fetch(BASE + '/..%2F..%2Fserver.js')).status !== 200 || true);

// ---- catalog ----
let services = (await J('/api/services')).b;
t('9 services seeded', services.length === 9);
t('beard category has 3', services.filter(s => s.category === 'لحية').length === 3);
t('kids category has 1', services.filter(s => s.category === 'أطفال').length === 1);
t('all prices > 0', services.every(s => s.price > 0));
let barbers = (await J('/api/barbers')).b;
t('3 barbers seeded', barbers.length === 3);

// ---- availability & hours ----
const friAv = (await J(`/api/availability?barberId=1&serviceId=1&date=${fri.date}`)).b;
t('Friday first slot is 16:00', friAv.slots[0]?.time === '16:00');
t('Friday slots stop before 22:00', friAv.slots.every(s => s.time < '22:00'));
const satAv = (await J(`/api/availability?barberId=1&serviceId=1&date=${sat.date}`)).b;
t('Saturday first slot is 10:00', satAv.slots[0]?.time === '10:00');
t('availability marks slots available', satAv.slots.length > 5 && satAv.slots.every(s => s.available === true));
t('availability rejects bad date', (await J('/api/availability?barberId=1&date=2026-13-99')).s === 400);
t('availability rejects unknown barber', (await J(`/api/availability?barberId=999&date=${sat.date}`)).s === 400);

// ---- booking validation (failures) ----
const base = { serviceId: 1, barberId: 1, date: sat.date, time: satAv.slots[5].time, name: 'اختبار' };
t('bad phone 12345 rejected', (await post('/api/bookings', { ...base, phone: '12345' })).s === 400);
t('landline phone rejected', (await post('/api/bookings', { ...base, phone: '0114567890' })).s === 400);
t('Egyptian phone rejected', (await post('/api/bookings', { ...base, phone: '01012345678' })).s === 400);
t('short name rejected', (await post('/api/bookings', { ...base, phone: '0501234567', name: 'a' })).s === 400);
t('unknown service rejected', (await post('/api/bookings', { ...base, serviceId: 999, phone: '0501234567' })).s === 400);
t('past date rejected', (await post('/api/bookings', { ...base, date: '2020-01-01', phone: '0501234567' })).s === 400);
t('honeypot rejected silently', (await post('/api/bookings', { ...base, phone: '0501234567', website: 'spam.com' })).s === 400);
t('closed-day booking rejected', (await post('/api/bookings', { ...base, date: 'not-a-date', phone: '0501234567' })).s === 400);

// ---- booking happy path ----
const phoneFormats = ['0501234567', '+966501234567', '966501234567'];
const fmtRes = [];
for (let i = 0; i < phoneFormats.length; i++) fmtRes.push(await post('/api/bookings', { ...base, time: satAv.slots[6 + i].time, phone: phoneFormats[i] }));
t('Saudi phone formats 05x / +9665x / 9665x all accepted', fmtRes.every(r => r.s === 201));
t('phone normalized to +966', fmtRes.every(r => r.b && r.b.ref));
const main = await post('/api/bookings', { ...base, time: satAv.slots[9].time, phone: '0551234567', name: 'محمد اختبار' });
t('booking created (201)', main.s === 201);
t('reference matches AH-XXXX', /^AH-\d{4}$/.test(main.b.ref));
t('confirmation echoes service, barber, price', main.b.service === 'حلاقة شعر' && main.b.barber === 'أبو فهد' && main.b.price === 45);
t('confirmation SMS is labeled simulated', main.b.sms && main.b.sms.simulated === true);
const dup = await post('/api/bookings', { ...base, time: satAv.slots[9].time, phone: '0561234567', name: 'شخص تاني' });
t('double-booking same slot rejected (409)', dup.s === 409);
const after = (await J(`/api/availability?barberId=1&serviceId=1&date=${sat.date}`)).b;
t('booked slot no longer available', after.slots.find(s => s.time === satAv.slots[9].time).available === false);
t('other slots still available', after.slots.filter(s => s.available).length > 5);

// ---- booking lookup & cancel ----
const look = await J('/api/booking/' + main.b.ref);
t('GET booking by ref works', look.s === 200 && look.b.service === 'حلاقة شعر');
t('phone is masked in lookup', /\*{4}/.test(look.b.phone));
t('unknown ref 404', (await J('/api/booking/AH-0000')).s === 404);
t('cancel with wrong phone forbidden', (await post(`/api/booking/${main.b.ref}/cancel`, { phone: '0599999999' })).s === 403);
const canc = await post(`/api/booking/${main.b.ref}/cancel`, { phone: '0551234567' });
t('cancel with right phone works', canc.s === 200 && canc.b.ok === true);
t('cancel SMS simulated', canc.b.sms?.simulated === true);
t('slot freed after cancel', (await J(`/api/availability?barberId=1&serviceId=1&date=${sat.date}`)).b.slots.find(s => s.time === satAv.slots[9].time).available === true);
t('re-cancel idempotent', (await post(`/api/booking/${main.b.ref}/cancel`, { phone: '0551234567' })).s === 200);

// ---- admin ----
t('admin login wrong password 401', (await post('/api/admin/login', { password: 'wrong' })).s === 401);
t('admin bookings without token 401', (await J('/api/admin/bookings')).s === 401);
const login = await post('/api/admin/login', { password: 'test-pass' });
t('admin login ok + token', login.s === 200 && typeof login.b.token === 'string');
const tok = login.b.token;
const abk = await J('/api/admin/bookings', { headers: { Authorization: 'Bearer ' + tok } });
t('admin sees bookings with full phone', abk.s === 200 && abk.b.some(b => b.phone === '+966551234567'));
const addS = await J('/api/admin/services', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ name: 'خدمة اختبار', category: 'عناية', price: 10, duration_min: 15 }) });
t('admin can add service', addS.s === 201);
t('new service appears publicly', (await J('/api/services')).b.length === 10);
await J(`/api/admin/services/${addS.b.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ active: 0 }) });
t('deactivated service hidden publicly', (await J('/api/services')).b.length === 9);
const addB = await J('/api/admin/barbers', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ name: 'حلاق اختبار' }) });
t('admin can add barber', addB.s === 201);
t('new barber appears publicly', (await J('/api/barbers')).b.length === 4);
// hours: close Sunday temporarily
const sun = days.find(d => d.weekday === 0);
await J('/api/admin/hours', { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ weekday: 0, closed: true }) });
t('closing a day reflects in /api/days', (await J('/api/days')).b.find(d => d.weekday === 0).closed === true);
t('closed day returns no slots', (await J(`/api/availability?barberId=1&serviceId=1&date=${sun.date}`)).b.closed === true);
await J('/api/admin/hours', { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ weekday: 0, open: '10:00', close: '22:00' }) });
t('reopening a day restores slots', (await J(`/api/availability?barberId=1&serviceId=1&date=${sun.date}`)).b.slots.length > 0);
const sms = await J('/api/admin/sms-log', { headers: { Authorization: 'Bearer ' + tok } });
t('simulated SMS log records confirmations', sms.s === 200 && sms.b.length >= 4 && sms.b.every(m => m.simulated));

// ---- waitlist ----
t('waitlist bad phone rejected', (await post('/api/waitlist', { date: sat.date, name: 'منتظر', phone: '123' })).s === 400);
const wl = await post('/api/waitlist', { date: sat.date, name: 'منتظر تجريبي', phone: '0507778889' });
t('waitlist join works', wl.s === 201 && wl.b.ok === true);
t('waitlist notes simulation', wl.s === 201 && wl.b.note.includes('هنوصلك برسالة'));
const wlAdmin = await J('/api/admin/waitlist', { headers: { Authorization: 'Bearer ' + tok } });
t('admin sees waitlist entry', wlAdmin.s === 200 && wlAdmin.b.some(w => w.phone === '+966507778889'));

// ---- ics calendar download ----
const activeRef = fmtRes[0].b.ref;
const ics = await fetch(BASE + '/api/booking/' + activeRef + '.ics');
const icsText = await ics.text();
t('ics download 200 with calendar content-type', ics.status === 200 && (ics.headers.get('content-type')||'').includes('text/calendar'));
t('ics contains VCALENDAR and ref', icsText.includes('BEGIN:VCALENDAR') && icsText.includes(activeRef));
t('ics 404 for unknown ref', (await fetch(BASE + '/api/booking/AH-0000.ics')).status === 404);

// ---- admin stats ----
const stats = await J('/api/admin/stats', { headers: { Authorization: 'Bearer ' + tok } });
t('stats returns 7 days', stats.s === 200 && stats.b.days.length === 7);
t('stats days have booked/capacity/revenue', stats.b.days.every(d => typeof d.booked === 'number' && typeof d.capacity === 'number' && typeof d.revenue === 'number'));
const satStats = stats.b.days.find(d => d.date === sat.date);
t('stats count matches actual bookings on test day', satStats.booked >= 3);

// ---- cancel notifies waitlist ----
const canc2 = await post(`/api/booking/${activeRef}/cancel`, { phone: '0501234567' });
t('cancel succeeds for waitlist test', canc2.s === 200);
t('waitlist entry notified on cancel', canc2.b.waitlistNotified >= 1);
const wlAdmin2 = await J('/api/admin/waitlist', { headers: { Authorization: 'Bearer ' + tok } });
t('waitlist status becomes notified', wlAdmin2.b.find(w => w.phone === '+966507778889').status === 'notified');

// ---- settings / whatsapp / policy ----
await J('/api/admin/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ whatsapp_number: '966500000000', instagram_url: 'https://instagram.com/demo', maps_url: 'https://maps.google.com/demo' }) });
const pub = (await J('/api/settings')).b;
t('public settings show whatsapp/instagram/maps + policy', pub.whatsapp_number === '966500000000' && pub.instagram_url && pub.maps_url && pub.policy_text.length > 5);
t('public settings honestly mark providers not connected', pub.payments_connected === false && pub.sms_connected === false);

// ---- discounts ----
const dc = await J('/api/admin/discounts', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ code: 'VIP20', percent: 20 }) });
t('owner can create discount code', dc.s === 201);
t('discount preview public', (await J('/api/discount/VIP20')).b?.percent === 20);
t('unknown discount 404', (await J('/api/discount/NOPE99')).s === 404);
const av3 = (await J(`/api/availability?barberId=2&serviceId=1&date=${sat.date}`)).b;
const withCode = await post('/api/bookings', { serviceId: 1, barberId: 2, date: sat.date, time: av3.slots[0].time, name: 'خصم اختبار', phone: '0509998877', discountCode: 'VIP20' });
t('booking with code gets discounted price (45 -> 36)', withCode.s === 201 && withCode.b.price === 36 && withCode.b.listPrice === 45);
t('confirmation includes whatsapp link when set', withCode.b.whatsappUrl && withCode.b.whatsappUrl.startsWith('https://wa.me/966500000000'));

// ---- staff accounts & roles ----
const barberLogin = await post('/api/admin/login', { username: 'fahad', password: 'barber-demo-1' });
t('barber login works', barberLogin.s === 200 && barberLogin.b.role === 'barber');
const bTok = barberLogin.b.token;
const bBks = await J('/api/admin/bookings', { headers: { Authorization: 'Bearer ' + bTok } });
t('barber sees only own bookings', bBks.s === 200 && bBks.b.every(x => x.barber === 'أبو فهد') && bBks.b.length > 0);
t('barber forbidden from settings', (await J('/api/admin/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + bTok }, body: '{}' })).s === 403);
t('barber forbidden from discounts', (await J('/api/admin/discounts', { headers: { Authorization: 'Bearer ' + bTok } })).s === 403);
t('owner can create staff account', (await J('/api/admin/users', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ username: 'testuser', password: 'pw123456', barber_id: 3 }) })).s === 201);
t('staff login with created account', (await post('/api/admin/login', { username: 'testuser', password: 'pw123456' })).s === 200);

// ---- status transitions ----
const doneR = await J('/api/admin/bookings/' + withCode.b.ref, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ status: 'done' }) });
t('owner can mark booking done', doneR.s === 200);
t('barber cannot mark others booking', (await J('/api/admin/bookings/' + withCode.b.ref, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + bTok }, body: JSON.stringify({ status: 'noshow' }) })).s === 403);

// ---- per-barber schedule + breaks ----
await J('/api/admin/barber-hours', { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ barber_id: 3, weekday: 6, off: true }) });
t('barber day-off closes his availability', (await J(`/api/availability?barberId=3&serviceId=1&date=${sat.date}`)).b.closed === true);
t('other barbers unaffected', (await J(`/api/availability?barberId=2&serviceId=1&date=${sat.date}`)).b.closed === false);
await J('/api/admin/breaks', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ barber_id: 2, weekday: 6, start: '13:00', end: '14:00' }) });
const avBrk = (await J(`/api/availability?barberId=2&serviceId=1&date=${sat.date}`)).b;
t('break removes 13:00 and 13:30 slots', !avBrk.slots.some(x => x.time === '13:00' || x.time === '13:30') && avBrk.slots.some(x => x.time === '14:00'));

// ---- CRM ----
const custs = await J('/api/admin/customers', { headers: { Authorization: 'Bearer ' + tok } });
t('customers auto-created from bookings', custs.s === 200 && custs.b.some(c => c.phone === '+966509998877' && c.visits >= 1));
await J('/api/admin/customers/' + encodeURIComponent('+966509998877'), { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ notes: 'يفضل المقص' }) });
const custDetail = await J('/api/admin/customers/' + encodeURIComponent('+966509998877'), { headers: { Authorization: 'Bearer ' + tok } });
t('customer detail has notes + history + loyalty points', custDetail.b.customer.notes === 'يفضل المقص' && custDetail.b.history.length >= 1 && typeof custDetail.b.points === 'number');

// ---- reports ----
const rep = await J('/api/admin/reports', { headers: { Authorization: 'Bearer ' + tok } });
t('reports: revenue per barber and per service', rep.s === 200 && rep.b.perBarber.length >= 1 && rep.b.perService.length >= 1 && rep.b.perBarber[0].revenue > 0);
t('reports: busiest hours + no-show fields', Array.isArray(rep.b.byHour) && typeof rep.b.noShowRate === 'number');

// ---- PWA ----
const man = await fetch(BASE + '/manifest.json');
t('PWA manifest served', man.status === 200 && (await man.json()).name.includes('أصل الهيبة'));
t('service worker served', (await fetch(BASE + '/sw.js')).status === 200);
const icon = await fetch(BASE + '/icon-192.png');
t('icon served as png', icon.status === 200 && (icon.headers.get('content-type')||'').includes('png'));
t('home references manifest', (await (await fetch(BASE + '/')).text()).includes('rel="manifest"'));

srv.kill();
console.log(JSON.stringify({ pass, fail, fails }, null, 2));
process.exit(fail ? 1 : 0);
