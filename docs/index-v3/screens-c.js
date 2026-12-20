/* ---------- Specialists ---------- */
function scrSpecialists() {
  const body = `${pageHead('الأخصائيون', `${num(4)} نشط · ${num(1)} غير نشط`, btn('أخصائي جديد', { icon: 'user-plus', v: 'primary' }))}
  ${card(`<div class="overflow-x-auto"><table class="w-full text-sm">${th(['الاسم', 'التخصص', 'الهاتف', 'جلسات هذا الشهر', 'مستحق حالي', 'الحالة', ''])}<tbody>
  ${SPECS.map((s, i) => `<tr class="border-b border-line last:border-0 hover:bg-subtle/60 cursor-pointer" ${go('#/specialist/info')}><td class="${tdc}"><div class="flex items-center gap-3">${avatar(s.name, s.color)}<span class="font-medium text-ink">${s.name}</span></div></td><td class="${tdc} text-muted">${s.spec}</td><td class="${tdc} text-muted">${phone(s.phone)}</td><td class="${tdc}">${num([38, 46, 31, 12, 0][i])}</td><td class="${tdc} font-semibold">${money([4860, 3036, 4410, 3600, 0][i])}</td><td class="${tdc}">${s.active ? chip('active') : chip('paused')}</td><td class="${tdc} text-muted">${ic('chevron-left')}</td></tr>`).join('')}
  </tbody></table></div>`, 'overflow-hidden')}`;
  return shell('specialists', body);
}

function specHeader(tab) {
  const s = spec('s2');
  return `<a href="#/specialists" class="inline-flex items-center gap-1 text-sm text-muted hover:text-ink mb-4">${ic('chevron-right')}الأخصائيون</a>
  ${card(`<div class="flex flex-wrap items-center gap-4 p-5">${avatar(s.name, s.color, 'w-14 h-14 text-base')}<div class="flex-1"><div class="flex items-center gap-2"><h1 class="text-2xl font-bold text-ink">${s.name}</h1>${chip('active')}</div><p class="text-sm text-muted mt-1">${s.spec} · ${phone(s.phone)} · منذ ${num('01/2025')}</p></div>${btn('تعديل', { icon: 'pencil' })}</div>`, 'mb-6')}
  ${tabs([['info', 'البيانات', 'user'], ['services', 'الخدمات والأسعار', 'tags'], ['hours', 'مواعيد العمل', 'clock'], ['statement', 'كشف الحساب', 'file-spreadsheet']], tab, '#/specialist/')}`;
}

function scrSpecialist(tab = 'info', sub) {
  let content = '';
  if (tab === 'info') content = `<div class="grid gap-6 lg:grid-cols-2">${card(`<div class="grid gap-4 p-6 sm:grid-cols-2">${field('الاسم', input('value="أ. منى عادل"'))}${field('التخصص', input('value="تعديل سلوك"'))}${field('الهاتف', input('value="0111 320 4488" dir="ltr"', 'text-right'))}${field('البريد', input('value="mona@bousla.eg" dir="ltr"', 'text-right'))}${field('لون التقويم', `<div class="flex gap-2">${['#9A7208', '#2563EB', '#B45309', '#9F1239', '#57534E'].map((c) => `<button type="button" aria-label="لون" class="w-9 h-9 rounded-full ${c === '#2563EB' ? 'ring-2 ring-offset-2 ring-ink' : ''}" style="background:${c}"></button>`).join('')}</div>`)}<div class="flex items-end justify-between rounded-xl border border-line p-3"><span class="text-sm font-medium">نشط</span>${toggle(true, '', 'نشط')}</div></div>`)}${card(`${cardHead('ملخص')}<dl class="grid grid-cols-2 gap-4 px-5 pb-5">${[['عملاء حاليون', 14], ['جلسات هذا الشهر', 46], ['نسبة الحضور', '91%'], ['متوسط الجلسات للعميل', 12]].map(([k, v]) => `<div class="rounded-xl bg-subtle p-4"><dt class="text-xs text-muted">${k}</dt><dd class="text-2xl font-bold text-ink mt-1">${num(v)}</dd></div>`).join('')}</dl>`)}</div>`;
  if (tab === 'services') content = card(`${cardHead('مصفوفة الخدمات والأسعار', btn('إضافة خدمة', { icon: 'plus', size: 'sm' }), 'الأسعار بالجنيه المصري — اضغط على أي قيمة لتعديلها')}
    <div class="overflow-x-auto"><table class="w-full text-sm">${th(['الخدمة', 'السعر', 'حصة الأخصائي', 'حصة المركز', 'النسبة', 'متاحة'])}<tbody>
    ${[['جلسة تعديل سلوك', 220, 132, true], ['اختبار ذكاء', 600, 300, true], ['جلسة جماعية للمراهقين', 150, 75, false], ['كشف أولي', 300, 150, false]].map(([n, p, sh, on]) => `<tr class="border-b border-line last:border-0"><td class="${tdc} font-medium text-ink">${n}</td>
      <td class="${tdc}"><div class="relative w-32">${input(`value="${p}" dir="ltr"`, 'h-10 text-right pl-12')}<span class="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted">ج.م</span></div></td>
      <td class="${tdc}"><div class="relative w-32">${input(`value="${sh}" dir="ltr"`, 'h-10 text-right pl-12')}<span class="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted">ج.م</span></div></td>
      <td class="${tdc} font-semibold">${money(p - sh)}</td><td class="${tdc} text-muted">${num(Math.round((sh / p) * 100) + '%')}</td><td class="${tdc}">${toggle(on, '', 'متاحة')}</td></tr>`).join('')}
    </tbody></table></div><div class="flex gap-2 p-4 border-t border-line">${btn('حفظ التغييرات', { v: 'primary', icon: 'check', attrs: act('toast', '', 'تم حفظ الأسعار') })}</div>`, 'overflow-hidden');
  if (tab === 'hours') content = card(`${cardHead('مواعيد العمل الأسبوعية')}<div class="px-5 pb-5 flex flex-col divide-y divide-line">${['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'].map((d, i) => `<div class="flex flex-wrap items-center gap-4 py-3"><span class="w-20 font-medium text-ink">${d}</span>${toggle(i !== 6 && i !== 4, '', d)}${i !== 6 && i !== 4 ? `<div class="flex items-center gap-2">${input('type="time" value="10:00" dir="ltr"', 'h-10 w-32')}<span class="text-muted">إلى</span>${input(`type="time" value="${i === 1 ? '20:00' : '16:00'}" dir="ltr"`, 'h-10 w-32')}</div>` : '<span class="text-sm text-muted">إجازة</span>'}</div>`).join('')}</div>`);
  if (tab === 'statement') content = statement();
  const body = specHeader(tab) + `<div class="pt-6">${content}</div>` + (sub === 'pay' ? specPayDialog() : '');
  return shell('specialists', body);
}

const STMT = [
  ['19/12/2026', 'زياد عمرو السيد', 'جلسة تعديل سلوك', 220, 132], ['17/12/2026', 'فاطمة الزهراء عادل', 'جلسة تعديل سلوك', 220, 132],
  ['16/12/2026', 'عمر خالد إبراهيم', 'جلسة تعديل سلوك', 198, 119], ['15/12/2026', 'زياد عمرو السيد', 'جلسة تعديل سلوك', 220, 132],
  ['10/12/2026', 'كريم ياسر منصور', 'اختبار ذكاء', 600, 300], ['09/12/2026', 'عمر خالد إبراهيم', 'جلسة تعديل سلوك', 198, 119],
  ['06/12/2026', 'يوسف محمود عبد الرحمن', 'جلسة تعديل سلوك', 198, 119], ['03/12/2026', 'فاطمة الزهراء عادل', 'جلسة تعديل سلوك', 220, 132],
  ['02/12/2026', 'زياد عمرو السيد', 'جلسة تعديل سلوك', 220, 132],
];

function statement() {
  const total = STMT.reduce((a, r) => a + r[4], 0), paid = 800;
  return `<div id="print-area" class="flex flex-col gap-6">
    <div class="print-only hidden items-center justify-between border-b border-line pb-4"><div class="flex items-center gap-3">${compass()}<div><p class="font-bold">مركز بوصلة</p><p class="text-xs text-muted">كشف حساب أخصائي</p></div></div><div class="text-left text-sm"><p class="font-semibold">أ. منى عادل</p><p class="text-muted">${num('01/12/2026')} — ${num('19/12/2026')}</p></div></div>
    <div class="no-print flex flex-wrap items-center gap-3">${seg([['week', 'هذا الأسبوع'], ['month', 'هذا الشهر'], ['custom', 'مخصص']], S.range, 'range')}
      ${S.range === 'custom' ? `<div class="flex items-center gap-2">${input('type="date" value="2026-12-01" dir="ltr"', 'h-10 w-40')}<span class="text-muted">إلى</span>${input('type="date" value="2026-12-19" dir="ltr"', 'h-10 w-40')}</div>` : `<span class="text-sm text-muted">${num(S.range === 'week' ? '19/12 — 25/12/2026' : '01/12 — 19/12/2026')}</span>`}
      <div class="flex-1"></div>${btn('طباعة', { icon: 'printer', attrs: act('print') })}${btn('تصدير CSV', { icon: 'download', attrs: act('csv') })}${btn('تسجيل دفعة للأخصائي', { icon: 'hand-coins', v: 'primary', attrs: go('#/specialist/statement/pay') })}</div>
    <div class="grid gap-4 sm:grid-cols-3">${[['إجمالي المستحق', total, 'text-ink'], ['المدفوع', paid, 'text-green-700'], ['المتبقي', total - paid, 'text-accent-700']].map(([l, v, c]) => card(`<div class="p-5"><p class="text-sm text-muted">${l}</p><p class="text-2xl font-bold mt-1 ${c}">${money(v)}</p></div>`)).join('')}</div>
    ${card(`<div class="overflow-x-auto"><table class="w-full text-sm">${th(['التاريخ', 'العميل', 'الخدمة', 'السعر بعد الخصم', 'حصة الأخصائي'])}<tbody>
      ${STMT.map(([d, c, s, p, sh]) => `<tr class="border-b border-line"><td class="${tdc}">${num(d)}</td><td class="${tdc} font-medium text-ink">${c}</td><td class="${tdc} text-muted">${s}</td><td class="${tdc}">${money(p)}</td><td class="${tdc} font-semibold">${money(sh)}</td></tr>`).join('')}
      <tr class="bg-subtle font-semibold"><td class="${tdc}" colspan="3">الإجمالي (${num(STMT.length)} جلسات)</td><td class="${tdc}">${money(STMT.reduce((a, r) => a + r[3], 0))}</td><td class="${tdc}">${money(total)}</td></tr>
      </tbody></table></div>`, 'overflow-hidden')}
    ${card(`${cardHead('دفعات للأخصائي')}<ul class="px-5 pb-4 text-sm divide-y divide-line">${[['08/12/2026', 500, 'كاش'], ['01/12/2026', 300, 'إنستاباي']].map(([d, a, m]) => `<li class="flex justify-between py-2.5"><span>${num(d)} · ${m}</span>${money(a, 'font-semibold')}</li>`).join('')}</ul>`)}
  </div>`;
}

function specPayDialog() {
  return modal('تسجيل دفعة للأخصائي', `<div class="flex flex-col gap-4"><div class="rounded-xl bg-accent-50 border border-accent/30 p-3 text-sm text-ink">المتبقي للأخصائي: ${money(518, 'font-bold')}</div>${field('المبلغ', `<div class="relative">${input('value="518" dir="ltr"', 'text-right pl-12 h-12 text-lg font-semibold')}<span class="absolute left-3 top-1/2 -translate-y-1/2 text-muted">ج.م</span></div>`, { req: true })}${field('طريقة الدفع', select(['كاش', 'فودافون كاش', 'إنستاباي']))}${field('التاريخ', input('type="date" value="2026-12-19" dir="ltr"', 'text-right'))}${field('ملاحظة', input('placeholder="اختياري"'))}</div>`,
    `${btn('حفظ الدفعة', { v: 'primary', icon: 'check', attrs: act('toastgo', '#/specialist/statement', 'تم تسجيل دفعة الأخصائي') })}${btn('إلغاء', { v: 'ghost', attrs: go('#/specialist/statement') })}`, { back: '#/specialist/statement', w: 'max-w-md' });
}

/* ---------- Services ---------- */
function scrServices(sub) {
  const body = `${pageHead('الخدمات', `${num(SERVICES.length)} خدمات`, btn('خدمة جديدة', { icon: 'plus', v: 'primary', attrs: go('#/services/edit') }))}
  ${card(`<div class="overflow-x-auto"><table class="w-full text-sm">${th(['الخدمة', 'التصنيف', 'السعر الافتراضي', 'المدة', 'اختبار', 'مفعلة', ''])}<tbody>
  ${SERVICES.map((v) => `<tr class="border-b border-line last:border-0 hover:bg-subtle/60 ${S.svcActive[v.id] ? '' : 'text-muted'}"><td class="${tdc} font-medium ${S.svcActive[v.id] ? 'text-ink' : ''}">${v.name}</td><td class="${tdc}"><span class="rounded-md bg-subtle border border-line px-2 py-0.5 text-xs">${v.cat}</span></td><td class="${tdc} font-semibold">${money(v.price)}</td><td class="${tdc}">${num(v.dur)} دقيقة</td><td class="${tdc}">${v.assess ? `<span class="inline-flex items-center gap-1 text-accent-700 text-xs font-medium">${ic('file-text', 'w-3.5 h-3.5')}اختبار</span>` : '<span class="text-muted">—</span>'}</td><td class="${tdc}">${toggle(S.svcActive[v.id], act('svc', v.id), 'تفعيل ' + v.name)}</td><td class="${tdc}">${iconBtn('pencil', 'تعديل', go('#/services/edit'), 'w-8 h-8')}</td></tr>`).join('')}
  </tbody></table></div>`, 'overflow-hidden')}`;
  const dlg = sub === 'edit' ? modal('تعديل خدمة', `<div class="grid gap-4 sm:grid-cols-2"><div class="sm:col-span-2">${field('اسم الخدمة', input('value="اختبار ذكاء"'), { req: true })}</div>${field('التصنيف', select(['طب نفسي', 'تعديل سلوك', 'اختبارات', 'علاج زواجي', 'دعم أسري'], 'اختبارات'))}${field('المدة', select(['30 دقيقة', '45 دقيقة', '60 دقيقة', '90 دقيقة'], '90 دقيقة'))}${field('السعر الافتراضي', `<div class="relative">${input('value="" dir="ltr" aria-invalid="true"', 'text-right pl-12 border-red-500')}<span class="absolute left-3 top-1/2 -translate-y-1/2 text-muted text-sm">ج.م</span></div>`, { req: true, error: 'من فضلك أدخل سعر الخدمة' })}${field('حصة الأخصائي الافتراضية', `<div class="relative">${input('value="50" dir="ltr"', 'text-right pl-9')}<span class="absolute left-3 top-1/2 -translate-y-1/2 text-muted text-sm">%</span></div>`)}<div class="sm:col-span-2 flex items-center justify-between rounded-xl border border-line p-4"><div><p class="text-sm font-medium text-ink">خدمة اختبار / تقييم</p><p class="text-xs text-muted mt-0.5">تتيح إرفاق تقرير وملخص نتيجة عند الحضور</p></div>${toggle(true, '', 'خدمة اختبار')}</div></div>`,
    `${btn('حفظ', { v: 'primary', icon: 'check' })}${btn('إلغاء', { v: 'ghost', attrs: go('#/services') })}`, { back: '#/services' }) : '';
  return shell('services', body + dlg);
}

/* ---------- Finance ---------- */
function scrFinance(tab = 'today') {
  let c = '';
  if (tab === 'today') {
    const m = [['كاش', 1540, 'banknote', 9], ['فودافون كاش', 660, 'smartphone', 3], ['إنستاباي', 440, 'landmark', 2]];
    c = `<div class="grid gap-4 md:grid-cols-4 mb-6">${card(`<div class="p-5 bg-primary rounded-xl h-full"><p class="text-sm text-primary-100">إجمالي تحصيل اليوم</p><p class="text-3xl font-bold text-primary-fg mt-2">${money(2640)}</p><p class="text-xs text-primary-100 mt-2">${num(14)} عملية</p></div>`, 'border-0')}${m.map(([l, v, i, n]) => card(`<div class="p-5"><div class="flex items-center gap-2 text-muted text-sm">${ic(i)}${l}</div><p class="text-2xl font-bold text-ink mt-2">${money(v)}</p><p class="text-xs text-muted mt-1">${num(n)} عمليات</p></div>`)).join('')}</div>
    ${card(`${cardHead('عمليات اليوم')}<div class="overflow-x-auto"><table class="w-full text-sm">${th(['الوقت', 'العميل', 'النوع', 'الطريقة', 'المبلغ'])}<tbody>${[['10:05', 'يوسف محمود', 'دفع جلسة', 'كاش', 350], ['10:42', 'مريم حسن علي', 'دفع جلسة', 'فودافون كاش', 450], ['12:15', 'سلمى طارق الشافعي', 'دفعة مقدمة', 'كاش', 1000], ['12:40', 'هاجر إبراهيم', 'دفعة مقدمة', 'إنستاباي', 440], ['13:10', 'عمر خالد إبراهيم', 'دفع جلسة', 'فودافون كاش', 210], ['13:30', 'ليلى منصور', 'دفع جلسة', 'كاش', 190]].map(([t, n, ty, me, a]) => `<tr class="border-b border-line last:border-0"><td class="${tdc}">${num(t)}</td><td class="${tdc} font-medium text-ink">${n}</td><td class="${tdc} text-muted">${ty}</td><td class="${tdc} text-muted">${me}</td><td class="${tdc} font-semibold">${money(a)}</td></tr>`).join('')}</tbody></table></div>`, 'overflow-hidden')}`;
  }
  if (tab === 'revenue') {
    const rows = [['s1', 17100, 8550], ['s2', 10120, 6072], ['s3', 14700, 8820], ['s4', 7200, 3600]];
    const max = 17100;
    c = `<div class="flex flex-wrap items-center gap-3 mb-6">${seg([['week', 'هذا الأسبوع'], ['month', 'هذا الشهر'], ['custom', 'مخصص']], 'month', 'range')}<span class="text-sm text-muted">${num('01/12 — 19/12/2026')}</span></div>
    <div class="grid gap-4 sm:grid-cols-3 mb-6">${[['إجمالي الإيرادات', 49120], ['حصة المركز', 22078], ['حصة الأخصائيين', 27042]].map(([l, v]) => card(`<div class="p-5"><p class="text-sm text-muted">${l}</p><p class="text-2xl font-bold text-ink mt-1">${money(v)}</p></div>`)).join('')}</div>
    <div class="grid gap-6 lg:grid-cols-2">${card(`${cardHead('حسب الأخصائي', `<div class="flex gap-3 text-xs text-muted"><span class="inline-flex items-center gap-1"><span class="w-3 h-3 rounded bg-primary"></span>المركز</span><span class="inline-flex items-center gap-1"><span class="w-3 h-3 rounded bg-accent"></span>الأخصائي</span></div>`)}<div class="px-5 pb-5 flex flex-col gap-4">${rows.map(([id, tot, sh]) => `<div><div class="flex justify-between text-sm mb-1.5">${specTag(id)}${money(tot, 'font-semibold')}</div><div class="flex h-3 rounded-full overflow-hidden bg-subtle" style="width:${(tot / max) * 100}%"><div class="bg-primary" style="width:${((tot - sh) / tot) * 100}%"></div><div class="bg-accent flex-1"></div></div></div>`).join('')}</div>`)}
      ${card(`${cardHead('حسب الخدمة')}<div class="overflow-x-auto"><table class="w-full text-sm">${th(['الخدمة', 'جلسات', 'الإيراد', 'المركز'])}<tbody>${[['جلسة طب نفسي', 38, 17100, 8550], ['جلسة تعديل سلوك', 46, 10120, 4048], ['جلسة دعم أسري', 24, 8400, 3360], ['جلسة علاج زواجي', 13, 6500, 2600], ['اختبار ذكاء', 12, 7200, 3600]].map(([n, k, r, ce]) => `<tr class="border-b border-line last:border-0"><td class="${tdc} font-medium">${n}</td><td class="${tdc}">${num(k)}</td><td class="${tdc} font-semibold">${money(r)}</td><td class="${tdc} text-muted">${money(ce)}</td></tr>`).join('')}</tbody></table></div>`, 'overflow-hidden')}</div>`;
  }
  if (tab === 'debts' || tab === 'credits') {
    const list = CLIENTS.filter((x) => (tab === 'debts' ? x.balance < 0 : x.balance > 0)).sort((a, b) => (tab === 'debts' ? a.balance - b.balance : b.balance - a.balance));
    const tot = list.reduce((a, x) => a + x.balance, 0);
    c = `${card(`<div class="p-5 flex items-center justify-between"><div><p class="text-sm text-muted">${tab === 'debts' ? 'إجمالي المديونيات' : 'إجمالي الأرصدة المدفوعة مقدماً'}</p><p class="text-2xl font-bold mt-1 ${tab === 'debts' ? 'text-red-700' : 'text-green-700'}">${money(tot)}</p></div><p class="text-sm text-muted">${num(list.length)} عملاء</p></div>`, 'mb-6')}
    ${card(`<div class="overflow-x-auto"><table class="w-full text-sm">${th(['العميل', 'الهاتف', 'الأخصائي', 'آخر زيارة', 'الرصيد', ''])}<tbody>${list.map((x) => `<tr class="border-b border-line last:border-0 hover:bg-subtle/60"><td class="${tdc}"><a href="#/profile/payments" class="flex items-center gap-3 font-medium text-ink hover:text-primary-700">${avatar(x.name)}${x.name}</a></td><td class="${tdc} text-muted">${phone(x.phone)}</td><td class="${tdc}">${specTag(x.specs[0])}</td><td class="${tdc} text-muted">${num(x.last)}</td><td class="${tdc} font-semibold">${money(x.balance, x.balance < 0 ? 'text-red-700' : 'text-green-700')}</td><td class="${tdc}">${tab === 'debts' ? btn('تذكير واتساب', { icon: 'message-circle', size: 'sm' }) : btn('كشف الحساب', { size: 'sm', attrs: go('#/profile/payments') })}</td></tr>`).join('')}</tbody></table></div>`, 'overflow-hidden')}`;
  }
  const body = `${pageHead('المالية', 'السبت 19 ديسمبر 2026', btn('تصدير', { icon: 'download' }))}${tabs([['today', 'ملخص اليوم', 'calendar-check'], ['revenue', 'الإيرادات', 'trending-up'], ['debts', 'المديونيات', 'circle-alert'], ['credits', 'الأرصدة المتبقية', 'wallet']], tab, '#/finance/')}<div class="pt-6">${c}</div>`;
  return shell('finance', body);
}

/* ---------- Settings ---------- */
function scrSettings() {
  const sec = (t, d, b) => card(`<div class="grid gap-6 p-6 lg:grid-cols-[260px_1fr]"><div><h2 class="font-semibold text-ink">${t}</h2><p class="text-sm text-muted mt-1 leading-relaxed">${d}</p></div><div class="flex flex-col gap-4">${b}</div></div>`);
  const vars = ['{client_name}', '{specialist_name}', '{last_session_date}', '{center_phone}'];
  const body = `${pageHead('الإعدادات', 'إعدادات عامة للمركز')}<div class="flex flex-col gap-6">
    ${sec('المتابعة', 'متى يظهر العميل في قائمة المتابعة الأسبوعية.', `<div class="grid gap-4 sm:grid-cols-2">${field('مدة الانتظار بعد آخر جلسة', `<div class="relative">${input('value="7" dir="ltr" type="number"', 'text-right pl-14')}<span class="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">أيام</span></div>`, { hint: 'يظهر العميل للمتابعة بعد 7 أيام من آخر جلسة بدون حجز جديد' })}${field('بداية الأسبوع', select(['السبت', 'الأحد', 'الإثنين'], 'السبت'))}</div>`)}
    ${sec('قالب رسالة واتساب', 'يستخدم في المتابعة الأسبوعية وتذكير المديونيات. اضغط على متغير لإضافته.', `${textarea('مرحباً {client_name}، معك مركز بوصلة. نطمئن عليك بعد جلستك الأخيرة مع {specialist_name} بتاريخ {last_session_date}. هل تحب نحجز موعدك القادم؟ للتواصل: {center_phone}', 4)}<div class="flex flex-wrap gap-2">${vars.map((v) => `<button type="button" class="rounded-md border border-line bg-subtle px-2 py-1 text-xs font-mono text-primary-700 hover:bg-primary-50" dir="ltr">${v}</button>`).join('')}</div>
      <div class="rounded-xl bg-green-50 border border-green-200 p-3"><p class="text-xs text-green-800 font-medium mb-1">معاينة</p><p class="text-sm text-ink leading-relaxed">مرحباً عمر، معك مركز بوصلة. نطمئن عليك بعد جلستك الأخيرة مع أ. منى عادل بتاريخ ${num('16/12')}. هل تحب نحجز موعدك القادم؟ للتواصل: ${phone('0100 000 1122')}</p></div>`)}
    ${sec('حسابات العاملين', 'من يمكنه الدخول إلى النظام.', `<div class="rounded-xl border border-line divide-y divide-line">${[['سلمى رضا', 'reception@bousla.eg', 'استقبال', true], ['محمود فوزي', 'admin@bousla.eg', 'مدير', true], ['دينا ماهر', 'dina@bousla.eg', 'استقبال', false]].map(([n, e, r, on]) => `<div class="flex flex-wrap items-center gap-3 p-3">${avatar(n, '#B45309')}<div class="flex-1 min-w-40"><p class="text-sm font-medium text-ink">${n}</p><p class="text-xs text-muted" dir="ltr" style="text-align:right">${e}</p></div><span class="rounded-md bg-subtle border border-line px-2 py-0.5 text-xs">${r}</span>${on ? chip('active') : chip('paused')}${iconBtn('ellipsis', 'خيارات', '', 'w-8 h-8')}</div>`).join('')}</div><div>${btn('إضافة حساب', { icon: 'user-plus' })}</div>`)}
  </div>
  <div class="flex gap-2 mt-6">${btn('حفظ الإعدادات', { v: 'primary', icon: 'check', attrs: act('toast', '', 'تم حفظ الإعدادات') })}</div>`;
  return shell('settings', body);
}
