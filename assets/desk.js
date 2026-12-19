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
    ['vegetarian', 'Vegetarian & vegan'], ['gluten free', 'Gluten-free'],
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
  // dated desk notes above the results of a matching ask: each names its source and disappears after its date
  BR.NOTES = [
    { rx: /new year|\bnye\b|firework|countdown/i, until: '2027-01-01', src: 'Las Vegas Sun, Dec 17, 2026',
      html: '<b>Midnight on the Strip:</b> eight minutes of fireworks by Fireworks by Grucci (theme “Lucky Sevens”), launched from the roofs of nine resorts: ' +
        '<b>Fontainebleau</b>, MGM Grand, Aria, Planet Hollywood, Caesars Palace, Treasure Island, The Venetian, Resorts World and The STRAT. ' +
        'About 350,000 people fill the Strip for it, so expect heavy crowds and traffic. <b>Downtown:</b> Fremont Street’s 21+ Countdown Under the Canopy starts at 7 pm ' +
        '(tickets at fremontstreetexperience.com).' },
    { rx: /vegan|vegetarian|veggie|plant based|meatless|gluten|celiac|coeliac/i, until: '2099-12-31', src: 'each restaurant’s own menu or page, checked Dec 18, 2026',
      html: '<b>Diet asks:</b> these restaurants’ own menus or pages show vegan, vegetarian or gluten-free dishes. Tap a card to see what that menu marks. ' +
        'For celiac or a serious allergy, tell the restaurant when booking and remind the server at the table.' }];
  BR.deskNote = q => {
    const t = BR.today(), n = BR.NOTES.find(x => t <= x.until && x.rx.test(q || ''));
    return n ? '<div class="rs-note">' + n.html + ' <span class="fine">Source: ' + esc(n.src) + '</span></div>' : '';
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
    el.innerHTML = how + '<h3 class="gt-h">Where to? Every way to get there</h3><p class="fine">Miles are straight-line from Fontainebleau. ' +
      '“Copy for the guest” puts every option and its link on the clipboard, ready to paste into a text or an email.</p><div class="gd-grid">' + BR.DEST.map(card).join('') + '</div>' +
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
