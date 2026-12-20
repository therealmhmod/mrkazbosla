const { SPECS, SERVICES, CLIENTS, TODAY, WEEK_DAYS, WEEK_APPTS, FOLLOWUPS, LEDGER, BRANCHES } = window.DATA;

const S = {
  zoom: 1,
  tf: { attended: true, noshow: true, assess: true, pay: true, follow: true },
  tlView: 'map',
  payMode: 'balance',
  attAssess: false,
  isChild: true,
  calSpec: { s1: true, s2: true, s3: true, s4: true },
  waOpen: null,
  fu: Object.fromEntries(FOLLOWUPS.map((f) => [f.id, f.st])),
  fuFilter: 'all',
  repeat: true,
  range: 'month',
  svcActive: Object.fromEntries(SERVICES.map((s) => [s.id, s.active])),
  payMethod: 'cash',
};

const fmt = (n) => Math.abs(n).toLocaleString('en-US');
const ic = (n, c = 'w-4 h-4') => `<i data-lucide="${n}" class="${c} shrink-0" aria-hidden="true"></i>`;
const num = (v, c = '') => `<span dir="ltr" class="tabular-nums ${c}">${v}</span>`;
const phone = (p) => `<span dir="ltr" class="tabular-nums whitespace-nowrap">${p}</span>`;
const money = (n, c = '') => `<span class="whitespace-nowrap ${c}"><span dir="ltr" class="tabular-nums">${n < 0 ? '-' : ''}${fmt(n)}</span> ج.م</span>`;
const spec = (id) => SPECS.find((s) => s.id === id);
const initials = (name) => name.replace(/^(د\.|أ\.)\s*/, '').split(' ').slice(0, 2).map((w) => w[0]).join(' ');

const STATUS = {
  attended: ['حضر', 'bg-green-50 text-green-700 ring-green-600/20'],
  scheduled: ['مجدول', 'bg-blue-50 text-blue-700 ring-blue-600/20'],
  noshow: ['لم يحضر', 'bg-red-50 text-red-700 ring-red-600/20'],
  cancelled: ['ملغي', 'bg-stone-100 text-stone-600 ring-stone-500/20'],
  pending: ['لم تتم', 'bg-amber-50 text-amber-800 ring-amber-600/25'],
  done: ['تمت', 'bg-green-50 text-green-700 ring-green-600/20'],
  noanswer: ['لم يرد', 'bg-orange-50 text-orange-700 ring-orange-600/20'],
  postponed: ['مؤجلة', 'bg-stone-100 text-stone-600 ring-stone-500/20'],
  active: ['نشط', 'bg-green-50 text-green-700 ring-green-600/20'],
  paused: ['متوقف', 'bg-stone-100 text-stone-600 ring-stone-500/20'],
  new: ['جديد', 'bg-blue-50 text-blue-700 ring-blue-600/20'],
  ongoing: ['مستمر', 'bg-green-50 text-green-700 ring-green-600/20'],
  ended: ['انتهى', 'bg-stone-100 text-stone-600 ring-stone-500/20'],
};
const STATUS_HEX = { attended: '#15803D', scheduled: '#1D4ED8', noshow: '#B91C1C', cancelled: '#78716C' };

const chip = (k, extra = '') => {
  const [label, cls] = STATUS[k];
  return `<span class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset whitespace-nowrap ${cls} ${extra}"><span class="w-1.5 h-1.5 rounded-full bg-current"></span>${label}</span>`;
};

const BTN = {
  primary: 'bg-primary text-primary-fg hover:bg-primary-700 shadow-sm',
  accent: 'bg-accent text-ink hover:bg-accent-600',
  outline: 'bg-card text-ink border border-line hover:bg-subtle',
  ghost: 'text-ink hover:bg-subtle',
  soft: 'bg-primary-50 text-primary-700 hover:bg-primary-100',
  danger: 'bg-red-600 text-primary-fg hover:bg-red-700',
  dangerSoft: 'bg-red-50 text-red-700 hover:bg-red-100',
  success: 'bg-green-50 text-green-700 hover:bg-green-100',
};
const btn = (label, { icon, v = 'outline', size = 'md', attrs = '', cls = '' } = {}) => {
  const sz = { sm: 'h-8 px-3 text-xs gap-1.5', md: 'h-10 px-4 text-sm gap-2', lg: 'h-12 px-5 text-base gap-2' }[size];
  return `<button type="button" class="inline-flex items-center justify-center rounded-lg font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-50 ${sz} ${BTN[v]} ${cls}" ${attrs}>${icon ? ic(icon, size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4') : ''}${label}</button>`;
};
const iconBtn = (icon, label, attrs = '', cls = '') =>
  `<button type="button" aria-label="${label}" title="${label}" class="inline-flex items-center justify-center w-10 h-10 rounded-lg text-muted hover:bg-subtle hover:text-ink ${cls}" ${attrs}>${ic(icon, 'w-5 h-5')}</button>`;

const go = (h) => `data-go="${h}"`;
const act = (a, k = '', v = '') => `data-act="${a}" data-k="${k}" data-v="${v}"`;

const card = (body, cls = '') => `<section class="rounded-xl border border-line bg-card ${cls}">${body}</section>`;
const cardHead = (title, right = '', sub = '') =>
  `<div class="flex items-center justify-between gap-4 px-5 pt-5 pb-3"><div><h2 class="text-base font-semibold text-ink">${title}</h2>${sub ? `<p class="text-sm text-muted mt-0.5">${sub}</p>` : ''}</div>${right}</div>`;

const inputCls = 'h-11 w-full rounded-lg border border-line bg-card px-3 text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary';
const input = (attrs = '', cls = '') => `<input class="${inputCls} ${cls}" ${attrs}>`;
const select = (opts, sel = '', attrs = '') =>
  `<div class="relative"><select class="${inputCls} appearance-none pl-9" ${attrs}>${opts.map((o) => `<option ${o === sel ? 'selected' : ''}>${o}</option>`).join('')}</select><span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">${ic('chevron-down')}</span></div>`;
const field = (label, control, { hint = '', error = '', req = false, id = '' } = {}) =>
  `<div class="flex flex-col gap-1.5"><label class="text-sm font-medium text-ink" ${id ? `for="${id}"` : ''}>${label}${req ? ' <span class="text-red-600">*</span>' : ''}</label>${control}${error ? `<p class="flex items-center gap-1 text-xs text-red-600">${ic('circle-alert', 'w-3.5 h-3.5')}${error}</p>` : hint ? `<p class="text-xs text-muted">${hint}</p>` : ''}</div>`;
const textarea = (val = '', rows = 4, attrs = '') =>
  `<textarea rows="${rows}" class="w-full rounded-lg border border-line bg-card p-3 text-sm leading-relaxed text-ink focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary" ${attrs}>${val}</textarea>`;
const toggle = (on, attrs = '', label = '') =>
  `<button type="button" role="switch" aria-checked="${on}" aria-label="${label}" class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${on ? 'bg-primary' : 'bg-stone-300'}" ${attrs}><span class="inline-block h-5 w-5 rounded-full bg-card shadow transition-transform ${on ? '-translate-x-5' : '-translate-x-0.5'}"></span></button>`;
const seg = (items, cur, key) =>
  `<div class="inline-flex rounded-lg bg-subtle p-1 border border-line">${items.map(([v, l, i]) => `<button type="button" class="inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-sm font-medium ${cur === v ? 'bg-card text-ink shadow-sm' : 'text-muted hover:text-ink'}" ${key.startsWith('#') ? go(key + v) : act('set', key, v)}>${i ? ic(i, 'w-4 h-4') : ''}${l}</button>`).join('')}</div>`;

const avatar = (name, color = '#9A7208', size = 'w-9 h-9 text-xs') =>
  `<span class="inline-flex ${size} items-center justify-center rounded-full font-semibold shrink-0" style="background:${color}1A;color:${color}">${initials(name)}</span>`;
const specTag = (id) => {
  const s = spec(id);
  return `<span class="inline-flex items-center gap-1.5 text-sm text-ink whitespace-nowrap"><span class="w-2 h-2 rounded-full" style="background:${s.color}"></span>${s.name}</span>`;
};

const th = (cols) => `<thead><tr class="text-right text-xs font-medium text-muted border-b border-line bg-subtle/60">${cols.map((c) => `<th scope="col" class="px-4 py-3 font-medium whitespace-nowrap">${c}</th>`).join('')}</tr></thead>`;
const tdc = 'px-4 py-3 align-middle';

const pageHead = (title, sub, actions = '') =>
  `<div class="flex flex-wrap items-end justify-between gap-4 mb-6"><div><h1 class="text-2xl font-bold text-ink text-balance">${title}</h1>${sub ? `<p class="text-sm text-muted mt-1">${sub}</p>` : ''}</div><div class="flex flex-wrap items-center gap-2">${actions}</div></div>`;

const tabs = (items, cur, base) =>
  `<nav class="flex gap-1 border-b border-line overflow-x-auto" aria-label="تبويبات">${items.map(([v, l, i]) => `<a href="${base}${v}" class="inline-flex items-center gap-2 px-4 h-11 text-sm font-medium border-b-2 -mb-px whitespace-nowrap ${cur === v ? 'border-primary text-primary-700' : 'border-transparent text-muted hover:text-ink'}">${i ? ic(i) : ''}${l}</a>`).join('')}</nav>`;

const modal = (title, body, footer, { back = '#/dashboard', w = 'max-w-xl', sub = '' } = {}) =>
  `<div class="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-ink/40 p-4 overflow-y-auto" role="dialog" aria-modal="true" aria-label="${title}">
    <div class="w-full ${w} rounded-2xl bg-card shadow-xl border border-line my-8">
      <div class="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-line"><div><h2 class="text-lg font-semibold text-ink">${title}</h2>${sub ? `<p class="text-sm text-muted mt-0.5">${sub}</p>` : ''}</div>${iconBtn('x', 'إغلاق', go(back), '-mt-1 -ml-2')}</div>
      <div class="px-6 py-5">${body}</div>
      <div class="flex items-center justify-start gap-2 px-6 py-4 border-t border-line bg-subtle/60 rounded-b-2xl">${footer}</div>
    </div></div>`;

const drawer = (title, body, footer, { back = '#/calendar/week', w = 'w-full max-w-md', sub = '' } = {}) =>
  `<div class="fixed inset-0 z-50 bg-ink/30" ${go(back)}></div>
  <aside class="fixed inset-y-0 left-0 z-50 ${w} flex flex-col bg-card shadow-2xl border-r border-line" role="dialog" aria-modal="true" aria-label="${title}">
    <div class="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-line"><div><h2 class="text-lg font-semibold text-ink">${title}</h2>${sub ? `<p class="text-sm text-muted mt-0.5">${sub}</p>` : ''}</div>${iconBtn('x', 'إغلاق', go(back), '-mt-1 -ml-2')}</div>
    <div class="flex-1 overflow-y-auto px-6 py-5">${body}</div>
    <div class="flex items-center gap-2 px-6 py-4 border-t border-line bg-subtle/60">${footer}</div>
  </aside>`;

const empty = (icon, title, text, action = '') =>
  `<div class="flex flex-col items-center justify-center text-center gap-3 px-6 py-12"><span class="inline-flex w-14 h-14 items-center justify-center rounded-2xl bg-primary-50 text-primary">${ic(icon, 'w-7 h-7')}</span><h3 class="text-base font-semibold text-ink">${title}</h3><p class="text-sm text-muted max-w-sm leading-relaxed text-pretty">${text}</p>${action}</div>`;

const compass = (size = 'w-9 h-9') =>
  `<span class="inline-flex ${size} items-center justify-center rounded-xl bg-primary text-primary-fg">${ic('compass', 'w-5 h-5')}</span>`;

window.toast = (msg, kind = 'success') => {
  const wrap = document.getElementById('toasts');
  const el = document.createElement('div');
  const k = { success: ['circle-check', 'text-green-700'], error: ['circle-x', 'text-red-600'], info: ['info', 'text-blue-700'] }[kind];
  el.className = 'pointer-events-auto flex items-center gap-3 rounded-xl border border-line bg-card px-4 py-3 shadow-lg text-sm text-ink toast-in';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span class="${k[1]}">${ic(k[0], 'w-5 h-5')}</span><span>${msg}</span>`;
  wrap.appendChild(el);
  window.lucide && lucide.createIcons();
  setTimeout(() => el.remove(), 3200);
};
