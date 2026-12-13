// Asl Al-Haiba demo - real server + SQLite DB (sandbox demo, not published)
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const VARIANTS = require('./variants.js');
const V = VARIANTS[process.env.VARIANT || 'default'] || null;
const SALON = V ? V.name : 'صالون أصل الهيبة';
const PROD = process.env.NODE_ENV === 'production';
const DEMO_MODE = process.env.DEMO_MODE ? process.env.DEMO_MODE === '1' : !PROD;
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || (PROD ? null : 'demo-admin-2026');
if (PROD && !ADMIN_PASSWORD) { console.error('FATAL: ADMIN_PASSWORD env var is required in production (NODE_ENV=production)'); process.exit(1); }

// security headers on every response
const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'",
  ...(PROD ? { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' } : {})
};
const db = new DatabaseSync(process.env.DB_PATH || path.join(__dirname, 'data.db'));
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
CREATE TABLE IF NOT EXISTS services(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, category TEXT NOT NULL,
  price REAL NOT NULL, duration_min INTEGER NOT NULL DEFAULT 30,
  active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS barbers(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS hours(
  weekday INTEGER PRIMARY KEY, -- 0=Sunday .. 6=Saturday (JS getDay)
  open_min INTEGER, close_min INTEGER, closed INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS bookings(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT UNIQUE NOT NULL,
  service_id INTEGER NOT NULL REFERENCES services(id),
  barber_id INTEGER NOT NULL REFERENCES barbers(id),
  date TEXT NOT NULL, time TEXT NOT NULL,
  name TEXT NOT NULL, phone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE UNIQUE INDEX IF NOT EXISTS uq_slot ON bookings(barber_id, date, time) WHERE status='active';
CREATE TABLE IF NOT EXISTS waitlist(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'waiting',
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL, passhash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'barber', barber_id INTEGER REFERENCES barbers(id));
CREATE TABLE IF NOT EXISTS barber_hours(
  barber_id INTEGER NOT NULL, weekday INTEGER NOT NULL,
  open_min INTEGER, close_min INTEGER, off INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (barber_id, weekday));
CREATE TABLE IF NOT EXISTS breaks(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  barber_id INTEGER NOT NULL, weekday INTEGER NOT NULL,
  start_min INTEGER NOT NULL, end_min INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS customers(
  phone TEXT PRIMARY KEY, name TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS discounts(
  code TEXT PRIMARY KEY, percent INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '');
`);

for (const col of ['price_final REAL', 'discount_code TEXT']) {
  try { db.exec('ALTER TABLE bookings ADD COLUMN ' + col); } catch {}
}

// seed once
if (db.prepare('SELECT COUNT(*) c FROM services').get().c === 0) {
  const insS = db.prepare('INSERT INTO services(name,category,price,duration_min) VALUES (?,?,?,?)');
  (V ? V.services : [['حلاقة شعر','شعر',45,30],['شعر + دقن','شعر',65,60],['غسيل وتصفيف','شعر',35,20],
   ['تحديد دقن','لحية',25,15],['حلاقة دقن كاملة','لحية',39,30],['عناية بالدقن (فوطة حارة)','لحية',50,30],
   ['حلاقة أطفال','أطفال',35,30],
   ['تنظيف بشرة','عناية',50,30],['باقة العناية المتكاملة','عناية',150,75]]).forEach(r => insS.run(...r));
  const insSet = db.prepare('INSERT INTO settings(key,value) VALUES (?,?)');
  [['deposit_percent','20'],['cancel_hours','3'],
   ['policy_text','عربون 20% عند الحجز (محاكاة). الإلغاء مجاني حتى 3 ساعات قبل الموعد، وبعدها لا يُرد العربون.'],
   ['whatsapp_number',''],['instagram_url',''],['maps_url',''],
   ['pay_provider',''],['pay_key',''],['sms_provider',''],['sms_key','']].forEach(r => insSet.run(r[0], r[1]));
  const insB = db.prepare('INSERT INTO barbers(name) VALUES (?)');
  (V ? V.staffNames : ['أبو فهد','محمود','أبو تركي']).forEach(n => insB.run(n));
  const insU = db.prepare('INSERT INTO users(username,passhash,role,barber_id) VALUES (?,?,?,?)');
  // STAFF_SEED env: "user:barber_id:password,user:barber_id:password" (demo defaults outside production)
  const staffSeed = process.env.STAFF_SEED || ((PROD || V) ? '' : 'fahad:1:barber-demo-1,mahmoud:2:barber-demo-2,turki:3:barber-demo-3');
  for (const e of staffSeed.split(',')) {
    const [un, bid, pw] = e.split(':');
    if (un && bid && pw) insU.run(un.trim().toLowerCase(), hashPass(pw), 'barber', Number(bid));
  }
  const insH = db.prepare('INSERT INTO hours(weekday,open_min,close_min,closed) VALUES (?,?,?,?)');
  for (let d = 0; d <= 6; d++) {
    if (V) insH.run(d, V.hours[d][0], V.hours[d][1], 0);
    else if (d === 5) insH.run(d, 16*60, 22*60, 0);       // Friday 16:00-22:00
    else insH.run(d, 10*60, 22*60, 0);               // Sat-Thu 10:00-22:00
  }
}

function brand(html, name) {
  const t = V.theme, w = V.staffWord, esc = x => String(x).replace(/"/g, '&quot;');
  const url = process.env.PUBLIC_URL || '';
  const hrs = V.hours[0], f = m => { const h = Math.floor(m / 60) % 24, mm = m % 60; return (h % 12 || 12) + (mm ? ':' + String(mm).padStart(2, '0') : '') + (h >= 12 && h < 24 ? ' م' : ' ص'); };
  const trust = [['كل الأيام', f(hrs[0]) + ' إلى ' + f(hrs[1])], [V.city, ''], ['الدفع في الصالون', 'بدون دفع مسبق'], ['إلغاء مجاني', 'قبل الموعد بـ3 ساعات']].map(x => '<div><b>' + x[0] + '</b>' + x[1] + '</div>').join('');
  html = html.replace('السبت - الخميس: 10 صباحاً - 10 مساءً. الجمعة: 4 عصراً - 10 مساءً.', 'كل الأيام: ' + f(hrs[0]) + ' إلى ' + f(hrs[1]) + '.');
  html = html.replace(/<div class="trust" id="trust"><\/div>/, '<div class="trust" id="trust">' + trust + '</div>')
    .replace(/<\/head>/, '<script>window.CATIMG=' + JSON.stringify(V.catImg || {}) + ';window.SVCIMG=' + JSON.stringify(V.svcImg || {}) + ';window.PSRC=' + JSON.stringify(V.source || '') + ';window.I18N_EXTRA=' + JSON.stringify(Object.assign({}, V.en || {})) + '</script></head>')
    .replace('</style>', '</style>').replace('<div class="hero-bg"></div>', '<div class="hero-bg" style="background-image:url(' + (V.hero || '') + ')"></div>');
  html = html.replace(/صالون أصل الهيبة - جدة/g, V.name + ' - ' + V.city)
    .replace(/<title>[^<]*<\/title>/, '<title>' + (name === 'index.html' ? V.title : V.name) + '</title>')
    .replace(/(<meta name="description" content=")[^"]*/, '$1' + esc(V.desc))
    .replace(/(<meta property="og:description" content=")[^"]*/, '$1' + esc(V.desc))
    .replace(/(<meta property="og:title" content=")[^"]*/, '$1' + esc(V.name + ' | حجز مواعيد'))
    .replace(/<link rel="canonical"[^>]*>/, url ? '<link rel="canonical" href="' + url + '/">' : '')
    .replace(/"@type":"BarberShop","name":"[^"]*","address":\{"@type":"PostalAddress","addressLocality":"[^"]*"/, '"@type":"' + V.schema + '","name":"' + V.name + '","address":{"@type":"PostalAddress","addressLocality":"' + V.city + '"')
    .replace(/<p>جدة · حلاقة رجالية[^<]*<\/p>/, '<p>' + V.tagline + '</p>')
    .replace(/<h1>صالون أصل الهيبة<\/h1>/, '<h1>' + V.name + '</h1>')
    .replace(/صالون أصل الهيبة/g, V.name)
    .replace(/اختر الحلاق/g, 'اختر ' + w).replace(/لتغيير الحلاق/g, 'لتغيير ' + w).replace(/>حلاق</g, '>' + V.staffLabel + '<')
    .replace(/والحلاق/g, 'و' + w).replace(/وحلاق /g, 'و' + V.staffLabel + ' ').replace(/حلاقتك/g, 'موعدك').replace(/color:#111/g, 'color:var(--on)')
    .replace(/:root\{[^}]*\}/, ':root{--bg:' + t.bg + ';--card:' + t.card + ';--gold:' + t.gold + ';--txt:' + t.txt + ';--mut:' + t.mut + ';--on:' + t.on + ';--line:' + t.line + ';--input:' + t.input + '}')
    .replace(/#2a2e33|#333\b|#444\b/g, 'var(--line)').replace(/#121417/g, 'var(--input)')
    .replace(/<\/style>/, 'header{background:radial-gradient(ellipse at 50% 0,color-mix(in srgb,var(--gold) 16%,transparent),transparent 60%),var(--bg)!important;border-bottom-color:var(--line)!important}.card{background:var(--card)!important}</style>');
  return html;
}
const SLOT = 30; // minutes
const pad = n => String(n).padStart(2,'0');
const toMin = t => { const [h,m] = t.split(':').map(Number); return h*60+m; };
const toHM = m => pad(Math.floor(m/60)) + ':' + pad(m%60);

// optional demo content (DEMO_SEED=1, first boot only): sample bookings + customers
if (process.env.DEMO_SEED === '1' && db.prepare('SELECT COUNT(*) c FROM bookings').get().c === 0) {
  const demo = [
    ['خالد العنزي','+966550000001',1,2,0,'11:00'],
    ['سلطان الزهراني','+966550000002',2,1,0,'12:00'],
    ['ماجد السبيعي','+966550000003',9,2,0,'13:00'],
    ['راكان الدوسري','+966550000004',1,3,1,'10:00'],
    ['ياسر الحربي','+966550000005',5,1,1,'11:30'],
    ['نايف الغامدي','+966550000006',2,2,1,'14:30'],
    ['عبدالله المطيري','+966550000007',1,1,2,'11:00'],
    ['سعود العتيبي','+966550000008',2,3,2,'12:30'],
    ['فهد الشمري','+966550000009',4,2,2,'15:00']];
  const t0 = todayLocal();
  const insB = db.prepare("INSERT INTO bookings(ref,service_id,barber_id,date,time,name,phone,status) VALUES (?,?,?,?,?,?,?,'active')");
  const insC = db.prepare('INSERT INTO customers(phone,name) VALUES (?,?) ON CONFLICT(phone) DO UPDATE SET name=excluded.name');
  for (const [name, phone, sid, bid, dayOff, time] of demo) {
    insB.run(newRef(), sid, bid, addDays(t0, dayOff), time, name, phone);
    insC.run(phone, name);
  }
  console.log('DEMO_SEED: inserted', demo.length, 'demo bookings');
}



function saudiPhone(raw) {
  const p = String(raw||'').replace(/[\s-]/g,'');
  const m = p.match(/^(?:\+?966|00966|0)?(5\d{8})$/);
  return m ? '+966' + m[1] : null;
}
function hashPass(p) { return crypto.createHash('sha256').update('asl-salt:' + p).digest('hex'); }
function getSetting(k) { const r = db.prepare('SELECT value FROM settings WHERE key=?').get(k); return r ? r.value : ''; }
function newRef() {
  for (;;) {
    const r = 'AH-' + (1000 + crypto.randomInt(9000));
    if (!db.prepare('SELECT 1 FROM bookings WHERE ref=?').get(r)) return r;
  }
}
// Every date and time on the site is wall-clock time in the salon's own timezone,
// so "now" has to be read in that timezone too (the host itself runs in UTC).
const SITE_TZ = process.env.SITE_TZ || 'Asia/Riyadh';
const tzFmt = new Intl.DateTimeFormat('en-CA', { timeZone: SITE_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function nowLocal() {
  const p = {}; for (const part of tzFmt.formatToParts(new Date())) p[part.type] = part.value;
  return { date: p.year + '-' + p.month + '-' + p.day, min: Number(p.hour) * 60 + Number(p.minute) };
}
function todayLocal() { return nowLocal().date; }
function addDays(iso, n) { const d = new Date(iso+'T00:00:00'); d.setDate(d.getDate()+n); return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); }

function barberWindow(barberId, weekday) {
  const bh = db.prepare('SELECT * FROM barber_hours WHERE barber_id=? AND weekday=?').get(barberId, weekday);
  if (bh) return bh.off ? null : { open: bh.open_min, close: bh.close_min };
  const h = db.prepare('SELECT * FROM hours WHERE weekday=?').get(weekday);
  if (!h || h.closed) return null;
  return { open: h.open_min, close: h.close_min };
}
function barberBreaks(barberId, weekday) {
  return db.prepare('SELECT start_min s, end_min e FROM breaks WHERE barber_id=? AND weekday=?').all(barberId, weekday);
}
function daySlots(dateISO, serviceId, barberId) {
  const wd = new Date(dateISO+'T00:00:00').getDay();
  const win = barberId ? barberWindow(barberId, wd) : (() => { const h = db.prepare('SELECT * FROM hours WHERE weekday=?').get(wd); return (!h || h.closed) ? null : { open: h.open_min, close: h.close_min }; })();
  if (!win) return { slots: [], closed: true };
  const brks = barberId ? barberBreaks(barberId, wd) : [];
  const dur = serviceId ? (db.prepare('SELECT duration_min FROM services WHERE id=?').get(serviceId)||{duration_min:30}).duration_min : 30;
  const now = nowLocal(); const isToday = dateISO === now.date;
  const slots = [];
  for (let m = win.open; m + dur <= win.close; m += SLOT) {
    if (isToday && m <= now.min) continue; // past times are never offered
    if (brks.some(b => m < b.e && m + dur > b.s)) continue; // break overlap
    slots.push(toHM(m));
  }
  return { slots, closed: false };
}

// ---- anti-spam: per-IP rate limit (in-memory) ----
const hits = new Map(); // ip -> [timestamps]
const LIMIT = Number(process.env.RATE_LIMIT) || 5, WINDOW = 60*60*1000; // bookings/hour/IP
function rateOk(ip) {
  const now = Date.now();
  const arr = (hits.get(ip)||[]).filter(t => now - t < WINDOW);
  hits.set(ip, arr);
  if (arr.length >= LIMIT) return false;
  arr.push(now); return true;
}

// ---- login rate limit (per IP) ----
const loginHits = new Map();
const LOGIN_LIMIT = Number(process.env.LOGIN_RATE_LIMIT) || 10, LOGIN_WINDOW = 15*60*1000;
function loginOk(ip) {
  const now = Date.now();
  const arr = (loginHits.get(ip)||[]).filter(t => now - t < LOGIN_WINDOW);
  loginHits.set(ip, arr);
  if (arr.length >= LOGIN_LIMIT) return false;
  arr.push(now); return true;
}

// ---- admin tokens ----
const tokens = new Map(); // token -> {role, barber_id, username}

const smsLog = []; // simulated SMS outbox (labeled simulated)
function fakeSms(phone, text) { smsLog.push({ to: phone, text, at: new Date().toISOString(), simulated: true }); }

const MIME = { '.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript', '.json':'application/json', '.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.xml':'application/xml' };

function send(res, code, obj, headers={}) {
  const body = typeof obj === 'string' ? obj : JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': typeof obj === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8', ...SEC_HEADERS, ...headers });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let b = ''; req.on('data', c => { b += c; if (b.length > 1e5) req.destroy(); });
    req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch { reject(new Error('bad json')); } });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '?';
  try {
    // ---------- API ----------
    if (u.pathname === '/api/services' && req.method === 'GET') {
      return send(res, 200, db.prepare("SELECT id,name,category,price,duration_min FROM services WHERE active=1 AND category!='__combo' ORDER BY id").all());
    }
    if (u.pathname === '/api/barbers' && req.method === 'GET') {
      return send(res, 200, db.prepare('SELECT id,name FROM barbers WHERE active=1 ORDER BY id').all());
    }
    if (u.pathname === '/api/settings' && req.method === 'GET') {
      return send(res, 200, { whatsapp_number: getSetting('whatsapp_number'), instagram_url: getSetting('instagram_url'),
        maps_url: getSetting('maps_url'), policy_text: getSetting('policy_text'),
        deposit_percent: getSetting('deposit_percent'), cancel_hours: getSetting('cancel_hours'),
        payments_connected: false, sms_connected: false, demo_mode: DEMO_MODE ? '1' : '0' });
    }
    const mDisc = u.pathname.match(/^\/api\/discount\/([A-Za-z0-9_-]{2,20})$/);
    if (mDisc && req.method === 'GET') {
      const dc = db.prepare('SELECT code,percent FROM discounts WHERE code=? AND active=1').get(mDisc[1].toUpperCase());
      if (!dc) return send(res, 404, { error: 'كود غير صالح' });
      return send(res, 200, dc);
    }
    if (u.pathname === '/api/days' && req.method === 'GET') {
      const t = todayLocal(); const days = [];
      for (let i = 0; i < 7; i++) {
        const d = addDays(t, i);
        const h = db.prepare('SELECT * FROM hours WHERE weekday=?').get(new Date(d+'T00:00:00').getDay());
        days.push({ date: d, closed: !!(h && h.closed), weekday: new Date(d+'T00:00:00').getDay(),
          open: h && !h.closed ? toHM(h.open_min) : null, close: h && !h.closed ? toHM(h.close_min) : null });
      }
      return send(res, 200, days);
    }
    if (u.pathname === '/api/combo' && req.method === 'POST') {
      const b = await readBody(req);
      const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map(Number))].filter(Boolean).slice(0, 6);
      const rows = ids.map(i => db.prepare("SELECT * FROM services WHERE id=? AND active=1 AND category!='__combo'").get(i));
      if (!ids.length || rows.some(r => !r)) return send(res, 400, { error: 'خدمة غير صالحة' });
      if (rows.length === 1) return send(res, 200, rows[0]);
      const name = rows.map(r => r.name).join(' + ').slice(0, 120);
      const price = Math.round(rows.reduce((a, r) => a + r.price, 0) * 100) / 100, dur = rows.reduce((a, r) => a + r.duration_min, 0);
      let c = db.prepare("SELECT * FROM services WHERE category='__combo' AND name=? AND price=? AND duration_min=?").get(name, price, dur);
      if (!c) { const r = db.prepare("INSERT INTO services(name,category,price,duration_min) VALUES (?,?,?,?)").run(name, '__combo', price, dur); c = db.prepare('SELECT * FROM services WHERE id=?').get(r.lastInsertRowid); }
      return send(res, 200, { id: c.id, name: c.name, category: 'باقة', price: c.price, duration_min: c.duration_min });
    }
    if (u.pathname === '/api/next' && req.method === 'GET') {
      const serviceId = Number(u.searchParams.get('serviceId')) || null;
      const t = todayLocal();
      for (let i = 0; i < 7; i++) {
        const d = addDays(t, i);
        for (const b of db.prepare('SELECT * FROM barbers WHERE active=1 ORDER BY id').all()) {
          const { slots, closed } = daySlots(d, serviceId, b.id);
          if (closed) continue;
          const taken = new Set(db.prepare("SELECT time FROM bookings WHERE barber_id=? AND date=? AND status='active'").all(b.id, d).map(r => r.time));
          const free = slots.filter(x => !taken.has(x));
          if (free.length) return send(res, 200, { date: d, time: free[0], barberId: b.id, barberName: b.name });
        }
      }
      return send(res, 200, {});
    }
    if (u.pathname === '/api/availability' && req.method === 'GET') {
      const date = u.searchParams.get('date'); const barberId = Number(u.searchParams.get('barberId'));
      const serviceId = Number(u.searchParams.get('serviceId')) || null;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date||'') || isNaN(new Date(date+'T00:00:00'))) return send(res, 400, { error: 'date' });
      if (date < todayLocal()) return send(res, 200, { closed: true, past: true, slots: [] });
      if (!db.prepare('SELECT 1 FROM barbers WHERE id=? AND active=1').get(barberId)) return send(res, 400, { error: 'barber' });
      const { slots, closed } = daySlots(date, serviceId, barberId);
      if (closed) return send(res, 200, { closed: true, slots: [] });
      const taken = new Set(db.prepare("SELECT time FROM bookings WHERE barber_id=? AND date=? AND status='active'").all(barberId, date).map(r => r.time));
      return send(res, 200, { closed: false, slots: slots.map(t => ({ time: t, available: !taken.has(t) })) });
    }
    if (u.pathname === '/api/bookings' && req.method === 'POST') {
      const b = await readBody(req);
      if (b.website) return send(res, 400, { error: 'rejected' }); // honeypot
      const phone = saudiPhone(b.phone);
      if (!phone) return send(res, 400, { error: 'رقم الجوال لازم يكون سعودي صحيح (05xxxxxxxx)' });
      const name = String(b.name||'').trim();
      if (name.length < 2 || name.length > 60) return send(res, 400, { error: 'الاسم غير صالح' });
      const s = db.prepare('SELECT * FROM services WHERE id=? AND active=1').get(Number(b.serviceId));
      const br = db.prepare('SELECT * FROM barbers WHERE id=? AND active=1').get(Number(b.barberId));
      if (!s || !br) return send(res, 400, { error: 'خدمة أو حلاق غير صالح' });
      if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date||'') || isNaN(new Date(b.date+'T00:00:00')) || !/^\d{2}:\d{2}$/.test(b.time||'')) return send(res, 400, { error: 'تاريخ أو وقت غير صالح' });
      const now = nowLocal();
      if (b.date < now.date) return send(res, 400, { error: 'التاريخ ده عدّى، اختار يوم من النهاردة أو بعده' });
      if (b.date > addDays(now.date, 6)) return send(res, 400, { error: 'الحجز متاح خلال 7 أيام فقط' });
      if (b.date === now.date && toMin(b.time) <= now.min) return send(res, 400, { error: 'الوقت ده عدّى، اختار معاد تاني' });
      const { slots, closed } = daySlots(b.date, s.id, br.id);
      if (closed || !slots.includes(b.time)) return send(res, 400, { error: 'المعاد غير متاح' });
      if (!rateOk(ip)) return send(res, 429, { error: 'كثرة محاولات، جرب بعد ساعة' });
      let finalPrice = s.price, usedCode = null;
      if (b.discountCode) {
        const dc = db.prepare('SELECT * FROM discounts WHERE code=? AND active=1').get(String(b.discountCode).trim().toUpperCase());
        if (dc) { usedCode = dc.code; finalPrice = Math.round(s.price * (100 - dc.percent)) / 100; }
      }
      const ref = newRef();
      try {
        db.prepare('INSERT INTO bookings(ref,service_id,barber_id,date,time,name,phone,price_final,discount_code) VALUES (?,?,?,?,?,?,?,?,?)')
          .run(ref, s.id, br.id, b.date, b.time, name, phone, finalPrice, usedCode);
        db.prepare('INSERT INTO customers(phone,name) VALUES (?,?) ON CONFLICT(phone) DO UPDATE SET name=excluded.name').run(phone, name);
      } catch (e) {
        if (String(e).includes('UNIQUE')) return send(res, 409, { error: 'المعاد اتحجز للتو، اختر معاد تاني' });
        throw e;
      }
      fakeSms(phone, `تم تأكيد حجزك في ${SALON} يوم ${b.date} الساعة ${b.time}. رقم الحجز ${ref}. للإلغاء: /cancel`);
      const waNum = getSetting('whatsapp_number');
      const waText = encodeURIComponent(`حجز جديد: ${s.name} مع ${br.name} يوم ${b.date} الساعة ${b.time}. رقم الحجز ${ref}. الاسم: ${name}`);
      return send(res, 201, { ref, service: s.name, barber: br.name, date: b.date, time: b.time, price: finalPrice, listPrice: s.price, discountCode: usedCode,
        whatsappUrl: waNum ? `https://wa.me/${waNum}?text=${waText}` : null,
        sms: { simulated: true, note: 'رسالة تأكيد محاكاة (لا يوجد إرسال فعلي)' } });
    }
    if (u.pathname === '/api/waitlist' && req.method === 'POST') {
      const b = await readBody(req);
      if (b.website) return send(res, 400, { error: 'rejected' });
      const phone = saudiPhone(b.phone);
      if (!phone) return send(res, 400, { error: 'رقم الجوال لازم يكون سعودي صحيح (05xxxxxxxx)' });
      const name = String(b.name||'').trim();
      if (name.length < 2 || name.length > 60) return send(res, 400, { error: 'الاسم غير صالح' });
      if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date||'') || isNaN(new Date(b.date+'T00:00:00'))) return send(res, 400, { error: 'تاريخ غير صالح' });
      if (b.date < todayLocal()) return send(res, 400, { error: 'التاريخ ده عدّى، اختار يوم من النهاردة أو بعده' });
      if (b.date > addDays(todayLocal(), 6)) return send(res, 400, { error: 'خلال 7 أيام فقط' });
      if (!rateOk(ip)) return send(res, 429, { error: 'كثرة محاولات، جرب بعد ساعة' });
      db.prepare('INSERT INTO waitlist(date,name,phone) VALUES (?,?,?)').run(b.date, name, phone);
      return send(res, 201, { ok: true, note: 'لو اتاح معاد هنوصلك برسالة' });
    }
    const mBook = u.pathname.match(/^\/api\/booking\/([A-Z]{2}-\d{4})$/);
    if (mBook && req.method === 'GET') {
      const bk = db.prepare('SELECT b.ref,b.date,b.time,b.status,b.name,b.phone,s.name service,s.price,br.name barber FROM bookings b JOIN services s ON s.id=b.service_id JOIN barbers br ON br.id=b.barber_id WHERE b.ref=?').get(mBook[1]);
      if (!bk) return send(res, 404, { error: 'الحجز غير موجود' });
      bk.phone = bk.phone.slice(0,5) + '****' + bk.phone.slice(-2); // mask
      return send(res, 200, bk);
    }
    const mIcs = u.pathname.match(/^\/api\/booking\/([A-Z]{2}-\d{4})\.ics$/);
    if (mIcs && req.method === 'GET') {
      const bk = db.prepare('SELECT b.ref,b.date,b.time,s.name service,br.name barber FROM bookings b JOIN services s ON s.id=b.service_id JOIN barbers br ON br.id=b.barber_id WHERE b.ref=? AND b.status=?').get(mIcs[1], 'active');
      if (!bk) return send(res, 404, { error: 'الحجز غير موجود' });
      const dt = bk.date.replace(/-/g,'') + 'T' + bk.time.replace(':','') + '00';
      const ics = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//AslAlHaiba//Demo//AR','BEGIN:VEVENT',
        'UID:' + bk.ref + '@demo.invalid', 'DTSTART:' + dt, 'SUMMARY:' + bk.service + ' - ' + bk.barber + ' | ' + SALON,
        'LOCATION:جدة', 'DESCRIPTION:رقم الحجز ' + bk.ref, 'END:VEVENT','END:VCALENDAR'].join('\r\n');
      res.writeHead(200, { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="' + bk.ref + '.ics"' });
      return res.end(ics);
    }
    const mCancel = u.pathname.match(/^\/api\/booking\/([A-Z]{2}-\d{4})\/cancel$/);
    if (mCancel && req.method === 'POST') {
      const b = await readBody(req);
      const phone = saudiPhone(b.phone);
      const bk = db.prepare('SELECT * FROM bookings WHERE ref=?').get(mCancel[1]);
      if (!bk) return send(res, 404, { error: 'الحجز غير موجود' });
      if (!phone || phone !== bk.phone) return send(res, 403, { error: 'رقم الجوال غير مطابق للحجز' });
      if (bk.status === 'canceled') return send(res, 200, { ok: true, already: true });
      db.prepare("UPDATE bookings SET status='canceled' WHERE ref=?").run(bk.ref);
      fakeSms(bk.phone, `تم إلغاء حجزك ${bk.ref} في ${SALON}`);
      const wl = db.prepare("SELECT * FROM waitlist WHERE date=? AND status='waiting'").all(bk.date);
      for (const w of wl) {
        fakeSms(w.phone, `اتاح معاد يوم ${bk.date} في ${SALON}، احجز قبل ما يتاخد`);
        db.prepare("UPDATE waitlist SET status='notified' WHERE id=?").run(w.id);
      }
      return send(res, 200, { ok: true, sms: { simulated: true }, waitlistNotified: wl.length });
    }
    // ---------- admin ----------
    if (u.pathname === '/healthz') return send(res, 200, { ok: true });
    if (u.pathname === '/api/admin/login' && req.method === 'POST') {
      if (!loginOk(ip)) return send(res, 429, { error: 'كثرة محاولات دخول، جرب بعد ربع ساعة' });
      const b = await readBody(req);
      // owner: master password; barber: username+password from users table
      if (b.username) {
        const usr = db.prepare('SELECT * FROM users WHERE username=?').get(String(b.username).toLowerCase());
        if (!usr || usr.passhash !== hashPass(b.password||'')) return send(res, 401, { error: 'بيانات دخول غلط' });
        const t = crypto.randomBytes(24).toString('hex');
        tokens.set(t, { role: usr.role, barber_id: usr.barber_id, username: usr.username });
        return send(res, 200, { token: t, role: usr.role, name: usr.username });
      }
      if (b.password !== ADMIN_PASSWORD) return send(res, 401, { error: 'كلمة سر غلط' });
      const t = crypto.randomBytes(24).toString('hex');
      tokens.set(t, { role: 'owner', barber_id: null, username: 'owner' });
      return send(res, 200, { token: t, role: 'owner' });
    }
    if (u.pathname.startsWith('/api/admin/')) {
      const t = (req.headers.authorization||'').replace(/^Bearer /,'');
      const me = tokens.get(t);
      if (!me) return send(res, 401, { error: 'غير مصرح' });
      const ownerOnly = me.role === 'owner' ? null : { error: 'صلاحية المالك فقط' };
      const sub = u.pathname.slice('/api/admin/'.length);
      if (sub === 'bookings' && req.method === 'GET') {
        const sql = "SELECT b.ref,b.date,b.time,b.status,b.name,b.phone,s.name service,COALESCE(b.price_final,s.price) price,br.name barber,b.created_at FROM bookings b JOIN services s ON s.id=b.service_id JOIN barbers br ON br.id=b.barber_id"
          + (me.role === 'barber' ? ' WHERE b.barber_id=' + Number(me.barber_id) : '')
          + " ORDER BY b.date DESC,b.time DESC LIMIT 200";
        return send(res, 200, db.prepare(sql).all());
      }
      const mStatus = sub.match(/^bookings\/([A-Z]{2}-\d{4})$/);
      if (mStatus && req.method === 'PUT') {
        const b = await readBody(req);
        if (!['done','noshow','active'].includes(b.status)) return send(res, 400, { error: 'حالة غير صالحة' });
        const bk = db.prepare('SELECT * FROM bookings WHERE ref=?').get(mStatus[1]);
        if (!bk) return send(res, 404, { error: 'غير موجود' });
        if (me.role === 'barber' && bk.barber_id !== me.barber_id) return send(res, 403, { error: 'مش حجزك' });
        db.prepare('UPDATE bookings SET status=? WHERE ref=?').run(b.status, bk.ref);
        return send(res, 200, { ok: true });
      }
      if (sub === 'services' && req.method === 'POST') {
        const b = await readBody(req);
        if (!b.name || !(b.price >= 0) || !['شعر','لحية','أطفال','عناية'].includes(b.category)) return send(res, 400, { error: 'بيانات ناقصة' });
        const r = db.prepare('INSERT INTO services(name,category,price,duration_min) VALUES (?,?,?,?)').run(String(b.name).slice(0,60), b.category, Number(b.price), Number(b.duration_min)||30);
        return send(res, 201, { id: r.lastInsertRowid });
      }
      const mS = sub.match(/^services\/(\d+)$/);
      if (mS && req.method === 'PUT') {
        const b = await readBody(req);
        db.prepare('UPDATE services SET name=COALESCE(?,name), price=COALESCE(?,price), duration_min=COALESCE(?,duration_min), active=COALESCE(?,active) WHERE id=?')
          .run(b.name??null, b.price??null, b.duration_min??null, b.active??null, Number(mS[1]));
        return send(res, 200, { ok: true });
      }
      if (sub === 'barbers' && req.method === 'POST') {
        const b = await readBody(req);
        if (!b.name) return send(res, 400, { error: 'اسم ناقص' });
        const r = db.prepare('INSERT INTO barbers(name) VALUES (?)').run(String(b.name).slice(0,60));
        return send(res, 201, { id: r.lastInsertRowid });
      }
      const mB = sub.match(/^barbers\/(\d+)$/);
      if (mB && req.method === 'PUT') {
        const b = await readBody(req);
        db.prepare('UPDATE barbers SET name=COALESCE(?,name), active=COALESCE(?,active) WHERE id=?').run(b.name??null, b.active??null, Number(mB[1]));
        return send(res, 200, { ok: true });
      }
      if (sub === 'hours' && req.method === 'PUT') {
        const b = await readBody(req);
        if (typeof b.weekday !== 'number' || b.weekday < 0 || b.weekday > 6) return send(res, 400, { error: 'weekday' });
        db.prepare('INSERT INTO hours(weekday,open_min,close_min,closed) VALUES (?,?,?,?) ON CONFLICT(weekday) DO UPDATE SET open_min=excluded.open_min, close_min=excluded.close_min, closed=excluded.closed')
          .run(b.weekday, b.closed ? null : toMin(b.open), b.closed ? null : toMin(b.close), b.closed ? 1 : 0);
        return send(res, 200, { ok: true });
      }
      if (sub === 'sms-log' && req.method === 'GET') return send(res, 200, smsLog.slice(-50));
      if (sub === 'stats' && req.method === 'GET') {
        const t0 = todayLocal(); const days = [];
        const brCount = db.prepare('SELECT COUNT(*) c FROM barbers WHERE active=1').get().c || 1;
        for (let i = 0; i < 7; i++) {
          const d = addDays(t0, i);
          const booked = db.prepare("SELECT COUNT(*) c FROM bookings WHERE date=? AND status='active'").get(d).c;
          const canceled = db.prepare("SELECT COUNT(*) c FROM bookings WHERE date=? AND status='canceled'").get(d).c;
          const rev = db.prepare("SELECT COALESCE(SUM(s.price),0) r FROM bookings b JOIN services s ON s.id=b.service_id WHERE b.date=? AND b.status='active'").get(d).r;
          const { slots, closed } = daySlots(d, null);
          const capacity = closed ? 0 : slots.length * brCount;
          days.push({ date: d, booked, canceled, revenue: rev, capacity });
        }
        return send(res, 200, { days });
      }
      if (sub === 'waitlist' && req.method === 'GET') {
        return send(res, 200, db.prepare("SELECT * FROM waitlist ORDER BY created_at DESC LIMIT 100").all());
      }
      if (sub === 'settings' && req.method === 'GET') {
        if (ownerOnly) return send(res, 403, ownerOnly);
        const rows = db.prepare('SELECT key,value FROM settings').all();
        const o = {}; rows.forEach(r => o[r.key] = r.value);
        return send(res, 200, o);
      }
      if (sub === 'settings' && req.method === 'PUT') {
        if (ownerOnly) return send(res, 403, ownerOnly);
        const b = await readBody(req);
        const allowed = ['whatsapp_number','instagram_url','maps_url','policy_text','deposit_percent','cancel_hours','pay_provider','pay_key','sms_provider','sms_key'];
        const up = db.prepare('INSERT INTO settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
        for (const k of allowed) if (k in b) up.run(k, String(b[k]).slice(0, 500));
        return send(res, 200, { ok: true });
      }
      if (sub === 'users' && req.method === 'POST') {
        if (ownerOnly) return send(res, 403, ownerOnly);
        const b = await readBody(req);
        if (!b.username || !b.password || !b.barber_id) return send(res, 400, { error: 'بيانات ناقصة' });
        if (!db.prepare('SELECT 1 FROM barbers WHERE id=?').get(Number(b.barber_id))) return send(res, 400, { error: 'حلاق غير موجود' });
        try {
          db.prepare('INSERT INTO users(username,passhash,role,barber_id) VALUES (?,?,?,?)')
            .run(String(b.username).toLowerCase().replace(/[^a-z0-9_.-]/g,'').slice(0,30), hashPass(String(b.password)), 'barber', Number(b.barber_id));
        } catch { return send(res, 409, { error: 'اسم المستخدم موجود' }); }
        return send(res, 201, { ok: true });
      }
      if (sub === 'users' && req.method === 'GET') {
        if (ownerOnly) return send(res, 403, ownerOnly);
        return send(res, 200, db.prepare('SELECT u.id,u.username,u.role,u.barber_id,b.name barber FROM users u LEFT JOIN barbers b ON b.id=u.barber_id').all());
      }
      const mUser = sub.match(/^users\/(\d+)$/);
      if (mUser && req.method === 'DELETE') {
        if (ownerOnly) return send(res, 403, ownerOnly);
        db.prepare('DELETE FROM users WHERE id=? AND role=?').run(Number(mUser[1]), 'barber');
        return send(res, 200, { ok: true });
      }
      if (sub === 'barber-hours' && req.method === 'GET') {
        return send(res, 200, db.prepare('SELECT * FROM barber_hours ORDER BY barber_id,weekday').all());
      }
      if (sub === 'barber-hours' && req.method === 'PUT') {
        if (ownerOnly) return send(res, 403, ownerOnly);
        const b = await readBody(req);
        db.prepare('INSERT INTO barber_hours(barber_id,weekday,open_min,close_min,off) VALUES (?,?,?,?,?) ON CONFLICT(barber_id,weekday) DO UPDATE SET open_min=excluded.open_min, close_min=excluded.close_min, off=excluded.off')
          .run(Number(b.barber_id), Number(b.weekday), b.off ? null : toMin(b.open), b.off ? null : toMin(b.close), b.off ? 1 : 0);
        return send(res, 200, { ok: true });
      }
      if (sub === 'breaks' && req.method === 'POST') {
        if (ownerOnly) return send(res, 403, ownerOnly);
        const b = await readBody(req);
        db.prepare('INSERT INTO breaks(barber_id,weekday,start_min,end_min) VALUES (?,?,?,?)')
          .run(Number(b.barber_id), Number(b.weekday), toMin(b.start), toMin(b.end));
        return send(res, 201, { ok: true });
      }
      const mBreak = sub.match(/^breaks\/(\d+)$/);
      if (mBreak && req.method === 'DELETE') {
        if (ownerOnly) return send(res, 403, ownerOnly);
        db.prepare('DELETE FROM breaks WHERE id=?').run(Number(mBreak[1]));
        return send(res, 200, { ok: true });
      }
      if (sub === 'breaks' && req.method === 'GET') {
        return send(res, 200, db.prepare('SELECT * FROM breaks ORDER BY barber_id,weekday').all());
      }
      if (sub === 'customers' && req.method === 'GET') {
        return send(res, 200, db.prepare(`SELECT c.phone,c.name,c.notes,
          COUNT(b.id) visits, COALESCE(SUM(CASE WHEN b.status!='canceled' THEN COALESCE(b.price_final,(SELECT price FROM services WHERE id=b.service_id)) END),0) spent,
          MAX(b.date) last_visit
          FROM customers c LEFT JOIN bookings b ON b.phone=c.phone GROUP BY c.phone ORDER BY last_visit DESC LIMIT 200`).all());
      }
      const mCust = sub.match(/^customers\/((?:\+|%2B)?\d+)$/i);
      if (mCust && req.method === 'PUT') {
        if (ownerOnly) return send(res, 403, ownerOnly);
        const b = await readBody(req);
        db.prepare('UPDATE customers SET notes=? WHERE phone=?').run(String(b.notes||'').slice(0,500), decodeURIComponent(mCust[1]));
        return send(res, 200, { ok: true });
      }
      if (mCust && req.method === 'GET') {
        const c = db.prepare('SELECT * FROM customers WHERE phone=?').get(decodeURIComponent(mCust[1]));
        if (!c) return send(res, 404, { error: 'غير موجود' });
        const hist = db.prepare(`SELECT b.ref,b.date,b.time,b.status,s.name service,COALESCE(b.price_final,s.price) price,br.name barber
          FROM bookings b JOIN services s ON s.id=b.service_id JOIN barbers br ON br.id=b.barber_id WHERE b.phone=? ORDER BY b.date DESC LIMIT 50`).all(decodeURIComponent(mCust[1]));
        return send(res, 200, { customer: c, history: hist, points: Math.floor(hist.filter(h=>h.status==='done').reduce((a,h)=>a+h.price,0)/10) });
      }
      if (sub === 'discounts' && req.method === 'GET') {
        if (ownerOnly) return send(res, 403, ownerOnly);
        return send(res, 200, db.prepare('SELECT * FROM discounts ORDER BY code').all());
      }
      if (sub === 'discounts' && req.method === 'POST') {
        if (ownerOnly) return send(res, 403, ownerOnly);
        const b = await readBody(req);
        const code = String(b.code||'').trim().toUpperCase();
        if (!/^[A-Z0-9_-]{2,20}$/.test(code) || !(b.percent > 0 && b.percent <= 100)) return send(res, 400, { error: 'بيانات غير صالحة' });
        db.prepare('INSERT INTO discounts(code,percent,active) VALUES (?,?,1) ON CONFLICT(code) DO UPDATE SET percent=excluded.percent, active=1').run(code, Number(b.percent));
        return send(res, 201, { ok: true });
      }
      const mDisc2 = sub.match(/^discounts\/([A-Z0-9_-]+)$/);
      if (mDisc2 && req.method === 'DELETE') {
        if (ownerOnly) return send(res, 403, ownerOnly);
        db.prepare('UPDATE discounts SET active=0 WHERE code=?').run(mDisc2[1]);
        return send(res, 200, { ok: true });
      }
      if (sub === 'reports' && req.method === 'GET') {
        if (ownerOnly) return send(res, 403, ownerOnly);
        const perBarber = db.prepare(`SELECT br.name, COUNT(*) n, COALESCE(SUM(COALESCE(b.price_final,s.price)),0) revenue FROM bookings b JOIN services s ON s.id=b.service_id JOIN barbers br ON br.id=b.barber_id WHERE b.status!='canceled' GROUP BY br.id ORDER BY revenue DESC`).all();
        const perService = db.prepare(`SELECT s.name, COUNT(*) n, COALESCE(SUM(COALESCE(b.price_final,s.price)),0) revenue FROM bookings b JOIN services s ON s.id=b.service_id WHERE b.status!='canceled' GROUP BY s.id ORDER BY n DESC`).all();
        const byHour = db.prepare(`SELECT substr(b.time,1,2) h, COUNT(*) n FROM bookings b WHERE b.status!='canceled' GROUP BY h ORDER BY h`).all();
        const past = db.prepare(`SELECT status, COUNT(*) n FROM bookings WHERE date < ? GROUP BY status`).all(todayLocal());
        const pn = Object.fromEntries(past.map(r => [r.status, r.n]));
        const pastTotal = (pn.done||0) + (pn.noshow||0);
        return send(res, 200, { perBarber, perService, byHour,
          noShowRate: pastTotal ? Math.round(100 * (pn.noshow||0) / pastTotal) : 0, pastDone: pn.done||0, pastNoShow: pn.noshow||0 });
      }
      return send(res, 404, { error: 'not found' });
    }
    // ---------- static ----------
    let p = u.pathname === '/' ? '/index.html' : u.pathname;
    const file = path.join(__dirname, 'public', path.normalize(p).replace(/^(\.\.[\/\\])+/, ''));
    if (!file.startsWith(path.join(__dirname,'public')) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      return send(res, 404, '<h1>404</h1>', { 'Content-Type': 'text/html; charset=utf-8' });
    }
    if (V && path.extname(file) === '.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', ...SEC_HEADERS });
      return res.end(brand(fs.readFileSync(file, 'utf8'), path.basename(file)));
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', ...SEC_HEADERS });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    send(res, 500, { error: 'خطأ داخلي' });
  }
});

server.listen(PORT, '0.0.0.0', () => console.log('listening on ' + PORT));
module.exports = server;
