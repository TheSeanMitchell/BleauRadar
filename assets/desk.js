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
    let all = ((BR.D.dining && BR.D.dining.items) || []).filter(r => BR.openNow(r.hrs) === true)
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
    const likely = ((BR.D.dining && BR.D.dining.items) || []).filter(r => BR.openNow(r.hrs) == null && !UNSURE.test(r.hrs || '') &&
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
      const facts = [vi.p ? 'Tickets from $' + vi.p : '', vi.len ? 'Run time ' + vi.len : '', vi.age ? 'Ages ' + vi.age : (/18\+|21\+/.test(o.age || '') ? 'Ages ' + o.age : '')].filter(Boolean).join(' · ');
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
        r.menu ? 'Menu: ' + BR.safeUrl(r.menu) : '', rs ? 'Reservations: ' + rs : '', r.u ? 'Website: ' + BR.safeUrl(r.u) : '',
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
  BR.DEST = [['Airport · Harry Reid (LAS)', 'Harry Reid International Airport'], ['Convention Center · West Hall', 'Las Vegas Convention Center West Hall', 1],
    ['Sphere', 'Sphere, 255 Sands Ave'], ['T-Mobile Arena', 'T-Mobile Arena'], ['Allegiant Stadium', 'Allegiant Stadium'], ['Fremont Street Experience', 'Fremont Street Experience'],
    ['Arts District (18b)', 'Las Vegas Arts District'], ['“Welcome to Las Vegas” sign', 'Welcome to Fabulous Las Vegas Sign'], ['Bellagio Fountains', 'Fountains of Bellagio'],
    ['High Roller', 'High Roller Observation Wheel'], ['Fashion Show mall', 'Fashion Show Las Vegas'], ['North Premium Outlets', 'Las Vegas North Premium Outlets'],
    ['South Premium Outlets', 'Las Vegas South Premium Outlets'], ['Red Rock Canyon', 'Red Rock Canyon Visitor Center'], ['Hoover Dam', 'Hoover Dam'], ['Seven Magic Mountains', 'Seven Magic Mountains']];
  BR.LINKS = [['RTC · the Deuce and bus passes', 'https://www.rtcsnv.com/'], ['Las Vegas Monorail', 'https://www.lvmonorail.com/'],
    ['Harry Reid Airport · flights and terminals', 'https://www.harryreidairport.com/'], ['Traffic and road closures · Nevada 511', 'https://www.nvroads.com/'],
    ['Las Vegas forecast · National Weather Service', 'https://forecast.weather.gov/MapClick.php?lat=36.1375&lon=-115.1547']];
  BR.renderGetting = function () {
    const el = $('#getting-body'); if (!el) return;
    const go = x => '<a class="dest" href="' + esc(BR.dirHref(x[1], '', x[2])) + '" target="_blank" rel="noopener noreferrer">' + icon('pin') + '<span>' + esc(x[0]) +
      '</span><small>' + (x[2] ? 'walk' : 'drive') + '</small></a>';
    el.innerHTML = '<div class="gt-grid"><div class="gt-card"><h3>Directions from Fontainebleau</h3><p class="fine">Opens Google Maps with today’s traffic and travel time.</p><div class="dests">' +
      BR.DEST.map(go).join('') + '</div></div><div class="gt-card"><h3>Transit, airport &amp; roads</h3><ul class="gt-links">' +
      BR.LINKS.map(l => '<li><a href="' + esc(l[1]) + '" target="_blank" rel="noopener noreferrer">' + esc(l[0]) + '</a></li>').join('') + '</ul>' +
      '<h3>Good to know at the desk</h3><ul class="gt-tips">' +
      '<li><b>21 and over</b> to gamble, drink, or get into nightclubs and dayclubs: guests need a government photo ID.</li>' +
      '<li><b>Big-event nights</b> (Allegiant Stadium, T-Mobile Arena, Sphere) jam the Strip: send guests early, or have them walk the last stretch.</li>' +
      '<li><b>Allegiant Stadium</b> uses a clear-bag policy: check the venue page before a game or concert.</li>' +
      '<li><b>Sphere</b> sits behind The Venetian; guests can walk over from The Venetian.</li>' +
      '<li><b>Downtown</b> is about 15 minutes by car; the Deuce bus runs down the Strip around the clock.</li>' +
      '<li><b>Walkable from here:</b> Resorts World, Wynn &amp; Encore, SAHARA, Circus Circus and the Convention Center.</li></ul></div></div>';
  };

  /* ---------- an honest warning when the listings have not refreshed for a while ---------- */
  BR.staleCheck = function () {
    const el = $('#stale'); if (!el) return;
    const u = (BR.D.events || {}).updated, ms = typeof u === 'number' ? u * 1000 : Date.parse(u || ''), h = ms ? (Date.now() - ms) / 36e5 : 0;
    el.hidden = !(h > 18);
    if (h > 18) el.textContent = 'Listings last refreshed ' + Math.round(h) + ' hours ago: confirm times with the venue before booking.';
  };
})(window.BR);
