/* ---------- Calendar ---------- */
const HOURS = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
const ROW = 64;
const hhmm = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? String(Math.round((h % 1) * 60)).padStart(2, '0') : '00'}`;

function apptBlock(a, { go: link = `#/calendar/${a.view || 'week'}/${a.id}`, selected = false } = {}) {
  const s = spec(a.s);
  const top = (a.start - 10) * ROW + 2, h = a.dur * ROW - 4;
  const cancelled = a.st === 'cancelled';
  const pos = a.n > 1 ? `right:calc(${a.lane} * 100% / ${a.n} + 2px);width:calc(100% / ${a.n} - 4px);` : 'right:4px;left:4px;';
  return `<a href="${link}" class="absolute rounded-lg border px-2 py-1.5 overflow-hidden text-xs leading-snug transition-shadow hover:shadow-md ${selected ? 'ring-2 ring-primary' : ''} ${a.conflict ? 'border-red-400 border-dashed' : ''} ${cancelled ? 'opacity-60' : ''}" style="${pos}top:${top}px;height:${h}px;background:${s.color}14;${a.conflict ? '' : `border-color:${s.color}40`}">
    <div class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full shrink-0" style="background:${STATUS_HEX[a.st]}" title="${STATUS[a.st][0]}"></span><span class="font-semibold text-ink truncate ${cancelled ? 'line-through' : ''}">${a.c}</span>${a.conflict ? `<span class="mr-auto text-red-600" title="تعارض">${ic('triangle-alert', 'w-3.5 h-3.5')}</span>` : ''}</div>
    <p class="text-muted truncate mt-0.5">${a.svc}</p>${h > 50 ? `<p class="text-muted mt-0.5">${num(hhmm(a.start) + '–' + hhmm(a.start + a.dur))}</p>` : ''}</a>`;
}

function lanes(list) {
  const out = [], laneEnds = [];
  let group = [], end = -1;
  const flush = () => { const n = Math.max(...group.map((g) => g.lane)) + 1; group.forEach((g) => (g.n = n)); group = []; laneEnds.length = 0; };
  [...list].sort((a, b) => a.start - b.start).forEach((a) => {
    if (a.start >= end && group.length) flush();
    let l = laneEnds.findIndex((e) => e <= a.start);
    if (l < 0) { l = laneEnds.length; laneEnds.push(0); }
    laneEnds[l] = a.start + a.dur;
    const item = { ...a, lane: l };
    group.push(item); out.push(item);
    end = Math.max(end, a.start + a.dur);
  });
  if (group.length) flush();
  return out;
}

function timeCol() {
  return `<div class="relative border-l border-line">${HOURS.map((h) => `<div class="text-xs text-muted text-left pl-2 -translate-y-2" style="height:${ROW}px">${num(hhmm(h))}</div>`).join('')}</div>`;
}
const gridLines = () => HOURS.map((h, i) => `<div class="absolute inset-x-0 border-t border-line" style="top:${i * ROW}px"></div><div class="absolute inset-x-0 border-t border-dashed border-line/60" style="top:${i * ROW + ROW / 2}px"></div>`).join('');

function calToolbar(view) {
  return `<div class="flex flex-wrap items-center gap-3 p-4 border-b border-line">
    <div class="flex items-center gap-1">${iconBtn('chevron-right', 'السابق')}${btn('اليوم', { size: 'sm' })}${iconBtn('chevron-left', 'التالي')}</div>
    <h2 class="text-lg font-semibold text-ink">${view === 'week' ? `${num('19')} – ${num('24')} ديسمبر ${num(2026)}` : `السبت ${num(19)} ديسمبر ${num(2026)}`}</h2>
    <div class="flex-1"></div>
    ${seg([['week', 'أسبوع'], ['day', 'يوم']], view, '#/calendar/')}
    ${btn('موعد جديد', { icon: 'plus', v: 'primary', attrs: go('#/new-appointment') })}
  </div>
  <div class="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-line bg-subtle/50"><span class="text-sm text-muted ml-1">الأخصائيون:</span>
    ${SPECS.filter((s) => s.active).map((s) => `<button type="button" ${act('cal', s.id)} aria-pressed="${S.calSpec[s.id]}" class="inline-flex items-center gap-2 h-9 px-3 rounded-full border text-sm font-medium transition-colors" style="${S.calSpec[s.id] ? `background:${s.color}14;border-color:${s.color}66;color:${s.color}` : 'border-style:dashed;color:#78716C'}"><span class="w-2.5 h-2.5 rounded-full" style="background:${S.calSpec[s.id] ? s.color : '#D6D3D1'}"></span>${s.name}</button>`).join('')}
    <div class="flex-1"></div>
    <div class="flex items-center gap-3 text-xs text-muted">${['attended', 'scheduled', 'noshow', 'cancelled'].map((k) => `<span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full" style="background:${STATUS_HEX[k]}"></span>${STATUS[k][0]}</span>`).join('')}</div>
  </div>`;
}

function weekView(sel) {
  const appts = WEEK_APPTS.filter((a) => S.calSpec[a.s]);
  return `<div class="overflow-x-auto"><div class="min-w-[880px]">
    <div class="grid border-b border-line" style="grid-template-columns:64px repeat(6,1fr)"><div></div>${WEEK_DAYS.map((d, i) => `<div class="px-3 py-3 text-center border-r border-line ${i === 0 ? 'bg-primary-50' : ''}"><p class="text-xs text-muted">${d.name}</p><p class="text-lg font-semibold ${i === 0 ? 'text-primary-700' : 'text-ink'}">${num(d.d)}</p></div>`).join('')}</div>
    <div class="grid pt-2" style="grid-template-columns:64px repeat(6,1fr)">${timeCol()}
      ${WEEK_DAYS.map((d, i) => `<div class="relative border-r border-line ${i === 0 ? 'bg-primary-50/30' : ''}" style="height:${HOURS.length * ROW}px">${gridLines()}
        ${HOURS.map((h, j) => `<a href="#/new-appointment" aria-label="موعد جديد ${d.name} ${hhmm(h)}" class="absolute inset-x-0 group hover:bg-primary-50/70" style="top:${j * ROW}px;height:${ROW}px"><span class="hidden group-hover:flex items-center justify-center h-full text-primary-700 text-xs gap-1">${ic('plus', 'w-3.5 h-3.5')}موعد</span></a>`).join('')}
        ${i === 0 ? `<div class="absolute inset-x-0 z-10 border-t-2 border-accent" style="top:${(14.6 - 10) * ROW}px"><span class="absolute -right-1.5 -top-1.5 w-3 h-3 rounded-full bg-accent"></span></div>` : ''}
        ${lanes(appts.filter((a) => a.day === i)).map((a) => apptBlock(a, { selected: sel === a.id })).join('')}
        ${i === 1 && S.calSpec.s2 ? `<div class="absolute z-20 inset-x-1 rounded-md bg-red-600 text-primary-fg text-xs px-2 py-1 flex items-center gap-1 shadow" style="top:${(14 - 10) * ROW - 26}px">${ic('triangle-alert', 'w-3.5 h-3.5')}تعارض: أ. منى عادل</div>` : ''}
      </div>`).join('')}
    </div></div></div>`;
}

function dayView(sel) {
  const specs = SPECS.filter((s) => s.active && S.calSpec[s.id]);
  const appts = WEEK_APPTS.filter((a) => a.day === 0).concat([
    { id: 'd1', day: 0, start: 11, dur: 1, c: 'زياد عمرو', svc: 'تعديل سلوك', s: 's2', st: 'noshow' },
    { id: 'd2', day: 0, start: 12, dur: 1, c: 'سلمى ومحمد', svc: 'علاج زواجي', s: 's3', st: 'attended' },
    { id: 'd3', day: 0, start: 14, dur: 1, c: 'عمر خالد', svc: 'تعديل سلوك', s: 's2', st: 'scheduled' },
    { id: 'd4', day: 0, start: 17, dur: 0.75, c: 'هاجر إبراهيم', svc: 'طب نفسي', s: 's1', st: 'scheduled' },
    { id: 'd5', day: 0, start: 18, dur: 1, c: 'ليلى منصور', svc: 'دعم أسري', s: 's3', st: 'scheduled' },
  ]);
  return `<div class="overflow-x-auto"><div class="min-w-[760px]">
    <div class="grid border-b border-line" style="grid-template-columns:64px repeat(${specs.length},1fr)"><div></div>${specs.map((s) => `<div class="flex items-center justify-center gap-2 px-3 py-3 border-r border-line">${avatar(s.name, s.color, 'w-8 h-8 text-xs')}<div><p class="text-sm font-semibold text-ink">${s.name}</p><p class="text-xs text-muted">${s.spec}</p></div></div>`).join('')}</div>
    <div class="grid pt-2" style="grid-template-columns:64px repeat(${specs.length},1fr)">${timeCol()}
      ${specs.map((s) => `<div class="relative border-r border-line" style="height:${HOURS.length * ROW}px">${gridLines()}
        ${HOURS.map((h, j) => `<a href="#/new-appointment" aria-label="موعد جديد ${hhmm(h)}" class="absolute inset-x-0 hover:bg-primary-50/70" style="top:${j * ROW}px;height:${ROW}px"></a>`).join('')}
        <div class="absolute inset-x-0 z-10 border-t-2 border-accent" style="top:${(14.6 - 10) * ROW}px"></div>
        ${lanes(appts.filter((a) => a.s === s.id)).map((a) => apptBlock({ ...a, view: 'day' }, { selected: sel === a.id })).join('')}</div>`).join('')}
    </div></div></div>`;
}

function apptPanel(id, view) {
  const a = [...WEEK_APPTS].find((x) => x.id === id) || WEEK_APPTS[2];
  const s = spec(a.s);
  return drawer('تفاصيل الموعد', `
    <div class="flex items-center gap-3 mb-5">${avatar(a.c, '#9A7208', 'w-12 h-12 text-sm')}<div class="flex-1"><a href="#/profile/overview" class="text-lg font-semibold text-ink hover:text-primary-700">${a.c}</a><p class="text-sm text-muted">${phone('0127 665 3390')}</p></div>${chip(a.st)}</div>
    ${a.conflict ? `<div class="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-3 mb-5 text-sm text-red-800">${ic('triangle-alert', 'w-5 h-5')}<div><p class="font-semibold">تعارض في المواعيد</p><p class="mt-0.5 leading-relaxed">أ. منى عادل لديها موعد آخر مع فاطمة الزهراء من ${num('14:30')} إلى ${num('15:30')}.</p></div></div>` : ''}
    <dl class="rounded-xl border border-line divide-y divide-line text-sm">
      ${[['الخدمة', a.svc], ['الأخصائي', specTag(a.s)], ['التاريخ', `${WEEK_DAYS[a.day].name} ${num(WEEK_DAYS[a.day].d + '/2026')}`], ['الوقت', num(hhmm(a.start) + ' – ' + hhmm(a.start + a.dur))], ['السعر', money(600)], ['رصيد العميل', money(-600, 'text-red-700 font-semibold')], ['ملاحظات', 'يحضر مع الأب. إحضار تقرير المدرسة.']].map(([k, v]) => `<div class="flex justify-between gap-4 px-4 py-3"><dt class="text-muted">${k}</dt><dd class="font-medium text-ink text-left">${v}</dd></div>`).join('')}
    </dl>
    <div class="grid grid-cols-2 gap-2 mt-5">${btn('حضر', { icon: 'check', v: 'success', size: 'lg', attrs: go('#/attendance') })}${btn('لم يحضر', { icon: 'user-x', v: 'dangerSoft', size: 'lg', attrs: act('toast', '', 'تم تسجيل عدم الحضور') })}${btn('تأجيل', { icon: 'calendar-clock', size: 'lg', attrs: go('#/new-appointment') })}${btn('إلغاء الموعد', { icon: 'calendar-x', size: 'lg', attrs: go('#/states') })}</div>`,
    `${btn('تعديل', { icon: 'pencil' })}${btn('ملف العميل', { v: 'ghost', icon: 'user', attrs: go('#/profile/overview') })}`, { back: `#/calendar/${view}` });
}

function scrCalendar(view = 'week', sel) {
  const body = `${pageHead('التقويم', 'اضغط على أي خانة فارغة لإضافة موعد')}${card(calToolbar(view) + (view === 'week' ? weekView(sel) : dayView(sel)), 'overflow-hidden')}${sel ? apptPanel(sel, view) : ''}`;
  return shell('calendar', body);
}

/* ---------- New appointment drawer ---------- */
function scrNewAppt() {
  const weeks = 4, price = 220, disc = 22;
  const body = `<div class="flex flex-col gap-5">
    ${field('العميل', `<div class="flex items-center gap-3 rounded-lg border border-primary bg-primary-50/50 p-2.5">${avatar('عمر خالد إبراهيم')}<div class="flex-1"><p class="text-sm font-semibold text-ink">عمر خالد إبراهيم</p><p class="text-xs text-muted">${phone('0128 334 9012')} · رصيد ${money(220)} · خصم ${num('10%')}</p></div><button type="button" class="text-sm text-primary-700 font-medium hover:underline">تغيير</button></div>
      <div class="relative mt-2"><span class="absolute right-3 top-1/2 -translate-y-1/2 text-muted">${ic('search')}</span>${input('placeholder="ابحث بالاسم أو الهاتف…" aria-label="بحث عن عميل"', 'pr-10')}</div>`, { req: true })}
    <div class="grid grid-cols-2 gap-4">
      ${field('الأخصائي', select(SPECS.filter((s) => s.active).map((s) => s.name), 'أ. منى عادل'), { req: true })}
      ${field('الخدمة', select(['جلسة تعديل سلوك — 220 ج.م', 'اختبار ذكاء — 600 ج.م']), { req: true })}
      ${field('التاريخ', input('type="date" value="2026-12-20" dir="ltr"', 'text-right'))}
      ${field('الوقت', input('type="time" value="14:00" dir="ltr"', 'text-right border-red-400'))}
      ${field('المدة', select(['30 دقيقة', '45 دقيقة', '60 دقيقة', '90 دقيقة'], '60 دقيقة'))}
    </div>
    <div class="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">${ic('triangle-alert', 'w-5 h-5')}<div class="flex-1"><p class="font-semibold">تعارض مع موعد آخر</p><p class="mt-0.5 leading-relaxed">أ. منى عادل لديها موعد مع زياد عمرو من ${num('14:00')} إلى ${num('15:00')} يوم الأحد ${num('20/12')}.</p><div class="flex gap-3 mt-2"><button type="button" class="text-sm font-semibold underline">اقتراح: ${num('15:00')}</button><button type="button" class="text-sm font-semibold underline">اقتراح: ${num('16:00')}</button></div></div></div>
    <div class="rounded-xl border border-line p-4 flex flex-col gap-3">
      <div class="flex items-center justify-between"><div><p class="text-sm font-medium text-ink">تكرار أسبوعي</p><p class="text-xs text-muted">نفس اليوم والوقت كل أسبوع</p></div>${toggle(S.repeat, act('tog', 'repeat'), 'تكرار أسبوعي')}</div>
      ${S.repeat ? `<div class="flex items-center gap-3"><label class="text-sm text-muted" for="wk">عدد الأسابيع</label><div class="w-24">${input(`id="wk" type="number" value="${weeks}" dir="ltr"`, 'text-center h-10')}</div><p class="text-xs text-muted">آخر موعد: ${num('10/01/2027')}</p></div>` : ''}
    </div>
    ${field('ملاحظات', textarea('', 3, 'placeholder="ملاحظات للأخصائي أو الاستقبال…"'))}
    <div class="rounded-xl bg-subtle border border-line p-4 text-sm flex flex-col gap-2">
      <p class="font-semibold text-ink mb-1">ملخص السعر</p>
      <div class="flex justify-between"><span class="text-muted">سعر الجلسة</span>${money(price)}</div>
      <div class="flex justify-between"><span class="text-muted">خصم العميل (${num('10%')})</span>${money(-disc, 'text-red-700')}</div>
      <div class="flex justify-between"><span class="text-muted">صافي الجلسة</span>${money(price - disc)}</div>
      ${S.repeat ? `<div class="flex justify-between border-t border-line pt-2 mt-1"><span class="font-semibold text-ink">الإجمالي (${num(weeks)} جلسات)</span>${money((price - disc) * weeks, 'font-bold text-ink')}</div><p class="text-xs text-accent-700">رصيد العميل الحالي يغطي جلسة واحدة فقط.</p>` : ''}
    </div></div>`;
  return scrCalendar('week') + drawer('موعد جديد', body, `${btn(S.repeat ? `حفظ ${num(weeks)} مواعيد` : 'حفظ الموعد', { icon: 'check', v: 'primary', attrs: act('toast', '', 'تم حجز المواعيد بنجاح') })}${btn('إلغاء', { v: 'ghost', attrs: go('#/calendar/week') })}`, { back: '#/calendar/week', w: 'w-full max-w-lg', sub: 'الأحد 20 ديسمبر 2026' });
}

/* ---------- Attendance dialog ---------- */
function scrAttendance() {
  const assess = S.attAssess;
  const price = assess ? 600 : 220, disc = assess ? 0 : 22, fin = price - disc;
  const specShare = Math.round(fin * (assess ? 0.5 : 0.6)), center = fin - specShare;
  const opt = (k, icon, title, sub) => `<label class="flex items-start gap-3 rounded-xl border p-4 cursor-pointer ${S.payMode === k ? 'border-primary bg-primary-50/50 ring-1 ring-primary' : 'border-line hover:bg-subtle'}" ${act('set', 'payMode', k)}><input type="radio" name="pm" class="mt-1 accent-[#9A7208]" ${S.payMode === k ? 'checked' : ''}><span class="text-primary-700 mt-0.5">${ic(icon, 'w-5 h-5')}</span><span class="flex-1"><span class="block text-sm font-semibold text-ink">${title}</span><span class="block text-xs text-muted mt-0.5">${sub}</span></span></label>`;
  const body = `<div class="flex flex-col gap-5">
    <div class="flex items-center justify-between gap-3"><div class="flex items-center gap-3">${avatar('عمر خالد إبراهيم')}<div><p class="font-semibold text-ink">${assess ? 'كريم ياسر منصور' : 'عمر خالد إبراهيم'}</p><p class="text-xs text-muted">${assess ? 'اختبار ذكاء · د. كريم فؤاد' : 'جلسة تعديل سلوك · أ. منى عادل'} · ${num('14:00')}</p></div></div>
      <label class="inline-flex items-center gap-2 text-xs text-muted">عرض كخدمة اختبار ${toggle(assess, act('tog', 'attAssess'), 'عرض كخدمة اختبار')}</label></div>
    <div class="grid grid-cols-3 gap-3">
      ${field('السعر', `<div class="${inputCls} flex items-center bg-subtle">${money(price)}</div>`)}
      ${field('الخصم', `<div class="relative">${input(`value="${assess ? 0 : 10}" dir="ltr" type="number"`, 'pl-9 text-right')}<span class="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">%</span></div>`, { hint: assess ? '' : 'الخصم الافتراضي للعميل' })}
      ${field('السعر النهائي', `<div class="${inputCls} flex items-center font-bold border-primary">${money(fin)}</div>`)}
    </div>
    <div class="grid grid-cols-2 gap-3 rounded-xl bg-subtle border border-line p-4 text-sm"><div><p class="text-muted">حصة الأخصائي (${num(assess ? '50%' : '60%')})</p><p class="font-semibold text-ink mt-1">${money(specShare)}</p></div><div><p class="text-muted">حصة المركز</p><p class="font-semibold text-ink mt-1">${money(center)}</p></div></div>
    <fieldset class="flex flex-col gap-2"><legend class="text-sm font-medium text-ink mb-2">طريقة السداد</legend>
      ${opt('balance', 'wallet', 'خصم من الرصيد', `الرصيد الحالي ${money(220)} ← بعد الخصم ${money(220 - fin, 220 - fin < 0 ? 'text-red-700 font-semibold' : 'text-green-700 font-semibold')}`)}
      ${opt('now', 'banknote', 'دفع الآن', 'تحصيل المبلغ الآن من العميل')}
      ${S.payMode === 'now' ? `<div class="flex flex-wrap gap-2 pr-11">${[['cash', 'كاش'], ['vf', 'فودافون كاش'], ['ip', 'إنستاباي']].map(([k, l]) => `<button type="button" ${act('set', 'payMethod', k)} class="h-9 px-4 rounded-full border text-sm ${S.payMethod === k ? 'border-primary bg-primary text-primary-fg' : 'border-line hover:bg-subtle'}">${l}</button>`).join('')}</div>` : ''}
      ${opt('debt', 'file-clock', 'يضاف كمديونية', `سيصبح رصيد العميل ${money(220 - fin - 220, 'text-red-700 font-semibold')}`)}
    </fieldset>
    ${assess ? `<div class="rounded-xl border border-accent/40 bg-accent-50/60 p-4 flex flex-col gap-3"><p class="flex items-center gap-2 text-sm font-semibold text-accent-700">${ic('file-text')}نتيجة الاختبار (اختياري)</p>${field('ملخص النتيجة', textarea('نسبة الذكاء الكلية 104 — ضمن المتوسط.', 3))}
      <div class="flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-line bg-card p-5 text-center">${ic('upload', 'w-6 h-6 text-muted')}<p class="text-sm text-ink">اسحب ملف التقرير هنا أو <button type="button" class="text-primary-700 font-medium underline">اختر ملفاً</button></p><p class="text-xs text-muted">PDF أو صورة · حتى ${num('10')} ميجا</p></div></div>` : ''}
  </div>`;
  return scrDashboard() + modal('تسجيل الحضور', body, `${btn('تأكيد الحضور', { icon: 'check', v: 'primary', attrs: act('toastgo', '#/dashboard', 'تم تسجيل الحضور وتحديث الرصيد') })}${btn('إلغاء', { v: 'ghost', attrs: go('#/dashboard') })}`, { back: '#/dashboard', w: 'max-w-xl' });
}

/* ---------- Add payment ---------- */
function scrAddPayment() {
  const body = `<div class="flex flex-col gap-5">
    <div class="flex items-center gap-3 rounded-xl bg-subtle border border-line p-3">${avatar('يوسف محمود')}<div class="flex-1"><p class="text-sm font-semibold text-ink">يوسف محمود عبد الرحمن</p><p class="text-xs text-muted">الرصيد الحالي ${money(660, 'text-green-700 font-semibold')}</p></div></div>
    ${field('المبلغ', `<div class="relative">${input('value="1,100" dir="ltr" inputmode="decimal"', 'h-14 text-2xl font-bold text-right pl-14')}<span class="absolute left-4 top-1/2 -translate-y-1/2 text-muted">ج.م</span></div>`, { req: true, hint: `الرصيد بعد الدفعة: ${money(1760)} · تقريباً ${num(8)} جلسات` })}
    ${field('طريقة الدفع', `<div class="grid grid-cols-3 gap-2">${[['cash', 'كاش', 'banknote'], ['vf', 'فودافون كاش', 'smartphone'], ['ip', 'إنستاباي', 'landmark']].map(([k, l, i]) => `<button type="button" ${act('set', 'payMethod', k)} class="flex flex-col items-center gap-1.5 rounded-xl border p-3 text-sm font-medium ${S.payMethod === k ? 'border-primary bg-primary-50 text-primary-700 ring-1 ring-primary' : 'border-line text-ink hover:bg-subtle'}">${ic(i, 'w-5 h-5')}${l}</button>`).join('')}</div>`)}
    <div class="grid grid-cols-2 gap-4">
      ${field('النوع', select(['دفعة مقدمة', 'دفع جلسة', 'استرداد'], 'دفعة مقدمة'))}
      ${field('تخص', select(['أي أخصائي', 'أ. هبة الشريف', 'د. أحمد سامي'], 'أي أخصائي'))}
    </div>
    ${field('ملاحظة', input('placeholder="مثال: رقم العملية في إنستاباي"'))}
  </div>`;
  return scrProfile('payments') + modal('تسجيل دفعة', body, `${btn('حفظ الدفعة', { icon: 'check', v: 'primary', attrs: act('toastgo', '#/profile/payments', 'تم تسجيل الدفعة بنجاح') })}${btn('إلغاء', { v: 'ghost', attrs: go('#/profile/payments') })}`, { back: '#/profile/payments', w: 'max-w-lg' });
}

/* ---------- Weekly follow-up ---------- */
function waPopover(f) {
  const msg = `مرحباً ${f.c.split(' ')[0]}، معك مركز بوصلة. نطمئن عليك بعد جلستك الأخيرة مع ${spec(f.s).name} بتاريخ ${f.last}. هل تحب نحجز موعدك القادم؟`;
  return `<div class="absolute z-30 top-12 left-0 w-80 rounded-xl border border-line bg-card shadow-xl p-4 flex flex-col gap-3" role="dialog" aria-label="رسالة واتساب"><div class="flex items-center justify-between"><p class="text-sm font-semibold text-ink">رسالة واتساب</p>${iconBtn('x', 'إغلاق', act('wa', '', ''), 'w-8 h-8')}</div>${textarea(msg, 5)}<p class="text-xs text-muted">من قالب الإعدادات · يمكن التعديل قبل الإرسال</p><a href="#" class="inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-green-700 text-primary-fg text-sm font-medium hover:bg-green-800">${ic('send')}فتح واتساب</a></div>`;
}

function scrFollowup() {
  const done = Object.values(S.fu).filter((v) => v === 'done').length;
  const total = 14;
  const list = FOLLOWUPS.filter((f) => S.fuFilter === 'all' || S.fu[f.id] === S.fuFilter);
  const body = `${pageHead('المتابعة الأسبوعية', `الأسبوع من السبت ${num('19/12')} إلى الجمعة ${num('25/12/2026')}`, `<div class="flex items-center">${iconBtn('chevron-right', 'الأسبوع السابق')}${iconBtn('chevron-left', 'الأسبوع التالي')}</div>`)}
  ${card(`<div class="p-5 flex flex-col sm:flex-row sm:items-center gap-4"><div class="flex-1"><p class="text-lg font-semibold text-ink">تمت متابعة ${num(done)} من ${num(total)}</p><div class="mt-3 h-3 rounded-full bg-subtle overflow-hidden border border-line" role="progressbar" aria-valuenow="${done}" aria-valuemin="0" aria-valuemax="${total}"><div class="h-full rounded-full bg-primary transition-all" style="width:${(done / total) * 100}%"></div></div></div>
    <div class="flex gap-6 text-sm">${[['pending', 'لم تتم'], ['noanswer', 'لم يرد'], ['postponed', 'مؤجلة']].map(([k, l]) => `<div><p class="text-muted">${l}</p><p class="text-xl font-bold text-ink">${num(Object.values(S.fu).filter((v) => v === k).length + (k === 'pending' ? 4 : 0))}</p></div>`).join('')}</div></div>`, 'mb-4')}
  <div class="flex flex-wrap items-center gap-3 mb-4">${seg([['all', 'الكل'], ['pending', 'لم تتم'], ['done', 'تمت'], ['noanswer', 'لم يرد'], ['postponed', 'مؤجلة']], S.fuFilter, 'fuFilter')}<div class="w-48">${select(['كل الأخصائيين', ...SPECS.filter((s) => s.active).map((s) => s.name)], '', 'aria-label="الأخصائي"')}</div></div>
  ${list.length ? `<div class="grid gap-4 lg:grid-cols-2">${list.map((f) => { const st = S.fu[f.id]; return card(`<div class="p-5 flex flex-col gap-4 ${st === 'done' ? 'opacity-75' : ''}">
    <div class="flex items-start justify-between gap-3"><div class="flex items-center gap-3">${avatar(f.c)}<div><a href="#/profile/overview" class="font-semibold text-ink hover:text-primary-700">${f.c}</a><p class="text-xs text-muted mt-0.5">آخر جلسة ${num(f.last)} · ${spec(f.s).name}</p></div></div>${chip(st)}</div>
    <p class="text-sm leading-relaxed text-ink/90 rounded-lg bg-subtle px-3 py-2">${f.sum}</p>
    <div class="flex flex-wrap items-center gap-2 relative">
      <a href="tel:${f.phone.replace(/ /g, '')}" class="inline-flex items-center gap-2 h-10 px-3 rounded-lg border border-line text-sm font-medium hover:bg-subtle">${ic('phone')}${phone(f.phone)}</a>
      <button type="button" ${act('wa', '', f.id)} class="inline-flex items-center gap-2 h-10 px-3 rounded-lg border border-line text-sm font-medium hover:bg-subtle"><span class="text-green-700">${ic('message-circle')}</span>واتساب</button>
      ${S.waOpen === f.id ? waPopover(f) : ''}
      <details class="relative"><summary class="list-none cursor-pointer inline-flex items-center gap-1 h-10 px-3 rounded-lg text-sm text-muted hover:bg-subtle">الحالة${ic('chevron-down', 'w-3.5 h-3.5')}</summary><div class="absolute z-20 top-11 right-0 w-36 rounded-xl border border-line bg-card shadow-lg p-1">${['noanswer', 'postponed', 'pending'].map((k) => `<button type="button" ${act('fu', k, f.id)} class="w-full text-right px-3 h-9 rounded-lg text-sm hover:bg-subtle">${STATUS[k][0]}</button>`).join('')}</div></details>
    </div>
    <div class="flex items-center gap-2"><input class="${inputCls} h-10 flex-1" placeholder="ملاحظة المكالمة…" aria-label="ملاحظة المتابعة">${st === 'done' ? btn('تمت', { icon: 'circle-check', v: 'success', attrs: act('fu', 'pending', f.id) }) : btn('تمت المتابعة', { icon: 'check', v: 'primary', attrs: act('fu', 'done', f.id) })}</div>`); }).join('')}</div>`
    : card(empty('party-popper', 'لا توجد متابعات بهذه الحالة', 'جرّب تغيير الفلتر لعرض باقي عملاء الأسبوع.', btn('عرض الكل', { v: 'primary', attrs: act('set', 'fuFilter', 'all') })))}`;
  return shell('followup', body);
}
