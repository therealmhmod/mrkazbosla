const NAV = [
  ['dashboard', 'الرئيسية', 'house', '#/dashboard'],
  ['calendar', 'التقويم (المواعيد)', 'calendar-days', '#/calendar/week'],
  ['clients', 'العملاء', 'users', '#/clients'],
  ['followup', 'المتابعة الأسبوعية', 'phone-call', '#/followup', 8],
  ['specialists', 'الأخصائيون', 'stethoscope', '#/specialists'],
  ['services', 'الخدمات', 'list-checks', '#/services'],
  ['finance', 'المالية', 'wallet', '#/finance/today'],
  ['settings', 'الإعدادات', 'settings', '#/settings'],
];

function sidebar(active) {
  return `<aside class="no-print hidden md:flex w-64 shrink-0 flex-col border-l border-line bg-card sticky top-0 h-screen">
    <div class="flex items-center gap-3 px-5 h-16 border-b border-line">${compass()}<div><p class="text-lg font-bold text-ink leading-tight">بوصلة</p><p class="text-xs text-muted">مركز الصحة النفسية والأسرية</p></div></div>
    <nav class="flex-1 flex flex-col gap-1 p-3" aria-label="القائمة الرئيسية">
      ${NAV.map(([k, l, i, h, b]) => `<a href="${h}" ${active === k ? 'aria-current="page"' : ''} class="flex items-center gap-3 h-11 px-3 rounded-lg text-sm font-medium ${active === k ? 'bg-primary-50 text-primary-700' : 'text-ink/80 hover:bg-subtle hover:text-ink'}">${ic(i, 'w-5 h-5')}<span class="flex-1">${l}</span>${b ? `<span class="inline-flex min-w-6 h-6 items-center justify-center rounded-full bg-accent-100 px-1.5 text-xs font-semibold text-accent-700">${num(b)}</span>` : ''}</a>`).join('')}
    </nav>
    <div class="m-3 rounded-xl bg-subtle border border-line p-3 flex items-center gap-3">${avatar('سلمى رضا', '#B45309')}<div class="flex-1 min-w-0"><p class="text-sm font-medium text-ink">سلمى رضا</p><p class="text-xs text-muted">الاستقبال</p></div>${iconBtn('log-out', 'تسجيل الخروج', go('#/login'), 'w-8 h-8')}</div>
  </aside>`;
}

function topbar() {
  return `<header class="no-print sticky top-0 z-30 flex items-center gap-3 h-16 px-4 lg:px-8 border-b border-line bg-card/95 backdrop-blur">
    ${iconBtn('menu', 'القائمة', '', 'md:hidden')}
    <div class="relative flex-1 max-w-xl group">
      <span class="absolute right-3 top-1/2 -translate-y-1/2 text-muted">${ic('search')}</span>
      <input type="search" aria-label="بحث عام" placeholder="ابحث باسم العميل أو رقم الهاتف…" class="${inputCls} pr-10 bg-subtle">
      <kbd class="hidden lg:inline-flex absolute left-3 top-1/2 -translate-y-1/2 h-6 items-center rounded border border-line bg-card px-1.5 text-xs text-muted" dir="ltr">Ctrl K</kbd>
      <div class="hidden group-focus-within:block absolute top-12 inset-x-0 rounded-xl border border-line bg-card shadow-lg p-2 z-40">
        <p class="px-2 py-1.5 text-xs text-muted">عملاء</p>
        ${CLIENTS.slice(0, 3).map((c) => `<a href="#/profile/overview" class="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-subtle">${avatar(c.name)}<span class="flex-1 text-sm text-ink">${c.name}</span><span class="text-xs text-muted">${phone(c.phone)}</span></a>`).join('')}
      </div>
    </div>
    <div class="flex-1"></div>
    <details class="relative" data-menu>
      <summary class="list-none cursor-pointer inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-primary text-primary-fg text-sm font-medium hover:bg-primary-700">${ic('plus')}جديد${ic('chevron-down', 'w-3.5 h-3.5')}</summary>
      <div class="absolute left-0 top-12 w-52 rounded-xl border border-line bg-card shadow-lg p-1.5 z-40">
        <a href="#/client-new" class="flex items-center gap-3 rounded-lg px-3 h-10 text-sm hover:bg-subtle">${ic('user-plus', 'w-4 h-4 text-primary')}عميل جديد</a>
        <a href="#/new-appointment" class="flex items-center gap-3 rounded-lg px-3 h-10 text-sm hover:bg-subtle">${ic('calendar-plus', 'w-4 h-4 text-primary')}موعد جديد</a>
        <a href="#/add-payment" class="flex items-center gap-3 rounded-lg px-3 h-10 text-sm hover:bg-subtle">${ic('banknote', 'w-4 h-4 text-primary')}تسجيل دفعة</a>
      </div>
    </details>
    <span class="relative">${iconBtn('bell', 'الإشعارات')}<span class="absolute top-2 left-2 w-2 h-2 rounded-full bg-accent"></span></span>
    <button class="inline-flex items-center gap-2 rounded-lg px-2 h-10 hover:bg-subtle" aria-label="قائمة المستخدم">${avatar('سلمى رضا', '#B45309', 'w-8 h-8 text-xs')}${ic('chevron-down', 'w-3.5 h-3.5 text-muted')}</button>
  </header>`;
}

const shell = (active, body) =>
  `<div class="flex min-h-screen bg-canvas">${sidebar(active)}<div class="flex-1 min-w-0 flex flex-col">${topbar()}<main class="flex-1 p-4 sm:p-6 lg:p-8">${body}</main></div></div>`;

/* ---------- Login ---------- */
function scrLogin() {
  return `<div class="min-h-screen bg-canvas flex items-center justify-center p-4">
    <div class="w-full max-w-md">
      <div class="flex flex-col items-center gap-3 mb-8">${compass('w-14 h-14')}<div class="text-center"><h1 class="text-2xl font-bold text-ink">مركز بوصلة</h1><p class="text-sm text-muted mt-1">للطب النفسي وتعديل السلوك والدعم الأسري</p></div></div>
      ${card(`<form class="flex flex-col gap-5 p-6 sm:p-8" onsubmit="event.preventDefault();location.hash='#/dashboard'">
        <div><h2 class="text-lg font-semibold text-ink">تسجيل الدخول</h2><p class="text-sm text-muted mt-1">أدخل بيانات حسابك للمتابعة</p></div>
        ${field('البريد الإلكتروني', input('id="em" type="email" dir="ltr" value="reception@bousla.eg" class="text-left"'), { id: 'em' })}
        ${field('كلمة المرور', `<div class="relative">${input('id="pw" type="password" value="password123"', 'pl-11')}<button type="button" aria-label="إظهار كلمة المرور" class="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 text-muted">${ic('eye')}</button></div>`, { id: 'pw' })}
        <div class="flex items-center justify-between text-sm"><label class="inline-flex items-center gap-2 text-ink"><input type="checkbox" checked class="w-4 h-4 accent-[#9A7208]">تذكرني</label><a href="#" class="text-primary-700 hover:underline">نسيت كلمة المرور؟</a></div>
        <button type="submit" class="h-12 rounded-lg bg-primary text-primary-fg font-semibold hover:bg-primary-700">دخول</button>
      </form>`, 'shadow-sm')}
      <p class="text-center text-xs text-muted mt-6">نظام داخلي — للعاملين بالمركز فقط</p>
    </div></div>`;
}

/* ---------- Dashboard ---------- */
function apptActions(a) {
  if (a.st === 'scheduled')
    return `<div class="flex items-center gap-1.5 justify-end">${btn('حضر', { icon: 'check', v: 'success', size: 'sm', attrs: go('#/attendance') })}${btn('لم يحضر', { icon: 'user-x', v: 'dangerSoft', size: 'sm', attrs: act('toast', '', 'تم تسجيل عدم الحضور — ' + a.c) })}${btn('إلغاء', { v: 'ghost', size: 'sm', attrs: go('#/states') })}</div>`;
  return `<div class="flex justify-end">${btn('تراجع', { icon: 'undo-2', v: 'ghost', size: 'sm', attrs: act('toast', '', 'تم التراجع عن الحالة') })}</div>`;
}

function statCard(title, icon, value, foot, tone = 'primary') {
  return card(`<div class="p-5 flex flex-col gap-3 h-full"><div class="flex items-center justify-between"><p class="text-sm font-medium text-muted">${title}</p><span class="inline-flex w-9 h-9 items-center justify-center rounded-lg ${tone === 'accent' ? 'bg-accent-50 text-accent-700' : tone === 'red' ? 'bg-red-50 text-red-700' : 'bg-primary-50 text-primary-700'}">${ic(icon, 'w-5 h-5')}</span></div>${value}<div class="text-xs text-muted">${foot}</div></div>`);
}

function scrDashboard() {
  const cash = [['كاش', 1540, 'banknote'], ['فودافون كاش', 660, 'smartphone'], ['إنستاباي', 440, 'landmark']];
  const body = `${pageHead('صباح الخير، سلمى', 'السبت 19 ديسمبر 2026', `${btn('عميل جديد', { icon: 'user-plus', attrs: go('#/client-new') })}${btn('موعد جديد', { icon: 'calendar-plus', attrs: go('#/new-appointment') })}${btn('تسجيل دفعة', { icon: 'banknote', v: 'primary', attrs: go('#/add-payment') })}`)}
  <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-6">
    ${statCard('مواعيد اليوم', 'calendar-check', `<p class="text-3xl font-bold text-ink">${num(10)}</p>`, `<div class="flex flex-wrap gap-x-3 gap-y-1"><span class="text-green-700">${num(3)} حضر</span><span class="text-blue-700">${num(5)} متبقي</span><span class="text-red-700">${num(1)} لم يحضر</span><span>${num(1)} ملغي</span></div>`)}
    ${statCard('متابعات معلقة هذا الأسبوع', 'phone-call', `<p class="text-3xl font-bold text-ink">${num(8)}</p>`, `<a href="#/followup" class="text-primary-700 font-medium hover:underline">فتح قائمة المتابعة</a>`, 'accent')}
    ${statCard('نقدية اليوم', 'wallet', `<p class="text-3xl font-bold text-ink">${money(2640)}</p>`, `<ul class="flex flex-col gap-1">${cash.map(([l, v]) => `<li class="flex justify-between"><span>${l}</span>${money(v, 'text-ink')}</li>`).join('')}</ul>`)}
    ${statCard('عملاء عليهم مديونية', 'circle-alert', `<p class="text-3xl font-bold text-ink">${num(5)}</p>`, `إجمالي المديونيات <span class="text-red-700 font-semibold">${money(2370)}</span>`, 'red')}
  </div>
  <div class="grid gap-6 xl:grid-cols-3">
    ${card(`${cardHead('مواعيد اليوم', `<a href="#/calendar/day" class="inline-flex items-center gap-1 text-sm text-primary-700 font-medium hover:underline">عرض اليوم في التقويم${ic('chevron-left')}</a>`)}
      <div class="overflow-x-auto"><table class="w-full text-sm">${th(['الوقت', 'العميل', 'الأخصائي', 'الخدمة', 'الحالة', '<span class="sr-only">إجراءات</span>'])}<tbody>
      ${TODAY.map((a) => `<tr class="border-b border-line last:border-0 hover:bg-subtle/60 ${a.st === 'cancelled' ? 'text-muted' : ''}"><td class="${tdc} font-semibold">${num(a.t)}</td><td class="${tdc}"><a href="#/profile/overview" class="font-medium text-ink hover:text-primary-700">${a.c}</a></td><td class="${tdc}">${specTag(a.s)}</td><td class="${tdc} text-muted whitespace-nowrap">${a.svc}</td><td class="${tdc}">${chip(a.st)}</td><td class="${tdc}">${apptActions(a)}</td></tr>`).join('')}
      </tbody></table></div>`, 'xl:col-span-2 overflow-hidden')}
    <div class="flex flex-col gap-6">
      ${card(`${cardHead('متابعات معلقة', `<a href="#/followup" class="text-sm text-primary-700 font-medium hover:underline">الكل</a>`)}
        <ul class="px-2 pb-3">${FOLLOWUPS.filter((f) => f.st !== 'done').map((f) => `<li class="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-subtle"><div class="flex-1 min-w-0"><p class="text-sm font-medium text-ink truncate">${f.c}</p><p class="text-xs text-muted">آخر جلسة ${num(f.last)} · ${spec(f.s).name}</p></div>${chip(f.st)}<a href="tel:${f.phone.replace(/ /g, '')}" aria-label="اتصال" class="inline-flex w-9 h-9 items-center justify-center rounded-lg text-primary-700 hover:bg-primary-50">${ic('phone')}</a></li>`).join('')}</ul>`)}
      ${card(`${cardHead('رصيد منخفض أو مديونية', '', 'عملاء يحتاجون تذكير بالدفع')}
        <ul class="px-2 pb-3">${CLIENTS.filter((c) => c.balance <= 220).slice(0, 5).map((c) => `<li><a href="#/profile/payments" class="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-subtle">${avatar(c.name)}<span class="flex-1 text-sm font-medium text-ink truncate">${c.name}</span>${money(c.balance, `text-sm font-semibold ${c.balance < 0 ? 'text-red-700' : c.balance > 0 ? 'text-green-700' : 'text-muted'}`)}</a></li>`).join('')}</ul>`)}
    </div>
  </div>`;
  return shell('dashboard', body);
}

/* ---------- Clients ---------- */
function scrClients() {
  const body = `${pageHead('العملاء', `${num(148)} عميل مسجل · ${num(112)} نشط`, btn('عميل جديد', { icon: 'user-plus', v: 'primary', attrs: go('#/client-new') }))}
  ${card(`<div class="flex flex-wrap items-center gap-3 p-4 border-b border-line">
      <div class="relative flex-1 min-w-60"><span class="absolute right-3 top-1/2 -translate-y-1/2 text-muted">${ic('search')}</span>${input('type="search" aria-label="بحث في العملاء" placeholder="بحث بالاسم أو الهاتف"', 'pr-10')}</div>
      <div class="w-40">${select(['كل الحالات', 'نشط', 'جديد', 'متوقف'], '', 'aria-label="الحالة"')}</div>
      <div class="w-48">${select(['كل الأخصائيين', ...SPECS.filter((s) => s.active).map((s) => s.name)], '', 'aria-label="الأخصائي"')}</div>
      <button type="button" class="inline-flex items-center gap-2 h-11 px-4 rounded-lg border border-red-200 bg-red-50 text-sm font-medium text-red-700">${ic('circle-alert')}عليهم مديونية</button>
    </div>
    <div class="overflow-x-auto"><table class="w-full text-sm">${th(['الاسم', 'السن', 'الهاتف', 'الأخصائيون الحاليون', 'الرصيد', 'آخر زيارة', 'الحالة', ''])}<tbody>
    ${CLIENTS.map((c) => `<tr class="border-b border-line last:border-0 hover:bg-subtle/60 cursor-pointer" ${go('#/profile/overview')}>
      <td class="${tdc}"><div class="flex items-center gap-3">${avatar(c.name)}<span class="font-medium text-ink whitespace-nowrap">${c.name}</span>${c.child ? '<span class="rounded-md bg-accent-50 px-1.5 py-0.5 text-xs text-accent-700">طفل</span>' : ''}</div></td>
      <td class="${tdc}">${num(c.age)}</td><td class="${tdc} text-muted">${phone(c.phone)}</td>
      <td class="${tdc}"><div class="flex flex-col gap-1">${c.specs.map(specTag).join('')}</div></td>
      <td class="${tdc} font-semibold">${money(c.balance, c.balance < 0 ? 'text-red-700' : c.balance > 0 ? 'text-green-700' : 'text-muted')}</td>
      <td class="${tdc} text-muted">${num(c.last)}</td><td class="${tdc}">${chip(c.status)}</td><td class="${tdc} text-muted">${ic('chevron-left')}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="flex items-center justify-between gap-4 px-4 py-3 border-t border-line text-sm text-muted"><span>عرض ${num('1–10')} من ${num(148)}</span><div class="flex gap-1">${iconBtn('chevron-right', 'السابق')}${[1, 2, 3].map((n) => `<button class="w-10 h-10 rounded-lg ${n === 1 ? 'bg-primary text-primary-fg' : 'hover:bg-subtle text-ink'}">${n}</button>`).join('')}${iconBtn('chevron-left', 'التالي')}</div></div>`, 'overflow-hidden')}`;
  return shell('clients', body);
}

/* ---------- Client profile ---------- */
function profileHeader() {
  const c = CLIENTS[0];
  return `<div class="grid gap-4 lg:grid-cols-[1fr_320px] mb-6">
    ${card(`<div class="flex flex-col sm:flex-row sm:items-center gap-5 p-5 h-full">
      ${avatar(c.name, '#9A7208', 'w-16 h-16 text-lg')}
      <div class="flex-1 min-w-0"><div class="flex flex-wrap items-center gap-2"><h1 class="text-2xl font-bold text-ink">${c.name}</h1>${chip('active')}<span class="rounded-md bg-accent-50 px-2 py-0.5 text-xs font-medium text-accent-700">طفل</span></div>
        <p class="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-sm text-muted"><span>${num(9)} سنوات</span><span class="inline-flex items-center gap-1">${ic('phone', 'w-3.5 h-3.5')}${phone(c.phone)}</span><span>ولي الأمر: ريهام سعيد (الأم)</span><span>مسجل منذ ${num('24/02/2026')}</span></p>
        <div class="flex flex-wrap gap-2 mt-4">
          <a href="tel:01001234567" class="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-line text-sm font-medium hover:bg-subtle">${ic('phone')}اتصال</a>
          <a href="#" class="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-line text-sm font-medium hover:bg-subtle"><span class="text-green-700">${ic('message-circle')}</span>واتساب</a>
          ${btn('موعد جديد', { icon: 'calendar-plus', attrs: go('#/new-appointment') })}${btn('دفعة جديدة', { icon: 'banknote', v: 'primary', attrs: go('#/add-payment') })}
          ${iconBtn('pencil', 'تعديل البيانات', go('#/client-new'))}
        </div></div></div>`)}
    ${card(`<div class="p-5 flex flex-col gap-2 h-full justify-between bg-primary-50/50 rounded-xl"><div class="flex items-center justify-between"><p class="text-sm font-medium text-muted">الرصيد الحالي</p><span class="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">رصيد دائن</span></div>
      <p class="text-4xl font-bold text-green-700">${money(660)}</p>
      <p class="text-sm text-ink">تقريباً <strong>${num(3)} جلسات</strong> متبقية <span class="text-muted">(على أساس ${money(220)})</span></p>
      <p class="text-xs text-muted border-t border-line pt-2 mt-1">آخر دفعة ${money(1100)} بتاريخ ${num('01/12/2026')} — إنستاباي</p></div>`)}
  </div>`;
}

const PROFILE_TABS = [['overview', 'نظرة عامة', 'layout-grid'], ['timeline', 'المسار', 'git-fork'], ['appointments', 'المواعيد', 'calendar'], ['payments', 'المدفوعات', 'receipt'], ['tests', 'الاختبارات', 'file-text'], ['followups', 'المتابعات', 'phone-call']];

function scrProfile(tab = 'overview') {
  const content = {
    overview: profileOverview, timeline: profileTimeline, appointments: profileAppts,
    payments: profilePayments, tests: profileTests, followups: profileFollowups,
  }[tab]();
  return shell('clients', `<a href="#/clients" class="inline-flex items-center gap-1 text-sm text-muted hover:text-ink mb-4">${ic('chevron-right')}العملاء</a>${profileHeader()}${tabs(PROFILE_TABS, tab, '#/profile/')}<div class="pt-6">${content}</div>`);
}

function profileOverview() {
  const kv = (k, v) => `<div class="flex justify-between gap-4 py-2.5 border-b border-line last:border-0 text-sm"><dt class="text-muted">${k}</dt><dd class="font-medium text-ink text-left">${v}</dd></div>`;
  return `<div class="grid gap-6 lg:grid-cols-3">
    <div class="lg:col-span-2 flex flex-col gap-6">
      ${card(`${cardHead('نبذة عن الحالة', btn('تعديل', { icon: 'pencil', v: 'ghost', size: 'sm' }), 'آخر تحديث 14/12/2026 بواسطة أ. هبة الشريف')}
        <div class="px-5 pb-5 text-sm leading-loose text-ink/90 flex flex-col gap-3"><p>طفل في الصف الرابع الابتدائي، حضر مع والدته بسبب نوبات غضب متكررة وصعوبة في الالتزام بالتعليمات داخل الفصل. أظهر اختبار الذكاء نسبة ذكاء ضمن المتوسط مع ضعف في الانتباه المستمر.</p><p>تم البدء بخطة تعديل سلوك قائمة على التعزيز الإيجابي مع أ. منى عادل لمدة أربعة أشهر، ثم حُوِّل إلى الدعم الأسري لتدريب الأسرة على إدارة السلوك في المنزل. يتابع بالتوازي مع د. أحمد سامي شهرياً.</p></div>`)}
      ${card(`${cardHead('الأخصائيون الحاليون')}
        <div class="grid sm:grid-cols-2 gap-3 px-5 pb-5">${[['s1', 'منذ 03/03/2026', 10, 'ongoing'], ['s3', 'منذ 18/07/2026', 7, 'ongoing'], ['s2', '14/03 – 04/07/2026', 8, 'ended'], ['s4', '10/03 – 15/09/2026', 2, 'ended']].map(([id, d, n, st]) => { const s = spec(id); return `<div class="flex items-center gap-3 rounded-xl border border-line p-3">${avatar(s.name, s.color, 'w-10 h-10 text-xs')}<div class="flex-1 min-w-0"><p class="text-sm font-semibold text-ink">${s.name}</p><p class="text-xs text-muted">${s.spec} · ${num(d)} · ${num(n)} جلسات</p></div>${chip(st)}</div>`; }).join('')}</div>`)}
    </div>
    <div class="flex flex-col gap-6">
      ${card(`${cardHead('ولي الأمر')}<dl class="px-5 pb-4">${kv('الاسم', 'ريهام سعيد')}${kv('صلة القرابة', 'الأم')}${kv('الهاتف', phone('0100 987 6543'))}${kv('هاتف بديل', phone('0122 448 1190') + ' (الأب)')}</dl>`)}
      ${card(`${cardHead('الخصم الافتراضي')}<div class="px-5 pb-5 flex items-center justify-between"><p class="text-3xl font-bold text-ink">${num('10%')}</p><p class="text-xs text-muted max-w-40 leading-relaxed">يطبق تلقائياً عند تسجيل الحضور، ويمكن تعديله لكل جلسة.</p></div>`)}
      ${card(`${cardHead('عملاء مرتبطون')}<ul class="px-2 pb-3">${[['ملك محمود عبد الرحمن', 'أخت · 13 سنة'], ['ريهام سعيد', 'الأم · عميلة دعم أسري']].map(([n, r]) => `<li><a href="#/profile/overview" class="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-subtle">${avatar(n, '#B45309')}<div class="flex-1"><p class="text-sm font-medium text-ink">${n}</p><p class="text-xs text-muted">${r}</p></div>${ic('chevron-left', 'w-4 h-4 text-muted')}</a></li>`).join('')}</ul>`)}
    </div></div>`;
}

function profileAppts() {
  const rows = [['22/12/2026', '13:00', 's3', 'جلسة دعم أسري', 'scheduled'], ['14/12/2026', '10:00', 's3', 'جلسة دعم أسري', 'attended'], ['13/12/2026', '17:00', 's1', 'جلسة طب نفسي', 'attended'], ['01/12/2026', '12:00', 's3', 'جلسة دعم أسري', 'cancelled'], ['22/11/2026', '10:00', 's3', 'جلسة دعم أسري', 'attended'], ['10/11/2026', '17:00', 's1', 'جلسة طب نفسي', 'attended']];
  return card(`${cardHead('المواعيد', btn('موعد جديد', { icon: 'calendar-plus', v: 'primary', size: 'sm', attrs: go('#/new-appointment') }))}<div class="overflow-x-auto"><table class="w-full text-sm">${th(['التاريخ', 'الوقت', 'الأخصائي', 'الخدمة', 'الحالة'])}<tbody>${rows.map(([d, t, s, v, st]) => `<tr class="border-b border-line last:border-0"><td class="${tdc}">${num(d)}</td><td class="${tdc}">${num(t)}</td><td class="${tdc}">${specTag(s)}</td><td class="${tdc} text-muted">${v}</td><td class="${tdc}">${chip(st)}</td></tr>`).join('')}</tbody></table></div>`, 'overflow-hidden');
}

function ledgerRows() {
  let bal = 0;
  return LEDGER.map((r) => { bal += r[2]; return [...r, bal]; }).reverse();
}

function profilePayments() {
  const typeCls = { 'دفعة مقدمة': 'bg-primary-50 text-primary-700', 'دفع جلسة': 'bg-blue-50 text-blue-700', 'خصم جلسة': 'bg-stone-100 text-stone-700', 'استرداد': 'bg-red-50 text-red-700' };
  return `<div class="grid gap-4 sm:grid-cols-3 mb-6">${[['إجمالي المدفوع', money(3650)], ['إجمالي الجلسات المخصومة', money(2790)], ['المسترد', money(200)]].map(([l, v]) => card(`<div class="p-4"><p class="text-sm text-muted">${l}</p><p class="text-xl font-bold text-ink mt-1">${v}</p></div>`)).join('')}</div>
  ${card(`${cardHead('كشف حساب العميل', `<div class="flex gap-2">${btn('طباعة', { icon: 'printer', size: 'sm', attrs: act('print') })}${btn('دفعة جديدة', { icon: 'plus', v: 'primary', size: 'sm', attrs: go('#/add-payment') })}</div>`)}
  <div class="overflow-x-auto"><table class="w-full text-sm">${th(['التاريخ', 'النوع', 'المبلغ', 'الطريقة', 'يخص', 'الرصيد بعد العملية'])}<tbody>
  ${ledgerRows().map(([d, t, a, m, sp, b]) => `<tr class="border-b border-line last:border-0 hover:bg-subtle/60"><td class="${tdc}">${num(d)}</td><td class="${tdc}"><span class="rounded-md px-2 py-1 text-xs font-medium ${typeCls[t]}">${t}</span></td><td class="${tdc} font-semibold">${money(a, a < 0 ? 'text-red-700' : 'text-green-700')}</td><td class="${tdc} text-muted">${m}</td><td class="${tdc} text-muted whitespace-nowrap">${sp}</td><td class="${tdc} font-semibold">${money(b)}</td></tr>`).join('')}
  </tbody></table></div>`, 'overflow-hidden')}`;
}

function profileTests() {
  return `<div class="grid gap-4 md:grid-cols-2">${[['اختبار ذكاء (وكسلر للأطفال)', '10/03/2026', 'نسبة الذكاء الكلية 98 — ضمن المتوسط. ضعف نسبي في الذاكرة العاملة وسرعة المعالجة.', 'تقرير-اختبار-ذكاء-يوسف.pdf'], ['مقياس تقييم التوحد CARS', '15/09/2026', 'الدرجة 22 — لا توجد مؤشرات على طيف التوحد. يوصى باستمرار برنامج الانتباه.', 'تقرير-CARS-يوسف.pdf']].map(([t, d, s, f]) => card(`<div class="p-5 flex flex-col gap-3"><div class="flex items-start justify-between gap-3"><div><h3 class="font-semibold text-ink">${t}</h3><p class="text-xs text-muted mt-1">${num(d)} · ${spec('s4').name}</p></div><span class="inline-flex w-10 h-10 items-center justify-center rounded-lg bg-accent-50 text-accent-700">${ic('file-text', 'w-5 h-5')}</span></div><p class="text-sm leading-relaxed text-ink/90">${s}</p><a href="#" class="inline-flex items-center gap-2 rounded-lg border border-line px-3 h-10 text-sm hover:bg-subtle w-fit">${ic('paperclip')}<span dir="ltr">${f}</span></a></div>`)).join('')}</div>`;
}

function profileFollowups() {
  const rows = [['14/12/2026', 'done', 'أ. هبة الشريف', 'الأم أفادت بتحسن في الالتزام بالواجبات المنزلية.'], ['07/12/2026', 'noanswer', '—', 'لم يتم الرد، أعيدت المحاولة في اليوم التالي.'], ['08/12/2026', 'done', 'أ. هبة الشريف', 'تم تأكيد موعد الأسبوع القادم.'], ['03/10/2026', 'done', 'أ. هبة الشريف', 'متابعة بعد غياب 29/08 — ظروف سفر.']];
  return card(`${cardHead('سجل المتابعات')}<ol class="px-5 pb-5 flex flex-col gap-4">${rows.map(([d, st, s, n]) => `<li class="flex gap-4"><span class="mt-1 w-2.5 h-2.5 rounded-full bg-primary shrink-0"></span><div class="flex-1"><div class="flex flex-wrap items-center gap-2"><span class="text-sm font-semibold text-ink">${num(d)}</span>${chip(st)}<span class="text-xs text-muted">${s}</span></div><p class="text-sm text-ink/90 mt-1 leading-relaxed">${n}</p></div></li>`).join('')}</ol>`);
}

/* ---------- Timeline / mind map ---------- */
const EV = {
  attended: { l: 'حضور', c: '#15803D', i: 'check' },
  noshow: { l: 'غياب', c: '#B91C1C', i: 'x' },
  assess: { l: 'اختبار وتقرير', c: '#B45309', i: 'file-text' },
  pay: { l: 'دفعة', c: '#9A7208', i: 'banknote' },
  follow: { l: 'متابعة', c: '#1D4ED8', i: 'phone' },
};
const dd = (iso) => { const [y, m, d] = iso.split('-'); return `${d}/${m}`; };

function mindMap() {
  const W = 1280, H = 640, rootX = 1100, rootW = 160, cardX = 850, cardW = 200, axR = 800, axL = 60;
  const t0 = new Date('2026-03-01').getTime(), t1 = new Date('2026-12-31').getTime();
  const x = (iso) => axR - ((new Date(iso).getTime() - t0) / (t1 - t0)) * (axR - axL);
  const ys = [100, 250, 400, 550], rootY = 325;
  const months = ['مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  let svg = `<svg viewBox="0 0 ${W} ${H}" width="${W * S.zoom}" height="${H * S.zoom}" role="img" aria-label="خريطة مسار العميل يوسف محمود مع الأخصائيين" font-family="IBM Plex Sans Arabic" direction="rtl">
  <defs><linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#A67C0A"/><stop offset="1" stop-color="#B45309"/></linearGradient><marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#D97706"/></marker></defs>`;
  months.forEach((m, i) => {
    const xm = x(`2026-${String(i + 3).padStart(2, '0')}-01`);
    svg += `<line x1="${xm}" y1="40" x2="${xm}" y2="${H - 20}" stroke="#E7E5E4" stroke-dasharray="3 5"/><text x="${xm - 4}" y="28" font-size="12" fill="#78716C" text-anchor="start">${m}</text>`;
  });
  BRANCHES.forEach((b, i) => {
    const s = spec(b.s), y = ys[i];
    const evs = b.events.filter((e) => S.tf[e.t]);
    const first = b.events[0].d, last = b.events[b.events.length - 1].d;
    svg += `<path d="M${rootX} ${rootY} C ${rootX - 50} ${rootY}, ${cardX + cardW + 50} ${y}, ${cardX + cardW} ${y}" fill="none" stroke="${s.color}" stroke-width="2.5" opacity=".55"/>`;
    svg += `<line x1="${cardX}" y1="${y}" x2="${x(first)}" y2="${y}" stroke="${s.color}" stroke-width="2" stroke-dasharray="2 6" opacity=".45"/>`;
    svg += `<line x1="${x(first)}" y1="${y}" x2="${x(last)}" y2="${y}" stroke="${s.color}" stroke-width="3" stroke-linecap="round" opacity="${b.status === 'ended' ? '.4' : '.8'}"/>`;
    if (b.status === 'ongoing') svg += `<line x1="${x(last)}" y1="${y}" x2="${x('2026-12-19')}" y2="${y}" stroke="${s.color}" stroke-width="3" stroke-dasharray="1 6" stroke-linecap="round" opacity=".8"/>`;
    const count = b.events.filter((e) => e.t === 'attended' || e.t === 'assess').length;
    svg += `<g><rect x="${cardX}" y="${y - 38}" width="${cardW}" height="76" rx="12" fill="#FFFFFF" stroke="${s.color}" stroke-opacity=".5"/><circle cx="${cardX + cardW - 18}" cy="${y - 18}" r="5" fill="${s.color}"/>
      <text x="${cardX + cardW - 30}" y="${y - 13}" font-size="14" font-weight="700" fill="#1C1917">${s.name}</text>
      <text x="${cardX + cardW - 14}" y="${y + 7}" font-size="11.5" fill="#78716C">${s.spec}</text>
      <text x="${cardX + cardW - 14}" y="${y + 26}" font-size="11.5" fill="#57534E">${dd(first)} إلى ${dd(last)} · ${count} جلسات</text>
      <rect x="${cardX + 10}" y="${y - 28}" width="44" height="20" rx="10" fill="${b.status === 'ongoing' ? '#F0FDF4' : '#F5F5F4'}"/><text x="${cardX + 32}" y="${y - 14}" font-size="11" text-anchor="middle" fill="${b.status === 'ongoing' ? '#15803D' : '#57534E'}">${b.status === 'ongoing' ? 'مستمر' : 'انتهى'}</text></g>`;
    const seen = {};
    evs.forEach((e) => {
      const k = e.d; seen[k] = (seen[k] || 0) + 1;
      const ex = x(e.d), ey = y + (seen[k] > 1 ? -22 : 0), c = EV[e.t].c;
      svg += `<g class="ev"><title>${dd(e.d)} — ${e.label}</title>`;
      if (e.t === 'assess') svg += `<rect x="${ex - 9}" y="${ey - 11}" width="18" height="22" rx="3" fill="${c}" stroke="#fff" stroke-width="2"/><line x1="${ex - 4}" y1="${ey - 3}" x2="${ex + 4}" y2="${ey - 3}" stroke="#fff" stroke-width="1.6"/><line x1="${ex - 4}" y1="${ey + 2}" x2="${ex + 4}" y2="${ey + 2}" stroke="#fff" stroke-width="1.6"/><line x1="${ex - 4}" y1="${ey + 7}" x2="${ex + 1}" y2="${ey + 7}" stroke="#fff" stroke-width="1.6"/>`;
      else if (e.t === 'pay') svg += `<rect x="${ex - 8}" y="${ey - 8}" width="16" height="16" rx="4" transform="rotate(45 ${ex} ${ey})" fill="${c}" stroke="#fff" stroke-width="2"/>`;
      else if (e.t === 'follow') svg += `<circle cx="${ex}" cy="${ey}" r="8" fill="#fff" stroke="${c}" stroke-width="3"/>`;
      else svg += `<circle cx="${ex}" cy="${ey}" r="8.5" fill="${c}" stroke="#fff" stroke-width="2"/>${e.t === 'noshow' ? `<path d="M${ex - 3} ${ey - 3} L${ex + 3} ${ey + 3} M${ex + 3} ${ey - 3} L${ex - 3} ${ey + 3}" stroke="#fff" stroke-width="1.8"/>` : `<path d="M${ex - 3.5} ${ey} L${ex - 1} ${ey + 3} L${ex + 4} ${ey - 3}" stroke="#fff" stroke-width="1.8" fill="none"/>`}`;
      svg += `</g>`;
    });
  });
  // transfer arrow s2 -> s3
  const fx = x('2026-07-04'), tx = x('2026-07-18');
  svg += `<path d="M${fx} ${ys[2] + 12} C ${fx} ${ys[2] + 80}, ${tx} ${ys[3] - 80}, ${tx} ${ys[3] - 14}" fill="none" stroke="#D97706" stroke-width="2.5" marker-end="url(#arr)"/>
    <rect x="${(fx + tx) / 2 - 34}" y="${(ys[2] + ys[3]) / 2 - 13}" width="68" height="26" rx="13" fill="#FFFBEB" stroke="#D97706"/><text x="${(fx + tx) / 2}" y="${(ys[2] + ys[3]) / 2 + 5}" font-size="12.5" font-weight="700" text-anchor="middle" fill="#92400E">تحويل</text>`;
  // root
  svg += `<g><rect x="${rootX}" y="${rootY - 52}" width="${rootW}" height="104" rx="16" fill="url(#gold)"/><circle cx="${rootX + rootW / 2}" cy="${rootY - 22}" r="15" fill="#FFFFFF" fill-opacity=".15"/><text x="${rootX + rootW / 2}" y="${rootY - 17}" font-size="13" font-weight="700" text-anchor="middle" fill="#fff">ي م</text>
    <text x="${rootX + rootW / 2}" y="${rootY + 12}" font-size="15" font-weight="700" text-anchor="middle" fill="#fff">يوسف محمود</text>
    <text x="${rootX + rootW / 2}" y="${rootY + 34}" font-size="11.5" text-anchor="middle" fill="#FBEFC4">تسجيل 24/02/2026</text></g>`;
  // today marker
  const tdx = x('2026-12-19');
  svg += `<line x1="${tdx}" y1="40" x2="${tdx}" y2="${H - 20}" stroke="#9A7208" stroke-width="1.5"/><rect x="${tdx - 22}" y="${H - 26}" width="44" height="20" rx="10" fill="#9A7208"/><text x="${tdx}" y="${H - 12}" font-size="11" text-anchor="middle" fill="#fff">اليوم</text>`;
  return svg + '</svg>';
}

function timelineList() {
  const all = BRANCHES.flatMap((b) => b.events.map((e) => ({ ...e, s: b.s }))).filter((e) => S.tf[e.t]).sort((a, b) => b.d.localeCompare(a.d));
  all.push({ d: '2026-07-18', t: 'transfer' });
  all.sort((a, b) => b.d.localeCompare(a.d));
  return `<ol class="relative flex flex-col gap-1 pr-6 border-r-2 border-line mr-3">${all.map((e) => {
    if (e.t === 'transfer') return `<li class="relative py-3"><span class="absolute -right-[33px] top-3 inline-flex w-8 h-8 items-center justify-center rounded-full bg-accent-100 text-accent-700 ring-4 ring-card">${ic('arrow-left-right')}</span><div class="rounded-xl border border-accent/40 bg-accent-50 px-4 py-3"><p class="text-sm font-semibold text-accent-700">تحويل — من أ. منى عادل (تعديل سلوك) إلى أ. هبة الشريف (دعم أسري)</p><p class="text-xs text-muted mt-1">${num('18/07/2026')}</p></div></li>`;
    const m = EV[e.t], s = spec(e.s);
    return `<li class="relative flex items-center gap-4 py-2.5"><span class="absolute -right-[33px] inline-flex w-8 h-8 items-center justify-center rounded-full ring-4 ring-card" style="background:${m.c}1A;color:${m.c}">${ic(m.i)}</span><span class="w-20 text-sm font-semibold text-ink">${num(e.d.split('-').reverse().join('/'))}</span><span class="flex-1 text-sm text-ink">${e.label}</span>${specTag(e.s)}</li>`;
  }).join('')}</ol>`;
}

function profileTimeline() {
  const legend = Object.entries(EV).map(([k, m]) => `<button type="button" ${act('tf', k)} aria-pressed="${S.tf[k]}" class="inline-flex items-center gap-2 h-9 px-3 rounded-full border text-sm ${S.tf[k] ? 'border-line bg-card text-ink' : 'border-dashed border-line bg-transparent text-muted line-through'}"><span class="w-2.5 h-2.5 rounded-full" style="background:${m.c}"></span>${m.l}</button>`).join('');
  return card(`<div class="flex flex-wrap items-center gap-3 p-4 border-b border-line">
      ${seg([['map', 'خريطة', 'git-fork'], ['list', 'قائمة زمنية', 'list']], S.tlView, 'tlView')}
      <div class="flex flex-wrap items-center gap-2">${legend}</div>
      <div class="flex-1"></div>
      <div class="flex items-center gap-2 rounded-lg border border-line h-10 px-3 text-sm text-ink">${ic('calendar-range', 'w-4 h-4 text-muted')}${num('01/03/2026')} — ${num('19/12/2026')}</div>
      ${S.tlView === 'map' ? `<div class="flex items-center rounded-lg border border-line">${iconBtn('zoom-out', 'تصغير', act('zoom', '', '-1'))}<span class="w-12 text-center text-sm text-muted">${num(Math.round(S.zoom * 100) + '%')}</span>${iconBtn('zoom-in', 'تكبير', act('zoom', '', '1'))}</div>` : ''}
    </div>
    ${S.tlView === 'map'
      ? `<div class="overflow-auto bg-subtle/50 rounded-b-xl" style="max-height:700px"><div class="p-4 w-max">${mindMap()}</div></div>
         <div class="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 border-t border-line text-xs text-muted"><span>الفروع المتوازية = أخصائيون في نفس الفترة</span><span>الخط المنقط = لم تبدأ الجلسات بعد / مستمر حتى اليوم</span><span>مرّر المؤشر على أي نقطة لعرض التفاصيل</span></div>`
      : `<div class="p-6">${timelineList()}</div>`}`, 'overflow-hidden');
}

/* ---------- Client form ---------- */
function scrClientForm() {
  const sec = (t, d, body, icon) => card(`<div class="grid gap-6 p-6 lg:grid-cols-[240px_1fr]"><div><div class="flex items-center gap-2 text-ink">${ic(icon, 'w-5 h-5 text-primary')}<h2 class="font-semibold">${t}</h2></div><p class="text-sm text-muted mt-1 leading-relaxed">${d}</p></div><div class="grid gap-4 sm:grid-cols-2">${body}</div></div>`);
  const body = `${pageHead('عميل جديد', 'الحقول المميزة بـ * مطلوبة')}
  <form class="flex flex-col gap-6 pb-28" onsubmit="event.preventDefault()">
    ${sec('البيانات الأساسية', 'الاسم كما يظهر في الملفات والفواتير.', `
      <div class="sm:col-span-2">${field('الاسم الكامل', input('value="يوسف محمود عبد الرحمن"'), { req: true })}</div>
      ${field('تاريخ الميلاد', input('type="date" value="2017-05-14" dir="ltr"'), { req: true, hint: 'السن: 9 سنوات' })}
      ${field('النوع', select(['ذكر', 'أنثى'], 'ذكر'))}
      <div class="sm:col-span-2 flex items-center justify-between rounded-xl border border-line bg-subtle p-4"><div><p class="text-sm font-medium text-ink">العميل طفل (أقل من 18 سنة)</p><p class="text-xs text-muted mt-0.5">يظهر قسم بيانات ولي الأمر</p></div>${toggle(S.isChild, act('tog', 'isChild'), 'العميل طفل')}</div>`, 'user')}
    ${sec('بيانات التواصل', 'يستخدم الهاتف للاتصال ورسائل واتساب.', `
      ${field('رقم الهاتف', input('value="0100 123 456" dir="ltr" aria-invalid="true"', 'border-red-500 focus:ring-red-500/20 focus:border-red-500 text-right'), { req: true, error: 'رقم الهاتف يجب أن يتكون من 11 رقماً ويبدأ بـ 01' })}
      ${field('رقم واتساب', input('placeholder="نفس رقم الهاتف" dir="ltr"', 'text-right'))}
      <div class="sm:col-span-2">${field('العنوان', input('value="مدينة نصر، القاهرة"'))}</div>`, 'phone')}
    ${S.isChild ? sec('ولي الأمر', 'الشخص المسؤول عن الحضور والدفع.', `
      ${field('اسم ولي الأمر', input('value="ريهام سعيد"'), { req: true })}
      ${field('صلة القرابة', select(['الأم', 'الأب', 'أخرى'], 'الأم'))}
      ${field('هاتف ولي الأمر', input('value="0100 987 6543" dir="ltr"', 'text-right'), { req: true })}
      ${field('هاتف بديل', input('value="0122 448 1190" dir="ltr"', 'text-right'))}`, 'shield') : ''}
    ${sec('نبذة عن الحالة', 'ملخص قصير يظهر في الملف وقائمة المتابعة.', `<div class="sm:col-span-2">${field('النبذة', textarea('طفل في الصف الرابع الابتدائي، حضر مع والدته بسبب نوبات غضب متكررة وصعوبة في الالتزام بالتعليمات داخل الفصل.', 6), { hint: `${num(98)} / ${num(1000)} حرف` })}</div>
      ${field('مصدر الإحالة', select(['ترشيح من عميل', 'طبيب', 'المدرسة', 'فيسبوك', 'أخرى'], 'المدرسة'))}`, 'notebook-pen')}
    ${sec('الخصم والعملاء المرتبطون', 'الخصم يطبق تلقائياً عند تسجيل الحضور.', `
      ${field('الخصم الافتراضي', `<div class="relative">${input('value="10" dir="ltr" type="number"', 'pl-10 text-right')}<span class="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">%</span></div>`)}
      ${field('سبب الخصم', input('value="أخوة مسجلين بالمركز"'))}
      <div class="sm:col-span-2">${field('عملاء مرتبطون', `<div class="flex flex-wrap items-center gap-2 rounded-lg border border-line p-2 min-h-11">${['ملك محمود — أخت', 'ريهام سعيد — الأم'].map((t) => `<span class="inline-flex items-center gap-1.5 rounded-md bg-primary-50 px-2 py-1 text-sm text-primary-700">${t}<button type="button" aria-label="إزالة">${ic('x', 'w-3.5 h-3.5')}</button></span>`).join('')}<input class="flex-1 min-w-32 h-8 text-sm focus:outline-none bg-transparent" placeholder="ابحث لإضافة عميل…" aria-label="إضافة عميل مرتبط"></div>`)}</div>`, 'link')}
  </form>
  <div class="no-print fixed bottom-0 left-0 right-0 md:right-64 z-30 border-t border-line bg-card/95 backdrop-blur px-4 lg:px-8 py-3 flex items-center gap-3">
    ${btn('حفظ العميل', { icon: 'check', v: 'primary', attrs: act('toast', '', 'تم حفظ بيانات العميل بنجاح') })}${btn('حفظ وإضافة موعد', { icon: 'calendar-plus', attrs: go('#/new-appointment') })}${btn('إلغاء', { v: 'ghost', attrs: go('#/clients') })}
    <span class="mr-auto text-sm text-red-600 flex items-center gap-1">${ic('circle-alert')}يوجد خطأ واحد يجب تصحيحه</span>
  </div>`;
  return shell('clients', body);
}
