/* BleauRadar · app.js — start-up, the guest finder, search, settings, weather and the clock. */
'use strict';
(function (BR) {
  const { esc } = BR;
  const $ = s => document.querySelector(s), $$ = s => Array.from(document.querySelectorAll(s));
  const SKEY = 'br.settings.v1';

  /* ---------- settings (this computer only) ---------- */
  BR.settings = { bravo: '', name: '', party: 2, time: '19:00' };
  const loadSettings = () => { try { Object.assign(BR.settings, JSON.parse(localStorage.getItem(SKEY) || '{}')); } catch (e) { /* private window */ } };
  const saveSettings = () => { try { localStorage.setItem(SKEY, JSON.stringify(BR.settings)); } catch (e) { /* private window */ } };

  let toastT;
  BR.toast = msg => {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    requestAnimationFrame(() => t.classList.add('show'));
    clearTimeout(toastT);
    toastT = setTimeout(() => { t.classList.remove('show'); setTimeout(() => { t.hidden = true; }, 250); }, 3200);
  };

  /* ---------- the guest finder ---------- */
  BR.F = { from: '', to: '', sel: '', span: '3', when: '3', guests: new Set(), gAll: false, cat: '', prop: '', area: '', price: '', age: '', fb: false, top: false, bravo: false, sort: 'risk' };
  BR.din = { meal: '', kind: '', cuisine: '', special: '', date: '', time: '', party: 0 };
  BR.entCat = ''; BR.attrCat = ''; BR.newsTab = '';
  function setRange(from, to, span, when) {
    const F = BR.F, T = BR.today();
    if (from < T) from = T;
    if (to < from) to = from;
    if (BR.diffDays(from, to) > 120) to = BR.addDays(from, 120);
    F.from = from; F.to = to; F.span = span || 'custom'; F.when = when || '';
    if (!(F.sel >= from && F.sel <= to)) F.sel = from;
    BR.refresh();
  }
  BR.setRange = setRange;
  function whenRange(k) {
    const T = BR.today(), wd = BR.dow(T);
    if (k === 'today') return [T, T, 'day'];
    if (k === 'tomorrow') { const d = BR.addDays(T, 1); return [d, d, 'day']; }
    if (k === '3') return [T, BR.addDays(T, 2), '3'];
    if (k === 'weekend') {
      if (wd === 0) return [T, T, 'custom'];
      const fri = wd >= 5 ? T : BR.addDays(T, 5 - wd), sun = BR.addDays(T, wd === 6 ? 1 : wd === 5 ? 2 : 7 - wd);
      return [fri, sun, 'custom'];
    }
    if (k === '7') return [T, BR.addDays(T, 6), 'week'];
    if (k === 'month') return [T, BR.monthEnd(T), 'month'];
    const a = BR.addDays(BR.monthEnd(T), 1); return [a, BR.monthEnd(a), 'month'];   // next month
  }
  function calView(v) {
    const a = BR.F.from;
    if (v === 'day') setRange(a, a, 'day');
    else if (v === '3') setRange(a, BR.addDays(a, 2), '3');
    else if (v === 'week') setRange(a, BR.addDays(a, 6), 'week');
    else setRange(a, BR.monthEnd(a), 'month');
  }
  function calShift(dir) {
    const F = BR.F, n = BR.diffDays(F.from, F.to) + 1;
    if (F.span === 'month') {
      const a = dir > 0 ? BR.addDays(BR.monthEnd(F.from), 1) : BR.addDays(F.from.slice(0, 8) + '01', -1).slice(0, 8) + '01';
      setRange(a, BR.monthEnd(a), 'month');
    } else setRange(BR.addDays(F.from, dir * n), BR.addDays(F.to, dir * n), F.span);
  }
  function buildFinder() {
    $('#guest-chips').innerHTML = BR.GUESTS.map(g => BR.chip(g[0], g[1], null, false, 'guest')).join('');
    $('#f-cat').innerHTML = '<option value="">All show types</option>' + BR.CATS.map(c => '<option value="' + c[0] + '">' + esc(c[1]) + '</option>').join('');
    $('#f-prop').innerHTML = '<option value="">All resorts &amp; venues</option>' + BR.AREAS.map(a => {
      const ps = BR.PROPS.filter(p => p[1] === a);
      return ps.length ? '<optgroup label="' + esc(a) + '">' + ps.map(p => '<option value="' + esc(p[0]) + '">' + esc(p[0]) + '</option>').join('') + '</optgroup>' : '';
    }).join('');
    $('#f-area').innerHTML = '<option value="">All areas</option>' + BR.AREAS.map(a => '<option>' + esc(a) + '</option>').join('');
  }
  function syncFinder() {
    const F = BR.F;
    $('#f-from').value = F.from; $('#f-to').value = F.to; $('#f-from').min = BR.today(); $('#f-to').min = F.from;
    $$('[data-chip="when"]').forEach(c => c.classList.toggle('on', c.dataset.v === F.when));
    $$('[data-chip="guest"]').forEach(c => c.classList.toggle('on', F.guests.has(c.dataset.v)));
    $('#f-cat').value = F.cat; $('#f-prop').value = F.prop; $('#f-area').value = F.area; $('#f-price').value = F.price; $('#f-age').value = F.age;
    $('#f-fb').checked = F.fb; $('#f-top').checked = F.top; $('#f-bravo').checked = F.bravo; $('#f-gall').checked = F.gAll;
    const n = (F.guests.size ? 1 : 0) + ['cat', 'prop', 'area', 'price', 'age', 'fb', 'top', 'bravo'].filter(k => F[k]).length;
    $('#f-count').textContent = n ? n + ' filter' + (n === 1 ? '' : 's') + ' on' : '';
    $('#f-reset').hidden = !n;
  }
  BR.refresh = function () {
    const F = BR.F;
    BR.cur = BR.occ.filter(o => BR.passEv(o, F));
    BR.curByDay = new Map();
    BR.cur.forEach(o => { if (!BR.curByDay.has(o.d)) BR.curByDay.set(o.d, []); BR.curByDay.get(o.d).push(o); });
    syncFinder();
    BR.renderSummary(); BR.renderGlance(); BR.renderRows(); BR.renderCalendar();
    BR.renderEnt(); BR.renderAdults(); BR.renderAttr(); BR.renderDining(); BR.renderResorts();
  };

  /* ---------- search ---------- */
  const APOS = /[’'‘`]/g;          // "drais" finds Drai's, "gilleys" finds Gilley's
  function buildIndex() {
    const idx = [];
    BR.byKey.forEach((occs, k) => {
      const o = occs[0], best = occs.reduce((a, b) => b.score > a.score ? b : a);
      idx.push({ type: 'Shows & events', ref: 'k:' + k, t: o.t, fb: !!o.fb, top: !!o.top, score: best.score,
        sub: BR.venueTxt(o) + ' · next ' + BR.fmtDay(o.d) + (occs.length > 1 ? ' · ' + occs.length + ' dates' : ''),
        hay: BR.fold([o.t, o.v, o.h, o.prop, BR.catLabel(o.cat), (o.tags || []).join(' '), (o.feat || []).join(' ')].join(' ')) });
    });
    ((BR.D.guide && BR.D.guide.shows) || []).forEach(s => {
      if (BR.byKey.has('g:' + s.id)) return;
      idx.push({ type: 'Shows & events', ref: 'g:' + s.id, t: s.t, fb: BR.isFBVenue(s.v + ' ' + s.h), top: true, score: 0, sub: s.v + ' · ' + s.h + ' · on the desk guide',
        hay: BR.fold([s.t, s.v, s.h, (s.tags || []).join(' ')].join(' ')) });
    });
    ((BR.D.attractions && BR.D.attractions.items) || []).forEach(a => idx.push({ type: 'Attractions & activities', ref: 'a:' + a.id, t: a.n, fb: !!a.fb, top: !!a.top,
      sub: [BR.ACAT[a.cat], a.h && a.h !== a.n ? a.h : '', a.area].filter(Boolean).join(' · '),
      hay: BR.fold([a.n, a.h, a.area, BR.ACAT[a.cat], (a.tags || []).join(' '), a.note].join(' ')) }));
    ((BR.D.dining && BR.D.dining.items) || []).forEach(r => idx.push({ type: 'Dining & bars', ref: 'r:' + r.id, t: r.n, fb: !!r.fb, top: !!r.top,
      sub: [(r.cuisine || []).join(', '), r.h && r.h !== r.n ? r.h : r.area, r.price].filter(Boolean).join(' · '),
      hay: BR.fold([r.n, r.h, r.area, (r.cuisine || []).join(' '), (r.tags || []).join(' '), r.chef, (r.meal || []).join(' '), BR.KIND[r.kind]].join(' ')) }));
    idx.forEach(x => { x.hay = x.hay.replace(APOS, ''); });
    BR.sIdx = idx;
  }
  function runSearch(q) {
    const box = $('#qres'), words = BR.fold(q).replace(APOS, '').split(/\s+/).filter(Boolean);
    if (!words.length) { closeSearch(); return; }
    const phrase = words.join(' '), res = BR.sIdx.filter(x => words.every(w => x.hay.includes(w)));
    // a name typed in full or a whole word of it comes first ("ka" puts KÀ before Kaskade), then Fontainebleau, then the rest
    const bare = s => BR.fold(s).replace(APOS, '').replace(/[^a-z0-9+]+/g, ' ').trim(), pb = bare(phrase);
    res.forEach(x => { const t = bare(x.t); x.sw = !pb ? 0 : t === pb ? 3 : (' ' + t + ' ').includes(' ' + pb + ' ') ? 2 : t.startsWith(pb) || pb.split(' ').every(w => t.includes(w)) ? 1 : 0; });
    res.sort((a, b) => ((b.sw >= 2) - (a.sw >= 2)) || (b.fb - a.fb) || (b.sw - a.sw) || ((b.score || 0) - (a.score || 0)) || a.t.localeCompare(b.t));
    let html = '';
    ['Shows & events', 'Attractions & activities', 'Dining & bars'].forEach(g => {
      const r = res.filter(x => x.type === g); if (!r.length) return;
      html += '<div class="qg"><div class="qg-h">' + g + ' <span>' + r.length + '</span></div>' + r.slice(0, 12).map(x => '<button type="button" class="qr' + (x.fb ? ' fb' : x.top ? ' top' : '') +
        '" data-open="' + esc(x.ref) + '"><b>' + (x.fb ? BR.icon('star') + ' ' : '') + esc(x.t) + '</b><span>' + esc(x.sub) + '</span></button>').join('') +
        (r.length > 12 ? '<div class="qmore">+' + (r.length - 12) + ' more: add a word to narrow it down</div>' : '') + '</div>';
    });
    box.innerHTML = html || '<div class="qnone">No matches for “' + esc(q) + '”</div>';
    box.hidden = false;
  }
  function closeSearch() { const b = $('#qres'); if (b) { b.hidden = true; } }

  /* ---------- settings window ---------- */
  function openSettings() {
    const S = BR.settings, note = (BR.D.config && BR.D.config.bravo && BR.D.config.bravo.note) || '';
    BR.openModal('<div class="m-head"><div class="eyebrow">Settings</div><h3>Desk settings</h3><div class="m-venue">Saved in this browser on this computer only</div></div>' +
      '<form class="pick settings" id="set-form"><label class="full">BRAVO booking link<input type="url" name="bravo" value="' + esc(S.bravo || '') +
      '" placeholder="https://… (put {q} where the show name goes)"><small>' + esc(note) + '</small></label>' +
      '<label>Your name, to sign itineraries<input type="text" name="nm" value="' + esc(S.name || '') + '" autocomplete="off"></label>' +
      '<label>Default party size<input type="number" name="party" min="1" max="40" value="' + esc(S.party || 2) + '"></label>' +
      '<label>Default dinner time<input type="time" name="time" step="900" value="' + esc(S.time || '19:00') + '"></label>' +
      '<div class="full pick-acts"><button type="submit" class="btn gold">Save settings</button><button type="button" class="btn ghost" data-act="close">Cancel</button></div></form>', 'small');
    $('#set-form').addEventListener('submit', e => {
      e.preventDefault();
      const f = e.target.elements;
      S.bravo = f.namedItem('bravo').value.trim(); S.name = f.namedItem('nm').value.trim();
      S.party = Math.max(1, parseInt(f.namedItem('party').value, 10) || 2); S.time = f.namedItem('time').value || '19:00';
      saveSettings(); BR.closeModal(); BR.refresh(); BR.renderOnsale(); BR.toast('Settings saved');
    });
  }

  /* ---------- clicks, keys and controls ---------- */
  function addRef(ref) {
    const t = ref.slice(0, 1), id = ref.slice(2);
    if (t === 'o') {
      const o = BR.byId.get(id); if (!o) return;
      const item = BR.itemFromOcc(o);
      if (o.times.length > 1) BR.pickAdd(item, { date: o.d, times: o.times, fixedDate: true });
      else BR.itinAdd(Object.assign(item, { date: o.d, time: BR.to24(o.times[0] || '') }));
    } else if (t === 'k') BR.openKey(id);
    else if (t === 'a') { const a = BR.attrById.get(id); if (a) BR.pickAdd(BR.itemFromAttr(a), { date: BR.F.sel || BR.F.from, time: '' }); }
    else if (t === 'r') { const r = BR.dinById.get(id); if (r) { const p = BR.resParams(); BR.pickAdd(BR.itemFromDin(r), { date: p.d, time: p.tm }); } }
  }
  async function bravoCopy(name) {
    try { await navigator.clipboard.writeText(name); } catch (e) { /* clipboard blocked */ }
    BR.toast('“' + name + '” copied for BRAVO. Add the BRAVO link in Settings to open it in one click.');
  }
  function onsaleIcs(i) {
    const x = (BR.onsaleList || [])[i]; if (!x || !x.onsale_ts) return;
    const p = BR.lvParts(new Date(x.onsale_ts * 1000)), name = x.artist || x.event || 'Las Vegas on-sale';
    BR.icsDownload([{ uid: 'onsale-' + (x.id || i) + '@bleauradar', title: 'ON SALE: ' + name, location: x.venue || 'Las Vegas', mins: 30,
      desc: [x.event, x.note, x.ticket_url, x.src_url].filter(Boolean).join('\n'), url: BR.safeUrl(x.ticket_url || x.src_url),
      date: BR.tsDate(x.onsale_ts), time: x.onsale_time ? BR.pad(p.hh) + ':' + BR.pad(p.mi) : '' }], 'OnSale-' + name.replace(/[^\w]+/g, '-').slice(0, 40) + '.ics');
  }
  function onChip(c) {
    const g = c.dataset.chip, v = c.dataset.v;
    if (g === 'when') { const r = whenRange(v); setRange(r[0], r[1], r[2], v); }
    else if (g === 'guest') { const s = BR.F.guests; if (s.has(v)) s.delete(v); else s.add(v); BR.refresh(); }
    else if (g === 'ent') { BR.entCat = v; BR.renderEnt(); }
    else if (g === 'attr') { BR.attrCat = v; BR.renderAttr(); }
    else if (g === 'news') { BR.newsTab = v; BR.renderNews(); }
    else if (g === 'meal' || g === 'kind') { BR.din[g] = v; $$('[data-chip="' + g + '"]').forEach(x => x.classList.toggle('on', x.dataset.v === v)); BR.renderDining(); }
  }
  function onClick(e) {
    const t = e.target;
    if (t.id === 'modal') { BR.closeModal(); return; }
    if (!t.closest('.search')) closeSearch();
    const act = t.closest('[data-act]');
    if (act) {
      const a = act.dataset.act;
      if (a === 'add') { e.preventDefault(); addRef(act.dataset.ref); return; }
      if (a === 'bravo') { e.preventDefault(); bravoCopy(act.dataset.t); return; }
      if (a === 'close') { BR.closeModal(); return; }
      if (a === 'show-adults') { BR.F.age = ''; BR.refresh(); return; }
      if (a === 'os-ics') { onsaleIcs(+act.dataset.i); return; }
      if (a === 'prop') {          // the resort directory: show only that resort, then jump to the section asked for
        BR.F.prop = act.dataset.p; BR.entCat = ''; BR.attrCat = ''; BR.refresh();
        const s = document.getElementById(act.dataset.to); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' });
        BR.toast('Showing ' + act.dataset.p + ' only · Clear filters to see everything again');
        return;
      }
    }
    const ch = t.closest('[data-chip]'); if (ch) { onChip(ch); return; }
    const sc = t.closest('[data-scroll]');
    if (sc) { const s = sc.closest('.rowblock').querySelector('.scroller'); s.scrollBy({ left: (+sc.dataset.scroll) * s.clientWidth * 0.85, behavior: 'smooth' }); return; }
    const day = t.closest('[data-day]');
    if (day) { BR.F.sel = day.dataset.day; BR.renderSelDay(); $('#cal-day').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const op = t.closest('[data-open]');
    if (op) {
      const inner = t.closest('a, button, input, select, textarea, label');
      if (!inner || inner === op) { e.preventDefault(); closeSearch(); BR.openRef(op.dataset.open); }
    }
  }
  function onKey(e) {
    if (e.key === 'Escape') {
      if (!$('#modal').hidden) BR.closeModal();
      else if ($('#itin').classList.contains('open')) BR.itinClose();
      else closeSearch();
      return;
    }
    const el = e.target;
    if ((e.key === 'Enter' || e.key === ' ') && el.matches && el.matches('[data-open]') && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) {
      e.preventDefault(); BR.openRef(el.dataset.open);
    }
  }
  function wire() {
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    $('#f-from').addEventListener('change', e => { const v = e.target.value; if (v) setRange(v, BR.F.to < v ? v : BR.F.to, 'custom'); });
    $('#f-to').addEventListener('change', e => { const v = e.target.value; if (v) setRange(BR.F.from > v ? v : BR.F.from, v, 'custom'); });
    [['#f-cat', 'cat'], ['#f-prop', 'prop'], ['#f-area', 'area'], ['#f-price', 'price'], ['#f-age', 'age']]
      .forEach(([s, k]) => $(s).addEventListener('change', e => { BR.F[k] = e.target.value; BR.refresh(); }));
    [['#f-fb', 'fb'], ['#f-top', 'top'], ['#f-bravo', 'bravo'], ['#f-gall', 'gAll']]
      .forEach(([s, k]) => $(s).addEventListener('change', e => { BR.F[k] = e.target.checked; BR.refresh(); }));
    $('#f-reset').addEventListener('click', () => {
      Object.assign(BR.F, { cat: '', prop: '', area: '', price: '', age: '', fb: false, top: false, bravo: false, gAll: false });
      BR.F.guests.clear(); BR.refresh();
    });
    $('#f-toggle').addEventListener('click', () => { const f = $('#finder'); f.classList.toggle('open'); $('#f-toggle').setAttribute('aria-expanded', f.classList.contains('open')); });
    $$('#cal-view button').forEach(b => b.addEventListener('click', () => calView(b.dataset.v)));
    $('#cal-prev').addEventListener('click', () => calShift(-1));
    $('#cal-next').addEventListener('click', () => calShift(1));
    $('#cal-sort').addEventListener('change', e => { BR.F.sort = e.target.value; BR.renderCalendar(); });
    $('#din-cuisine').addEventListener('change', e => { BR.din.cuisine = e.target.value; BR.renderDining(); });
    $('#din-special').addEventListener('change', e => { BR.din.special = e.target.value; BR.renderDining(); });
    $('#din-date').addEventListener('change', e => { BR.din.date = e.target.value; BR.renderDining(); });
    $('#din-time').addEventListener('change', e => { BR.din.time = e.target.value; BR.renderDining(); });
    $('#din-party').addEventListener('change', e => { BR.din.party = Math.max(1, parseInt(e.target.value, 10) || 2); BR.renderDining(); });
    const q = $('#q'), go = BR.debounce(() => runSearch(q.value), 120);
    q.addEventListener('input', go);
    q.addEventListener('focus', () => { if (q.value.trim()) runSearch(q.value); });
    q.addEventListener('keydown', e => { if (e.key === 'Enter') { const f = $('#qres [data-open]'); if (f) { closeSearch(); BR.openRef(f.dataset.open); } } });
    $('#settings-open').addEventListener('click', openSettings);
    $('#guide-print').addEventListener('click', () => {
      document.body.classList.add('printing-guide');
      const done = () => { document.body.classList.remove('printing-guide'); window.removeEventListener('afterprint', done); };
      window.addEventListener('afterprint', done);
      setTimeout(() => window.print(), 60);
    });
  }
  BR.debounce = (fn, ms) => { let t; return function () { const a = arguments; clearTimeout(t); t = setTimeout(() => fn.apply(null, a), ms); }; };

  /* ---------- section spy, weather, clock, refresh ---------- */
  function spy() {
    const links = $$('.secnav a'), map = new Map(links.map(a => [a.getAttribute('href').slice(1), a]));
    const io = new IntersectionObserver(es => es.forEach(en => {
      if (!en.isIntersecting) return;
      links.forEach(a => a.classList.remove('on'));
      const a = map.get(en.target.id);
      if (a) { a.classList.add('on'); const nav = a.parentNode; if (nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: a.offsetLeft - 24, behavior: 'smooth' }); }
    }), { rootMargin: '-35% 0px -60% 0px' });
    map.forEach((a, id) => { const s = document.getElementById(id); if (s) io.observe(s); });
  }
  async function weather() {
    try {
      const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=36.1372&longitude=-115.1601&current=temperature_2m,weather_code,wind_speed_10m' +
        '&daily=weather_code,temperature_2m_max,temperature_2m_min,wind_speed_10m_max,wind_gusts_10m_max&temperature_unit=fahrenheit&wind_speed_unit=mph' +
        '&timezone=America%2FLos_Angeles&forecast_days=7');
      if (!r.ok) throw new Error('weather ' + r.status);
      BR.WX = await r.json();
      const c = BR.WX.current || {}, code = BR.wxCode(c.weather_code);
      $('#wx-now').innerHTML = BR.icon(code[0]) + '<b>' + Math.round(c.temperature_2m) + '°</b><span>' + esc(code[1]) + '</span>';
      $('#wx-now').title = 'Las Vegas now · wind ' + Math.round(c.wind_speed_10m || 0) + ' mph';
      const s = $('#wx-strip'); if (s) s.innerHTML = BR.wxStrip();
      if (BR.diffDays(BR.F.from, BR.F.to) < 10) BR.renderCalendar();
    } catch (e) { $('#wx-now').innerHTML = ''; }
  }
  async function reload() {
    try { await BR.load(); } catch (e) { return; }
    BR.build(); buildIndex();
    const F = BR.F, T = BR.today();
    if (F.from < T) { const n = BR.diffDays(F.from, F.to); F.from = T; if (F.to < T) F.to = BR.addDays(T, n); if (F.sel < T) F.sel = T; }
    BR.renderGuide(); BR.renderNews(); BR.renderOnsale(); BR.refresh(); BR.renderFooter();
  }
  function clock() {
    const p = BR.lvParts();
    $('#clock-time').textContent = BR.to12(BR.pad(p.hh) + ':' + BR.pad(p.mi));
    $('#clock-date').textContent = BR.fmtDay(BR.today()) + ' · Las Vegas';
    if (BR.builtFor && BR.builtFor !== BR.today()) { BR.builtFor = BR.today(); reload(); }
  }

  async function init() {
    loadSettings(); BR.itinLoad(); clock(); setInterval(clock, 20000);
    const T = BR.today(); Object.assign(BR.F, { from: T, to: BR.addDays(T, 2), sel: T });
    await BR.load();
    if (!BR.D.events && !BR.D.guide) { $('#boot').innerHTML = 'The listings could not be loaded. Check the connection and refresh the page.'; return; }
    const cfg = BR.D.config || {};
    if (!BR.settings.bravo && cfg.bravo && cfg.bravo.url) BR.settings.bravo = cfg.bravo.url;
    BR.build(); buildFinder(); BR.renderDiningFilters(); BR.itinWire(); wire(); buildIndex();
    BR.renderGuide(); BR.renderNews(); BR.renderOnsale();
    BR.refresh(); BR.renderFooter(); BR.renderItin();
    const boot = $('#boot'); if (boot) boot.remove();
    document.body.classList.remove('booting');
    spy(); weather();
    setInterval(weather, 30 * 60 * 1000);
    setInterval(reload, 60 * 60 * 1000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window.BR);
