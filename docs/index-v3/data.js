window.DATA = (() => {
  const SPECS = [
    { id: 's1', name: 'د. أحمد سامي', spec: 'طب نفسي', color: '#9A7208', active: true, phone: '0100 555 2201' },
    { id: 's2', name: 'أ. منى عادل', spec: 'تعديل سلوك', color: '#2563EB', active: true, phone: '0111 320 4488' },
    { id: 's3', name: 'أ. هبة الشريف', spec: 'دعم أسري وعلاج زواجي', color: '#B45309', active: true, phone: '0122 904 1176' },
    { id: 's4', name: 'د. كريم فؤاد', spec: 'اختبارات وتقييم نفسي', color: '#9F1239', active: true, phone: '0155 781 3302' },
    { id: 's5', name: 'أ. سارة نبيل', spec: 'تعديل سلوك', color: '#57534E', active: false, phone: '0109 662 7710' },
  ];

  const SERVICES = [
    { id: 'v1', name: 'جلسة طب نفسي', cat: 'طب نفسي', price: 450, dur: 45, assess: false, active: true },
    { id: 'v2', name: 'كشف أولي', cat: 'طب نفسي', price: 300, dur: 30, assess: false, active: true },
    { id: 'v3', name: 'جلسة تعديل سلوك', cat: 'تعديل سلوك', price: 220, dur: 60, assess: false, active: true },
    { id: 'v4', name: 'اختبار ذكاء', cat: 'اختبارات', price: 600, dur: 90, assess: true, active: true },
    { id: 'v5', name: 'مقياس تقييم التوحد CARS', cat: 'اختبارات', price: 750, dur: 90, assess: true, active: true },
    { id: 'v6', name: 'جلسة علاج زواجي', cat: 'علاج زواجي', price: 500, dur: 60, assess: false, active: true },
    { id: 'v7', name: 'جلسة دعم أسري', cat: 'دعم أسري', price: 350, dur: 60, assess: false, active: true },
    { id: 'v8', name: 'جلسة جماعية للمراهقين', cat: 'تعديل سلوك', price: 150, dur: 90, assess: false, active: false },
  ];

  const CLIENTS = [
    { id: 'c1', name: 'يوسف محمود عبد الرحمن', age: 9, child: true, phone: '0100 123 4567', specs: ['s1', 's3', 's4'], balance: 660, last: '14/12/2026', status: 'active' },
    { id: 'c2', name: 'مريم حسن علي', age: 27, phone: '0112 456 7890', specs: ['s1'], balance: -450, last: '19/12/2026', status: 'active' },
    { id: 'c3', name: 'عمر خالد إبراهيم', age: 7, child: true, phone: '0128 334 9012', specs: ['s2'], balance: 220, last: '16/12/2026', status: 'active' },
    { id: 'c4', name: 'نور الهدى مصطفى', age: 34, phone: '0155 210 6643', specs: ['s1'], balance: 0, last: '12/12/2026', status: 'active' },
    { id: 'c5', name: 'سلمى طارق الشافعي', age: 31, phone: '0109 877 1234', specs: ['s3'], balance: 1500, last: '19/12/2026', status: 'active' },
    { id: 'c6', name: 'فاطمة الزهراء عادل', age: 15, child: true, phone: '0114 090 5521', specs: ['s3', 's2'], balance: -700, last: '05/12/2026', status: 'active' },
    { id: 'c7', name: 'كريم ياسر منصور', age: 11, child: true, phone: '0127 665 3390', specs: ['s4'], balance: -600, last: '—', status: 'new' },
    { id: 'c8', name: 'هاجر إبراهيم سليمان', age: 42, phone: '0101 448 2097', specs: ['s1'], balance: 900, last: '17/12/2026', status: 'active' },
    { id: 'c9', name: 'زياد عمرو السيد', age: 6, child: true, phone: '0122 713 8854', specs: ['s2'], balance: -220, last: '19/12/2026', status: 'active' },
    { id: 'c10', name: 'ليلى منصور فهمي', age: 23, phone: '0150 302 7718', specs: ['s3'], balance: 350, last: '10/11/2026', status: 'paused' },
  ];

  const TODAY = [
    { id: 'a1', t: '10:00', c: 'يوسف محمود', cid: 'c1', s: 's3', svc: 'جلسة دعم أسري', st: 'attended' },
    { id: 'a2', t: '10:30', c: 'مريم حسن علي', cid: 'c2', s: 's1', svc: 'جلسة طب نفسي', st: 'attended' },
    { id: 'a3', t: '11:00', c: 'زياد عمرو السيد', cid: 'c9', s: 's2', svc: 'جلسة تعديل سلوك', st: 'noshow' },
    { id: 'a4', t: '12:00', c: 'سلمى ومحمد الشافعي', cid: 'c5', s: 's3', svc: 'جلسة علاج زواجي', st: 'attended' },
    { id: 'a5', t: '13:00', c: 'كريم ياسر منصور', cid: 'c7', s: 's4', svc: 'اختبار ذكاء', st: 'scheduled' },
    { id: 'a6', t: '14:00', c: 'عمر خالد إبراهيم', cid: 'c3', s: 's2', svc: 'جلسة تعديل سلوك', st: 'scheduled' },
    { id: 'a7', t: '15:00', c: 'نور الهدى مصطفى', cid: 'c4', s: 's1', svc: 'جلسة طب نفسي', st: 'scheduled' },
    { id: 'a8', t: '16:00', c: 'فاطمة الزهراء عادل', cid: 'c6', s: 's3', svc: 'جلسة دعم أسري', st: 'cancelled' },
    { id: 'a9', t: '17:00', c: 'هاجر إبراهيم سليمان', cid: 'c8', s: 's1', svc: 'جلسة طب نفسي', st: 'scheduled' },
    { id: 'a10', t: '18:00', c: 'ليلى منصور فهمي', cid: 'c10', s: 's3', svc: 'جلسة دعم أسري', st: 'scheduled' },
  ];

  const WEEK_DAYS = [
    { name: 'السبت', d: '19/12' }, { name: 'الأحد', d: '20/12' }, { name: 'الإثنين', d: '21/12' },
    { name: 'الثلاثاء', d: '22/12' }, { name: 'الأربعاء', d: '23/12' }, { name: 'الخميس', d: '24/12' },
  ];

  const WEEK_APPTS = [
    { id: 'w1', day: 0, start: 10, dur: 1, c: 'يوسف محمود', svc: 'دعم أسري', s: 's3', st: 'attended' },
    { id: 'w2', day: 0, start: 10.5, dur: 0.75, c: 'مريم حسن', svc: 'طب نفسي', s: 's1', st: 'attended' },
    { id: 'w3', day: 0, start: 13, dur: 1.5, c: 'كريم ياسر', svc: 'اختبار ذكاء', s: 's4', st: 'scheduled' },
    { id: 'w4', day: 0, start: 15, dur: 0.75, c: 'نور الهدى', svc: 'طب نفسي', s: 's1', st: 'scheduled' },
    { id: 'w5', day: 0, start: 16, dur: 1, c: 'فاطمة الزهراء', svc: 'دعم أسري', s: 's3', st: 'cancelled' },
    { id: 'w6', day: 1, start: 11, dur: 1, c: 'عمر خالد', svc: 'تعديل سلوك', s: 's2', st: 'scheduled' },
    { id: 'w7', day: 1, start: 14, dur: 1, c: 'زياد عمرو', svc: 'تعديل سلوك', s: 's2', st: 'scheduled', conflict: true },
    { id: 'w8', day: 1, start: 14.5, dur: 1, c: 'فاطمة الزهراء', svc: 'تعديل سلوك', s: 's2', st: 'scheduled', conflict: true },
    { id: 'w9', day: 1, start: 17, dur: 1, c: 'سلمى ومحمد', svc: 'علاج زواجي', s: 's3', st: 'scheduled' },
    { id: 'w10', day: 2, start: 10, dur: 0.75, c: 'هاجر إبراهيم', svc: 'طب نفسي', s: 's1', st: 'scheduled' },
    { id: 'w11', day: 2, start: 12, dur: 1, c: 'يوسف محمود', svc: 'دعم أسري', s: 's3', st: 'scheduled' },
    { id: 'w12', day: 2, start: 16, dur: 1.5, c: 'ملك محمود', svc: 'مقياس CARS', s: 's4', st: 'scheduled' },
    { id: 'w13', day: 3, start: 11, dur: 0.75, c: 'مريم حسن', svc: 'طب نفسي', s: 's1', st: 'scheduled' },
    { id: 'w14', day: 3, start: 13, dur: 1, c: 'زياد عمرو', svc: 'تعديل سلوك', s: 's2', st: 'scheduled' },
    { id: 'w15', day: 3, start: 18, dur: 1, c: 'ليلى منصور', svc: 'دعم أسري', s: 's3', st: 'scheduled' },
    { id: 'w16', day: 4, start: 10, dur: 1, c: 'عمر خالد', svc: 'تعديل سلوك', s: 's2', st: 'scheduled' },
    { id: 'w17', day: 4, start: 15, dur: 0.75, c: 'نور الهدى', svc: 'طب نفسي', s: 's1', st: 'scheduled' },
    { id: 'w18', day: 5, start: 12, dur: 1, c: 'سلمى ومحمد', svc: 'علاج زواجي', s: 's3', st: 'scheduled' },
    { id: 'w19', day: 5, start: 17, dur: 0.75, c: 'هاجر إبراهيم', svc: 'طب نفسي', s: 's1', st: 'scheduled' },
  ];

  const FOLLOWUPS = [
    { id: 'f1', cid: 'c3', c: 'عمر خالد إبراهيم', phone: '0128 334 9012', last: '16/12', s: 's2', sum: 'نوبات غضب في المدرسة، تحسن ملحوظ بعد خطة المكافآت.', st: 'pending' },
    { id: 'f2', cid: 'c4', c: 'نور الهدى مصطفى', phone: '0155 210 6643', last: '12/12', s: 's1', sum: 'قلق عام، بدأت دواء جديد منذ أسبوعين — متابعة الأعراض الجانبية.', st: 'pending' },
    { id: 'f3', cid: 'c6', c: 'فاطمة الزهراء عادل', phone: '0114 090 5521', last: '05/12', s: 's3', sum: 'صعوبات في التواصل مع الأسرة، ألغت آخر موعد.', st: 'noanswer' },
    { id: 'f4', cid: 'c10', c: 'ليلى منصور فهمي', phone: '0150 302 7718', last: '10/11', s: 's3', sum: 'توقفت عن الحضور منذ شهر، تحتاج تواصل لطيف.', st: 'postponed' },
    { id: 'f5', cid: 'c9', c: 'زياد عمرو السيد', phone: '0122 713 8854', last: '19/12', s: 's2', sum: 'لم يحضر اليوم، تأكيد موعد الثلاثاء مع ولي الأمر.', st: 'pending' },
    { id: 'f6', cid: 'c1', c: 'يوسف محمود عبد الرحمن', phone: '0100 123 4567', last: '14/12', s: 's3', sum: 'تحول من تعديل السلوك للدعم الأسري، الأم متعاونة.', st: 'done' },
    { id: 'f7', cid: 'c8', c: 'هاجر إبراهيم سليمان', phone: '0101 448 2097', last: '17/12', s: 's1', sum: 'اضطراب نوم، تحسن بعد تعديل الجرعة.', st: 'done' },
    { id: 'f8', cid: 'c2', c: 'مريم حسن علي', phone: '0112 456 7890', last: '19/12', s: 's1', sum: 'اكتئاب متوسط، ملتزمة بالجلسات.', st: 'done' },
    { id: 'f9', cid: 'c5', c: 'سلمى طارق الشافعي', phone: '0109 877 1234', last: '19/12', s: 's3', sum: 'علاج زواجي — الجلسة الخامسة، تقدم في مهارات الحوار.', st: 'done' },
  ];

  const LEDGER = [
    ['01/11/2026', 'دفعة مقدمة', 1100, 'فودافون كاش', 'أي أخصائي'],
    ['08/11/2026', 'خصم جلسة', -198, '—', 'أ. منى عادل'],
    ['15/11/2026', 'خصم جلسة', -198, '—', 'أ. منى عادل'],
    ['22/11/2026', 'دفع جلسة', 350, 'كاش', 'أ. هبة الشريف'],
    ['22/11/2026', 'خصم جلسة', -350, '—', 'أ. هبة الشريف'],
    ['29/11/2026', 'خصم جلسة', -198, '—', 'أ. منى عادل'],
    ['01/12/2026', 'دفعة مقدمة', 1100, 'إنستاباي', 'أي أخصائي'],
    ['06/12/2026', 'خصم جلسة', -198, '—', 'أ. منى عادل'],
    ['08/12/2026', 'استرداد', -200, 'كاش', '—'],
    ['13/12/2026', 'خصم جلسة', -198, '—', 'د. أحمد سامي'],
    ['14/12/2026', 'خصم جلسة', -350, '—', 'أ. هبة الشريف'],
  ];

  // Timeline events for client c1
  const ev = (d, t, label) => ({ d, t, label });
  const BRANCHES = [
    {
      s: 's1', status: 'ongoing', events: [
        ev('2026-03-03', 'attended', 'كشف أولي'), ev('2026-04-02', 'attended', 'جلسة طب نفسي'), ev('2026-05-05', 'noshow', 'لم يحضر'),
        ev('2026-05-12', 'attended', 'جلسة طب نفسي'), ev('2026-06-09', 'attended', 'جلسة طب نفسي'), ev('2026-07-07', 'attended', 'جلسة طب نفسي'),
        ev('2026-08-11', 'attended', 'جلسة طب نفسي'), ev('2026-09-08', 'follow', 'مكالمة متابعة'), ev('2026-10-13', 'attended', 'جلسة طب نفسي'),
        ev('2026-11-10', 'attended', 'جلسة طب نفسي'), ev('2026-12-13', 'attended', 'جلسة طب نفسي'),
      ]
    },
    {
      s: 's4', status: 'ended', events: [
        ev('2026-03-10', 'assess', 'اختبار ذكاء — التقرير مرفق'), ev('2026-03-10', 'pay', 'دفع اختبار 600 ج.م'), ev('2026-09-15', 'assess', 'مقياس CARS — التقرير مرفق'),
      ]
    },
    {
      s: 's2', status: 'ended', events: [
        ev('2026-03-07', 'pay', 'دفعة مقدمة 2,200 ج.م'), ev('2026-03-14', 'attended', 'جلسة تعديل سلوك'), ev('2026-03-28', 'attended', 'جلسة تعديل سلوك'),
        ev('2026-04-11', 'noshow', 'لم يحضر'), ev('2026-04-25', 'attended', 'جلسة تعديل سلوك'), ev('2026-05-09', 'attended', 'جلسة تعديل سلوك'),
        ev('2026-05-23', 'follow', 'مكالمة متابعة'), ev('2026-06-06', 'attended', 'جلسة تعديل سلوك'), ev('2026-06-20', 'attended', 'جلسة تعديل سلوك'),
        ev('2026-07-04', 'attended', 'جلسة تعديل سلوك — آخر جلسة'),
      ]
    },
    {
      s: 's3', status: 'ongoing', transferFrom: 's2', events: [
        ev('2026-07-18', 'attended', 'جلسة دعم أسري'), ev('2026-08-01', 'attended', 'جلسة دعم أسري'), ev('2026-08-29', 'noshow', 'لم يحضر'),
        ev('2026-09-12', 'attended', 'جلسة دعم أسري'), ev('2026-10-03', 'follow', 'مكالمة متابعة'), ev('2026-10-17', 'attended', 'جلسة دعم أسري'),
        ev('2026-11-01', 'pay', 'دفعة مقدمة 1,100 ج.م'), ev('2026-11-22', 'attended', 'جلسة دعم أسري'), ev('2026-12-01', 'pay', 'دفعة مقدمة 1,100 ج.م'),
        ev('2026-12-14', 'attended', 'جلسة دعم أسري'),
      ]
    },
  ];

  return { SPECS, SERVICES, CLIENTS, TODAY, WEEK_DAYS, WEEK_APPTS, FOLLOWUPS, LEDGER, BRANCHES };
})();
