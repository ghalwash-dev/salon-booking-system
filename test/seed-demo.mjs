// Seed a small realistic demo dataset (run against a fresh server).
export async function seedDemo(B) {
  const post = (u, body) => fetch(B + u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const days = await (await fetch(B + '/api/days')).json();
  const open = days.filter(d => !d.closed);
  const names = ['عبدالله المطيري','سعود العتيبي','فهد الشمري','تركي القحطاني','راكان الدوسري','ياسر الحربي','نايف الغامدي','خالد العنزي','سلطان الزهراني','ماجد السبيعي'];
  const picks = [
    { day: 0, barber: 1, svc: 1, slot: 2 }, { day: 0, barber: 2, svc: 2, slot: 4 }, { day: 0, barber: 3, svc: 4, slot: 6 },
    { day: 0, barber: 1, svc: 7, slot: 8 },
    { day: 1, barber: 2, svc: 1, slot: 3 }, { day: 1, barber: 3, svc: 5, slot: 5 }, { day: 1, barber: 1, svc: 2, slot: 9 },
    { day: 2, barber: 2, svc: 8, slot: 2 }, { day: 2, barber: 3, svc: 6, slot: 7 }, { day: 2, barber: 1, svc: 3, slot: 10 },
  ];
  const refs = [];
  for (let i = 0; i < picks.length; i++) {
    const p = picks[i];
    const d = open[p.day].date;
    const av = await (await fetch(`${B}/api/availability?barberId=${p.barber}&serviceId=${p.svc}&date=${d}`)).json();
    const slot = (av.slots[p.slot] || av.slots[0]).time;
    const r = await post('/api/bookings', { serviceId: p.svc, barberId: p.barber, date: d, time: slot, name: names[i], phone: '05' + String(50000000 + i * 137913 % 8999999) });
    const b = await r.json();
    if (r.status === 201) refs.push({ ref: b.ref, phone: '05' + String(50000000 + i * 137913 % 8999999), i });
  }
  // one cancellation for realism
  if (refs[3]) await post(`/api/booking/${refs[3].ref}/cancel`, { phone: refs[3].phone });
  // one waitlist entry
  await post('/api/waitlist', { date: open[1].date, name: 'سليم البقمي', phone: '0506655443' });
  return refs.length;
}
if (process.argv[1] && process.argv[1].endsWith('seed-demo.mjs')) {
  const B = process.argv[2] || 'http://127.0.0.1:3000';
  console.log('seeded bookings:', await seedDemo(B));
}
