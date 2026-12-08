// Arabic/English switch. Arabic is the source text; English is applied by dictionary substitution.
(function () {
  var BASE = {
    'نسخة تجريبية للعرض فقط - الحجوزات والبيانات تجريبية ولا يتم التواصل مع الصالون': 'Demo only. Bookings and data are test data and the salon is not contacted.',
    'اختر خدمتك': 'Choose a service', 'خدماتنا': 'Our services', 'ابحث عن خدمة...': 'Search services...', 'بحث عن خدمة': 'Search services',
    'الكل': 'All', 'احجز موعدك الآن': 'Book now', 'احجز موعدك': 'Book your appointment', 'متابعة': 'Continue', 'تغيير': 'Change',
    'الخدمة': 'Service', 'خدمات': 'services', 'دقيقة': 'min', 'ريال': 'SAR', 'اليوم': 'Today',  'الساعة': 'at',
    'اختر الأخصائية': 'Choose a specialist', 'اختر الحلاق': 'Choose a barber', 'أخصائية': 'Specialist', 'حلاق': 'Barber',
    'أقرب موعد متاح': 'Earliest available', 'احجز بضغطة': 'book in one tap',
    'اختر اليوم والوقت': 'Choose day and time', 'رجوع لتغيير الأخصائية': 'Back to change specialist', 'رجوع لتغيير الحلاق': 'Back to change barber', 'رجوع لتغيير الموعد': 'Back to change time',
    'بياناتك': 'Your details', 'الاسم الكريم': 'Your name', 'الاسم': 'Name', 'كود خصم (اختياري)': 'Discount code (optional)', 'تطبيق': 'Apply',
    'رقم الجوال السعودي (05xxxxxxxx)': 'Saudi mobile number (05xxxxxxxx)', 'رقم الجوال (05xxxxxxxx)': 'Mobile number (05xxxxxxxx)', 'رقم الجوال': 'Mobile number', 'رقم الحجز': 'Booking number',
    'تأكيد الحجز': 'Confirm booking', 'تم تأكيد حجزك': 'Your booking is confirmed', 'حجز موعد جديد': 'Book another appointment', 'أضف الموعد إلى التقويم': 'Add to calendar',
    'رسالة تأكيد محاكاة (لا يوجد إرسال حقيقي في النسخة التجريبية)': 'Simulated confirmation (nothing is really sent in the demo)',
    'للإلغاء استخدم': 'To cancel use', 'صفحة الإلغاء': 'the cancellation page', 'برقم الحجز.': 'with your booking number.',
    'مغلق في هذا اليوم': 'Closed on this day', 'مغلق': 'closed', 'لا توجد مواعيد متبقية في هذا اليوم.': 'No slots left on this day.',
    'انضم لقائمة الانتظار': 'Join the waitlist', 'انضم': 'Join', 'لو اتاح معاد هنوصلك برسالة محاكاة': 'we will send a simulated message if a slot opens',
    'تم تسجيلك في قائمة الانتظار. هنوصلك لو اتاح معاد (محاكاة).': 'You are on the waitlist. We will message you if a slot opens (simulated).',
    'كود فعّال: خصم': 'Code applied: discount', 'الكود غير صالح': 'Invalid code', 'حصل خطأ': 'Something went wrong',
    'أسئلة شائعة': 'FAQ', 'هل الحجز مجاني؟': 'Is booking free?', 'نعم، الحجز أونلاين مجاني والدفع في الصالون.': 'Yes. Booking online is free and you pay at the salon.',
    'كيف ألغي موعدي؟': 'How do I cancel?', 'من صفحة': 'From the', 'إلغاء الحجز': 'Cancel booking', 'إلغاء حجز': 'Cancel booking', 'برقم الحجز ورقم جوالك.': 'page with your booking number and mobile number.',
    'ما هي مواعيد العمل؟': 'What are the opening hours?', 'هل يوجد انتظار بدون حجز؟': 'Can I walk in without booking?', 'نعم، لكن أصحاب الحجوزات أولوية.': 'Yes, but booked clients go first.',
    'سياسة الخصوصية': 'Privacy policy', 'حقوق الصور': 'Photo credits',
    'كل الأيام': 'Every day', 'الموقع': 'Location', ' إلى ': ' to ', 'الدفع في الصالون': 'Pay at the salon', 'بدون دفع مسبق': 'No prepayment', 'إلغاء مجاني': 'Free cancellation', 'قبل الموعد بـ3 ساعات': 'up to 3 hours before',
    'عربون 20% عند الحجز (محاكاة). الإلغاء مجاني حتى 3 ساعات قبل الموعد، وبعدها لا يُرد العربون.': '20% deposit at booking (simulated). Free cancellation up to 3 hours before; after that the deposit is not refunded.',
    'العودة للرئيسية': 'Back to home', 'عرض الحجز': 'View booking', 'تأكيد الإلغاء': 'Confirm cancellation', 'الحجز غير موجود': 'Booking not found',
    'هذا الحجز ملغي بالفعل.': 'This booking is already canceled.', 'تم إلغاء الحجز بنجاح. (رسالة إلغاء محاكاة)': 'Booking canceled. (simulated cancellation message)',
    'ورقم الجوال المستخدم في الحجز.': 'and the mobile number used for the booking.',
    'المعاد غير متاح': 'This slot is not available', 'المعاد اتحجز للتو، اختر معاد تاني': 'That slot was just taken, pick another',
    'الحجز متاح خلال 7 أيام فقط': 'Booking is open for the next 7 days only', 'الاسم غير صالح': 'Invalid name',
    'رقم الجوال لازم يكون سعودي صحيح (05xxxxxxxx)': 'Enter a valid Saudi mobile number (05xxxxxxxx)',
    'رقم الجوال غير مطابق للحجز': 'Mobile number does not match the booking', 'كثرة محاولات، جرب بعد ساعة': 'Too many attempts, try in an hour',
    'الأحد': 'Sunday', 'الاثنين': 'Monday', 'الثلاثاء': 'Tuesday', 'الأربعاء': 'Wednesday', 'الخميس': 'Thursday', 'الجمعة': 'Friday', 'السبت': 'Saturday',
    ' م': ' PM', ' ص': ' AM', 'ريال)': 'SAR)', 'نموذج تجريبي': 'demo', 'أخصائية ١': 'Specialist 1', 'أخصائية ٢': 'Specialist 2', 'أخصائية ٣': 'Specialist 3',
    'حلاق ١': 'Barber 1', 'حلاق ٢': 'Barber 2', 'حلاق ٣': 'Barber 3', 'حلاق': 'Barber', 'الأخصائية': 'specialist', 'الحلاق': 'barber',
    'شارك الموعد على واتساب': 'Share this appointment on WhatsApp', 'الأسعار بالريال شاملة الضريبة، مأخوذة من قائمة الأسعار المنشورة لدى': 'Prices in SAR incl. VAT, taken from the published price list of', 'المدد وأوقات العمل تقديرية.': 'Durations and opening hours are estimates.', 'واتساب': 'WhatsApp', 'إنستغرام': 'Instagram', 'موقعنا على الخريطة': 'Our location', 'أرسل الحجز واتساب للصالون': 'Send booking on WhatsApp'
  };
  var X = window.I18N_EXTRA || {};
  var D = Object.assign({}, BASE, X);
  var keys = Object.keys(D).sort(function (a, b) { return b.length - a.length; });
  var AR = /[\u0600-\u06FF]/;
  var lang = localStorage.getItem('lang') || 'ar';
  var orig = new WeakMap(), busy = false;
  function tr(s) {
    if (!AR.test(s)) return s;
    var t = s.trim(); if (D[t]) return s.replace(t, D[t]);
    for (var i = 0; i < keys.length; i++) { if (s.indexOf(keys[i]) > -1) s = s.split(keys[i]).join(D[keys[i]]); }
    s = s.replace(/(\d+) س( |$)/g, '$1 h$2').replace(/(\d+) د( |$)/g, '$1 m$2');
    return s;
  }
  function walk(n) {
    if (n.nodeType === 3) {
      var p = n.parentNode; if (p && /^(SCRIPT|STYLE)$/.test(p.nodeName)) return;
      if (!orig.has(n)) { if (!AR.test(n.nodeValue)) return; orig.set(n, n.nodeValue); }
      var o = orig.get(n); var v = lang === 'en' ? tr(o) : o; if (n.nodeValue !== v) n.nodeValue = v; return;
    }
    if (n.nodeType !== 1 || /^(SCRIPT|STYLE)$/.test(n.nodeName)) return;
    ['placeholder', 'aria-label', 'title', 'content'].forEach(function (a) {
      if (!n.hasAttribute || !n.hasAttribute(a)) return; var k = '_o_' + a;
      if (n[k] === undefined) { var cur = n.getAttribute(a); if (!AR.test(cur)) return; n[k] = cur; }
      n.setAttribute(a, lang === 'en' ? tr(n[k]) : n[k]);
    });
    for (var c = n.firstChild; c; c = c.nextSibling) walk(c);
  }
  function apply() {
    busy = true; document.documentElement.lang = lang; document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
    document.title = lang === 'en' ? tr(window.__t0) : window.__t0;
    walk(document.body); busy = false;
    var b = document.getElementById('langsw'); if (b) b.textContent = lang === 'en' ? 'العربية' : 'English';
  }
  window.__t0 = document.title;
  document.addEventListener('DOMContentLoaded', function () {
    var b = document.createElement('button'); b.id = 'langsw'; b.type = 'button'; b.setAttribute('aria-label', 'Language');
    b.onclick = function () { lang = lang === 'en' ? 'ar' : 'en'; localStorage.setItem('lang', lang); apply(); };
    document.body.appendChild(b);
    new MutationObserver(function (m) { if (busy) return; busy = true; m.forEach(function (r) { r.addedNodes.forEach(walk); if (r.type === 'characterData') walk(r.target); }); busy = false; }).observe(document.body, { childList: true, subtree: true, characterData: true });
    apply();
  });
})();
