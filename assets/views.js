/* BleauRadar · views.js — draws every section of the page. */
'use strict';
(function (BR) {
  const { esc, safeUrl } = BR;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const icon = (id, cls) => '<svg class="i' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="#i-' + id + '"></use></svg>';
  const LEVEL = ['', 'Low', 'Moderate', 'High', 'Very high'];
  const RIBBON = '<div class="fb-ribbon">' + icon('star') + 'Fontainebleau Las Vegas</div>';
  const empty = (msg, cls) => '<div class="empty' + (cls ? ' ' + cls : '') + '">' + msg + '</div>';
  const chip = (val, label, n, on, grp) => '<button type="button" class="chip' + (on ? ' on' : '') + '" data-chip="' + grp + '" data-v="' + esc(val) + '">' +
    esc(label) + (n != null ? '<span class="n">' + n + '</span>' : '') + '</button>';
  Object.assign(BR, { $, $$, icon, LEVEL, empty, chip });

  /* ---------- links: BRAVO first, Ticketmaster second, then the rest ---------- */
  BR.bravoHref = t => {
    const tpl = (BR.settings && BR.settings.bravo) || '';
    return tpl ? safeUrl(tpl.indexOf('{q}') >= 0 ? tpl.split('{q}').join(encodeURIComponent(t)) : tpl) : '';
  };
  const cleanT = t => String(t || '').replace(/\s+[—–-]\s+select dates$/i, '');
  BR.tmHref = o => safeUrl(o.tmu) || 'https://www.ticketmaster.com/search?q=' + encodeURIComponent(cleanT(o.t));
  BR.ytHref = (t, extra) => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(cleanT(t) + ' ' + (extra || 'Las Vegas'));
  BR.mapHref = (name, where) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([name, where, 'Las Vegas, NV'].filter(Boolean).join(', '));
  const ext = (href, label, cls, title) => href ? '<a class="' + cls + '" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer"' +
    (title ? ' title="' + esc(title) + '"' : '') + '>' + label + '</a>' : '';
  function bravoBtn(t, ok) {
    const h = BR.bravoHref(cleanT(t)), cls = 'btn bravo' + (ok ? ' ok' : '');
    const title = ok ? 'Sold through BRAVO (concierge credit)' : 'Check BRAVO for this show';
    return h ? ext(h, 'BRAVO', cls, title)
      : '<button type="button" class="' + cls + '" data-act="bravo" data-t="' + esc(cleanT(t)) + '" title="' + title + ' (copies the name)">BRAVO</button>';
  }
  // the desk books a lot through Vegas.com: open its page for this show (a search limited to vegas.com)
  // the show's own Vegas.com page when its name matches Vegas.com's show list, otherwise a search limited to vegas.com
  const VC_STOP = new Set(['las', 'vegas', 'show', 'shows', 'the', 'live', 'at', 'in', 'a', 'of', 'and', 'by']);
  const vcToks = s => BR.fold(s).replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(w => w && !VC_STOP.has(w));
  let VC = null;
  function vcHref(t) {
    // Cirque pages are one word under cirque-du-soleil/ (o-las-vegas, ka-las-vegas): the category joins the name
    if (!VC) VC = (((BR.D && BR.D.vegascom) || {}).shows || []).map(u => { const p = u.split('/'), k = vcToks(p[p.length - 2].replace(/-/g, ' '));
      return { u, k: k.length === 1 && /cirque/.test(p[p.length - 3]) ? k.concat(vcToks(p[p.length - 3].replace(/-/g, ' '))) : k }; })
      .filter(x => x.k.length).sort((a, b) => b.k.length - a.k.length);
    const tt = new Set(vcToks(cleanT(t)));
    const hit = tt.size && (VC.find(x => x.k.length >= Math.min(2, tt.size) && x.k.every(w => tt.has(w))) ||
      (tt.size >= 3 && VC.find(x => [...tt].every(w => x.k.includes(w)))));
    return hit ? hit.u : 'https://www.google.com/search?q=' + encodeURIComponent('site:vegas.com ' + cleanT(t));
  }
  function tix(o, compact) {
    if (o.free) return o.u ? ext(safeUrl(o.u), 'Details', 'btn ghost') : '';
    return bravoBtn(o.t, o.bravo) + ext(BR.tmHref(o), 'Ticketmaster', 'btn tm', 'Ticketmaster') + ext(vcHref(o.t), 'Vegas.com', 'btn ghost', 'Find this show on Vegas.com') +
      (o.u ? ext(safeUrl(o.u), compact ? 'Site' : 'Official site', 'btn ghost', 'Official site') : '');
  }
  const iconLinks = (t, where, yt) => ext(BR.ytHref(t, yt), icon('play'), 'ic yt', 'Watch on YouTube') + ext(BR.mapHref(t, where), icon('pin'), 'ic', 'Open in Google Maps');
  // the + on a card turns into a ✓ once that show, restaurant or activity is in the guest's itinerary
  const addBtn = (ref, title, name, date) => {
    const inIt = name && BR.itinHas && BR.itinHas(name, date), tip = inIt ? 'In the itinerary · add another date or time' : (title || 'Add to itinerary');
    return '<button type="button" class="ic add' + (inIt ? ' in' : '') + '" data-act="add" data-ref="' + esc(ref) + '" data-name="' + esc(name || '') +
      (date ? '" data-date="' + esc(date) : '') + '" title="' + esc(tip) + '" aria-label="' + esc(tip) + '">' + icon(inIt ? 'check' : 'plus') + '</button>';
  };
  Object.assign(BR, { bravoBtn, ext });

  /* ---------- small pieces ---------- */
  BR.risk = (o, label) => '<span class="risk r' + o.level + '" title="Sell-out risk: ' + LEVEL[o.level] + '"><i></i><i></i><i></i><i></i>' +
    (label ? '<em>' + LEVEL[o.level] + '</em>' : '') + '</span>';
  BR.timeHtml = function (o) {
    if (o.tents && o.times && o.times.length === o.tents.length) {
      return o.times.map((t, i) => o.tents[i] ? '<i class="tent" title="Tentative: starred on the desk guide">' + esc(t) + '*</i>' : esc(t)).join(' &amp; ');
    }
    if (o.tm) return esc(o.tm);
    return o.ongoing ? 'Through ' + esc(BR.fmtShort(o.ongoing)) : 'Time TBA';
  };
  const compactTimes = o => (o.tm || '').replace(/:00/g, '').replace(/\s?PM/g, 'p').replace(/\s?AM/g, 'a');
  BR.venueTxt = o => {
    const v = o.v || '', h = o.h || '';
    if (h && !BR.fold(v).includes(BR.fold(h).split(/[ /]/)[0])) return v ? v + ' · ' + h : h;
    return v || h || o.prop || '';
  };
  const whereOf = o => [o.v, o.h].filter(Boolean).join(', ');
  function badges(o, compact) {
    const b = [];
    if (o.fb) b.push('<span class="b b-fb">' + icon('star') + 'Fontainebleau</span>');
    else if (o.top) b.push('<span class="b b-top">' + (o.gid ? 'Show guide' : 'Top tier') + '</span>');
    if (o.bravo) b.push('<span class="b b-bravo">BRAVO</span>');
    if (o.buzz) b.push('<span class="b b-buzz">' + esc(o.buzz) + '</span>');
    if (o.isNew) b.push('<span class="b b-new">Just announced</span>');
    if (BR.isAdult(o)) b.push('<span class="b b-adult">' + esc(o.age || '21+') + '</span>');
    if (o.sel) b.push('<span class="b b-tent">Select dates</span>');
    else if (o.usual) b.push('<span class="b b-tent" title="Projected from the desk guide’s weekly schedule: confirm the date before booking">Usual schedule · confirm</span>');
    else if (o.tent) b.push('<span class="b b-tent">Tentative</span>');
    if (o.free) b.push('<span class="b b-free">Free</span>');
    const hol = o.d && BR.holiday(o.d);
    if (hol && /Christmas|New Year/.test(hol)) b.push('<span class="b b-hol">' + esc(hol) + '</span>');
    if (!compact) b.push('<span class="b b-cat">' + esc(BR.catLabel(o.cat)) + '</span>');
    return b.join('');
  }
  function placeBadges(x) {
    const b = [];
    if (x.fb) b.push('<span class="b b-fb">' + icon('star') + 'Fontainebleau</span>');
    else if (x.top) b.push('<span class="b b-top">Top pick</span>');
    if (x.bravo) b.push('<span class="b b-bravo">BRAVO</span>');
    if (x.ver) b.push('<span class="b b-ver" title="Hours checked ' + esc(x.ver) + '">' + icon('check') + 'Verified ' + esc(BR.fmtShort(x.ver)) + '</span>');
    if (/18\+|21\+/.test(x.age || '')) b.push('<span class="b b-adult">' + esc(x.age) + '</span>');
    (x.tags || []).slice(0, 3).forEach(t => b.push('<span class="b b-tag">' + esc(String(t).replace(/-/g, ' ')) + '</span>'));
    return b.join('');
  }
  Object.assign(BR, { badges, placeBadges });

  /* ---------- cards ---------- */
  BR.evCard = function (o, opt) {
    opt = opt || {};
    const cls = 'card ev' + (o.fb ? ' fb' : o.top ? ' top' : '') + (BR.isAdult(o) ? ' adult' : '');
    return '<article class="' + cls + '" data-open="o:' + o.id + '" tabindex="0">' + (o.fb ? RIBBON : '') +
      '<div class="card-top"><span class="when">' + (opt.noDate ? '' : esc(BR.fmtDay(o.d)) + ' · ') + BR.timeHtml(o) + '</span>' + BR.risk(o) + '</div>' +
      '<h4 class="title">' + esc(o.t) + '</h4><div class="venue">' + esc(BR.venueTxt(o)) + '</div>' +
      (o.feat ? '<div class="feat">' + esc(o.feat.slice(0, 2).join(' · ')) + '</div>' : '') +
      '<div class="badges">' + badges(o) + '</div>' +
      '<div class="acts">' + tix(o, true) + iconLinks(o.t, whereOf(o), o.cat === 'sports' ? 'highlights' : '') + addBtn('o:' + o.id, '', o.t) + '</div></article>';
  };
  BR.showCard = function (g) {
    const o = g.best, first = g.occ[0], n = g.occ.length;
    const cls = 'card show' + (g.fb ? ' fb' : o.top ? ' top' : '') + (BR.isAdult(o) ? ' adult' : '');
    const chips = g.occ.slice(0, 6).map(x => '<span class="dchip' + (x.level >= 3 ? ' hot' : '') + '">' + esc(BR.fmtChip(x.d)) +
      (x.tm ? ' <b>' + esc(compactTimes(x)) + '</b>' : '') + '</span>').join('') + (n > 6 ? '<span class="dchip more">+' + (n - 6) + ' more</span>' : '');
    return '<article class="' + cls + '" data-open="k:' + esc(g.k) + '" tabindex="0">' + (g.fb ? RIBBON : '') +
      '<div class="card-top"><span class="when">' + (n === 1 ? esc(BR.fmtDay(first.d)) + ' · ' + BR.timeHtml(first) : n + ' dates · next ' + esc(BR.fmtDay(first.d))) +
      '</span>' + BR.risk(o) + '</div>' +
      '<h4 class="title">' + esc(o.t) + '</h4><div class="venue">' + esc(BR.venueTxt(o)) + '</div>' +
      (o.feat ? '<div class="feat">' + esc(o.feat.slice(0, 2).join(' · ')) + '</div>' : '') +
      '<div class="badges">' + badges(o) + '</div>' + (n > 1 ? '<div class="dchips">' + chips + '</div>' : '') +
      '<div class="acts">' + tix(o, true) + iconLinks(o.t, whereOf(o), o.cat === 'sports' ? 'highlights' : '') +
      addBtn(n === 1 ? 'o:' + first.id : 'k:' + g.k, n === 1 ? 'Add to itinerary' : 'Pick a date to add', o.t) + '</div></article>';
  };
  BR.evRow = function (o) {
    const cls = 'r' + (o.fb ? ' fb' : o.top ? ' top' : '') + (BR.isAdult(o) ? ' adult' : '');
    const t = o.times.length ? o.times.map((x, i) => o.tents && o.tents[i] ? '<i class="tent">' + esc(x) + '*</i>' : esc(x)).join('<br>') : (o.ongoing ? 'All day' : 'TBA');
    return '<div class="' + cls + '" data-open="o:' + o.id + '" tabindex="0"><div class="r-time">' + t + '</div><div class="r-main"><div class="r-title">' +
      (o.fb ? icon('star') + ' ' : '') + esc(o.t) + '</div><div class="r-sub">' + esc(BR.venueTxt(o)) + '</div><div class="badges">' + badges(o, true) +
      '</div></div><div class="r-side">' + BR.risk(o) + addBtn('o:' + o.id, '', o.t) + '</div></div>';
  };

  const ACATS = [['immersive', 'Immersive & Experiences'], ['tour', 'Tours & Helicopters'], ['golf', 'Golf & Driving Ranges'], ['museum', 'Museums'],
    ['thrill', 'Thrill Rides & Views'], ['sightseeing', 'Sightseeing & Landmarks'], ['family', 'Family Fun'], ['games', 'Bowling, Laser Tag & Games'],
    ['holiday', 'Holiday & Seasonal'], ['wellness', 'Spa, Pools & Wellness'], ['shopping', 'Shopping'], ['wedding', 'Weddings & Vow Renewals']];
  const ACAT = Object.fromEntries(ACATS);
  BR.attrCard = function (a, d) {
    const st = BR.openOn(a, d || BR.F.from);
    const cls = 'card place' + (a.fb ? ' fb' : a.top ? ' top' : '') + (/18\+|21\+/.test(a.age || '') ? ' adult' : '');
    const where = a.h && a.h !== a.n ? a.h : '', pr = a.price || '', short = pr.length <= 12;
    return '<article class="' + cls + '" data-open="a:' + esc(a.id) + '" tabindex="0">' + (a.fb ? RIBBON : '') +
      '<div class="card-top"><span class="when">' + esc(ACAT[a.cat] || a.cat) + '</span><span class="price">' + (short ? esc(pr) : '') + '</span></div>' +
      '<h4 class="title">' + esc(a.n) + '</h4><div class="venue">' + esc(BR.uniq([where, a.area].filter(Boolean)).join(' · ')) + '</div>' +
      (short ? '' : '<div class="pline">' + esc(pr) + '</div>') +
      '<div class="hrs' + (st.open ? '' : ' closed') + '">' + icon('clock') + '<span>' + esc(st.open ? a.hrs : st.why + ' · ' + a.hrs) + '</span></div>' +
      '<div class="badges">' + placeBadges(a) + '</div>' +
      '<div class="acts">' + (a.bravo ? bravoBtn(a.n, true) : '') + (a.u ? ext(safeUrl(a.u), 'Website', 'btn ghost') : ext('https://www.google.com/search?q=' + encodeURIComponent(a.n + ' Las Vegas official site'), 'Website', 'btn ghost', 'Find the official site')) + iconLinks(a.n, where) + addBtn('a:' + a.id, '', a.n) + '</div></article>';
  };

  const KIND = { restaurant: 'Restaurant', bar: 'Bar & Lounge', cafe: 'Café & Coffee', foodhall: 'Food Hall', nightclub: 'Nightclub', dayclub: 'Dayclub' };
  const KINDS = [['restaurant', 'Restaurants'], ['bar', 'Bars & Lounges'], ['cafe', 'Cafés & Coffee'], ['foodhall', 'Food Hall & Quick Bites'], ['club', 'Nightclubs & Dayclubs']];
  const MEAL = { breakfast: 'Breakfast', brunch: 'Brunch', lunch: 'Lunch', dinner: 'Dinner', late: 'Late night', '24h': '24 hours' };
  const MEALS = [['breakfast', 'Breakfast'], ['brunch', 'Brunch'], ['lunch', 'Lunch'], ['dinner', 'Dinner'], ['late', 'Late night']];
  const has = (r, t) => (r.tags || []).some(x => x.toLowerCase().replace(/\s+/g, '-') === t);
  const SPECIALS = [
    ['romantic', 'Romantic · date night', r => has(r, 'romantic') || (r.g || []).includes('romance')],
    ['proposal', 'Proposal-worthy', r => has(r, 'proposal') || (r.g || []).includes('engaged')],
    ['anniversary', 'Anniversary · celebration', r => (r.g || []).includes('anniversary') || has(r, 'celebration') || has(r, 'special-occasion')],
    ['chef', 'Celebrity chef', r => !!r.chef || has(r, 'celebrity-chef') || has(r, 'michelin-pedigree')],
    ['views', 'Views', r => (r.tags || []).some(t => /view/i.test(t))],
    ['gem', 'Hidden gems & local favorites', r => has(r, 'hidden-gem') || has(r, 'local-favorite')],
    ['speakeasy', 'Speakeasies', r => has(r, 'speakeasy')],
    ['late', 'Late night', r => (r.meal || []).includes('late') || (r.meal || []).includes('24h')],
    ['groups', 'Groups & parties', r => has(r, 'groups') || (r.g || []).includes('group') || (r.g || []).includes('party')],
    ['tasting', 'Tasting menus & omakase', r => has(r, 'tasting-menu') || has(r, 'omakase')],
    ['classic', 'Classic Vegas', r => has(r, 'classic-vegas') || has(r, 'classic') || has(r, 'iconic')],
    ['patio', 'Patio · outdoor', r => has(r, 'patio') || has(r, 'poolside')],
    ['live', 'Live music', r => has(r, 'live-music')],
    ['quick', 'Quick bites', r => has(r, 'quick') || r.kind === 'foodhall'],
    ['business', 'Business meals', r => (r.g || []).includes('business')],
    ['family', 'Kid-friendly', r => (r.g || []).includes('family')],
    ['budget', 'Budget-friendly', r => (r.g || []).includes('budget') || r.price === '$'],
  ];
  const kindOf = k => (k === 'nightclub' || k === 'dayclub') ? 'club' : k;
  BR.resParams = () => ({ d: BR.din.date || BR.F.sel || BR.F.from, tm: BR.din.time || BR.settings.time || '19:00', p: BR.din.party || BR.settings.party || 2 });
  function reserveBtn(r) {
    const { d, tm, p } = BR.resParams();
    if (r.sr) return ext('https://www.sevenrooms.com/explore/' + encodeURIComponent(r.sr) + '/reservations/create/search/?date=' + d + '&party_size=' + p,
      'Reserve · SevenRooms', 'btn sr', 'Reserve on SevenRooms for ' + BR.fmtDay(d));
    if (r.kind === 'nightclub' || r.kind === 'dayclub') return r.u ? ext(safeUrl(r.u), 'Tables & guest list', 'btn sr') : '';
    if (r.kind !== 'restaurant') return '';
    if (r.fb) return r.u ? ext(safeUrl(r.u), 'Reserve', 'btn sr', 'Reservations on the Fontainebleau site') : '';
    const when = '&dateTime=' + d + 'T' + encodeURIComponent(tm);
    // only restaurants checked to be on OpenTable in Las Vegas get the OpenTable button (their own page, never a city guess)
    if (r.ot) return ext('https://www.opentable.com/r/' + encodeURIComponent(r.ot) + '?covers=' + p + when, 'OpenTable', 'btn ot', 'Book on OpenTable for ' + BR.fmtDay(d));
    if (r.u) return ext(safeUrl(r.u), 'Reserve', 'btn sr', 'Reservations on the restaurant\'s own site');
    return ext('https://www.google.com/search?q=' + encodeURIComponent(r.n + ' ' + (r.h && r.h !== r.n ? r.h + ' ' : '') + 'Las Vegas reservations'),
      'Reserve', 'btn sr', 'Find this restaurant\'s booking page');
  }
  BR.dinCard = function (r) {
    const cls = 'card place din' + (r.fb ? ' fb' : r.top ? ' top' : '');
    const where = r.h && r.h !== r.n ? r.h : '';
    return '<article class="' + cls + '" data-open="r:' + esc(r.id) + '" tabindex="0">' + (r.fb ? RIBBON : '') +
      '<div class="card-top"><span class="when">' + esc((r.cuisine || []).slice(0, 2).join(' · ') || KIND[r.kind]) + '</span><span class="price">' + esc(r.price || '') + '</span></div>' +
      '<h4 class="title">' + esc(r.n) + '</h4><div class="venue">' + esc([KIND[r.kind], where, r.chef ? 'Chef ' + r.chef : ''].filter(Boolean).join(' · ')) + '</div>' +
      '<div class="meals">' + (r.meal || []).map(m => '<span>' + esc(MEAL[m] || m) + '</span>').join('') + '</div>' +
      '<div class="hrs">' + icon('clock') + '<span>' + esc(r.hrs || '') + '</span></div>' +
      '<div class="badges">' + placeBadges(r) + '</div>' +
      '<div class="acts">' + reserveBtn(r) + (r.u ? ext(safeUrl(r.u), 'Website', 'btn ghost') : '') + iconLinks(r.n, where, 'restaurant') + addBtn('r:' + r.id, '', r.n) + '</div></article>';
  };

  /* ---------- long lists draw as you scroll (no cut-offs, no waiting) ---------- */
  function lazyGrid(el, items, render, emptyMsg) {
    if (!el) return;
    if (el._io) { el._io.disconnect(); el._io = null; }
    if (!items.length) { el.innerHTML = empty(emptyMsg || 'Nothing matches these filters.'); return; }
    el.innerHTML = '';
    let i = 0;
    const sentinel = document.createElement('div'); sentinel.className = 'sentinel';
    const more = () => {
      el.insertAdjacentHTML('beforeend', items.slice(i, i + 36).map(render).join(''));
      i += 36;
      if (i < items.length) { el.appendChild(sentinel); el._io.observe(sentinel); }
    };
    el._io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting) && sentinel.parentNode) { el._io.unobserve(sentinel); sentinel.remove(); more(); } }, { rootMargin: '900px 0px' });
    more();
  }
  BR.lazyGrid = lazyGrid;
  const rowHead = (title, n, sub) => '<div class="rowhead"><div><h3>' + title + '</h3>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</div><span class="count">' + n +
    '</span><div class="scroll-btns"><button type="button" data-scroll="-1" aria-label="Scroll left">' + icon('chev-l') + '</button><button type="button" data-scroll="1" aria-label="Scroll right">' + icon('chev-r') + '</button></div></div>';

  /* ---------- overview ---------- */
  BR.rangeLabel = () => BR.rangeTxt(BR.F.from, BR.F.to);
  BR.renderSummary = function () {
    const groups = BR.groups(BR.cur), fb = groups.filter(g => g.fb).length, hot = groups.filter(g => g.best.level >= 3).length;
    $('#f-sum').innerHTML = '<b>' + BR.cur.length + '</b> performances of <b>' + groups.length + '</b> shows &amp; events · <b>' + fb +
      '</b> at Fontainebleau · <b>' + hot + '</b> with high sell-out risk · ' + esc(BR.rangeLabel()) +
      BR.deskTips(BR.F.from, BR.F.to).map((t, i) => (i ? '' : '<span class="f-tips-h">For these dates</span>') + '<p class="f-tip">' + t + '</p>').join('');
  };
  // the dates guests ask about most: one plain line each whenever the stay includes them
  const TIPS = [
    { md: ['12-24', '12-25'], t: '<b>Christmas Eve &amp; Christmas:</b> many restaurants serve set holiday menus or close early, and some shows go dark. Confirm hours and book early.' },
    { md: ['12-31'], t: '<b>New Year’s Eve:</b> set menus and higher prices almost everywhere; Las Vegas Blvd closes to cars in the evening for the midnight fireworks, so plan rides early.' },
    { md: ['01-01'], t: '<b>New Year’s Day:</b> reserve brunch ahead, and book airport cars early for guests checking out that morning.' },
    { d: ['2027-02-13', '2027-02-14'], t: '<b>Super Bowl Sunday is Valentine’s Day (Feb 14):</b> kickoff 3:30 PM Pacific. Sportsbooks and watch parties fill up while romantic dinners book out: reserve both early.' },
    { d: ['2027-01-06', '2027-01-09'], t: '<b>CES week, January 6–9:</b> the year’s biggest convention. Dinners, cars and shows book out: reserve well ahead.' },
  ];
  BR.deskTips = function (from, to) {
    if (!from || !to) return [];
    const mds = new Set(BR.days(from, to).map(d => d.slice(5)));
    return TIPS.filter(x => x.md ? x.md.some(m => mds.has(m)) : from <= x.d[1] && to >= x.d[0]).map(x => x.t);
  };
  const kpi = (n, label, sub, cls) => '<div class="kpi' + (cls ? ' ' + cls : '') + '"><b>' + n + '</b><span>' + esc(label) + '</span>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>';
  BR.renderGlance = function () {
    const groups = BR.groups(BR.cur);
    const fbN = BR.cur.filter(o => o.fb).length, fbG = groups.filter(g => g.fb).length;
    const hot = groups.filter(g => g.best.level >= 3).length, vhot = groups.filter(g => g.best.level >= 4).length;
    const newN = BR.groups(BR.occ.filter(o => o.isNew)).length;
    $('#glance').innerHTML = kpi(BR.cur.length, 'performances', groups.length + ' shows & events') +
      kpi(fbG, 'at Fontainebleau', fbN + ' performances · BleauLive, LIV & more', 'fb') +
      kpi(hot, 'high sell-out risk', vhot + ' very high', 'hot') +
      kpi(newN, 'just announced', 'since the last few refreshes') +
      '<div class="kpi wxk" id="wx-strip">' + BR.wxStrip() + '</div>';
  };
  BR.wxCode = c => c === 0 ? ['sun', 'Clear'] : c <= 2 ? ['partly', 'Partly cloudy'] : c === 3 ? ['cloud', 'Overcast'] : c <= 48 ? ['fog', 'Fog'] :
    c <= 67 ? ['rain', 'Rain'] : c <= 77 ? ['snow', 'Snow'] : c <= 82 ? ['rain', 'Showers'] : c <= 86 ? ['snow', 'Snow showers'] : ['storm', 'Thunderstorms'];
  BR.wxDay = d => {
    const w = BR.WX; if (!w || !w.daily) return '';
    const i = w.daily.time.indexOf(d); if (i < 0) return '';
    return Math.round(w.daily.temperature_2m_max[i]) + '° / ' + Math.round(w.daily.temperature_2m_min[i]) + '°';
  };
  BR.wxStrip = function () {
    const w = BR.WX; if (!w || !w.daily) return '<span class="muted">Las Vegas weather loading…</span>';
    const D = w.daily; let wind = '';
    const cells = D.time.map((d, i) => {
      const c = BR.wxCode(D.weather_code[i]), ws = Math.round((D.wind_speed_10m_max || [])[i] || 0), wg = Math.round((D.wind_gusts_10m_max || [])[i] || 0);
      if (!wind && (ws >= 20 || wg >= 35)) wind = BR.WD[BR.dow(d)] + ' (gusts ' + wg + ' mph)';
      return '<div class="wxd' + (d >= BR.F.from && d <= BR.F.to ? ' inr' : '') + '" title="' + esc(c[1]) + '"><span>' + BR.WD[BR.dow(d)] + '</span>' + icon(c[0]) +
        '<b>' + Math.round(D.temperature_2m_max[i]) + '°</b><small>' + Math.round(D.temperature_2m_min[i]) + '°</small></div>';
    }).join('');
    return '<div class="wxrow">' + cells + '</div>' + (wind ? '<div class="wind">' + icon('wind') + 'Windy ' + esc(wind) +
      ': helicopter tours, rooftop fire pits and pool decks may pause.</div>' : '<div class="wind calm">7-day Las Vegas forecast · highs / lows °F</div>');
  };
  BR.renderRows = function () {
    const F = BR.F;
    const fbG = BR.groups(BR.cur.filter(o => o.fb)).sort((a, b) => BR.byTime(a.occ[0], b.occ[0]));
    const fbPlaces = ((BR.D.attractions && BR.D.attractions.items) || []).filter(a => a.fb && a.season && BR.openOn(a, F.from).open);
    $('#row-fb').innerHTML = rowHead('At Fontainebleau', fbG.length + fbPlaces.length,'Shows, nights and seasonal moments on property · ' + BR.rangeLabel()) +
      '<div class="scroller">' + (fbG.map(BR.showCard).join('') + fbPlaces.map(a => BR.attrCard(a, F.from)).join('') ||
      empty('No Fontainebleau events in these dates with the current filters.')) + '</div>';
    const hot = BR.groups(BR.cur).filter(g => g.best.level >= 3).sort((a, b) => (b.best.score - a.best.score) || BR.byTime(a.occ[0], b.occ[0]));
    $('#row-hot').innerHTML = rowHead('Most likely to sell out', hot.length, 'Book these first · ' + BR.rangeLabel()) +
      '<div class="scroller">' + (hot.map(BR.showCard).join('') || empty('Nothing with a high sell-out risk in these dates.')) + '</div>';
    const fresh = BR.groups(BR.occ.filter(o => o.isNew)).sort((a, b) => BR.byTime(a.occ[0], b.occ[0]));
    $('#row-new').innerHTML = rowHead('Just announced', fresh.length, 'New to the listings in the last few days · any date') +
      '<div class="scroller">' + (fresh.map(BR.showCard).join('') || empty('Nothing new since the last refreshes. New listings appear here automatically.')) + '</div>';
  };

  /* ---------- calendar ---------- */
  function monthGrid(m1) {
    const F = BR.F, T = BR.today(), last = BR.monthEnd(m1);
    let cells = BR.WD.map(w => '<div class="wd">' + w + '</div>').join('');
    for (let i = 0; i < BR.dow(m1); i++) cells += '<div class="cell blank"></div>';
    BR.days(m1, last).forEach(d => {
      const inR = d >= F.from && d <= F.to, list = BR.curByDay.get(d) || [], hol = BR.holiday(d);
      const hot = list.filter(o => o.level >= 3).length, fb = list.some(o => o.fb);
      const heat = !inR ? '' : hot >= 12 ? ' h3' : hot >= 6 ? ' h2' : hot >= 2 ? ' h1' : '';
      cells += '<button type="button" class="cell' + (inR ? '' : ' out') + heat + (d === F.sel ? ' sel' : '') + (d === T ? ' today' : '') + '"' +
        (inR ? ' data-day="' + d + '"' : ' disabled') + '><span class="dn">' + (+d.slice(8)) + '</span>' + (hol ? '<span class="hol">' + esc(hol) + '</span>' : '') +
        (inR ? '<span class="cnt">' + list.length + ' events</span><span class="marks">' + (fb ? '<i class="mk-fb" title="Fontainebleau event"></i>' : '') +
        (hot ? '<i class="mk-hot" title="' + hot + ' with high sell-out risk">' + hot + '</i>' : '') + '</span>' : '') + '</button>';
    });
    return '<div class="month"><div class="month-h">' + esc(BR.fmtMonth(m1)) + '<span class="legend"><i class="mk-fb"></i>Fontainebleau <i class="mk-hot">3</i>high sell-out risk <i class="sw h2"></i>busy night</span></div><div class="mgrid">' + cells + '</div></div>';
  }
  BR.renderCalendar = function () {
    const F = BR.F, n = BR.diffDays(F.from, F.to) + 1, sorter = BR.sorter(), body = $('#cal-body');
    $$('#cal-view button').forEach(b => b.classList.toggle('on', b.dataset.v === F.span));
    $('#cal-sort').value = F.sort;
    $('#cal-range').textContent = BR.rangeLabel();
    $('#cal-sub').textContent = BR.cur.length + ' performances · ' + (F.sort === 'risk' ? 'Fontainebleau first, then most likely to sell out' :
      F.sort === 'time' ? 'in time order' : 'A to Z');
    if (n === 1) {
      body.innerHTML = '<div class="grid" id="cal-grid"></div>';
      lazyGrid($('#cal-grid'), (BR.curByDay.get(F.from) || []).slice().sort(sorter), o => BR.evCard(o, { noDate: true }), 'Nothing matches these filters on this day.');
    } else if (n <= 10) {
      body.innerHTML = '<div class="cols">' + BR.days(F.from, F.to).map(d => {
        const list = (BR.curByDay.get(d) || []).slice().sort(sorter), wx = BR.wxDay(d), hol = BR.holiday(d);
        return '<div class="col' + (d === BR.today() ? ' is-today' : '') + '"><div class="col-h"><div><b>' + esc(BR.fmtDay(d)) + '</b>' +
          (hol ? '<span class="hol">' + esc(hol) + '</span>' : '') + '</div><small>' + (wx ? esc(wx) + ' · ' : '') + list.length + '</small></div><div class="col-b">' +
          (list.length ? list.map(BR.evRow).join('') : empty('No matches', 'sm')) + '</div></div>';
      }).join('') + '</div>';
    } else {
      let html = '', m = F.from.slice(0, 7) + '-01';
      for (let k = 0; k < 4 && m <= F.to; k++) { html += monthGrid(m); m = BR.addDays(BR.monthEnd(m), 1); }
      body.innerHTML = html + '<div id="cal-day" class="cal-day"></div>';
      BR.renderSelDay();
    }
  };
  BR.renderSelDay = function () {
    const d = BR.F.sel, el = $('#cal-day'); if (!el) return;
    $$('#cal-body .cell').forEach(c => c.classList.toggle('sel', c.dataset.day === d));
    const list = (BR.curByDay.get(d) || []).slice().sort(BR.sorter()), hol = BR.holiday(d), wx = BR.wxDay(d);
    el.innerHTML = '<div class="cal-day-h"><h3>' + esc(BR.fmtLong(d)) + '</h3>' + (hol ? '<span class="hol">' + esc(hol) + '</span>' : '') +
      '<span class="count">' + list.length + '</span>' + (wx ? '<span class="muted">' + esc(wx) + '</span>' : '') + '</div><div class="grid" id="cal-day-grid"></div>';
    lazyGrid($('#cal-day-grid'), list, o => BR.evCard(o, { noDate: true }), 'Nothing matches these filters on this day.');
  };

  /* ---------- the desk show guide ---------- */
  const guideCell = w => (!w || /^\s*off\s*$/i.test(w)) ? '<span class="off">OFF</span>' : esc(w).replace(/\*([^*]+)\*/g, '<i class="tent">$1</i>');
  BR.renderGuide = function () {
    const G = BR.D.guide, el = $('#guide-body');
    if (!G || !G.shows) { el.innerHTML = empty('The desk show guide did not load.'); return; }
    const T = BR.today(), inMonth = T.slice(0, 7) === G.month, ti = (BR.dow(T) + 6) % 7;
    const col = i => 'tcol' + (inMonth && i === ti ? ' today' : '');
    const head = '<tr><th class="sh">Show · venue</th>' + G.days.map((d, i) => '<th class="' + col(i) + '">' + esc(d) + '</th>').join('') + '<th>Dark (' + esc(BR.fmtMonth(G.month + '-01').split(' ')[0].slice(0, 3)) + ')</th><th>Ages</th></tr>';
    const secs = G.sections.slice(), known = new Set(secs.map(s => s.cat));
    if (G.shows.some(s => !known.has(s.cat) && s.cat !== 'headliner')) secs.push({ name: 'More shows', cat: '__other' });
    let rows = '';
    secs.forEach(sec => {
      const shows = G.shows.filter(s => s.cat === sec.cat || (sec.cat === 'production' && s.cat === 'headliner') || (sec.cat === '__other' && !known.has(s.cat) && s.cat !== 'headliner'));
      if (!shows.length) return;
      rows += '<tr class="sect' + (sec.cat === 'adult' ? ' adult' : '') + '"><td colspan="10">' + esc(sec.name) + '</td></tr>';
      shows.forEach(s => {
        const fb = BR.isFBVenue(s.v + ' ' + s.h);
        rows += '<tr class="show' + (fb ? ' fb' : '') + '" data-open="g:' + esc(s.id) + '" tabindex="0"><td class="sh"><div class="sname">' + (fb ? icon('star') + ' ' : '') + esc(s.t) +
          '</div><div class="svenue">' + esc(s.v) + ' · ' + esc(s.h) + '</div></td>' + (s.w || []).map((w, i) => '<td class="' + col(i) + '">' + guideCell(w) + '</td>').join('') +
          '<td class="dark">' + esc(s.dark ? s.dark.replace(/;/g, ',') : '—') + '</td><td class="age">' + esc(s.age || '') + '</td></tr>';
      });
    });
    el.innerHTML = '<div class="gtable-wrap"><table class="gt"><thead>' + head + '</thead><tbody>' + rows + '</tbody></table></div>';
    $('#guide-sub').innerHTML = esc(G.label || G.title || 'Desk show guide') + ' · ' + G.shows.length + ' shows · <i class="tent">italic*</i> = tentative (starred on the printed guide) · every show here is gold and sold through BRAVO';
    const dk = G.desk || {};
    $('#guide-desk').innerHTML = icon('phone') + esc(dk.phone || '') + ' · ' + icon('mail') + esc(dk.email || '') + ' · ' + esc(dk.hours || '');
  };

  /* ---------- entertainment, adults only, attractions ---------- */
  BR.renderEnt = function () {
    // adult shows live in their own section, unless the show-type filter asks for them
    const groups = BR.groups(BR.cur.filter(o => o.cat !== 'adult' || BR.F.cat === 'adult')), counts = {};
    groups.forEach(g => { counts[g.best.cat] = (counts[g.best.cat] || 0) + 1; });
    const cat = BR.entCat && counts[BR.entCat] ? BR.entCat : '';
    $('#ent-chips').innerHTML = chip('', 'All', groups.length, !cat, 'ent') +
      BR.CATS.filter(c => c[0] !== 'adult' && counts[c[0]]).map(c => chip(c[0], c[1], counts[c[0]], cat === c[0], 'ent')).join('');
    const shown = (cat ? groups.filter(g => g.best.cat === cat) : groups).sort(BR.groupSort);
    $('#ent-sub').textContent = shown.length + ' shows & events · ' + BR.rangeLabel() + ' · Fontainebleau first, then by sell-out risk';
    lazyGrid($('#ent-grid'), shown, BR.showCard);
  };
  BR.renderAdults = function () {
    const F = BR.F, el = $('#adult-body');
    if (F.age === 'family' || F.age === 'noadult') {
      el.innerHTML = empty('Hidden by the Ages filter. <button type="button" class="link-btn" data-act="show-adults">Show adults-only listings</button>');
      $('#adult-sub').textContent = ''; return;
    }
    const shows = BR.groups(BR.cur.filter(o => o.cat === 'adult')).sort(BR.groupSort);
    const night = BR.groups(BR.cur.filter(o => o.cat === 'nightlife' || o.cat === 'dayclub')).sort(BR.groupSort);
    el.innerHTML = '<div class="adult-block"><h3>Burlesque, revues &amp; adult shows <span class="count">' + shows.length + '</span></h3><div class="grid" id="adult-shows"></div></div>' +
      '<div class="adult-block"><h3>21+ nightclubs, lounges &amp; dayclubs <span class="count">' + night.length + '</span></h3><div class="grid" id="adult-night"></div></div>';
    lazyGrid($('#adult-shows'), shows, BR.showCard, 'No adult shows in these dates with the current filters.');
    lazyGrid($('#adult-night'), night, BR.showCard, 'No club nights in these dates with the current filters.');
    $('#adult-sub').textContent = shows.length + ' adult shows and ' + night.length + ' club nights · ' + BR.rangeLabel() + ' · valid ID required, 18+ or 21+ as marked';
  };
  BR.renderAttr = function () {
    const A = (BR.D.attractions && BR.D.attractions.items) || [], F = BR.F, counts = {};
    const list = A.filter(a => BR.passPlace(a, F));
    list.forEach(a => { counts[a.cat] = (counts[a.cat] || 0) + 1; });
    const cat = BR.attrCat && counts[BR.attrCat] ? BR.attrCat : '';
    $('#attr-chips').innerHTML = chip('', 'All', list.length, !cat, 'attr') + ACATS.filter(c => counts[c[0]]).map(c => chip(c[0], c[1], counts[c[0]], cat === c[0], 'attr')).join('');
    const shown = (cat ? list.filter(a => a.cat === cat) : list).sort((a, b) => (!!b.fb - !!a.fb) || (!!b.top - !!a.top) || a.n.localeCompare(b.n));
    $('#attr-sub').textContent = shown.length + ' attractions & activities · open or closed shown for ' + BR.fmtDay(F.from) + (F.from !== F.to ? ', the first day of the stay' : '');
    $('#attr-grid').innerHTML = shown.length ? shown.map(a => BR.attrCard(a, F.from)).join('') : empty('Nothing matches these filters.');
  };

  /* ---------- dining ---------- */
  BR.renderDiningFilters = function () {
    const R = (BR.D.dining && BR.D.dining.items) || [];
    const cuisines = BR.uniq([].concat(...R.map(r => r.cuisine || []))).sort();
    $('#din-filters').innerHTML =
      '<div class="f-row"><span class="f-label">Meal</span><div class="chips">' + chip('', 'Any', null, true, 'meal') + MEALS.map(m => chip(m[0], m[1], null, false, 'meal')).join('') + '</div></div>' +
      '<div class="f-row"><span class="f-label">Type</span><div class="chips">' + chip('', 'All', null, true, 'kind') + KINDS.map(k => chip(k[0], k[1], null, false, 'kind')).join('') + '</div></div>' +
      '<div class="f-row"><span class="f-label">Refine</span><label class="sel">Cuisine <select id="din-cuisine"><option value="">Any cuisine</option>' +
      cuisines.map(c => '<option>' + esc(c) + '</option>').join('') + '</select></label><label class="sel">Occasion <select id="din-special"><option value="">Any occasion</option>' +
      SPECIALS.map(s => '<option value="' + s[0] + '">' + esc(s[1]) + '</option>').join('') + '</select></label>' +
      '<span class="res-ctl">' + icon('cal') + '<label class="sel">Book for <input type="date" id="din-date"></label><input type="time" id="din-time" step="900" aria-label="Reservation time">' +
      '<label class="sel">Party <input type="number" id="din-party" min="1" max="40"></label></span></div>';
  };
  BR.renderDining = function () {
    const R = (BR.D.dining && BR.D.dining.items) || [], F = BR.F, DF = BR.din, sp = SPECIALS.find(s => s[0] === DF.special);
    const { d, tm, p } = BR.resParams();
    if ($('#din-date') && document.activeElement !== $('#din-date')) $('#din-date').value = d;
    if ($('#din-time') && document.activeElement !== $('#din-time')) $('#din-time').value = tm;
    if ($('#din-party') && document.activeElement !== $('#din-party')) $('#din-party').value = p;
    const list = R.filter(r => BR.passPlace(r, F) && (!DF.meal || (r.meal || []).includes(DF.meal) || (r.meal || []).includes('24h')) &&
      (!DF.kind || kindOf(r.kind) === DF.kind) && (!DF.cuisine || (r.cuisine || []).includes(DF.cuisine)) && (!sp || sp[2](r)));
    const order = (a, b) => (!!b.top - !!a.top) || a.n.localeCompare(b.n);
    const fb = list.filter(r => r.fb).sort(order), rest = list.filter(r => !r.fb);
    let html = '';
    if (fb.length) html += '<div class="din-group fbgroup"><div class="din-gh"><h3>' + icon('star') + ' At Fontainebleau</h3><span class="count">' + fb.length +
      '</span><p>Offer on-property first · SevenRooms links open on the booking date</p></div><div class="grid">' + fb.map(BR.dinCard).join('') + '</div></div>';
    BR.AREAS.filter(a => a !== 'Fontainebleau').concat(['__other']).forEach(area => {
      const g = rest.filter(r => area === '__other' ? !BR.AREAS.includes(r.area) : r.area === area).sort(order);
      if (g.length) html += '<div class="din-group"><div class="din-gh"><h3>' + esc(area === '__other' ? 'Elsewhere' : area) + '</h3><span class="count">' + g.length +
        '</span></div><div class="grid">' + g.map(BR.dinCard).join('') + '</div></div>';
    });
    $('#din-body').innerHTML = html || empty('No restaurants or bars match these filters.');
    $('#din-sub').textContent = list.length + ' restaurants, bars & lounges · Fontainebleau first · booking links set for ' + BR.fmtDay(d) + ' at ' + BR.to12(tm) + ', party of ' + p;
  };

  /* ---------- every resort and venue, with what is on there ---------- */
  BR.renderResorts = function () {
    const F = BR.F, el = $('#resort-body'); if (!el) return;
    const Fx = Object.assign({}, F, { prop: '' }), shows = {}, dine = {}, act = {};
    BR.groups(BR.occ.filter(o => o.cat !== 'adult' && BR.passEv(o, Fx))).forEach(g => { shows[g.best.prop] = (shows[g.best.prop] || 0) + 1; });
    ((BR.D.dining && BR.D.dining.items) || []).forEach(r => { if (BR.passPlace(r, Fx)) { const p = BR.placeProp(r); dine[p] = (dine[p] || 0) + 1; } });
    ((BR.D.attractions && BR.D.attractions.items) || []).forEach(a => { if (BR.passPlace(a, Fx)) { const p = BR.placeProp(a); act[p] = (act[p] || 0) + 1; } });
    const n = (v, one, many, p, to) => v ? '<button type="button" class="rz-n" data-act="prop" data-p="' + esc(p) + '" data-to="' + to + '" title="Show only ' + esc(p) + '"><b>' + v + '</b> ' +
      (v === 1 ? one : many) + '</button>' : '<span class="rz-n none">no ' + many + '</span>';
    el.innerHTML = BR.AREAS.filter(a => BR.PROPS.some(p => p[1] === a)).map(a => '<div class="rz-area"><h3>' + esc(a) + '</h3><div class="rz-list">' +
      BR.PROPS.filter(p => p[1] === a).map(p => '<div class="rz' + (p[0] === 'Fontainebleau' ? ' fb' : '') + (F.prop === p[0] ? ' on' : '') + '">' +
        '<div class="rz-name"><b>' + (p[0] === 'Fontainebleau' ? icon('star') + ' ' : '') + esc(p[0]) + '</b><small>' + esc(p[4]) + '</small></div><div class="rz-counts">' +
        n(shows[p[0]], 'show', 'shows', p[0], 'entertainment') + n(dine[p[0]], 'place to eat & drink', 'places to eat & drink', p[0], 'dining') +
        n(act[p[0]], 'activity', 'activities', p[0], 'attractions') + '</div><div class="rz-links">' +
        ext(p[3] ? safeUrl(p[3]) : 'https://www.google.com/search?q=' + encodeURIComponent(p[0] + ' Las Vegas official site'), 'Website', 'btn ghost', 'Official website') +
        ext(BR.mapHref(p[0]), icon('pin'), 'ic', 'Open in Google Maps') + '</div></div>').join('') + '</div></div>').join('');
    $('#resort-sub').textContent = BR.PROPS.length + ' resorts, arenas and venues · what is on at each for ' + BR.rangeLabel() +
      ' with the current filters · tap a count to show only that resort';
  };

  /* ---------- news and on-sales ---------- */
  function ago(ts) {
    const s = Date.now() / 1000 - ts;
    if (s < 3600) return Math.max(1, Math.round(s / 60)) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    if (s < 172800) return 'Yesterday';
    return BR.fmtDay(BR.tsDate(ts));
  }
  BR.renderNews = function () {
    const N = BR.D.news;
    if (!N || !N.items || !N.items.length) { $('#news-tabs').innerHTML = ''; $('#news-list').innerHTML = empty('No Las Vegas news loaded yet.'); return; }
    const now = Date.now() / 1000, pin = i => !!(i.fb && now - i.ts < 3 * 86400);
    const items = N.items.slice().sort((a, b) => (pin(b) - pin(a)) || (b.ts - a.ts));
    const counts = {}; items.forEach(i => { counts[i.tab] = (counts[i.tab] || 0) + 1; });
    const tab = BR.newsTab && counts[BR.newsTab] ? BR.newsTab : '';
    $('#news-tabs').innerHTML = chip('', 'All', items.length, !tab, 'news') + (N.tabs || []).filter(t => counts[t]).map(t => chip(t, t, counts[t], tab === t, 'news')).join('');
    const list = tab ? items.filter(i => i.tab === tab) : items;
    $('#news-list').innerHTML = list.map(i => '<a class="ni' + (i.fb ? ' fb' : '') + '" href="' + esc(safeUrl(i.u)) + '" target="_blank" rel="noopener noreferrer"><div><div class="ni-t">' +
      (i.fb ? icon('star') + ' ' : '') + esc(i.t) + '</div><div class="ni-m">' + esc(i.s || '') + ' · ' + ago(i.ts) + '</div></div><span class="ni-tab">' + esc(i.tab || '') + '</span></a>').join('');
    $('#news-sub').textContent = 'Las Vegas only · ' + items.length + ' stories from the last 7 days · Fontainebleau news pinned and highlighted';
  };
  BR.renderOnsale = function () {
    const L = ((BR.D.events && BR.D.events.onsale) || []).slice().sort((a, b) => (a.onsale_ts || 0) - (b.onsale_ts || 0)), T = BR.today();
    BR.onsaleList = L;
    $('#onsale-body').innerHTML = L.length ? '<div class="grid">' + L.map((x, i) => {
      const d = x.onsale_date || (x.onsale_ts ? BR.tsDate(x.onsale_ts) : ''), live = !!d && d <= T, name = x.artist || x.event || '';
      const fb = BR.isFBVenue((x.event || '') + ' ' + (x.venue || ''));
      return '<article class="card os' + (fb ? ' fb' : '') + '">' + (fb ? RIBBON : '') + '<div class="card-top"><span class="when">' + (live ? 'On sale now' : 'On sale ' + esc(BR.fmtDay(d))) +
        (x.onsale_time && !live ? ' · ' + esc(x.onsale_time) : '') + '</span><span class="b ' + (/pre/i.test(x.kind || '') ? 'b-new' : 'b-top') + '">' + esc(x.kind || 'general') + '</span></div>' +
        '<h4 class="title">' + esc(name) + '</h4><div class="venue">' + esc(x.event && x.event !== name ? x.event : (x.venue || '')) + '</div>' +
        (x.note ? '<div class="feat">' + esc(x.note) + '</div>' : '') + '<div class="acts">' + bravoBtn(name, false) +
        (x.ticket_url ? ext(safeUrl(x.ticket_url), 'Tickets', 'btn tm') : ext(BR.tmHref({ t: name }), 'Ticketmaster', 'btn tm')) +
        ext(vcHref(name), 'Vegas.com', 'btn ghost', 'Find this show on Vegas.com') +
        (x.src_url ? ext(safeUrl(x.src_url), esc(x.src || 'Source'), 'btn ghost') : '') +
        (!live && x.onsale_ts ? '<button type="button" class="ic" data-act="os-ics" data-i="' + i + '" title="Calendar reminder for the on-sale">' + icon('cal') + '</button>' : '') +
        '</div></article>';
    }).join('') + '</div>' : empty('No on-sale alerts right now. They appear here as soon as a Las Vegas on-sale is announced.');
  };
  BR.updTxt = u => {
    if (!u) return '';
    const ms = typeof u === 'number' ? u * 1000 : Date.parse(u);
    return ms ? BR.fmtDay(BR.tsDate(ms / 1000)) + ' at ' + BR.tsTime(ms / 1000) : String(u);
  };
  BR.renderFooter = function () {
    const ev = BR.D.events || {}, h = BR.D.health || {};
    $('#foot-data').innerHTML = 'Listings refreshed ' + esc(BR.updTxt(ev.updated || h.built_utc) || 'recently') + ' (Las Vegas time) · ' + (BR.occ.length) + ' dated listings across ' +
      esc(h.venues || '100+') + ' venues · ' + ((BR.D.dining && BR.D.dining.items.length) || 0) + ' restaurants & bars · ' + ((BR.D.attractions && BR.D.attractions.items.length) || 0) + ' attractions' +
      (BR.loadErrors && BR.loadErrors.length ? ' · <b>Could not load: ' + esc(BR.loadErrors.join(', ')) + '</b>' : '');
  };

  /* ---------- detail windows ---------- */
  BR.openModal = function (html, cls) {
    const m = $('#modal');
    $('#modal-body').innerHTML = html;
    m.className = 'modal' + (cls ? ' ' + cls : '');
    m.hidden = false;
    document.body.classList.add('noscroll');
    $('.modal-x', m).focus();
  };
  BR.closeModal = function () { $('#modal').hidden = true; document.body.classList.remove('noscroll'); };
  function guestBlock(g, tags) {
    const gl = (g || []).map(x => BR.GUEST_LABEL[x]).filter(Boolean);
    return (gl.length ? '<div class="m-sec"><h5>Good for</h5><div class="gchips">' + gl.map(x => '<span>' + esc(x) + '</span>').join('') + '</div></div>' : '') +
      ((tags || []).length ? '<div class="m-sec"><h5>Tags</h5><div class="gchips tags">' + tags.map(x => '<span>' + esc(String(x).replace(/-/g, ' ')) + '</span>').join('') + '</div></div>' : '');
  }
  function guidePattern(s) {
    const G = BR.D.guide || {};
    return '<div class="m-sec"><h5>Weekly pattern · ' + esc(G.label || 'desk show guide') + '</h5><div class="gpat">' + (G.days || []).map((d, i) =>
      '<div><span>' + esc(d) + '</span>' + guideCell((s.w || [])[i]) + '</div>').join('') + '</div><p class="fine">Dark dates: ' + esc(s.dark || 'none listed') +
      ' · <i class="tent">italic</i> times are tentative.</p></div>';
  }
  BR.openKey = function (key, focusId) {
    const occs = BR.byKey.get(key) || [], gs = key.indexOf('g:') === 0 ? BR.guideById.get(key.slice(2)) : null;
    if (!occs.length && !gs) return;
    const o = (focusId && BR.byId.get(focusId)) || (occs.length ? occs.reduce((a, b) => b.score > a.score ? b : a) : null);
    const ref = o || { t: gs.t, v: gs.v, h: gs.h, cat: gs.cat, age: gs.age, top: true, bravo: true, fb: BR.isFBVenue(gs.v + ' ' + gs.h), gid: gs.id,
      g: gs.g, tags: gs.tags, u: gs.u, level: 1, why: ['No dated listings found: ask the box office'], times: [], tm: '' };
    const F = BR.F, inR = occs.filter(x => x.d >= F.from && x.d <= F.to).length;
    const list = occs.map(x => '<li class="' + (x.d >= F.from && x.d <= F.to ? 'inr' : '') + (x.id === focusId ? ' focus' : '') + '"><span class="md">' +
      esc(BR.fmtDay(x.d)) + '</span><span class="mt">' + BR.timeHtml(x) + '</span>' + BR.risk(x) + addBtn('o:' + x.id, '', x.t, x.d) + '</li>').join('');
    const cls = ref.fb ? 'fb' : ref.top ? 'top' : BR.isAdult(ref) ? 'adult' : '';
    BR.openModal('<div class="m-head ' + cls + '">' + (ref.fb ? RIBBON : '') + '<div class="eyebrow">' + esc(BR.catLabel(ref.cat)) + '</div><h3>' + esc(ref.t) +
      '</h3><div class="m-venue">' + esc(BR.venueTxt(ref)) + '</div><div class="badges">' + badges(ref) + '</div></div>' +
      '<div class="m-grid"><div class="m-main"><div class="m-sec"><h5>Dates &amp; times <small>' + occs.length + ' upcoming' + (inR ? ' · ' + inR + ' in the selected dates' : '') +
      '</small></h5>' + (occs.length ? '<ul class="m-dates">' + list + '</ul>' : '<p class="muted">No upcoming dates in the listings. Check with the box office.</p>') + '</div>' +
      (gs ? guidePattern(gs) : '') + (ref.feat ? '<div class="m-sec"><h5>Also billed</h5><p>' + esc(ref.feat.join(' · ')) + '</p></div>' : '') +
      (ref.note ? '<div class="m-sec"><h5>Desk note</h5><p>' + esc(ref.note) + '</p></div>' : '') + guestBlock(ref.g, ref.tags) + '</div>' +
      '<div class="m-side"><div class="m-sec m-risk"><h5>Sell-out risk' + (o ? ' · ' + esc(BR.fmtDay(o.d)) : '') + '</h5>' + BR.risk(ref, true) + '<ul>' +
      (ref.why || []).map(w => '<li>' + esc(w) + '</li>').join('') + '</ul><p class="fine">An estimate from the listings, the calendar and the news, not live inventory. Check availability before quoting.</p></div>' +
      '<div class="m-sec m-links"><h5>Tickets &amp; links</h5>' + bravoBtn(ref.t, ref.bravo) + (ref.free ? '' : ext(BR.tmHref(ref), 'Ticketmaster', 'btn tm') + ext(vcHref(ref.t), 'Vegas.com', 'btn ghost', 'Find this show on Vegas.com')) +
      (ref.u ? ext(safeUrl(ref.u), 'Official site', 'btn ghost') : '') + (ref.alt || []).map(a => ext(safeUrl(a.u), esc(a.s), 'btn ghost')).join('') +
      ext(BR.ytHref(ref.t, ref.cat === 'sports' ? 'highlights' : ''), icon('play') + 'YouTube', 'btn ghost') + ext(BR.mapHref(ref.t, whereOf(ref)), icon('pin') + 'Map', 'btn ghost') + '</div>' +
      '<p class="fine">Source: ' + esc((ref.srcs || [ref.src || 'Desk show guide']).filter(Boolean).join(' · ')) + (ref.age ? ' · Ages ' + esc(ref.age) : '') + '</p></div></div>');
  };
  BR.openAttr = function (id) {
    const a = BR.attrById.get(id); if (!a) return;
    const st = BR.openOn(a, BR.F.from), where = a.h && a.h !== a.n ? a.h : '';
    BR.openModal('<div class="m-head ' + (a.fb ? 'fb' : a.top ? 'top' : '') + '">' + (a.fb ? RIBBON : '') + '<div class="eyebrow">' + esc(ACAT[a.cat] || a.cat) + ' · ' + esc(a.area) +
      '</div><h3>' + esc(a.n) + '</h3><div class="m-venue">' + esc(where) + '</div><div class="badges">' + placeBadges(a) + '</div></div>' +
      '<div class="m-grid"><div class="m-main"><div class="m-sec"><h5>Hours</h5><p>' + esc(a.hrs) + '</p>' +
      (st.open ? '' : '<p class="warn">' + esc(st.why) + ' (' + esc(BR.fmtDay(BR.F.from)) + ')</p>') +
      (a.season ? '<p class="fine">Season: ' + esc(BR.fmtShort(a.season.from)) + ' – ' + esc(BR.fmtShort(a.season.to)) + '</p>' : '') + '</div>' +
      (a.note ? '<div class="m-sec"><h5>Concierge note</h5><p>' + esc(a.note) + '</p></div>' : '') + guestBlock(a.g, a.tags) + '</div>' +
      '<div class="m-side"><div class="m-sec"><h5>Price · ages</h5><p>' + esc(a.price || '—') + ' · ' + esc(a.age === 'All' ? 'All ages' : a.age || 'All ages') + '</p></div>' +
      '<div class="m-sec m-links"><h5>Book &amp; links</h5>' + (a.bravo ? bravoBtn(a.n, true) : '') + (a.u ? ext(safeUrl(a.u), 'Official site', 'btn ghost') : '') +
      ext(BR.ytHref(a.n), icon('play') + 'YouTube', 'btn ghost') + ext(BR.mapHref(a.n, where), icon('pin') + 'Map', 'btn ghost') +
      '<button type="button" class="btn gold" data-act="add" data-ref="a:' + esc(a.id) + '">' + icon('plus') + 'Add to itinerary</button></div>' +
      '<p class="fine">' + (a.ver ? 'Hours verified ' + esc(BR.fmtShort(a.ver)) + '.' : 'Hours from public listings: confirm before quoting.') + '</p></div></div>');
  };
  BR.openDining = function (id) {
    const r = BR.dinById.get(id); if (!r) return;
    const where = r.h && r.h !== r.n ? r.h : '';
    BR.openModal('<div class="m-head ' + (r.fb ? 'fb' : r.top ? 'top' : '') + '">' + (r.fb ? RIBBON : '') + '<div class="eyebrow">' + esc(KIND[r.kind] || r.kind) + ' · ' + esc(r.area) +
      '</div><h3>' + esc(r.n) + '</h3><div class="m-venue">' + esc([where, r.chef ? 'Chef ' + r.chef : ''].filter(Boolean).join(' · ')) + '</div><div class="badges">' + placeBadges(r) + '</div></div>' +
      '<div class="m-grid"><div class="m-main"><div class="m-sec"><h5>Hours</h5><p>' + esc(r.hrs || '') + '</p></div>' +
      '<div class="m-sec"><h5>Cuisine · meals · price</h5><p>' + esc((r.cuisine || []).join(', ')) + ' · ' + esc((r.meal || []).map(m => MEAL[m] || m).join(', ')) + ' · ' + esc(r.price || '') + '</p></div>' +
      (r.note ? '<div class="m-sec"><h5>Concierge note</h5><p>' + esc(r.note) + '</p></div>' : '') + guestBlock(r.g, r.tags) + '</div>' +
      '<div class="m-side"><div class="m-sec m-links"><h5>Reserve &amp; links</h5>' + reserveBtn(r) + (r.u ? ext(safeUrl(r.u), 'Official site', 'btn ghost') : '') +
      ext(BR.mapHref(r.n, where), icon('pin') + 'Map', 'btn ghost') + '<button type="button" class="btn gold" data-act="add" data-ref="r:' + esc(r.id) + '">' + icon('plus') + 'Add to itinerary</button></div>' +
      '<p class="fine">' + (r.ver ? 'Hours verified ' + esc(BR.fmtShort(r.ver)) + '.' : 'Hours from public listings: confirm before booking.') + ' Booking links use ' +
      esc(BR.fmtDay(BR.resParams().d)) + ', ' + esc(BR.to12(BR.resParams().tm)) + ', party of ' + BR.resParams().p + '.</p></div></div>');
  };
  BR.openRef = function (ref) {
    const t = ref.slice(0, 1), id = ref.slice(2);
    if (t === 'o') { const o = BR.byId.get(id); if (o) BR.openKey(o.k, o.id); }
    else if (t === 'k') BR.openKey(id);
    else if (t === 'g') BR.openKey('g:' + id);
    else if (t === 'a') BR.openAttr(id);
    else if (t === 'r') BR.openDining(id);
  };
  Object.assign(BR, { ACATS, ACAT, KIND, MEAL });
})(window.BR);
