const BOARD = [
  ['#/login', '1 · الدخول'], ['#/dashboard', '2 · الرئيسية'], ['#/clients', '3 · العملاء'], ['#/profile/overview', '4 · ملف العميل'],
  ['#/profile/timeline', '5 · المسار'], ['#/client-new', '6 · نموذج عميل'], ['#/calendar/week', '7 · التقويم'], ['#/calendar/week/w7', '7ب · تفاصيل موعد'],
  ['#/new-appointment', '8 · موعد جديد'], ['#/attendance', '9 · تسجيل حضور'], ['#/add-payment', '10 · المدفوعات ودفعة'], ['#/followup', '11 · المتابعة'],
  ['#/specialist/services', '12 · الأخصائي'], ['#/specialist/statement', '13 · كشف الحساب'], ['#/services', '14 · الخدمات'], ['#/finance/today', '15 · المالية'],
  ['#/settings', '16 · الإعدادات'], ['#/mobile', 'الجوال'], ['#/components', 'المكونات والألوان'], ['#/states', 'الحالات'],
];

function route() {
  const p = (location.hash || '#/dashboard').slice(2).split('/');
  switch (p[0]) {
    case 'login': return scrLogin();
    case 'clients': return scrClients();
    case 'profile': return scrProfile(p[1] || 'overview');
    case 'client-new': return scrClientForm();
    case 'calendar': return scrCalendar(p[1] || 'week', p[2]);
    case 'new-appointment': return scrNewAppt();
    case 'attendance': return scrAttendance();
    case 'add-payment': return scrAddPayment();
    case 'followup': return scrFollowup();
    case 'specialists': return scrSpecialists();
    case 'specialist': return scrSpecialist(p[1] || 'info', p[2]);
    case 'services': return scrServices(p[1]);
    case 'finance': return scrFinance(p[1] || 'today');
    case 'settings': return scrSettings();
    case 'mobile': return scrMobile();
    case 'components': return scrComponents();
    case 'states': return scrStates();
    default: return scrDashboard();
  }
}

function board() {
  const cur = location.hash || '#/dashboard';
  return `<div class="flex items-center gap-3 px-4 py-2 overflow-x-auto"><span class="text-xs font-semibold text-primary-100 whitespace-nowrap">ملف التصميم</span>${BOARD.map(([h, l]) => `<a href="${h}" class="whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ${cur === h ? 'bg-accent text-ink' : 'text-primary-50 hover:bg-primary-fg/10'}">${l}</a>`).join('')}</div>`;
}

function render(keepScroll = false) {
  const y = window.scrollY;
  document.getElementById('board').innerHTML = board();
  document.getElementById('app').innerHTML = route();
  window.lucide && lucide.createIcons();
  if (keepScroll) window.scrollTo(0, y);
}

window.addEventListener('hashchange', () => { S.waOpen = null; render(); window.scrollTo(0, 0); });

document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-go]');
  if (g) { e.preventDefault(); location.hash = g.dataset.go; return; }
  const t = e.target.closest('[data-act]');
  if (!t) {
    document.querySelectorAll('details[open][data-menu]').forEach((d) => { if (!d.contains(e.target)) d.removeAttribute('open'); });
    return;
  }
  const { act: a, k, v } = t.dataset;
  if (t.tagName === 'LABEL') e.preventDefault();
  switch (a) {
    case 'set': S[k] = v; break;
    case 'tog': S[k] = !S[k]; break;
    case 'tf': S.tf[k] = !S.tf[k]; break;
    case 'cal': S.calSpec[k] = !S.calSpec[k]; break;
    case 'svc': S.svcActive[k] = !S.svcActive[k]; break;
    case 'zoom': S.zoom = Math.min(1.6, Math.max(0.6, +(S.zoom + 0.2 * +v).toFixed(1))); break;
    case 'wa': S.waOpen = S.waOpen === v ? null : v || null; break;
    case 'fu': S.fu[v] = k; if (k === 'done') toast('تم تسجيل المتابعة'); break;
    case 'toast': toast(v, k === 'error' ? 'error' : 'success'); return;
    case 'toastgo': toast(v); location.hash = k; return;
    case 'print': window.print(); return;
    case 'csv': {
      const rows = [['التاريخ', 'العميل', 'الخدمة', 'السعر', 'حصة الأخصائي'], ...STMT];
      const blob = new Blob(['\uFEFF' + rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
      const a2 = document.createElement('a'); a2.href = URL.createObjectURL(blob); a2.download = 'كشف-حساب-منى-عادل.csv'; a2.click();
      toast('تم تصدير الملف'); return;
    }
    default: return;
  }
  render(true);
});

render();
