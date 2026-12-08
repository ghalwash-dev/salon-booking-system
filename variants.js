'use strict';
// Salon variants. Selected with the VARIANT env var. Default is the original men's salon.
// Service names and prices (SAR, VAT included) come from public menus:
//  - women / nails: https://riyadhladies.com/ (price list page, "قائمة الأسعار")
//  - barber2: https://sharpandscissors.com/services.html
// Durations and opening hours are our own assumptions (not in the sources). Staff are generic labels.
const NOTE = ' (نموذج تجريبي)';
const FULL = (o, c) => Array.from({ length: 7 }, () => [o, c, 0]);
module.exports = {
  default: null,
  women: {
    id: 'women', en: {"صالون لمسة": "Lamsa Salon (demo)", "الرياض": "Riyadh", "الرياض · صالون نسائي · احجزي موعدك أونلاين في أقل من دقيقة": "Riyadh · Women's salon · Book online in under a minute", "قص ستايل": "Style cut", "قص أطراف": "Trim", "غسيل شعر": "Hair wash", "سشوار وسط": "Blow dry (medium)", "تسريحة شعر وسط": "Hair styling (medium)", "صبغة قصير": "Color (short hair)", "صبغة جذور قصير": "Root color (short hair)", "قص ستايل أطفال": "Kids style cut", "قص أطراف أطفال": "Kids trim", "فتلة حواجب": "Eyebrow threading", "فتلة وجه كامل": "Full face threading", "سجنتشر مانيكير": "Signature manicure", "سجنتشر باديكير": "Signature pedicure", "شعر": "Hair", "أطفال": "Kids", "حواجب": "Brows", "أظافر": "Nails"}, hero: '/img/7755155.jpg', catImg: {"شعر": ["/img/4783330.jpg", "/img/4974566.jpg", "/img/7750091.jpg", "/img/4783329.jpg"], "أطفال": ["/img/4783329.jpg", "/img/7750091.jpg"], "حواجب": ["/img/6135628.jpg", "/img/18809795.jpg"], "أظافر": ["/img/14267564.jpg", "/img/7446914.jpg", "/img/34930141.jpg"]}, name: 'صالون لمسة', city: 'الرياض', kind: 'نسائي',
    tagline: 'الرياض · صالون نسائي · احجزي موعدك أونلاين في أقل من دقيقة',
    title: 'صالون لمسة | حجز مواعيد صالون نسائي في الرياض',
    desc: 'احجزي موعدك في صالون لمسة بالرياض أونلاين: قص وسشوار وصبغة وأظافر وحواجب. اختاري الخدمة والأخصائية والموعد.',
    staffWord: 'الأخصائية', staffLabel: 'أخصائية', staffNames: ['أخصائية ١', 'أخصائية ٢', 'أخصائية ٣'],
    schema: 'BeautySalon', source: 'riyadhladies.com',
    theme: { bg: '#fbf6f3', card: '#ffffff', gold: '#a8425f', txt: '#2b2024', mut: '#7a6a70', on: '#ffffff', line: '#eadfe0', input: '#ffffff' },
    services: [
      ['قص ستايل', 'شعر', 230, 45], ['قص أطراف', 'شعر', 161, 30], ['غسيل شعر', 'شعر', 80.5, 20], ['سشوار وسط', 'شعر', 207, 45],
      ['تسريحة شعر وسط', 'شعر', 402.5, 60], ['صبغة قصير', 'شعر', 632.5, 120], ['صبغة جذور قصير', 'شعر', 402.5, 90],
      ['قص ستايل أطفال', 'أطفال', 115, 30], ['قص أطراف أطفال', 'أطفال', 80.5, 20],
      ['فتلة حواجب', 'حواجب', 80.5, 15], ['فتلة وجه كامل', 'حواجب', 172.5, 30],
      ['سجنتشر مانيكير', 'أظافر', 150, 45], ['سجنتشر باديكير', 'أظافر', 170, 45]],
    hours: FULL(10 * 60, 22 * 60),
    policy: 'عربون 20% عند الحجز (محاكاة). الإلغاء مجاني حتى 3 ساعات قبل الموعد، وبعدها لا يُرد العربون.'
  },
  nails: {
    id: 'nails', en: {"بريق": "Bareeq (demo)", "الرياض": "Riyadh", "الرياض · أظافر وحواجب · احجزي موعدك أونلاين في أقل من دقيقة": "Riyadh · Nails & brows · Book online in under a minute", "سجنتشر مانيكير": "Signature manicure", "سبا مانيكير": "Spa manicure", "شيلاك مانيكير": "Shellac manicure", "جل بوتل مانيكير": "Gel bottle manicure", "تنظيف روسي مانيكير": "Russian manicure", "سجنتشر باديكير": "Signature pedicure", "سبا باديكير": "Spa pedicure", "شيلاك باديكير": "Shellac pedicure", "تركيب أظافر": "Press-on nails", "إزالة تركيب أظافر": "Press-on removal", "رسم كامل الأصابع": "Nail art (full hand)", "فتلة حواجب": "Eyebrow threading", "فتلة وجه كامل": "Full face threading", "مانيكير": "Manicure", "باديكير": "Pedicure", "تركيب ورسم": "Extensions & art", "حواجب": "Brows"}, hero: '/img/14267564.jpg', catImg: {"مانيكير": ["/img/34930141.jpg", "/img/14267564.jpg", "/img/5871922.jpg"], "باديكير": ["/img/7446914.jpg", "/img/5871922.jpg"], "تركيب ورسم": ["/img/29877719.jpg", "/img/14267564.jpg"], "حواجب": ["/img/29588099.jpg", "/img/18809795.jpg"]}, name: 'بريق', city: 'الرياض', kind: 'أظافر وحواجب',
    tagline: 'الرياض · أظافر وحواجب · احجزي موعدك أونلاين في أقل من دقيقة',
    title: 'بريق | حجز مواعيد أظافر وحواجب في الرياض',
    desc: 'احجزي موعد مانيكير وباديكير وشيلاك وفتلة حواجب في بريق بالرياض أونلاين.',
    staffWord: 'الأخصائية', staffLabel: 'أخصائية', staffNames: ['أخصائية ١', 'أخصائية ٢'],
    schema: 'NailSalon', source: 'riyadhladies.com',
    theme: { bg: '#15111a', card: '#211a28', gold: '#e3a3c6', txt: '#f4ecf3', mut: '#a99bb0', on: '#1b1220', line: '#33283b', input: '#15111a' },
    services: [
      ['سجنتشر مانيكير', 'مانيكير', 150, 45], ['سبا مانيكير', 'مانيكير', 207, 60], ['شيلاك مانيكير', 'مانيكير', 220, 60], ['جل بوتل مانيكير', 'مانيكير', 260, 75], ['تنظيف روسي مانيكير', 'مانيكير', 310, 90],
      ['سجنتشر باديكير', 'باديكير', 170, 45], ['سبا باديكير', 'باديكير', 230, 60], ['شيلاك باديكير', 'باديكير', 251.05, 60],
      ['تركيب أظافر', 'تركيب ورسم', 310.5, 90], ['إزالة تركيب أظافر', 'تركيب ورسم', 60, 30], ['رسم كامل الأصابع', 'تركيب ورسم', 172.5, 45],
      ['فتلة حواجب', 'حواجب', 80.5, 15], ['فتلة وجه كامل', 'حواجب', 172.5, 30]],
    hours: FULL(12 * 60, 22 * 60),
    policy: 'عربون 20% عند الحجز (محاكاة). الإلغاء مجاني حتى 3 ساعات قبل الموعد، وبعدها لا يُرد العربون.'
  },
  barber2: {
    id: 'barber2', en: {"المقص الدقيق": "Al Miqass Al Daqeeq (demo)", "جدة": "Jeddah", "جدة · حلاقة رجالية · احجز موعدك أونلاين في أقل من دقيقة": "Jeddah · Men's barbershop · Book online in under a minute", "قص الشعر": "Haircut", "الدقن": "Beard", "شعر ودقن": "Hair and beard", "صبغة شعر": "Hair dye", "صبغة دقن": "Beard dye", "صبغة شعر + دقن": "Hair + beard dye", "حمام زيت": "Oil bath", "حمام زيت + بخار": "Oil bath + steam", "سنفرة": "Sanding", "بروتين أصلي": "Protein treatment", "كيراتين أصلي": "Keratin treatment", "فرد أصلي": "Straightening", "شعر": "Hair", "دقن": "Beard", "صبغة": "Dye", "عناية": "Care", "علاج الشعر": "Hair treatment"}, hero: '/img/7518727.jpg', catImg: {"شعر": ["/img/7447129.jpg", "/img/7518727.jpg", "/img/4625624.jpg"], "دقن": ["/img/5568412.jpg", "/img/7447145.jpg"], "صبغة": ["/img/4625624.jpg", "/img/7518727.jpg", "/img/7447129.jpg"], "عناية": ["/img/7447145.jpg", "/img/4974566.jpg"], "علاج الشعر": ["/img/4974566.jpg", "/img/7447129.jpg", "/img/4625624.jpg"]}, name: 'المقص الدقيق', city: 'جدة', kind: 'حلاقة رجالية',
    tagline: 'جدة · حلاقة رجالية · احجز موعدك أونلاين في أقل من دقيقة',
    title: 'المقص الدقيق | حجز مواعيد حلاقة رجالية في جدة',
    desc: 'احجز موعدك في المقص الدقيق بجدة أونلاين: قص شعر ودقن وصبغة وعناية. اختر الحلاق والموعد.',
    staffWord: 'الحلاق', staffLabel: 'حلاق', staffNames: ['حلاق ١', 'حلاق ٢', 'حلاق ٣'],
    schema: 'BarberShop', source: 'sharpandscissors.com',
    theme: { bg: '#f4f1ea', card: '#ffffff', gold: '#1f2f57', txt: '#171a22', mut: '#666b78', on: '#ffffff', line: '#e2ddd0', input: '#ffffff' },
    services: [
      ['قص الشعر', 'شعر', 40, 30], ['الدقن', 'دقن', 25, 30], ['شعر ودقن', 'شعر', 65, 60],
      ['صبغة شعر', 'صبغة', 50, 30], ['صبغة دقن', 'صبغة', 30, 30], ['صبغة شعر + دقن', 'صبغة', 70, 45],
      ['حمام زيت', 'عناية', 25, 20], ['حمام زيت + بخار', 'عناية', 100, 45], ['سنفرة', 'عناية', 25, 20],
      ['بروتين أصلي', 'علاج الشعر', 300, 120], ['كيراتين أصلي', 'علاج الشعر', 350, 120], ['فرد أصلي', 'علاج الشعر', 120, 60]],
    hours: FULL(13 * 60, 24 * 60),
    policy: 'عربون 20% عند الحجز (محاكاة). الإلغاء مجاني حتى 3 ساعات قبل الموعد، وبعدها لا يُرد العربون.'
  }
};
module.exports.NOTE = NOTE;
