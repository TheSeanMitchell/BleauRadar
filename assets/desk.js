/* BleauRadar · desk.js — the desk's quick tools: one-tap asks, tonight, send to a guest, print or copy a list, getting around. */
'use strict';
(function (BR) {
  const { esc, icon } = BR;
  const $ = s => document.querySelector(s);
  const RKEY = 'br.recent.v1';
  BR.ORIGIN = 'Fontainebleau Las Vegas, 2777 S Las Vegas Blvd, Las Vegas, NV 89109';
  BR.dirHref = (name, where, walk) => 'https://www.google.com/maps/dir/?api=1&origin=' + encodeURIComponent(BR.ORIGIN) + '&destination=' +
    encodeURIComponent([name, where, 'Las Vegas, NV'].filter(Boolean).join(', ')) + (walk ? '&travelmode=walking' : '');

  /* ---------- one tap for the questions the desk hears every day ---------- */
  BR.QUICK = [['@tonight', 'Tonight'], ['@open', 'Open now'], ['steak', 'Steakhouses'], ['brunch', 'Brunch'], ['breakfast', 'Breakfast'], ['late night food', 'Late-night food'],
    ['vegetarian', 'Vegetarian/Vegan'], ['gluten free', 'Gluten Free'],
    ['kids', 'Kids & family'], ['free', 'Free things'], ['walking distance', 'Walk from here'], ['rooftop', 'Views & rooftops'], ['romantic', 'Romantic'],
    ['comedy', 'Comedy'], ['magic', 'Magic'], ['cirque', 'Cirque du Soleil'], ['burlesque', 'Burlesque'], ['clubs', 'Nightclubs'],
    ['pool', 'Pools & dayclubs'], ['spa', 'Spa'], ['shopping', 'Shopping'], ['museum', 'Museums'], ['golf', 'Golf'], ['sports', 'Sports'], ['watch the game', 'Watch the game'], ['new years eve', 'New Year’s Eve'], ['downtown', 'Downtown']];
  const qchip = (q, label, cls) => '<button type="button" class="qchip' + (cls ? ' ' + cls : '') + '" data-find="' + esc(q) + '">' +
    (q === '@tonight' || q === '@open' ? icon('clock') : '') + esc(label) + '</button>';
  BR.recent = () => { try { return JSON.parse(localStorage.getItem(RKEY) || '[]').slice(0, 8); } catch (e) { return []; } };
  BR.remember = q => {
    q = String(q || '').trim(); if (!q || q[0] === '@' || q.length > 60) return;
    try { const r = BR.recent().filter(x => x.toLowerCase() !== q.toLowerCase()); r.unshift(q); localStorage.setItem(RKEY, JSON.stringify(r.slice(0, 8))); } catch (e) { /* private window */ }
  };
  BR.quickHtml = () => {
    const r = BR.recent();
    return '<div class="qquick"><div class="qg-h">Quick asks</div><div class="qchips">' + BR.QUICK.map(x => qchip(x[0], x[1])).join('') + '</div>' +
      (r.length ? '<div class="qg-h">Recent searches</div><div class="qchips">' + r.map(x => qchip(x, x, 'rec')).join('') + '</div>' : '') +
      '<p class="qtip">Type what the guest asks for (steak, kids, rooftop) or a name · Enter shows everything · press / to come back here</p></div>';
  };
  BR.renderQuick = () => { const el = $('#quick'); if (el) el.innerHTML = '<span class="quick-h">Quick asks</span>' + BR.QUICK.map(x => qchip(x[0], x[1])).join(''); };

  /* ---------- the results sheet's header, shared by searches, tags and Tonight ---------- */
  BR.rsHead = (eyebrow, title, sub) => '<div class="rs-head"><div><div class="eyebrow">' + eyebrow + '</div><h2>' + title + '</h2><p>' + sub + '</p></div>' +
    '<div class="rs-acts"><button type="button" class="btn ghost" data-act="rs-copy" title="Copy this list: an email keeps the bold names and working links, a text gets plain words">' + icon('copy') + 'Copy for email</button>' +
    '<button type="button" class="btn ghost" data-act="rs-print" title="Print this list for the guest">' + icon('print') + 'Print list</button>' +
    '<button type="button" class="icon-btn rs-x" data-act="rs-close" aria-label="Close the results">' + icon('x') + '</button></div></div>';
  BR.openSheet = () => { const sh = $('#results'); sh.hidden = false; sh.scrollTop = 0; document.body.classList.add('rs-open'); };

  /* ---------- tonight: what starts soon, later tonight, all-day things and late-night food ---------- */
  const rel = m => m <= 0 ? (m > -2 ? 'starting now' : 'started ' + (-m) + ' min ago') : m < 60 ? 'in ' + m + ' min' :
    'in ' + Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
  function tonightSet() {
    const p = BR.lvParts(); let now = p.hh * 60 + p.mi, d = BR.today();
    if (now < 300) { now += 1440; d = BR.addDays(d, -1); }        // after midnight it is still last night
    const soon = [], later = [], open = [];
    BR.occ.forEach(o => {
      if (o.d !== d) return;
      const ts = (o.times || []).map(BR.mins).filter(m => m >= 0);
      if (!ts.length) { open.push(o); return; }
      const nx = ts.find(m => m >= now - 15);
      if (nx == null) return;
      (nx <= now + 180 ? soon : later).push({ o, nx });
    });
    const by = (a, b) => (a.nx - b.nx) || (b.o.fb - a.o.fb) || ((b.o.score || 0) - (a.o.score || 0));
    soon.sort(by); later.sort(by);
    open.sort((a, b) => (b.fb - a.fb) || (!!b.top - !!a.top) || ((b.score || 0) - (a.score || 0)));
    return { d, now, soon, later, open: open.slice(0, 24) };
  }
  const nowTxt = m => { m %= 1440; return BR.to12(BR.pad(Math.floor(m / 60)) + ':' + BR.pad(m % 60)); };
  BR.tonight = function () {
    if (!$('#modal').hidden) BR.closeModal();
    const T = tonightSet(), row = x => BR.evRow(x.o).replace('<div class="r-time">', '<div class="r-time"><span class="soon">' + esc(rel(x.nx - T.now)) + '</span>');
    const late = ((BR.D.dining && BR.D.dining.items) || []).filter(r => !/^(night|day)club$/.test(r.kind) && (r.meal || []).some(m => m === 'late' || m === '24h'))
      .sort((a, b) => (!!b.fb - !!a.fb) || (!!b.top - !!a.top) || a.n.localeCompare(b.n));
    BR.lastFind = { label: 'Tonight · ' + BR.fmtDay(T.d), tonight: T, late };
    const sec = (id, title, n, body) => n ? '<div class="rs-sec" id="rs-' + id + '"><div class="rs-sh"><h3>' + title + '</h3><span class="count">' + n + '</span></div>' + body + '</div>' : '';
    const jump = [['soon', 'Next 3 hours', T.soon.length], ['later', 'Later tonight', T.later.length], ['allday', 'All day', T.open.length], ['late', 'Late-night food', late.length]]
      .filter(j => j[2]).map(j => '<button type="button" class="chip" data-rs="' + j[0] + '">' + j[1] + '<span class="n">' + j[2] + '</span></button>').join('');
    $('#results-body').innerHTML = BR.rsHead('Tonight in Las Vegas', esc(BR.fmtDay(T.d)), 'It is ' + esc(nowTxt(T.now)) + ' in Las Vegas · ' + T.soon.length +
      ' starting in the next 3 hours · ' + T.later.length + ' later tonight · tap a row for tickets, or + to add it to the itinerary') +
      (jump ? '<div class="chips rs-jump">' + jump + '</div>' : '') +
      (T.soon.length + T.later.length ? '' : BR.empty('Nothing else with a set start time tonight. Late-night food is below; the calendar has tomorrow.')) +
      sec('soon', 'Starting in the next 3 hours', T.soon.length, '<div class="tn-rows">' + T.soon.map(row).join('') + '</div>') +
      sec('later', 'Later tonight', T.later.length, '<div class="tn-rows">' + T.later.map(row).join('') + '</div>') +
      sec('allday', 'On all day · times to confirm', T.open.length, '<div class="tn-rows">' + T.open.map(o => BR.evRow(o)).join('') + '</div>') +
      sec('late', 'Late-night food &amp; drinks', late.length, '<div class="grid" id="rs-g-late"></div>');
    if (late.length) BR.lazyGrid($('#rs-g-late'), late, BR.dinCard);
    BR.openSheet();
  };

  // Open now: every restaurant, cafe, bar and club whose listed hours say it is open this minute, Fontainebleau first
  BR.openNowSheet = function () {
    if (!$('#modal').hidden) BR.closeModal();
    let all = ((BR.D.dining && BR.D.dining.items) || []).filter(r => BR.openNowR(r) === true)
      .sort((a, b) => (!!b.fb - !!a.fb) || (!!b.top - !!a.top) || a.n.localeCompare(b.n));
    const clubs = all.filter(r => /^(night|day)club$/.test(r.kind)); all = all.filter(r => !clubs.includes(r));   // clubs open now get their own section
    const fb = all.filter(r => r.fb), rest = all.filter(r => !r.fb), p = BR.lvParts();
    const hm = ((p.hh + 11) % 12 + 1) + ':' + String(p.mi).padStart(2, '0') + (p.hh < 12 ? ' AM' : ' PM');
    // most places list meal periods ("Dinner", "Lunch & dinner"), not exact hours: those usually serving at this hour come next, marked to confirm
    // (never clubs, seasonal places or select nights, which keep their own calendars)
    const wd = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay(), t = p.hh * 60 + p.mi;
    const MEAL = { breakfast: t >= 420 && t < 660, brunch: (wd === 0 || wd === 6) && t >= 570 && t < 900, lunch: t >= 690 && t < 900,
      dinner: t >= 1020 && t < 1320, late: t >= 1320 || t < 120, '24h': true };
    const UNSURE = /opening|seasonal|select nights|confirm nights|club calendar|check the schedule|closed/i;
    const likely = ((BR.D.dining && BR.D.dining.items) || []).filter(r => BR.openNowR(r) == null && !UNSURE.test(r.hrs || '') &&
      !/club$/.test(String(r.k || r.kind || r.type || '')) &&
      ((r.meal || []).some(m => MEAL[m]) || ((r.meal || []).includes('lunch') && (r.meal || []).includes('dinner') && t >= 690 && t < 1320)))
      .sort((a, b) => (!!b.fb - !!a.fb) || (!!b.top - !!a.top) || a.n.localeCompare(b.n));
    const nfb = fb.length + likely.filter(r => r.fb).length;
    BR.lastFind = { label: 'Open now · ' + hm + (likely.length ? ' (places listed by meal period: confirm hours)' : ''), order: ['D', 'N'], now: [], later: [], attr: [], din: all.concat(likely), club: clubs };
    const sec = (id, title, n) => n ? '<div class="rs-sec"><div class="rs-sh"><h3>' + title + '</h3><span class="count">' + n + '</span></div><div class="grid" id="rs-g-' + id + '"></div></div>' : '';
    $('#results-body').innerHTML = BR.rsHead('Open now in Las Vegas', 'Open at ' + esc(hm), all.length + ' open by their listed hours · ' + likely.length + ' usually serving at this hour · ' + nfb +
      ' at Fontainebleau · confirm before sending a guest') + (all.length + likely.length ? '' : BR.empty('Nothing shows open at this minute.')) +
      sec('ofb', 'At Fontainebleau', fb.length) + sec('oall', 'Around Las Vegas', rest.length) +
      sec('olike', 'Usually serving at this hour · confirm hours', likely.length) + sec('oclub', 'Nightclubs open now · 21+', clubs.length);
    if (fb.length) BR.lazyGrid($('#rs-g-ofb'), fb, BR.dinCard);
    if (rest.length) BR.lazyGrid($('#rs-g-oall'), rest, BR.dinCard);
    if (likely.length) BR.lazyGrid($('#rs-g-olike'), likely, BR.dinCard);
    if (clubs.length) BR.lazyGrid($('#rs-g-oclub'), clubs, BR.dinCard);
    BR.openSheet();
  };

  /* ---------- send one listing to the guest: copy, text or email ---------- */
  const lines = a => a.filter(Boolean).join('\n');
  const sig = () => {
    const d = (BR.D.config && BR.D.config.desk) || {}, S = BR.settings || {};
    return '— ' + [S.name, d.name || 'Fontainebleau Las Vegas · Concierge'].filter(Boolean).join(', ') + (d.phone ? ' · ' + d.phone : '');
  };
  const ownUrl = o => o.u && !/\/\/(www\.)?vegas\.com\//i.test(o.u) ? BR.safeUrl(o.u) : '';
  const ticketUrl = o => ownUrl(o) || BR.vcUrl(o) || (BR.tmOk(o) ? BR.tmHref(o) : '');
  function resUrl(r) {
    const { d, tm, p } = BR.resParams();
    if (r.sr) return 'https://www.sevenrooms.com/explore/' + encodeURIComponent(r.sr) + '/reservations/create/search/?date=' + d + '&party_size=' + p;
    if (r.ot) return 'https://www.opentable.com/r/' + encodeURIComponent(r.ot) + '?covers=' + p + '&dateTime=' + d + 'T' + encodeURIComponent(tm);
    return '';
  }
  const placeWhere = x => BR.uniq([x.h && x.h !== x.n ? x.h : '', x.area && x.area !== x.h ? x.area : ''].filter(Boolean)).join(' · ');
  const dirLine = (n, where, fb, walk) => fb ? '' : (walk ? 'Walking directions: ' : 'Directions: ') + BR.dirHref(n, where, walk);
  BR.guestText = function (ref) {
    const t = ref[0], id = ref.slice(2);
    if (t === 'k' || t === 'o') {
      const o0 = t === 'o' ? BR.byId.get(id) : null, key = o0 ? o0.k : id, occs = BR.byKey.get(key) || [], F = BR.F;
      if (!o0 && !occs.length) {
        const gs = key.indexOf('g:') === 0 && BR.guideById.get(key.slice(2));
        return gs ? lines([gs.t, gs.v + ' · ' + gs.h, gs.u ? 'Details: ' + gs.u : '', '', sig()]) : '';
      }
      const inR = occs.filter(x => x.d >= F.from && x.d <= F.to), use = o0 ? [o0] : (inR.length ? inR : occs).slice(0, 4), o = use[0];
      const more = o0 ? 0 : (inR.length ? inR.length : occs.length) - use.length, vi = BR.vcInfo(o) || {}, tk = ticketUrl(o);
      const facts = [o.lp ? 'Tickets from $' + o.lp : vi.p ? 'Tickets from $' + vi.p : '', vi.len ? 'Run time ' + vi.len : '', vi.age ? 'Ages ' + vi.age : (/18\+|21\+/.test(o.age || '') ? 'Ages ' + o.age : '')].filter(Boolean).join(' · ');
      return lines([o.t, use.map(x => BR.fmtDay(x.d) + (x.tm ? ' · ' + x.tm : '')).join('\n') + (more > 0 ? '\n+ ' + more + ' more date' + (more > 1 ? 's' : '') : ''),
        BR.venueTxt(o), facts, tk ? (BR.TICKET_CATS.has(o.cat) && !o.free ? 'Tickets: ' : 'Details: ') + tk : '',
        dirLine(o.v || o.t, o.h || (o.prop && o.prop !== o.v ? o.prop : ''), o.fb, BR.walkable(o.prop)), '', sig()]);
    }
    if (t === 'a') {
      const a = BR.attrById.get(id); if (!a) return '';
      const w = placeWhere(a);
      return lines([a.n, w, a.hrs ? 'Hours: ' + a.hrs : '', a.price ? 'Price: ' + a.price : '', a.u ? 'Website: ' + BR.safeUrl(a.u) : '',
        dirLine(a.n, a.h && a.h !== a.n ? a.h : '', a.fb, BR.walkable(BR.placeProp(a))), '', sig()]);
    }
    if (t === 'r') {
      const r = BR.dinById.get(id); if (!r) return '';
      const rs = resUrl(r);
      return lines([r.n + ((r.cuisine || []).length ? ' · ' + r.cuisine.join(', ') : '') + (r.price ? ' · ' + r.price : ''), placeWhere(r), r.hrs ? 'Hours: ' + r.hrs : '',
        (m => m.length ? m.map(x => (x[0] === 'Menu' ? 'Menu' : x[0] + ' menu') + ': ' + BR.safeUrl(x[1])).join('\n') : r.menu ? 'Menu: ' + BR.safeUrl(r.menu) : '')(BR.menuRows ? BR.menuRows(r) : []), rs ? 'Reservations: ' + rs : '', r.u ? 'Website: ' + BR.safeUrl(r.u) : '',
        dirLine(r.n, r.h && r.h !== r.n ? r.h : '', r.fb, BR.walkable(BR.placeProp(r))), '', sig()]);
    }
    return '';
  };
  function copyBox(txt, title) {
    BR.openModal('<div class="m-head"><div class="eyebrow">Copy for the guest</div><h3>' + esc(title) + '</h3><div class="m-venue">Select all and copy (Ctrl+C)</div></div>' +
      '<textarea class="copybox" readonly rows="12">' + esc(txt) + '</textarea>', 'small');
    const ta = $('.copybox'); if (ta) { ta.focus(); ta.select(); }
  }
  BR.copyOut = (txt, ok) => copy(txt, ok);      // the briefing's Copy uses it
  // with html, an email keeps the bold names and live links while a text message gets the plain words
  async function copy(txt, ok, html) {
    try {
      if (html && window.ClipboardItem && navigator.clipboard.write) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([txt], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })]);
      else await navigator.clipboard.writeText(txt);
      BR.toast(ok);
    } catch (e) { copyBox(txt, txt.split('\n')[0]); }
  }
  BR.share = function (how, ref) {
    const txt = BR.guestText(ref); if (!txt) return;
    const title = txt.split('\n')[0];
    if (how === 'mail') { location.href = 'mailto:?subject=' + encodeURIComponent(title + ' · Las Vegas') + '&body=' + encodeURIComponent(txt); return; }
    if (how === 'text') { location.href = 'sms:?&body=' + encodeURIComponent(txt); return; }
    copy(txt, 'Copied: paste it into a text or an email for the guest');
  };
  const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  BR.shareBox = ref => '<div class="m-sec m-share"><h5>Send to the guest</h5><div class="share-row">' +
    '<button type="button" class="btn ghost" data-act="share" data-how="copy" data-ref="' + esc(ref) + '">' + icon('copy') + 'Copy</button>' +
    (TOUCH ? '<button type="button" class="btn ghost" data-act="share" data-how="text" data-ref="' + esc(ref) + '">' + icon('phone') + 'Text</button>' : '') +
    '<button type="button" class="btn ghost" data-act="share" data-how="mail" data-ref="' + esc(ref) + '">' + icon('mail') + 'Email</button></div>' +
    '<p class="fine">Name, time, place, the booking link and directions, signed from the desk.</p></div>';

  /* ---------- the open list as something to hand over: copy it or print it ---------- */
  const KIND = { restaurant: 'Restaurant', bar: 'Bar', foodhall: 'Food hall', nightclub: 'Nightclub', dayclub: 'Dayclub', cafe: 'Café' };
  const cap = s => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
  const firstLine = s => { s = String(s || ''); const m = /^(.{40,220}?[.!?])(\s|$)/.exec(s); return m ? m[1] : s.slice(0, 220); };
  const showItem = g => {
    const o = g.occ[0], n = g.occ.length;
    return { t: o.t, w: BR.venueTxt(o), when: g.occ.slice(0, 3).map(x => BR.fmtDay(x.d) + (x.tm ? ' ' + x.tm : '')).join(' · ') + (n > 3 ? ' · +' + (n - 3) + ' more dates' : ''),
      d: firstLine(o.desc || (BR.vcInfo(o) || {}).d || ''), u: ticketUrl(o) };
  };
  const evItem = x => ({ t: x.o.t, w: BR.venueTxt(x.o), when: (x.o.times || []).join(' & ') || 'Time to confirm', d: '', u: ticketUrl(x.o) });
  const attrItem = a => ({ t: a.n, w: placeWhere(a), when: a.hrs || '', p: a.price || '', d: firstLine(a.d), u: a.u ? BR.safeUrl(a.u) : '' });
  const dinItem = r => ({ t: r.n, w: [KIND[r.kind] || '', (r.cuisine || []).join(', '), placeWhere(r)].filter(Boolean).join(' · '), when: r.hrs || '', p: r.price || '',
    d: firstLine(r.d), u: r.u ? BR.safeUrl(r.u) : r.menu ? BR.safeUrl(r.menu) : '' });      // the restaurant's own page (menu and booking), else its menu
  function listGroups() {
    const L = BR.lastFind; if (!L) return [];
    const g = L.tonight ? [['Starting in the next 3 hours', L.tonight.soon.map(evItem)], ['Later tonight', L.tonight.later.map(evItem)], ['Late-night food & drinks', L.late.map(dinItem)]]
      : (L.order || ['S', 'A', 'D']).flatMap(t => ({ S: [['Shows & events in the guest’s dates', L.now.map(showItem)], ['Shows & events on later dates', L.later.map(showItem)]],
        A: [['Things to do', L.attr.map(attrItem)]], D: [['Dining & bars', L.din.map(dinItem)]], N: [['Nightclubs & dayclubs', (L.club || []).map(dinItem)]] })[t]);      // the same order as the sheet
    return g.filter(x => x[1].length);
  }
  BR.listCopy = function () {
    const G = listGroups(), L = BR.lastFind; if (!G.length) { BR.toast('Nothing in this list to copy'); return; }
    const txt = ['Las Vegas picks: ' + cap(L.label), L.tonight ? '' : 'For ' + BR.rangeLabel(), ''].concat(...G.map(([h, xs]) => [h.toUpperCase()].concat(xs.slice(0, 25).map(x =>
      '• ' + x.t + (x.p && x.p.length <= 12 ? ' (' + x.p + ')' : '') + (x.w ? ' — ' + x.w : '') + (x.when ? '\n  ' + x.when : '') + (x.u ? '\n  ' + x.u : ''))).concat(xs.length > 25 ? ['  + ' + (xs.length - 25) + ' more'] : [], ['']))).concat(sig());
    const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return 'Website'; } }, P = 'margin:0 0 10px;';
    const html = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.45;color:#101826"><p style="margin:0 0 2px;font-size:18px"><b>' +
      esc('Las Vegas picks: ' + cap(L.label)) + '</b></p>' + (L.tonight ? '' : '<p style="margin:0 0 12px;color:#5F6878">' + esc('For ' + BR.rangeLabel()) + '</p>') +
      G.map(([h, xs]) => '<p style="margin:16px 0 8px;padding-bottom:3px;border-bottom:2px solid #CDBA82;font-weight:bold;letter-spacing:.04em">' + esc(h.toUpperCase()) + '</p>' +
        xs.slice(0, 25).map(x => '<p style="' + P + '"><b>' + esc(x.t) + '</b>' + (x.p && x.p.length <= 12 ? ' (' + esc(x.p) + ')' : '') + (x.w ? ' — ' + esc(x.w) : '') +
          (x.when ? '<br>' + esc(x.when) : '') + (x.u ? '<br><a href="' + esc(x.u) + '">' + esc(host(x.u)) + '</a>' : '') + '</p>').join('') +
        (xs.length > 25 ? '<p style="' + P + 'color:#5F6878">+ ' + (xs.length - 25) + ' more at the desk</p>' : '')).join('') +
      '<p style="margin:16px 0 0;color:#5F6878">' + esc(sig()) + '</p></div>';
    copy(txt.filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n'), 'List copied: paste it into an email (names in bold, links that work) or a text', html);
  };
  BR.listPrint = function () {
    const G = listGroups(), L = BR.lastFind; if (!G.length) { BR.toast('Nothing in this list to print'); return; }
    const d = (BR.D.config && BR.D.config.desk) || {}, S = BR.settings || {};
    $('#print-sheet').innerHTML = '<div class="ps"><div class="ps-h"><div class="ps-eyebrow">Concierge picks</div><h1>' + esc(cap(L.label)) + '</h1><div class="ps-stay">' +
      esc(L.tonight ? 'Tonight in Las Vegas' : 'For ' + BR.rangeLabel()) + '</div></div>' +
      G.map(([h, xs]) => '<section class="ps-day"><h2>' + esc(h) + '</h2>' + xs.slice(0, 20).map(x => '<div class="ps-item"><div class="ps-time">' + esc(x.p && x.p.length <= 12 ? x.p : '') +
        '</div><div><div class="ps-t">' + esc(x.t) + '</div>' + (x.w ? '<div class="ps-v">' + esc(x.w) + '</div>' : '') + (x.when ? '<div class="ps-n">' + esc(x.when) + '</div>' : '') +
        (x.d ? '<div class="ps-n">' + esc(x.d) + '</div>' : '') + (x.u ? '<div class="ps-u">' + esc(x.u) + '</div>' : '') + '</div></div>').join('') +
        (xs.length > 20 ? '<p class="ps-n">+ ' + (xs.length - 20) + ' more at the desk</p>' : '') + '</section>').join('') +
      '<div class="ps-f"><b>' + esc((S.name ? S.name + ' · ' : '') + (d.name || 'Fontainebleau Las Vegas · Concierge')) + '</b><br>' + esc([d.phone, d.email, d.hours].filter(Boolean).join(' · ')) + '</div></div>';
    document.body.classList.add('printing-itin');
    const done = () => { document.body.classList.remove('printing-itin'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(() => window.print(), 60);
  };

  /* ---------- getting around: one tap for directions with live traffic, and the transit and airport pages ---------- */
  // dated desk notes above the results of a matching ask: each names its source and disappears after its date
  BR.NOTES = [
    { rx: /new year|\bnye\b|firework|countdown/i, until: '2027-01-01', src: 'Las Vegas Sun, Dec 17, 2026',
      html: '<b>Midnight on the Strip:</b> eight minutes of fireworks by Fireworks by Grucci (theme “Lucky Sevens”), launched from the roofs of nine resorts: ' +
        '<b>Fontainebleau</b>, MGM Grand, Aria, Planet Hollywood, Caesars Palace, Treasure Island, The Venetian, Resorts World and The STRAT. ' +
        'About 350,000 people fill the Strip for it, so expect heavy crowds and traffic. <b>Downtown:</b> Fremont Street’s 21+ Countdown Under the Canopy starts at 7 pm ' +
        '(tickets at fremontstreetexperience.com).' },
    { rx: /volcano|\bmirage\b|secret garden|dolphin/i, until: '2027-12-31', src: 'Las Vegas Sun, July 17, 2024',
      html: '<b>The Mirage is closed:</b> the resort shut on July 17, 2024, the night after the volcano’s last eruption, and its Secret Garden and Dolphin Habitat ' +
        'had closed before that. Hard Rock Las Vegas is being built on the site.' },
    { rx: /\bzion\b|\bbryce\b|national park|lake mead/i, until: '2099-12-31', src: 'National Park Service (nps.gov), checked Dec 19, 2026',
      html: '<b>National parks:</b> Lake Mead National Recreation Area is about 25 miles from the airport, with Hoover Dam at its edge. Zion is about 170 miles away ' +
        'and Bryce Canyon about 270, so those are very long day trips or overnight stays. The nearer day trips are below.' },
    { rx: /vegan|vegetarian|veggie|plant based|meatless|gluten|celiac|coeliac/i, until: '2099-12-31', src: 'each restaurant’s own menu or page, checked Dec 18, 2026',
      html: '<b>Diet asks:</b> these restaurants’ own menus or pages show vegan, vegetarian or gluten-free dishes. Tap a card to see what that menu marks. ' +
        'For celiac or a serious allergy, tell the restaurant when booking and remind the server at the table.' }];
  // Christmas: which desk-guide shows are listed on Dec 24 and Dec 25, read from the live listings themselves (a show missing
  // from a day is "not listed", never "dark": the box office has the last word)
  const XMAS = ['2026-12-24', '2026-12-25'];
  BR.NOTES.unshift({ rx: /christmas|xmas|x mas|santa|dec(ember)? 2[45]\b|holiday shows?/i, until: XMAS[1], src: 'the live show listings on this page',
    html: () => {
      let run = 0, both = 0; const noEve = [], noDay = [];
      BR.byKey.forEach((occs, k) => {
        if (k.indexOf('g:') !== 0) return;
        const ds = new Set(occs.map(o => o.d)); if (!occs.some(o => o.d >= '2026-12-19' && o.d <= '2026-12-31')) return;
        const n = occs[0].t.replace(/^Cirque du Soleil\s+/, '').replace(/ by Cirque du Soleil$/, '').replace(/[“”]/g, '');
        run++; if (ds.has(XMAS[0]) && ds.has(XMAS[1])) both++;
        if (!ds.has(XMAS[0])) noEve.push(n); if (!ds.has(XMAS[1])) noDay.push(n);
      });
      if (!run) return '';
      const li = a => esc(a.sort((x, y) => x.localeCompare(y)).join(', '));
      return '<b>Christmas Eve and Christmas Day (Thu Dec 24 · Fri Dec 25):</b> ' + both + ' of the ' + run + ' desk-guide shows running this week are listed on both days.' +
        (noEve.length ? ' <b>Not listed on Christmas Eve:</b> ' + li(noEve) + '.' : '') + (noDay.length ? ' <b>Not listed on Christmas Day:</b> ' + li(noDay) + '.' : '') +
        ' Confirm with the box office before booking, and call restaurants ahead: many keep holiday hours.';
    } });
  // a search for a place the desk file holds back ("Picasso", "Downtown Cocktail Room") says why it is not listed: its
  // name typed whole, without a chef's "by …" or a closing "nightclub" ("bazaar meat", "jewel"), or most of it from its
  // start ("downtown cocktail"); never a bare word of it ("downtown", "bellagio")
  const nameW = s => ' ' + BR.fold(String(s || '')).replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  const GENERIC = / (nightclub|night club|restaurant|bar|lounge|steakhouse|cafe|kitchen|grill|club|pub) $/;
  BR.closedNote = q => {
    const t = nameW(q), tl = t.trim().length;
    if (tl < 4) return '';
    return (BR.CLOSED || []).filter(x => { const n = nameW(x.n), nl = n.trim().length, n1 = n.split(' by ')[0].trimEnd() + ' ', n2 = n1.replace(GENERIC, ' ');
      return nl >= 4 && ([n, n1, n2].some(v => v.trim().length >= 4 && t.includes(v)) || (n.startsWith(t) && tl >= 0.6 * nl)); }).slice(0, 2)
      .map(x => '<div class="rs-note"><b>' + esc(x.n) + '</b>' + (x.h ? ' (' + esc(x.h) + ')' : '') + ' is not on the desk: ' + esc(x.why) + '</div>').join('');
  };
  BR.deskNote = q => {
    const t = BR.today(), n = BR.NOTES.find(x => t <= x.until && x.rx.test(q || ''));
    const h = n ? (typeof n.html === 'function' ? n.html() : n.html) : '';
    return BR.closedNote(q) + (h ? '<div class="rs-note">' + h + ' <span class="fine">Source: ' + esc(n.src) + '</span></div>' : '');
  };
  /* ---------- Getting around: every way from Fontainebleau to the places guests ask about ----------
     Facts checked 17 Dec 2026 on the operators' own sites: fontainebleaulasvegas.com (the Loop at Fontainebleau, rideshare),
     lvmonorail.com (stations, hours, fares) and boringcompany.com (Loop stations). The bot re-reads them every run into
     data/transit.json, so a new Loop station or a fare change shows up here by itself; these are the fallbacks. */
  const FB_LL = [36.13742, -115.15923];
  const MONO = ['SAHARA', 'Westgate', 'Boingo Station at LVCC', 'Harrah’s & The LINQ', 'Flamingo & Caesars Palace', 'Horseshoe/Paris', 'MGM Grand'];
  const T0 = {
    loop: { fares: { single: '$4.25', round: '$7', day: '$12.50' },
      direct: ['Las Vegas Convention Center (all terminals)', 'Wynn', 'Encore', 'Resorts World Las Vegas'],
      active: ['LVCC South', 'LVCC West', 'LVCC Central', 'LVCC Central Plaza', 'LVCC Riviera', 'Resorts World', 'Encore', 'Westgate', 'Fontainebleau', 'Sahara', 'Airport T1', 'Airport T3', 'Turnberry Towers'],
      soon: ['Virgin', 'Hughes Center', '4744 Paradise (by UNLV)', 'Renaissance Hotel', 'Hyatt Place', 'Stirling Club', 'The Collective', 'And 7 more!'],
      stations_checked: '2026-12-17', fb_checked: '2026-12-17' },
    mono: { hours: [['Monday', '7 am – 12 midnight'], ['Tuesday – Thursday', '7 am – 2 am'], ['Friday – Sunday', '7 am – 3 am']],
      fares: { one: '$6.25', one_e: '$5.75', day: '$15.50', day_e: '$13.95' }, checked: '2026-12-17' } };
  BR.transit = () => {
    const d = (BR.D && BR.D.transit) || {};
    return { loop: Object.assign({}, T0.loop, d.loop || {}), mono: Object.assign({}, T0.mono, d.mono || {}) };
  };
  // [name, Google Maps place, drop-off lat, lng, how]   w: walkable · l: the Loop station to ride to · m: the monorail stop to get off at
  // b: bus (s = the Deuce down the Strip from Circus Circus, n = the Deuce north toward Downtown, 1 = Google's route) · tip: one desk note
  BR.DEST = [
    ['Airport · Harry Reid (LAS)', 'Harry Reid International Airport', 36.08612, -115.1611, { l: 'the Airport (Terminal 1 or 3), at limited times', lf: 1, b: 1 }],
    ['Convention Center · LVCC', 'Las Vegas Convention Center West Hall', 36.13383, -115.15727, { w: 1, l: 'any Convention Center hall', tip: 'Between Convention Center halls the Loop is typically free with a convention badge.' }],
    ['Resorts World', 'Resorts World Las Vegas', 36.13369, -115.16616, { w: 1, l: 'Resorts World' }],
    ['Wynn & Encore', 'Wynn Las Vegas', 36.12662, -115.1654, { w: 1, l: 'the Encore station (Wynn and Encore)' }],
    ['The STRAT', 'The STRAT Hotel, Casino & Tower', 36.1477, -115.1561, { w: 1, b: 'n' }],
    ['Fashion Show mall', 'Fashion Show Las Vegas', 36.12719, -115.17209, { w: 1, b: 's' }],
    ['Sphere', 'Sphere, 255 Sands Ave', 36.12121, -115.16207, { w: 1, m: 'Harrah’s & The LINQ', b: 's' }],
    ['The Venetian & Palazzo', 'The Venetian Las Vegas', 36.12171, -115.16934, { w: 1, m: 'Harrah’s & The LINQ', b: 's' }],
    ['High Roller & The LINQ', 'High Roller Observation Wheel', 36.11836, -115.1706, { m: 'Harrah’s & The LINQ', b: 's' }],
    ['Caesars Palace & Forum Shops', 'Caesars Palace', 36.11663, -115.17676, { m: 'Flamingo & Caesars Palace', b: 's' }],
    ['Bellagio Fountains', 'Fountains of Bellagio', 36.11279, -115.17413, { m: 'Horseshoe/Paris', b: 's', tip: 'Paris sits across the Strip from the fountains.' }],
    ['MGM Grand', 'MGM Grand Las Vegas', 36.10279, -115.1694, { m: 'MGM Grand', b: 's' }],
    ['T-Mobile Arena', 'T-Mobile Arena', 36.10268, -115.17822, { m: 'MGM Grand', b: 's', tip: 'Big-event nights jam the Strip: leave early, or walk the last stretch.' }],
    ['Allegiant Stadium', 'Allegiant Stadium', 36.09074, -115.18333, { m: 'MGM Grand', b: 1, tip: 'Clear-bag policy. From the MGM Grand station it is a long walk west.' }],
    ['“Welcome to Las Vegas” sign', 'Welcome to Fabulous Las Vegas Sign', 36.08206, -115.17277, { b: 1 }],
    ['Fremont Street Experience', 'Fremont Street Experience', 36.17048, -115.14353, { b: 'n' }],
    ['Arts District (18b)', 'Las Vegas Arts District', 36.1579, -115.15226, { b: 1 }],
    ['North Premium Outlets', 'Las Vegas North Premium Outlets', 36.16369, -115.15832, { b: 1 }],
    ['South Premium Outlets', 'Las Vegas South Premium Outlets', 36.05383, -115.16948, { b: 1 }],
    ['Red Rock Canyon', 'Red Rock Canyon Visitor Center', 36.13557, -115.42792, { tip: 'A drive or a tour: no bus, Loop or monorail goes there.' }],
    ['Hoover Dam', 'Hoover Dam', 36.01572, -114.73749, { tip: 'A drive or a tour: no bus, Loop or monorail goes there.' }],
    ['Seven Magic Mountains', 'Seven Magic Mountains', 35.83831, -115.27095, { tip: 'A drive or a tour: no bus, Loop or monorail goes there.' }]];
  BR.LINKS = [['Vegas Loop · tickets and today’s hours', 'https://vegasloop.com/'], ['Las Vegas Monorail · tickets and map', 'https://www.lvmonorail.com/'],
    ['RTC · the Deuce and bus passes', 'https://www.rtcsnv.com/'], ['Fontainebleau · parking, rideshare and the Loop', 'https://www.fontainebleaulasvegas.com/information/parking-travel/'],
    ['Harry Reid Airport · flights and terminals', 'https://www.harryreidairport.com/'], ['Traffic and road closures · Nevada 511', 'https://www.nvroads.com/'],
    ['Las Vegas forecast · National Weather Service', 'https://forecast.weather.gov/MapClick.php?lat=36.1375&lon=-115.1547']];
  /* ---------- guest needs: health, errands and the hotel's own services ----------
     Every line was read on the operator's own page on Dec 19, 2026: fontainebleaulasvegas.com (FAQ, Casino, Fitness Center,
     Lapis Spa, Nail Lounge, IGK Salon, NutriDrip), walgreens.com (store pages and its store finder), sunrisehealthinfo.com and local.fedex.com.
     rx = the asks that open this line (a whole question, like "pharmacy" or "where is the gym"). */
  const FBP = 'https://www.fontainebleaulasvegas.com';
  BR.NEEDS_CHECKED = '2026-12-19';
  BR.NEEDS = [
    { id: 'er', at: 'near', k: 'Emergency: call 911', s: 'Nearest ER: Sunrise Hospital & Medical Center, 3186 S Maryland Pkwy, about 1.5 miles east',
      t: 'Open around the clock for adults and children (Sunrise Children’s Hospital shares the address). Main line 702-961-5000.',
      links: [['Drive there', 'map:Sunrise Hospital & Medical Center, 3186 S Maryland Pkwy'], ['ER page', 'https://www.sunrisehealthinfo.com/locations/sunrise-hospital/specialties/emergency-care']],
      rx: /^(er|e r|emergency|emergencies|emergency room|emergency rooms|hospital|hospitals|nearest hospital|ambulance|911|trauma|trauma center|chest pain)$/,
      tip: 'Emergency: call 911. Nearest ER: Sunrise Hospital, 3186 S Maryland Pkwy, about 1.5 miles east.' },
    { id: 'urgent', at: 'near', k: 'Urgent care', s: 'for anything that is not an emergency',
      t: 'Walk-in clinics near the hotel, with their hours and phone numbers on the map. Anything serious: the ER above, or 911.',
      links: [['Clinics near here', 'https://www.google.com/maps/search/urgent+care/@36.13742,-115.15923,14z']],
      rx: /^(urgent care|urgent cares|urgentcare|urgent|walk in clinic|walk in clinics|clinic|clinics|medical clinic|doctor|doctors|a doctor|physician|medical|medical care|sick|nurse|house call|house calls|stitches)$/,
      tip: 'Urgent care: the map under Guest needs shows walk-in clinics near the hotel; anything serious, the ER or 911.' },
    { id: 'rx', at: 'near', k: 'Walgreens · 3025 Las Vegas Blvd S', s: 'corner of Convention Center Dr, about 0.4 mile south',
      t: 'Store and photo open 24 hours; the pharmacy counter keeps shorter daytime hours (its page shows today’s). 702-836-0820.',
      links: [['Walk there', 'walk:Walgreens, 3025 S Las Vegas Blvd'], ['Store page', 'https://www.walgreens.com/locator/walgreens-3025+las+vegas+blvd+s-las+vegas-nv-89109/id=6167']],
      rx: /^(pharmacy|pharmacies|pharmacist|drugstore|drugstores|drug store|drug stores|walgreens|cvs|prescription|prescriptions|rx|medicine|medicines|medication|medications|meds|advil|tylenol|ibuprofen|aspirin|allergy medicine|band aids?|bandaids?|first aid|toiletries|toothbrush|toothpaste|razor|razors|deodorant|sunscreen|contact solution|contact lens solution|diapers|baby formula|phone charger|chargers?|convenience store)$/,
      tip: 'Nearest drugstore: Walgreens at Las Vegas Blvd and Convention Center Dr, open 24 hours (pharmacy daytime only).' },
    { id: 'rx2', at: 'near', k: 'Walgreens · 2427 S Las Vegas Blvd', s: 'by SAHARA, about 0.5 mile north',
      t: 'Store open 24 hours; the pharmacy counter is open in the daytime, Saturdays included. 702-545-9494.',
      links: [['Walk there', 'walk:Walgreens, 2427 S Las Vegas Blvd'], ['Store page', 'https://www.walgreens.com/locator/walgreens-2427+s+las+vegas+blvd-las+vegas-nv-89104/id=12271']] },
    { id: 'rx24', at: 'near', k: '24-hour pharmacy counter', s: 'Walgreens · 5011 E Sahara Ave, about 5 miles east',
      t: 'The nearest Walgreens whose pharmacy is open around the clock.',
      links: [['Drive there', 'map:Walgreens, 5011 E Sahara Ave'], ['Store page', 'https://www.walgreens.com/locator/walgreens-5011+e+sahara+ave-las+vegas-nv-89142/id=3844']],
      rx: /^(24 ?(hour|hr|h)s? pharmacy|24 7 pharmacy|247 pharmacy|all night pharmacy|late night pharmacy|overnight pharmacy|pharmacy open now|open pharmacy)$/,
      tip: 'Pharmacy open around the clock: Walgreens, 5011 E Sahara Ave, about 5 miles east.' },
    { id: 'ship', at: 'near', k: 'FedEx Office · inside the Westgate', s: '3000 Paradise Rd, about half a mile',
      t: 'Print, pack and ship, with Express and Ground drop-off; hours on its page.',
      links: [['Walk there', 'walk:Westgate Las Vegas Resort, 3000 Paradise Rd'], ['Store page', 'https://local.fedex.com/en-us/nv/las-vegas/office-5711']],
      rx: /^(fedex|fed ex|ups|usps|post office|post offices|mail|mailing|mail a letter|stamps|ship|shipping|ship a package|ship something|send a package|print|printing|printer|print something|boarding pass|print boarding pass|business center|kinkos|copies|fax)$/,
      tip: 'Shipping and printing: FedEx Office inside the Westgate, 3000 Paradise Rd, about half a mile.' },
    { id: 'checkin', at: 'fb', k: 'Check-in & check-out', s: 'check-in 3 PM · check-out 11 AM',
      t: 'Early check-in or late check-out can be asked for, for a fee, through Resort Services or when booking online. The card shown at check-in is authorized for the room, resort fee and taxes, plus $150 a night for incidentals in standard rooms (no cash for the hold). The Fontainebleau app does mobile check-in and check-out.',
      links: [['FAQ page', FBP + '/information/frequently-asked-questions/']],
      rx: /^(check ?in|check ?out|check ?in time|check ?out time|checkout time|early check ?in|late check ?out|late checkout|incidentals?|incidental hold|deposit|security deposit|hold on (my )?card|mobile check ?in|mobile key)$/,
      tip: 'Check-in 3 PM, check-out 11 AM; early or late for a fee through Resort Services.' },
    { id: 'fee', at: 'fb', k: 'Resort fee', s: '$55 a night plus tax',
      t: 'It covers in-room Wi-Fi for up to four devices, self-parking, the Fitness Center for up to two people, the concierge (special dining access and spa bookings) and local, U.S. long-distance and toll-free calls.',
      links: [['FAQ page', FBP + '/information/frequently-asked-questions/']],
      rx: /^(resort fees?|daily fees?|what does the resort fee include|wifi|wi ?fi|wifi password|wireless|internet)$/,
      tip: 'Resort fee: $55 a night plus tax, with Wi-Fi for four devices, self-parking, the gym and calls.' },
    { id: 'park', at: 'fb', k: 'Parking', s: 'self-parking free for hotel guests',
      t: 'Free self-parking for hotel guests (scan the room key at the gate), Fontainebleau Rewards members (scan the card) and Nevada residents (scan a Nevada license at the exit); everyone else gets the first hour free, then $20 up to 24 hours. Event nights can have special pricing. Diners, shoppers and Lapis Spa guests who are not staying get valet validation. EV chargers at valet and on P1 by the main lobby entrance. No oversize parking: the garage clears 6′10″.',
      links: [['FAQ page', FBP + '/information/frequently-asked-questions/']],
      rx: /^(parking|park|park the car|park my car|can (i|we) park|to park|self ?parking|valet|valet parking|parking fees?|parking costs?|how much is parking|garage|parking garage|parking validation|validation|validate parking|ev charging|ev chargers?|electric car charging|car charging|charging stations?|tesla charging|tesla chargers?|oversized? parking|rv parking|truck parking)$/,
      tip: 'Parking: free self-parking for hotel guests (scan the room key); visitors get the first hour free, then $20.' },
    { id: 'bed', at: 'fb', k: 'Rollaway beds & refrigerators', s: 'rollaways from $50 a night',
      t: 'Add a rollaway to the reservation online or ask at check-in. Every room has a cooling drawer; for a refrigerator for medical needs, tell the Front Desk on arrival.',
      links: [['FAQ page', FBP + '/information/frequently-asked-questions/']],
      rx: /^(rollaways?|roll ?aways?|rollaway beds?|roll ?away beds?|extra beds?|cots?|fridges?|refrigerators?|mini ?fridges?|medical fridge|medical refrigerator)$/,
      tip: 'Rollaway beds from $50 a night; every room has a cooling drawer, and medical refrigerators on request.' },
    { id: 'smoke', at: 'fb', k: 'Smoking', s: 'casino floor only',
      t: 'Smoking anything in a guest room is prohibited (cigarettes, cigars, vapes, hookah, marijuana); tobacco may be smoked on the casino floor only.',
      links: [['FAQ page', FBP + '/information/frequently-asked-questions/']],
      rx: /^(smoking|smoke|smoking policy|smoking areas?|smoking rooms?|non ?smoking|can i smoke|where can i smoke|cigarettes?|vape|vapes|vaping|e ?cigs?|e ?cigarettes?)$/,
      tip: 'Smoking: tobacco on the casino floor only; nothing in guest rooms.' },
    { id: 'box', at: 'fb', k: 'Box office & will-call', s: 'open on event days only',
      t: 'Hours vary by event. By phone Monday to Friday 10 AM – 5 PM: 702-678-9780 or boxoffice@fblasvegas.com; on weekdays the Concierge Desk sells tickets in person. BleauLive Theater: bags up to 8.5″ × 11″, all bags searched; most events allow re-entry until about 15 minutes before the scheduled end.',
      links: [['FAQ page', FBP + '/information/frequently-asked-questions/']],
      rx: /^(box office|boxoffice|box office hours|will ?call|ticket office|ticket pick ?up|pick up tickets|bag policy|bag size|clear bag|clear bag policy|re ?entry|theater bag policy|theatre bag policy)$/,
      tip: 'Box office and will-call open on event days only; phone 702-678-9780, Mon–Fri 10 AM – 5 PM.' },
    { id: 'gym', at: 'fb', k: 'Fitness Center', s: 'Level 2 · daily 5 AM – 7 PM',
      t: 'Free morning group classes for hotel guests (stretch, recovery, strength): reserve at (702) 678-4410. Personal training and Pilates reformer by appointment.',
      links: [['Page', FBP + '/wellness/fitness-center/']],
      rx: /^(gym|gyms|the gym|fitness|fitness center|fitness centre|work ?out|workouts|exercise|weights|treadmill|peloton|trainer|personal trainer|personal training|pilates|yoga|stretch|stretching|fitness class|fitness classes|workout class|workout classes)$/,
      tip: 'Gym: Fitness Center on Level 2, daily 5 AM – 7 PM; free morning group classes for hotel guests.' },
    { id: 'spa', at: 'fb', k: 'Lapis Spa & Wellness', s: 'daily 9 AM – 7 PM',
      t: 'Friday to Sunday for registered hotel guests only; open to the public Monday to Thursday.',
      links: [['Page', FBP + '/wellness/lapis-spa-and-wellness/']] },
    { id: 'nails', at: 'fb', k: 'Nail Lounge at Lapis', s: 'daily 9 AM – 7 PM',
      t: 'Manicures and pedicures. 702-678-4300.', links: [['Page', FBP + '/wellness/nail-salon/']],
      rx: /^(nails?|nail salon|nail salons|manicures?|pedicures?|mani pedi|mani|pedi|gel nails|nail spa)$/,
      tip: 'Nails: the Nail Lounge at Lapis Spa, daily 9 AM – 7 PM, 702-678-4300.' },
    { id: 'hair', at: 'fb', k: 'IGK Salon', s: 'Level 2 · Mon – Wed 11 AM – 7 PM, Thu – Sun 10 AM – 7 PM',
      t: 'Cuts, color, blowouts, extensions, updos and makeup; women’s cuts from $200, men’s from $150, blowouts from $100. Call or text 702-678-4444 (#84444 from the room).',
      links: [['Page', FBP + '/wellness/igk-salon/']],
      rx: /^(hair|hair salon|hair salons|salon|salons|hairdresser|haircuts?|hair cuts?|blowouts?|blow outs?|blow ?dry|hair ?stylists?|stylists?|updos?|makeup|make up|makeup artists?|hair and makeup|barbers?|barber ?shops?)$/,
      tip: 'Hair and makeup: IGK Salon on Level 2, 702-678-4444 (#84444 from the room).' },
    { id: 'iv', at: 'fb', k: 'NutriDrip IV Drip Lounge', s: 'Level 2 · Mon – Thu 10 AM – 6 PM, Fri – Sun 9 AM – 7 PM',
      t: 'Wellness and recovery IV drips (hangover, jet lag), also brought to the room. 702-678-3747.',
      links: [['Page', FBP + '/wellness/nutridrip-iv-drip-lounge/']],
      rx: /^(iv|i v|ivs|iv drips?|iv therapy|drips?|hangovers?|hung ?over|hangover cure|jet ?lag|hydration|nutridrip)$/,
      tip: 'IV drips for hangovers or jet lag: NutriDrip on Level 2, or in the room, 702-678-3747.' },
    { id: 'lost', at: 'fb', k: 'Lost & Found', s: 'online form on the FAQ page',
      t: 'Or call 702-678-4460, ext. 84461. Found something? Hand it to the nearest Fontainebleau Security Officer.',
      links: [['FAQ page', FBP + '/information/frequently-asked-questions/']],
      rx: /^(lost and found|lost found|lost item|lost items|lost something|lost my (phone|wallet|bag|keys|id|purse|jacket)|left my (phone|wallet|bag|keys|id|purse|jacket)|lost phone|lost wallet)$/,
      tip: 'Lost & Found: the online form on Fontainebleau’s FAQ page, or 702-678-4460 ext. 84461.' },
    { id: 'deliv', at: 'fb', k: 'Food delivery (DoorDash, Uber Eats)', s: 'meet the driver',
      t: 'The hotel does not accept or hold third-party deliveries: guests meet the driver at the elevator bank on the casino floor or in the front desk lobby. In-room dining is available.',
      links: [['FAQ page', FBP + '/information/frequently-asked-questions/']],
      rx: /^(doordash|door ?dash|uber ?eats|grubhub|postmates|food delivery|delivery|deliveries|deliver food|order food|order delivery)$/,
      tip: 'Food delivery: guests meet the driver at the casino-floor elevator bank or the front desk lobby.' },
    { id: 'pets', at: 'fb', k: 'Pets', s: 'service animals only',
      t: 'Pets are not permitted in the resort; service animals are.', links: [['FAQ page', FBP + '/information/frequently-asked-questions/']],
      rx: /^(pets?|dogs?|my dog|pet friendly|dog friendly|pets allowed|dogs allowed|pet policy|service animals?|service dogs?|emotional support (animal|dog)s?)$/,
      tip: 'Pets are not permitted at Fontainebleau; service animals are.' },
    { id: 'casino', at: 'fb', k: 'Casino', s: 'table games, slots, race & sportsbook',
      t: 'The High Limit room has table games, high-limit slots and poker machines; Solo Lounge is a quieter room for roulette and blackjack with cocktails; The Tavern is the race & sportsbook, with big screens and pub food. No poker room (poker novelty games only). Smoking is allowed on the casino floor. Casino hosts, credit and front money: the casino page. Problem Gambling HelpLine 1-800-GAMBLER.',
      links: [['Casino page', FBP + '/casino/'], ['Casino hosts', FBP + '/casino/meet-our-team/'], ['Join Fontainebleau Rewards', FBP + '/fb-rewards/']],
      rx: /^(casinos?|the casino|casino floor|gambl(e|ing)|blackjack|craps|roulette|baccarat|slots?|slot machines?|table games?|video poker|poker|poker rooms?|pai gow|high limit|high limit room|sports ?book|sports ?betting|bet on (the )?games?|place a bet|casino hosts?|players? club|rewards card|fontainebleau rewards)$/,
      tip: 'Casino: table games, slots, High Limit, Solo Lounge (roulette and blackjack) and The Tavern race & sportsbook.' },
    { id: 'pool', at: 'fb', k: 'Pools in winter', s: 'one pool open for hotel guests',
      t: 'The main pool areas closed for the season on Nov 1, 2026; one pool stays open year-round for registered hotel guests (where can change with weather or events).',
      links: [['FAQ page', FBP + '/information/frequently-asked-questions/']] }];
  BR.needFor = q => {
    // the question words around the need go ("what time is check out", "box office hours", "when does the gym open")
    const s = BR.fold(String(q || '')).replace(/[’'‘`]/g, '').replace(/[^a-z0-9+ ]+/g, ' ')
      .replace(/\b(where( is| s|s)?|is there|do you have|any|a|an|the|nearest|closest|near( here| by|by)?|close by|i need|we need|need|find|get|what time( is| does| do)?|when( is| does| do)?|how much( is| does)?|whats|what s|what is)\b/g, ' ')
      .replace(/\s+/g, ' ').trim().replace(/ (open|opens|close|closes|hours)$/, '');
    return s ? BR.NEEDS.find(n => n.rx && n.rx.test(s)) || null : null;
  };
  BR.goNeed = n => {
    const el = document.getElementById('need-' + n.id) || document.getElementById('needs'); if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 2600);
    BR.toast(n.tip || n.k);
  };
  const needHref = u => u.indexOf('map:') === 0 ? route(u.slice(4)) : u.indexOf('walk:') === 0 ? route(u.slice(5), 'walking') : u;
  const toMi = (a, b) => {
    const r = x => x * Math.PI / 180, dLa = r(b[0] - a[0]), dLo = r(b[1] - a[1]);
    return 3958.8 * 2 * Math.asin(Math.sqrt(Math.sin(dLa / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLo / 2) ** 2));
  };
  const route = (to, mode, from) => 'https://www.google.com/maps/dir/?api=1&origin=' + encodeURIComponent(from || BR.ORIGIN) +
    '&destination=' + encodeURIComponent(to + ', Las Vegas, NV') + (mode ? '&travelmode=' + mode : '');
  const uber = d => 'https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[latitude]=' + d[2] + '&dropoff[longitude]=' + d[3] +
    '&dropoff[nickname]=' + encodeURIComponent(d[0].replace(/[“”]/g, ''));
  const stationAt = s => s.replace(/’/g, "'") + ' Monorail Station';
  // every way to one place: the card shows the short line (s), the guest's copy the full one (t), both with the same links
  BR.howTo = d => {
    const o = d[4] || {}, T = BR.transit(), mi = toMi(FB_LL, [d[2], d[3]]), opts = [];
    if (o.w) opts.push({ k: 'Walk', s: mi > 1 ? 'a long walk' : '', t: 'about ' + mi.toFixed(1) + ' miles' + (mi > 1 ? ', a long walk' : ''), links: [['Walking map', route(d[1], 'walking')]] });
    opts.push({ k: 'Car, taxi or Uber', s: '', t: 'rideshare pickup is on Level V1 at Fontainebleau (South Lobby escalators or elevators)', links: [['Drive time', route(d[1])], ['Uber', uber(d)]] });
    // Fontainebleau lists the standard fare; the Airport ride is booked on vegasloop.com, so its card quotes no price
    const fare = o.lf ? 'times and fare on vegasloop.com' : 'one ride ' + T.loop.fares.single;
    if (o.l) opts.push({ k: 'Vegas Loop', s: 'Level V1 to ' + o.l + ' · ' + (o.lf ? 'fare on vegasloop.com' : T.loop.fares.single),
      t: 'from Fontainebleau’s Loop station (Level V1, far lane of Rideshare Pickup) to ' + o.l + '; ' + fare, links: [['Tickets', 'https://vegasloop.com/']] });
    if (o.m) {
      const n = MONO.indexOf(o.m), there = o.m === d[0];
      const ride = n + ' stop' + (n === 1 ? '' : 's') + ' south to ' + o.m + (there ? '' : ', then walk');
      opts.push({ k: 'Monorail', s: 'SAHARA station, ' + ride, t: 'walk north to the SAHARA monorail station and ride ' + ride + '; one ride ' + T.mono.fares.one,
        links: [['Walk to the station', route(stationAt('SAHARA Las Vegas'), 'walking')]].concat(there ? [] : [['From the station', route(d[1], 'walking', stationAt(o.m) + ', Las Vegas, NV')]]) });
    }
    if (o.b) opts.push({ k: 'Bus', s: o.b === 's' ? 'the Deuce from the Circus Circus stop' : o.b === 'n' ? 'the Deuce heading north' : '',
      t: o.b === 's' ? 'the Deuce down the Strip, from the stop at Circus Circus across Las Vegas Blvd' : o.b === 'n' ? 'the Deuce heading north toward Downtown' : 'the map shows the route and the next bus',
      links: [['Bus times', route(d[1], 'transit')]] });
    return { mi, opts, tip: o.tip || '' };
  };
  const routeText = d => {
    const h = BR.howTo(d), name = d[0].replace(/[“”]/g, '"');
    const head = 'Getting to ' + name + ' from Fontainebleau Las Vegas' + (h.mi >= 0.25 ? ' (about ' + h.mi.toFixed(1) + ' miles)' : '');
    const txt = [head].concat(h.opts.map(x => '• ' + x.k + ': ' + x.t + '. ' + x.links.map(l => l[0] + ': ' + l[1]).join(' · ')), h.tip ? [h.tip] : []).join('\n');
    const html = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#101826"><p style="margin:0 0 6px"><b>' + esc(head) + '</b></p>' +
      '<ul style="margin:0;padding-left:18px">' + h.opts.map(x => '<li><b>' + esc(x.k) + ':</b> ' + esc(x.t) + '. ' +
      x.links.map(l => '<a href="' + esc(l[1]) + '" style="color:#254580">' + esc(l[0]) + '</a>').join(' · ') + '</li>').join('') + '</ul>' +
      (h.tip ? '<p style="margin:6px 0 0">' + esc(h.tip) + '</p>' : '') + '</div>';
    return { txt, html };
  };
  BR.routeText = routeText;
  BR.renderGetting = function () {
    const el = $('#getting-body'); if (!el) return;
    const T = BR.transit(), L = T.loop, M = T.mono;
    const ln = (u, t, cls) => '<a' + (cls ? ' class="' + cls + '"' : '') + ' href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(t) + '</a>';
    const list = a => a.join(', ').replace(/, ([^,]*)$/, ' and $1');
    const checked = [L.stations_checked, L.fb_checked, M.checked].filter(Boolean).sort()[0];
    const how = '<div class="gt-how">' +
      '<div class="gt-mode"><h4>Car, taxi or rideshare</h4><p>Rideshare pickup is on <b>Level V1</b>: South Lobby escalators or elevators.</p>' +
        '<p class="fine">Every place below has a drive-time map and an Uber button that opens Uber with the drop-off filled in.</p></div>' +
      '<div class="gt-mode"><h4>Vegas Loop · Teslas in tunnels</h4><p>Fontainebleau’s station is on <b>Level V1</b>, in the far lane of Rideshare Pickup (South Lobby escalators or elevators). ' +
        'It goes straight to ' + esc(list(L.direct)) + '. Airport trips run at limited times, and part of that ride is on surface streets.</p>' +
        '<p class="fine">One ride ' + esc(L.fares.single) + ' · round trip ' + esc(L.fares.round) + ' · day pass ' + esc(L.fares.day) + ' · 2 and under ride free · buy at ' +
        ln('https://vegasloop.com/', 'vegasloop.com') + ' or scan the QR code at the station</p>' +
        '<p class="fine"><b>Stations open now:</b> ' + esc(L.active.join(' · ')) + (L.soon && L.soon.length ? '<br><b>Opening soon:</b> ' + esc(L.soon.join(' · ')) : '') + '</p></div>' +
      '<div class="gt-mode"><h4>Monorail · SAHARA to MGM Grand</h4><p>The nearest station is <b>SAHARA</b>, about half a mile north. From SAHARA’s main entrance, stay right and walk toward the back of the resort until you see Starbucks; ' +
        'the walkway to the station is near the Alexandria Tower. Take the escalator or elevator to level 2 for tickets. ' + ln(route(stationAt('SAHARA Las Vegas'), 'walking'), 'Walking map') + '</p>' +
        '<p class="fine">' + esc(MONO.join(' → ')) + ' · a train every 4–8 minutes · ' + esc(M.hours.map(h => h[0] + ' ' + h[1]).join(' · ')) +
        ' · one ride ' + esc(M.fares.one) + ' (' + esc(M.fares.one_e) + ' online) · 1-day pass ' + esc(M.fares.day) + ' (' + esc(M.fares.day_e) + ' online) · 5 and under ride free · ' +
        'Nevada residents ride for $1 with a Nevada ID at the booth · elevators at every station</p></div>' +
      '<div class="gt-mode"><h4>Bus · the Deuce, around the clock</h4><p>Down the Strip: the stop at <b>Circus Circus</b>, right across Las Vegas Blvd. Toward Downtown and Fremont Street: the Deuce heading north.</p>' +
        '<p class="fine">Every place below has a bus-times map with the exact stop and the next bus. ' + ln('https://www.rtcsnv.com/', 'RTC fares and passes') + '</p></div></div>' +
      (checked ? '<p class="fine gt-checked">Loop, monorail and Fontainebleau facts last checked ' + esc(new Date(checked + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })) + ' on the operators’ own sites.</p>' : '');
    const card = (d, i) => {
      const h = BR.howTo(d);
      return '<div class="gd"><h4><span>' + esc(d[0]) + '</span><small>' + (h.mi < 0.25 ? 'next door' : h.mi.toFixed(1) + ' mi') + '</small></h4><ul>' +
        h.opts.map(x => '<li><b>' + esc(x.k) + '</b>' + (x.s ? ' · ' + esc(x.s) : '') + '<span class="gd-btns">' + x.links.map(l => ln(l[1], l[0], 'gd-btn')).join('') + '</span></li>').join('') + '</ul>' +
        (h.tip ? '<p class="fine">' + esc(h.tip) + '</p>' : '') + '<button type="button" class="gd-copy" data-gcopy="' + i + '">Copy for the guest</button></div>';
    };
    const need = n => '<li id="need-' + n.id + '"><b>' + esc(n.k) + '</b>' + (n.s ? ' · ' + esc(n.s) : '') + '<span class="nd-t">' + esc(n.t) + '</span>' +
      '<span class="gd-btns">' + n.links.map(l => ln(needHref(l[1]), l[0], 'gd-btn')).join('') + '</span></li>';
    const needs = '<h3 class="gt-h" id="needs">Guest needs · health, errands and hotel services</h3><p class="fine">Read on each operator’s own page on ' +
      esc(new Date(BR.NEEDS_CHECKED + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })) +
      '. Typing “pharmacy”, “gym”, “hangover” or “FedEx” in the search box jumps here.</p><div class="nd-grid">' +
      '<div class="gt-card"><h3>Nearby</h3><ul class="nd-list">' + BR.NEEDS.filter(n => n.at === 'near').map(need).join('') + '</ul></div>' +
      '<div class="gt-card"><h3>At Fontainebleau</h3><ul class="nd-list">' + BR.NEEDS.filter(n => n.at === 'fb').map(need).join('') + '</ul></div></div>';
    el.innerHTML = how + '<h3 class="gt-h">Where to? Every way to get there</h3><p class="fine">Miles are straight-line from Fontainebleau. ' +
      '“Copy for the guest” puts every option and its link on the clipboard, ready to paste into a text or an email.</p><div class="gd-grid">' + BR.DEST.map(card).join('') + '</div>' + needs +
      '<div class="gt-grid"><div class="gt-card"><h3>Transit, airport &amp; roads</h3><ul class="gt-links">' +
      BR.LINKS.map(l => '<li>' + ln(l[1], l[0]) + '</li>').join('') + '</ul></div>' +
      '<div class="gt-card"><h3>Good to know at the desk</h3><ul class="gt-tips">' +
      '<li><b>21 and over</b> to gamble, drink, or get into nightclubs and dayclubs: guests need a government photo ID.</li>' +
      '<li><b>Big-event nights</b> (Allegiant Stadium, T-Mobile Arena, Sphere) jam the Strip: send guests early, or have them walk the last stretch.</li>' +
      '<li><b>Allegiant Stadium</b> uses a clear-bag policy: check the venue page before a game or concert.</li>' +
      '<li><b>Sphere</b> sits behind The Venetian; guests can walk over from The Venetian.</li>' +
      '<li><b>Downtown</b> is about 15 minutes by car; the Deuce bus runs down the Strip around the clock.</li>' +
      '<li><b>Walkable from here:</b> Resorts World, Wynn &amp; Encore, SAHARA, Circus Circus and the Convention Center.</li></ul></div></div>';
    el.onclick = e => {
      const b = e.target.closest('[data-gcopy]'); if (!b) return;
      const d = BR.DEST[+b.dataset.gcopy], g = routeText(d);
      copy(g.txt, 'Copied: every way to ' + d[0].replace(/[“”]/g, '') + ', ready to paste into a text or an email', g.html);
    };
  };

  /* ---------- an honest warning when the listings have not refreshed for a while ---------- */
  BR.staleCheck = function () {
    const el = $('#stale'); if (!el) return;
    const u = (BR.D.events || {}).updated, ms = typeof u === 'number' ? u * 1000 : Date.parse(u || ''), h = ms ? (Date.now() - ms) / 36e5 : 0;
    el.hidden = !(h > 18);
    if (h > 18) el.textContent = 'Listings last refreshed ' + Math.round(h) + ' hours ago: confirm times with the venue before booking.';
  };
})(window.BR);
