// duet-style의 공통 동작. 일반 <script>로 넣는다(모듈 아님). 필요한 것만 골라 옮겨도 된다.
//  - <head>에서 바로 실행: 첫 화면을 그리기 전에 테마를 정해 어두운 모드에서 흰 화면이 번쩍이지 않게 한다.
//  - duet.theme('system'|'light'|'dark'), duet.sheet(dialog)
//  - await duet.confirm(글, {ok, cancel, danger}) → true/false   (confirm 대신. 함수가 async가 되어야 한다)
//  - duet.toast(글)   (alert 대신 잠깐 알림. 창 위에도 뜬다. 입력 오류는 칸 아래 .error로)
//  - await duet.date('2027-04-30'|'', {title}) → 'YYYY-MM-DD' 또는 null   (기본 날짜 칸 대신 달력)
//  - duet.icon('flask', '<path d="…"/>')  없는 아이콘 더하기.   [data-close] 버튼은 그 창을 닫는다.
//  - 자동: .range의 채움, .seg에서 고른 칸이 미끄러지기, 아이콘 버튼을 길게 누르면 이름, <use href="#i-…"> 아이콘
(() => {
  const root = document.documentElement;
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function theme(choice) {
    let saved = null;
    try {
      if (choice === 'system') localStorage.removeItem('ksc2-theme');
      else if (choice) localStorage.setItem('ksc2-theme', JSON.stringify(choice));
      saved = JSON.parse(localStorage.getItem('ksc2-theme'));
    } catch (e) {}
    const chosen = choice || saved || 'system';
    const dark = chosen === 'dark' || (chosen === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    root.dataset.theme = dark ? 'dark' : 'light';
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.content = dark ? '#000000' : '#F4F4F1';
    return chosen;
  }
  try { theme(); } catch (e) { console.error(e); }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => theme());

  // 아래 시트: 쓸어내리거나 바깥을 누르면 닫는다. 열 때 첫 버튼에 초점 테두리가 생기지 않게 시트가 초점을 받는다.
  function sheet(dialog) {
    dialog.tabIndex = -1;
    const show = dialog.showModal.bind(dialog);
    dialog.showModal = () => { show(); dialog.focus({ preventScroll: true }); };
    let outside = false;
    const above = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.target === dialog && (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right);
    };
    dialog.addEventListener('pointerdown', (e) => { outside = above(e); });
    dialog.addEventListener('click', (e) => { if (outside && above(e)) dialog.close(); outside = false; });
    let from = null, pulled = 0;
    dialog.addEventListener('touchstart', (e) => {
      let n = e.target;
      while (n !== dialog && !n.scrollTop) n = n.parentElement;
      from = n === dialog && !dialog.scrollTop && !e.target.closest('input, textarea') ? e.touches[0] : null;
      pulled = 0;
    }, { passive: true });
    dialog.addEventListener('touchmove', (e) => {
      if (!from) return;
      const dy = e.touches[0].clientY - from.clientY, dx = e.touches[0].clientX - from.clientX;
      if (!pulled && (dy < 6 || Math.abs(dx) > dy)) {
        if (dy < -6 || Math.abs(dx) > 10) from = null;
        return;
      }
      e.preventDefault();
      pulled = Math.max(0, dy);
      dialog.style.transition = 'none';
      dialog.style.translate = `0 ${pulled}px`;
    }, { passive: false });
    const done = () => {
      from = null;
      dialog.style.transition = '';
      dialog.style.translate = '';
      if (pulled > Math.min(80, dialog.offsetHeight / 2)) dialog.close();
      pulled = 0;
    };
    dialog.addEventListener('touchend', done);
    dialog.addEventListener('touchcancel', done);
  }

  const fill = (bar) => bar.style.setProperty('--fill', `${((bar.value - (bar.min || 0)) / ((bar.max || 100) - (bar.min || 0))) * 100}%`);
  document.addEventListener('input', (e) => { if (e.target.matches('.range')) fill(e.target); });

  // 아이콘만 있는 버튼은 길게 누르면 aria-label을 보여 준다. 그때의 누르기는 버린다.
  let timer = 0, tip = null, held = null, x = 0, y = 0;
  const end = () => { clearTimeout(timer); const t = tip; tip = null; if (t) setTimeout(() => t.remove(), 600); };
  document.addEventListener('pointerdown', (e) => {
    held = null;
    const b = e.target.closest?.('.pill > button[aria-label], .round[aria-label]');
    if (!b || e.button !== 0) return;
    ({ clientX: x, clientY: y } = e);
    timer = setTimeout(() => {
      held = b;
      tip = document.createElement('span');
      tip.className = 'tip';
      tip.textContent = b.getAttribute('aria-label');
      (b.closest('dialog') || document.body).append(tip);
      const r = b.getBoundingClientRect(), w = tip.offsetWidth;
      tip.style.left = `${Math.min(innerWidth - w - 8, Math.max(8, r.left + r.width / 2 - w / 2))}px`;
      tip.style.top = `${r.top - tip.offsetHeight - 8}px`;
    }, 500);
  });
  document.addEventListener('pointermove', (e) => { if (Math.hypot(e.clientX - x, e.clientY - y) > 10) clearTimeout(timer); });
  for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, end);
  document.addEventListener('click', (e) => {
    if (held && held.contains(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); }
    held = null;
  }, true);

  // .seg와 .pill에서 고른 칸의 바탕이 앞 자리에서 미끄러져 온다.
  new MutationObserver((records) => {
    for (const { target, oldValue, attributeName } of records) {
      const lost = attributeName === 'aria-pressed' ? oldValue === 'true' && target.getAttribute('aria-pressed') === 'false' : oldValue != null && !target.hasAttribute('aria-current');
      const group = lost && target.closest('.seg, .pill');
      if (!group || still()) continue;
      const now = group.querySelector(attributeName === 'aria-pressed' ? '[aria-pressed=true]' : '[aria-current]');
      if (!now) continue;
      const a = target.getBoundingClientRect(), b = now.getBoundingClientRect();
      if (a.width && b.width) now.animate([{ translate: `${a.left - b.left}px ${a.top - b.top}px`, width: `${a.width}px` }, { translate: '0px 0px', width: `${b.width}px` }], { duration: 280, easing: 'cubic-bezier(.3,.9,.3,1)', pseudoElement: '::before' });
    }
  }).observe(root, { subtree: true, attributeFilter: ['aria-pressed', 'aria-current'], attributeOldValue: true });

  // 24px 선 아이콘. <svg class="icon" aria-hidden="true"><use href="#i-back"/></svg>
  // 여기 없는 것은 같은 규칙(24 칸, 선 1.75, 둥근 끝, 채움 없음)으로 그린다. 켜진 상태는 안을 채운 -on 그림을 둔다.
  const ICONS = {
    back: '<path d="M15 5l-7 7 7 7"/>', minus: '<path d="M5 12h14"/>', alert: '<path d="M12 4 3 20h18zM12 10v4M12 17h.010"/>', chevron: '<path d="M9 5l7 7-7 7"/>', up: '<path d="M5 15l7-7 7 7"/>', down: '<path d="M5 9l7 7 7-7"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
    more: '<path d="M5 12h.010M12 12h.010M19 12h.010" stroke-width="3"/>', search: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500 20 20"/>',
    settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    list: '<path d="M4 6h16M4 12h16M4 18h10"/>', lines: '<path d="M4 5h16M4 9.700h16M4 14.300h16M4 19h16"/>',
    grid: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>', home: '<path d="M4 11l8-7 8 7M6 9.500V20h12V9.500"/>',
    clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>', chart: '<path d="M5 20V11M12 20V5M19 20v-7"/>',
    calendar: '<path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5"/>', user: '<circle cx="12" cy="8.500" r="3.500"/><path d="M5 20c1-4 4-5.500 7-5.500s6 1.500 7 5.500"/>',
    star: '<path d="M12 4l2.400 5 5.600.700-4.100 3.800 1.100 5.500-5-2.800-5 2.800 1.100-5.500L4 9.700 9.600 9z"/>',
    'star-on': '<path d="M12 4l2.400 5 5.600.700-4.100 3.800 1.100 5.500-5-2.800-5 2.800 1.100-5.500L4 9.700 9.600 9z" fill="currentColor"/>',
    bookmark: '<path d="M6 4h12v17l-6-4-6 4z"/>', 'bookmark-on': '<path d="M6 4h12v17l-6-4-6 4z" fill="currentColor"/>',
    rename: '<path d="M5 19v-4L15.500 4.500l4 4L9 19zM13.500 6.500l4 4"/>', trash: '<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/>',
    copy: '<path d="M9 9h11v11H9zM15 9V4H4v11h5"/>', share: '<path d="M12 15V4M8 8l4-4 4 4M5 12v8h14v-8"/>',
    download: '<path d="M12 4v11M8 11l4 4 4-4M5 20h14"/>', info: '<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5M12 8h.010"/>',
    return: '<path d="M9 7l-5 5 5 5M4 12h10a5 5 0 0 1 5 5v1"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400"/>',
    moon: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>',
  };
  // 코드에서 만드는 창. 닫히면 지운다.
  function make(html, cls) {
    const d = document.createElement('dialog');
    d.className = cls ? `sheet ${cls}` : 'sheet';
    d.innerHTML = html;
    document.body.append(d);
    sheet(d);
    d.addEventListener('close', () => setTimeout(() => d.remove(), 300));
    return d;
  }
  const closed = (d, value) => new Promise((resolve) => { d.addEventListener('close', () => resolve(value())); d.showModal(); });

  function confirm(message, { ok = '확인', cancel = '취소', danger = false } = {}) {
    const d = make('<p class="ask"></p><form method="dialog" class="actions"><button class="btn" value="no"></button><button value="yes"></button></form>');
    const [no, yes] = d.querySelectorAll('button');
    d.querySelector('.ask').textContent = message;
    d.setAttribute('aria-label', message);
    no.textContent = cancel;
    yes.textContent = ok;
    yes.className = danger ? 'btn danger' : 'btn primary';
    return closed(d, () => d.returnValue === 'yes');  // Esc, 바깥 누르기, 쓸어내리기는 모두 아니오
  }

  let gone = 0;
  function toast(text, ms = 2200) {
    let t = document.querySelector('.toast');
    if (!t) { t = document.createElement('p'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
    t.textContent = text;
    if (t.showPopover) { t.popover = 'manual'; if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); }  // 열린 창보다 위에
    clearTimeout(gone);
    gone = setTimeout(() => { if (t.matches('[popover]:popover-open')) t.hidePopover(); t.removeAttribute('popover'); t.textContent = ''; }, ms);
  }

  function date(value, { title = '날짜 고르기' } = {}) {
    const lang = document.documentElement.lang || 'ko';
    const fmt = (o, d) => new Intl.DateTimeFormat(lang, o).format(d);
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const today = new Date(), chosen = /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? value : '';
    let month = chosen ? new Date(`${chosen}T00:00`) : new Date(today);
    month.setDate(1);
    const step = (unit, name) => `<span class="step"><button type="button" data-${unit}="-1" aria-label="이전 ${name}">−</button><output></output><button type="button" data-${unit}="1" aria-label="다음 ${name}">+</button></span>`;
    const d = make(`<div class="cal-head">${step('y', '해')}${step('m', '달')}</div><div class="cal-grid"></div><form method="dialog" class="actions"><button class="btn" value="">닫기</button></form>`, 'cal');
    d.setAttribute('aria-label', title);
    const grid = d.querySelector('.cal-grid');
    let picked = null;
    const draw = () => {
      const [year, mon] = d.querySelectorAll('output');
      year.textContent = fmt({ year: 'numeric' }, month);
      mon.textContent = fmt({ month: 'short' }, month);
      const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
      // 2023-01-01은 일요일
      grid.innerHTML = [0, 1, 2, 3, 4, 5, 6].map((i) => `<span>${fmt({ weekday: 'narrow' }, new Date(2023, 0, 1 + i))}</span>`).join('') + '<i></i>'.repeat(month.getDay()) +
        Array.from({ length: days }, (_, i) => {
          const day = new Date(month.getFullYear(), month.getMonth(), i + 1), v = iso(day);
          return `<button type="button" data-v="${v}" aria-label="${fmt({ dateStyle: 'long' }, day)}" aria-pressed="${v === chosen}"${v === iso(today) ? ' aria-current="date"' : ''}>${i + 1}</button>`;
        }).join('');
    };
    d.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.v) { picked = b.dataset.v; d.close(); }
      else if (b.dataset.y) { month.setFullYear(month.getFullYear() + +b.dataset.y); draw(); }
      else if (b.dataset.m) { month.setMonth(month.getMonth() + +b.dataset.m); draw(); }
    });
    draw();
    return closed(d, () => picked);
  }

  function icon(name, body) {
    ICONS[name] = body;
    const box = document.querySelector('#duet-icons');
    if (box) box.insertAdjacentHTML('beforeend', `<symbol id="i-${name}" viewBox="0 0 24 24">${body}</symbol>`);
  }

  document.addEventListener('click', (e) => { e.target.closest?.('[data-close]')?.closest('dialog')?.close(); });
  if (window.visualViewport) {
    const kb = () => root.style.setProperty('--kb', `${Math.max(0, Math.round(innerHeight - visualViewport.height - visualViewport.offsetTop))}px`);
    visualViewport.addEventListener('resize', kb);
    visualViewport.addEventListener('scroll', kb);
  }

  const ready = () => {
    const box = document.createElement('div');
    box.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" id="duet-icons" style="display:none">${Object.entries(ICONS).map(([name, body]) => `<symbol id="i-${name}" viewBox="0 0 24 24">${body}</symbol>`).join('')}</svg>`;
    document.body.prepend(box.firstChild);
    document.querySelectorAll('.range').forEach(fill);
    document.querySelectorAll('dialog.sheet').forEach(sheet);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();

  window.duet = { theme, sheet, fill, confirm, toast, date, icon };
})();
