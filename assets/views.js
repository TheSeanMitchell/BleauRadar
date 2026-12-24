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
  BR.cleanT = cleanT;
  // a name to paste into BRAVO or a Ticketmaster search: no quote marks (Cirque du Soleil “O” → Cirque du Soleil O)
  const plainT = t => cleanT(t).replace(/[“”"«»]/g, '').replace(/\s+/g, ' ').trim();
  BR.plainT = plainT;
  // Ticketmaster sells the MGM and Caesars resorts' shows, the Venetian, Palms, Sphere, the arenas and BleauLive:
  // only those (or a listing that links to Ticketmaster itself) get a Ticketmaster button
  const TM_PROPS = new Set(['T-Mobile Arena', 'Allegiant Stadium', 'Sphere', 'Fontainebleau', 'MGM Grand', 'Park MGM & NoMad', 'Mandalay Bay', 'Luxor',
    'Excalibur', 'New York-New York', 'Bellagio', 'ARIA & Vdara', 'The Cosmopolitan', 'Caesars Palace', 'Paris Las Vegas', 'Planet Hollywood', 'Harrah\'s',
    'The LINQ', 'Flamingo', 'Horseshoe', 'Venetian & Palazzo', 'Palms']);
  const TICKET_CATS = new Set(['concert', 'headliner', 'comedy', 'magic', 'cirque', 'production', 'tribute', 'sports', 'adult']);
  const TM_RX = /ticketmaster\.|livenation\./i;
  const tmLink = o => (TM_RX.test(o.tmu || '') && o.tmu) || [o.u].concat((o.alt || []).map(a => a.u)).find(u => TM_RX.test(u || '')) || '';
  BR.tmOk = o => !o.free && (!!tmLink(o) || (TICKET_CATS.has(o.cat) && TM_PROPS.has(o.prop)));
  BR.tmHref = o => safeUrl(tmLink(o)) || 'https://www.ticketmaster.com/search?q=' + encodeURIComponent(plainT(o.t));
  // YouTube only where it shows the right thing: a checked video (data/youtube.json) for the desk's shows, the big residencies and the
  // activities; for other listings a search only when the title is a named performer or two teams; nothing for holiday events,
  // parties, festivals, tributes, clubs or generic titles, which bring back random results
  const ytWatch = id => id ? 'https://www.youtube.com/watch?v=' + encodeURIComponent(id) : '';
  const ytSearch = q => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q);
  const YT_NAMED = new Set(['concert', 'headliner', 'comedy', 'magic']);
  const YT_GENERIC = new RegExp('\\b(tribute|salute|party|parties|night|nights|nye|new year|christmas|xmas|holiday|holidays|santa|festival|fest|brunch|dinner|' +
    'karaoke|open mic|showcase|series|celebration|experience|bingo|trivia|happy hour|edition|presents|lineup|all[- ]?stars|various|orchestra|' +
    'symphony|philharmonic|choir|jam|session|sessions|dj set|takeover|comedy|comedians|comics|club|lounge|bar|hour|cabaret|revue|variety|' +
    'spectacular|bowl|playoff|championship|tournament|classic|rodeo|expo|convention|market|fair|parade|countdown|fireworks|benefit|gala|' +
    'fundraiser|music|songs|hits|greatest|legends|unplugged|acoustic|piano|vegas|las|show|shows|factory|improv|room|theater|theatre|stage|showroom)\\b', 'i');
  const YT_EVENT = /\b(tribute|salute|party|parties|holiday|christmas|xmas|santa|festival|fest|brunch|karaoke|open mic|showcase|celebration|experience|nye|new year'?s?|countdown|fireworks|benefit|gala|fundraiser|songs of|music of|a night of|in concert|on ice|rave|presents|show|ultimate|elvis|immersive|musical|dancing with the stars)\b/i;
  const YT_LOCAL = /\b(bar|billiards|tavern|pub|lounge|railhead|saloon|brewery|brewing|taproom)\b/i;      // local bands in bars: a search finds anyone
  const TEAMS = { 'golden knights': 'Vegas Golden Knights', raiders: 'Las Vegas Raiders', aces: 'Las Vegas Aces', 'silver knights': 'Henderson Silver Knights',
    aviators: 'Las Vegas Aviators', 'lights fc': 'Las Vegas Lights FC' };
  const TEAM_RX = new RegExp('\\b(' + Object.keys(TEAMS).join('|') + ')\\b', 'i');
  function ytPerformer(o) {
    // "Steve Treviño: Good Life Tour" → Steve Treviño; "Eagles at Sphere" → Eagles; "Ella Langley, Flatland Cavalry" → Ella Langley;
    // "The Love of Soul Tour: Fantasia, …" → Fantasia; "BGCC: Bob Zany" → Bob Zany; "Beyond Featuring Mark Bautista" → Mark Bautista
    let t = cleanT(o.t).replace(/\s*\(.*?\)\s*/g, ' ').trim();
    if (YT_EVENT.test(t) || (o.cat === 'concert' && YT_LOCAL.test(o.v || ''))) return '';
    const f = t.match(/\bfeaturing\s+(.+?)(\s+at\s.*)?$/i); if (f) t = f[1];
    const tr = t.match(/^[^:]*\btour\s*:\s*(.+)$/i) || t.match(/^[A-Z0-9]{2,5}\s*:\s*([A-Z][a-z'’.-]+(?:\s[A-Z][a-z'’.-]+){1,2})$/); if (tr) t = tr[1];
    const n = t.replace(/\s*[:|–—]\s.*$|\s+-\s.*$|\s*,.*$/, '').replace(/\s+(at|@|live at|live in|with|w\/|feat\.?|ft\.?|plus)\s.*$/i, '')
      .replace(/\s+(and|&) friends$/i, '').replace(/\s+(live|the tour|world tour|tour|\d{4})$/i, '').trim();
    const w = n.split(/\s+/);
    return n.length >= 3 && n.length <= 40 && w.length <= 5 && /[a-z]/i.test(n) && !/^\d/.test(n) &&
      (w.length > 1 || n.length >= 4 || n === n.toUpperCase()) && !YT_GENERIC.test(n) ? n : '';
  }
  const ytWords = s => ' ' + BR.fold(s || '').replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  BR.ytFor = o => {
    if (!o) return '';
    const Y = (BR.D && BR.D.youtube) || {}, t = cleanT(o.t || '');
    if (o.gid) return ytWatch((Y.shows || {})[o.gid]);                 // a desk-guide show: its checked video, or none
    const ft = ytWords(t), nm = (Y.names || []).find(([n, p]) => ft.includes(ytWords(n)) && (!p || o.prop === p || ytWords(o.v).includes(ytWords(p))));
    if (nm) return ytWatch(nm[2]);
    if (o.cat === 'sports') {
      if (/\bvs?\.?\s/i.test(t)) return ytSearch(t + ' highlights');
      const tm = t.match(TEAM_RX);
      return tm ? ytSearch(TEAMS[tm[1].toLowerCase()] + ' highlights') : '';
    }
    if (!YT_NAMED.has(o.cat)) return '';
    const n = ytPerformer(o);
    return n ? ytSearch(n + (o.cat === 'comedy' ? ' stand-up comedy' : o.cat === 'magic' ? ' magician' : /\bsphere\b/i.test(t + ' ' + (o.prop || '')) ? ' Sphere' : ' live concert')) : '';
  };
  BR.ytAttr = a => ytWatch((((BR.D && BR.D.youtube) || {}).attractions || {})[a && a.id]);
  BR.mapHref = (name, where) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([name, where, 'Las Vegas, NV'].filter(Boolean).join(', '));
  BR.lookHref = (t, where) => 'https://www.google.com/search?q=' + encodeURIComponent('"' + cleanT(t) + '" ' + (where || '') + ' Las Vegas');
  const ext = (href, label, cls, title) => href ? '<a class="' + cls + '" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer"' +
    (title ? ' title="' + esc(title) + '"' : '') + '>' + label + '</a>' : '';
  function bravoBtn(t, ok) {
    const h = BR.bravoHref(plainT(t)), cls = 'btn bravo' + (ok ? ' ok' : '');
    const title = ok ? 'Sold through BRAVO (concierge credit)' : 'Check BRAVO for this show';
    return h ? ext(h, 'BRAVO', cls, title)
      : '<button type="button" class="' + cls + '" data-act="bravo" data-t="' + esc(plainT(t)) + '" title="' + title + ' (copies the name)">BRAVO</button>';
  }
  // the desk books a lot through Vegas.com: a show whose name matches Vegas.com's own show list opens that show's page
  // (with its description, rating, price and run time in the details); no match, no Vegas.com button
  const VC_STOP = new Set(['las', 'vegas', 'show', 'shows', 'the', 'live', 'at', 'in', 'a', 'of', 'and', 'by']);
  const vcToks = s => BR.fold(s).replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(w => w && !VC_STOP.has(w));
  let VC = null;
  const vcMemo = new Map();
  function vcFind(t) {
    // Cirque pages are one word under cirque-du-soleil/ (o-las-vegas, ka-las-vegas): the category joins the name
    if (!VC) VC = (((BR.D && BR.D.vegascom) || {}).shows || []).map(u => { const p = u.split('/'), k = vcToks(p[p.length - 2].replace(/-/g, ' '));
      return { u, k: k.length === 1 && /cirque/.test(p[p.length - 3]) ? k.concat(vcToks(p[p.length - 3].replace(/-/g, ' '))) : k }; })
      .filter(x => x.k.length).sort((a, b) => b.k.length - a.k.length);
    const tt = new Set(vcToks(cleanT(t)));
    const hit = tt.size && (VC.find(x => x.k.length >= Math.min(2, tt.size) && x.k.every(w => tt.has(w))) ||
      (tt.size >= 3 && VC.find(x => [...tt].every(w => x.k.includes(w)))));
    return hit ? hit.u : '';
  }
  BR.vcUrl = o => {
    if (!o) return '';
    if (typeof o !== 'string' && o.vc) return o.vc;
    if (typeof o !== 'string' && !TICKET_CATS.has(o.cat) && o.cat !== 'holiday') return '';
    const t = typeof o === 'string' ? o : o.t;
    if (!vcMemo.has(t)) vcMemo.set(t, vcFind(t));
    return vcMemo.get(t);
  };
  BR.vcInfo = o => { const u = BR.vcUrl(o); return u ? ((((BR.D && BR.D.vegascom) || {}).info || {})[u] || null) : null; };
  BR.vcReset = () => { VC = null; vcMemo.clear(); };
  const PERF = new Set(['concert', 'headliner', 'comedy', 'magic', 'cirque', 'production', 'tribute', 'adult', 'sports', 'nightlife', 'dayclub']);
  // buttons only where they lead somewhere: BRAVO for what the desk sells, Ticketmaster where it sells, Vegas.com for its shows,
  // then the listing's own page; a listing with none of those gets one search for its exact name and place
  function tix(o, compact) {
    const vc = BR.vcUrl(o), own = o.u && !/\/\/(www\.)?vegas\.com\//i.test(o.u) ? safeUrl(o.u) : '';
    let h = (o.bravo ? bravoBtn(o.t, true) : '') + (BR.tmOk(o) ? ext(BR.tmHref(o), 'Ticketmaster', 'btn tm', 'Ticketmaster') : '') +
      (vc ? ext(vc, 'Vegas.com', 'btn vc', 'This show on Vegas.com') : '');
    if (own) h += ext(own, !TICKET_CATS.has(o.cat) || o.free ? 'Details' : compact ? 'Site' : 'Official site', 'btn ghost', 'The listing’s own page');
    return h || ext(BR.lookHref(o.t, o.prop || o.v), 'Look it up', 'btn ghost', 'Search for this listing by its exact name and place');
  }
  const ytTitle = u => /results\?/.test(u) ? 'Search YouTube for this performer' : 'Watch on YouTube';
  const ytBtn = u => ext(u, icon('play') + 'YouTube', 'btn ghost', ytTitle(u));
  const iconLinks = (yt, name, where) => ext(yt, icon('play'), 'ic yt', ytTitle(yt)) + ext(BR.mapHref(name, where), icon('pin'), 'ic', 'Open in Google Maps');
  // what a listing is, in one line, when its source says nothing ("Holiday Sweets" → a culinary event at Fontainebleau's Pastry Shop)
  const KIND_TXT = { concert: 'Concert', headliner: 'Headliner show', cirque: 'Cirque du Soleil show', production: 'Production show', comedy: 'Comedy show',
    magic: 'Magic show', tribute: 'Tribute show', sports: 'Sporting event', nightlife: 'Club night', dayclub: 'Pool party', holiday: 'Holiday event',
    festival: 'Special event', attraction: 'Exhibit or experience', adult: 'Adults-only show' };
  BR.whatIs = o => {
    const kind = o.ecat && !/^(event|events|special)$/i.test(o.ecat) ? o.ecat.split(/[,;]/)[0].trim() + ' event' : KIND_TXT[o.cat] || 'Event';
    const where = BR.venueTxt(o) + (o.area && o.area !== o.prop && o.area !== 'Fontainebleau' ? ' (' + o.area + ')' : '');
    return kind + ' at ' + where + (o.free ? ' · free' : '') + (o.age ? ' · ' + (/^all/i.test(o.age) ? 'all ages' : 'ages ' + o.age) : '');
  };
  BR.aboutOf = o => o.desc || ((BR.vcInfo(o) || {}).d) || o.note || '';
  const short = (s, n) => s.length > n ? s.slice(0, n - 1).replace(/[\s,;:.-]+\S*$/, '') + '…' : s;
  const descLine = o => { const d = BR.aboutOf(o); return d ? '<div class="desc">' + esc(short(d, 118)) + '</div>' : (TICKET_CATS.has(o.cat) ? '' : '<div class="desc">' + esc(BR.whatIs(o)) + '</div>'); };
  Object.assign(BR, { TICKET_CATS, PERF, short });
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
  // the room and the resort it is in ("Pastry Shop · Fontainebleau"), so nobody has to guess where a listing is
  BR.venueTxt = o => {
    const v = o.v || '', h = o.h || '', p = o.prop || '', fv = ' ' + BR.fold(v).replace(/[^a-z0-9]+/g, ' ') + ' ';
    // does the room's name already say the resort? word starts only ("Atomic Saloon Theater" does not say "The Venetian")
    const says = x => fv.includes(' ' + BR.fold(x).replace(/^the\s+/, '').split(/[^a-z0-9]+/)[0]);
    if (h && !says(h)) return v ? v + ' · ' + h : h;
    if (!h && p && v && !says(p) && !BR.fold(p).includes(BR.fold(v))) return v + ' · ' + p;
    return v || h || p || '';
  };
  const whereOf = o => [o.v, o.h || (o.prop !== o.v ? o.prop : '')].filter(Boolean).join(', ');
  const evWhere = o => o.h || (o.prop && o.prop !== o.v ? o.prop : '');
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
    const vi = BR.vcInfo(o);
    // this date's own lowest price (add-ons such as parking passes left out by the bot), else Vegas.com's "from" price
    const lp = o.lp ? [o.lp, (o.lps || 'the ticket site') + ' for this date'] : vi && vi.p ? [vi.p, 'Vegas.com'] : null;
    if (lp) b.push('<span class="b b-price" title="Lowest ticket price on ' + esc(lp[1]) + (vi && vi.r ? ' · rated ' + vi.r + ' by ' + vi.rc + ' guests' : '') + '">from $' + lp[0] + (vi && vi.r ? ' · ★' + vi.r : '') + '</span>');
    else if (vi && vi.r) b.push('<span class="b b-price" title="Rated ' + vi.r + ' by ' + vi.rc + ' Vegas.com guests">★' + vi.r + '</span>');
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
    if (x.shut && BR.today() <= x.shut.to) b.push('<span class="b b-shut" title="' + esc(shutTxt(x)) + '">' + (BR.isShut(x) ? 'Closed until ' +
      esc(BR.fmtShort(BR.addDays(x.shut.to, 1))) : 'Closed ' + esc(shutSpan(x.shut))) + '</span>');
    if (x.ver) b.push('<span class="b b-ver" title="Hours checked ' + esc(x.ver) + '">' + icon('check') + 'Verified ' + esc(BR.fmtShort(x.ver)) + '</span>');
    if (/18\+|21\+/.test(x.age || '')) b.push('<span class="b b-adult">' + esc(x.age) + '</span>');
    (x.tags || []).slice(0, 3).forEach(t => { const l = String(t).replace(/-/g, ' '); b.push('<button type="button" class="b b-tag" data-find="' + esc(l) + '" title="Everything tagged ' + esc(l) + '">' + esc(l) + '</button>'); });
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
      (o.feat ? '<div class="feat">' + esc(o.feat.slice(0, 2).join(' · ')) + '</div>' : descLine(o)) +
      '<div class="badges">' + badges(o) + '</div>' +
      '<div class="acts">' + tix(o, true) + iconLinks(BR.ytFor(o), o.v || o.t, evWhere(o)) + addBtn('o:' + o.id, '', o.t) + '</div></article>';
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
      (o.feat ? '<div class="feat">' + esc(o.feat.slice(0, 2).join(' · ')) + '</div>' : descLine(o)) +
      '<div class="badges">' + badges(o) + '</div>' + (n > 1 ? '<div class="dchips">' + chips + '</div>' : '') +
      '<div class="acts">' + tix(o, true) + iconLinks(BR.ytFor(o), o.v || o.t, evWhere(o)) +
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
    const where = a.h && a.h !== a.n ? a.h : '', pr = a.price || '', sp = pr.length <= 12;
    return '<article class="' + cls + '" data-open="a:' + esc(a.id) + '" tabindex="0">' + (a.fb ? RIBBON : '') +
      '<div class="card-top"><span class="when">' + esc(ACAT[a.cat] || a.cat) + '</span><span class="price">' + (sp ? esc(pr) : '') + '</span></div>' +
      '<h4 class="title">' + esc(a.n) + '</h4><div class="venue">' + esc(BR.uniq([where, a.area].filter(Boolean)).join(' · ')) + '</div>' +
      (sp ? '' : '<div class="pline">' + esc(pr) + '</div>') +
      '<div class="hrs' + (st.open ? '' : ' closed') + '">' + icon('clock') + '<span>' + esc(st.open ? a.hrs : st.why + ' · ' + a.hrs) + '</span></div>' +
      ((a.d || a.note) ? '<div class="desc">' + esc(short(a.d || a.note, 118)) + '</div>' : '') +
      '<div class="badges">' + placeBadges(a) + '</div>' +
      '<div class="acts">' + (a.bravo ? bravoBtn(a.n, true) : '') + (a.u ? ext(safeUrl(a.u), 'Website', 'btn ghost') : ext(BR.lookHref(a.n, where), 'Look it up', 'btn ghost', 'Search for its official page')) + iconLinks(BR.ytAttr(a), a.n, where) + addBtn('a:' + a.id, '', a.n) + '</div></article>';
  };
  // a menu, not a home page: the restaurant's own menu page where it was found, otherwise a search that puts the menu first
  BR.menuHref = r => r.menu ? safeUrl(r.menu) : 'https://www.google.com/search?q=' + encodeURIComponent(r.n + ' ' + (r.h && r.h !== r.n && !/·/.test(r.h) ? r.h + ' ' : '') + 'Las Vegas menu');
  // every menu the place lists on its own page (menus: [label, address, last day shown]): the card shows the meal-time
  // ones (breakfast, brunch, lunch, dinner, late night...) and holiday menus until their day; the window shows them all
  const MENU_TIME = ['Menu', 'Breakfast', 'Brunch', 'Lunch', 'Lunch specials', 'All day', 'Happy hour', 'Pre-show', 'Dinner', 'Late night'];
  const MENU_SEASON = ['Christmas', 'New Year\u2019s Eve', 'New Year\'s Eve', 'Holiday'];
  BR.menuRows = r => (Array.isArray(r.menus) ? r.menus : []).filter(m => Array.isArray(m) && m[1] && (!m[2] || BR.today() <= m[2]));
  const menuBtn = (r, all) => {
    if (!(/restaurant|cafe|foodhall/.test(r.kind) || r.menu || (r.menus && r.menus.length))) return '';
    let rows = BR.menuRows(r).filter(m => all || MENU_TIME.includes(m[0]) || MENU_SEASON.includes(m[0]));
    const btn = (href, label, title) => ext(href, label, 'btn ghost menu', title);
    // a place whose only other menus are holiday, drinks or dessert ones keeps its everyday menu first
    if (rows.length && r.menu && !rows.some(m => MENU_TIME.includes(m[0]) || m[1] === r.menu)) rows = [['Menu', r.menu]].concat(rows);
    const base = rows.some(m => MENU_TIME.includes(m[0])) ? '' : btn(BR.menuHref(r), 'Menu', r.menu ? 'Open the menu' : 'Find the menu');
    if (!rows.length) return base;
    if (rows.length === 1 && !base) return btn(safeUrl(rows[0][1]), rows[0][0] === 'Menu' ? 'Menu' : rows[0][0] + ' menu', 'Open the ' + (rows[0][0] === 'Menu' ? '' : rows[0][0] + ' ') + 'menu');
    // beside the meal-time menus, the everyday one reads Main
    return '<span class="menus" role="group" aria-label="Menus">' + base + '<span class="ml">Menus</span>' +
      rows.map(m => btn(safeUrl(m[1]), m[0] === 'Menu' ? 'Main' : m[0], 'Open the ' + (m[0] === 'Menu' ? 'main' : m[0]) + ' menu')).join('') + '</span>';
  };

  const KIND = { restaurant: 'Restaurant', bar: 'Bar & Lounge', cafe: 'Café & Coffee', foodhall: 'Food Hall', nightclub: 'Nightclub', dayclub: 'Dayclub' };
  const KINDS = [['restaurant', 'Restaurants'], ['bar', 'Bars & Lounges'], ['cafe', 'Cafés & Coffee'], ['foodhall', 'Food Hall & Quick Bites']];   // nightclubs and dayclubs live under Adults Only, never with the food
  const MEAL = { breakfast: 'Breakfast', brunch: 'Brunch', lunch: 'Lunch', dinner: 'Dinner', late: 'Late night', '24h': '24 hours' };
  const MEALS = [['breakfast', 'Breakfast'], ['brunch', 'Brunch'], ['lunch', 'Lunch'], ['dinner', 'Dinner'], ['late', 'Late night']];
  const has = (r, t) => (r.tags || []).some(x => x.toLowerCase().replace(/\s+/g, '-') === t);
  const SPECIALS = [
    ['romantic', 'Romantic · date night', r => has(r, 'romantic') || (r.g || []).includes('romance')],
    ['proposal', 'Proposal-worthy', r => has(r, 'proposal') || (r.g || []).includes('romance')],
    ['anniversary', 'Anniversary · celebration', r => (r.g || []).includes('romance') || has(r, 'celebration') || has(r, 'special-occasion')],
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
    ['veg', 'Vegetarian/Vegan', r => has(r, 'vegan-options') || has(r, 'vegetarian-options') || has(r, 'plant-based-dishes')],
    ['gf', 'Gluten Free', r => has(r, 'gluten-free-options')],
  ];
  const kindOf = k => (k === 'nightclub' || k === 'dayclub') ? 'club' : k;
  // one name for a room however a listing spells it: "LIV Nightclub" = "LIV Las Vegas", "Azul Bar" = "Azul"
  const vkey = s => BR.fold(s).replace(/^the\s+/, '').replace(/[’'"]/g, '').replace(/\s+(bar|lounge|nightclub|dayclub|night club|restaurant|las vegas|lv)$/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  BR.placeFor = o => o && o.v ? ((BR.D.dining && BR.D.dining.items) || []).find(r => !!r.fb === !!o.fb && vkey(r.n) === vkey(o.v)) : null;
  BR.onStageAt = r => (BR.occ || []).filter(o => o.d >= BR.today() && !!o.fb === !!r.fb && vkey(o.v) === vkey(r.n)).sort(BR.byTime);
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
      '<div class="meals">' + (r.meal || []).map(m => '<button type="button" data-find="' + esc((MEAL[m] || m).toLowerCase()) + '" title="Everywhere for ' + esc((MEAL[m] || m).toLowerCase()) + '">' + esc(MEAL[m] || m) + '</button>').join('') + '</div>' +
      (r.d ? '<div class="desc">' + esc(short(r.d, 130)) + '</div>' : '') +
      '<div class="hrs">' + icon('clock') + '<span>' + esc(r.hrs || '') + '</span></div>' +
      '<div class="badges">' + placeBadges(r) + '</div>' +
      '<div class="acts">' + reserveBtn(r) + menuBtn(r) + (r.u ? ext(safeUrl(r.u), 'Website', 'btn ghost') : '') + ext(BR.mapHref(r.n, where), icon('pin'), 'ic', 'Open in Google Maps') + addBtn('r:' + r.id, '', r.n) + '</div></article>';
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

  /* ---------- today at the desk: the shift briefing ---------- */
  // One card for the start of a shift, always about today in Las Vegas (not the guest's dates): the weather and the
  // sunset, tonight at Fontainebleau, the big crowds in town (traffic and cars), what to book first, the hotel's own
  // offers, the news to know and what Nevada is searching. Closed, it stays closed for the rest of the day.
  const BIG_RX = /allegiant stadium|t-mobile arena|thomas & mack|mgm grand garden|michelob ultra arena|orleans arena|las vegas ballpark|motor speedway|lee'?s family forum|\bsphere\b/i;
  const NEED_RX = /^(Fontainebleau|Openings & Closings|City & Travel|Pop-ups & Limited|Deals & Promos)$/;
  // Open right now, from a place's hours as the desk wrote them ("Sun–Thu 5–10pm · Fri–Sat until 11pm", "Mon–Thu 11am–2am",
  // "Open 24 hours")? true or false, or null when the text does not say (seasonal, "Evenings", seatings, opening soon).
  const D3 = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const tmin = (x, ap) => {
    x = (x || '').trim(); if (x === 'noon') return 720; if (x === 'midnight') return 1440; if (x === 'late') return 1560;
    const m = x.match(/^(\d{1,2})(?::(\d\d))?\s*(am|pm)?$/); if (!m) return null;
    const a = m[3] || ap; if (!a) return null;
    return (+m[1] % 12 + (a === 'pm' ? 12 : 0)) * 60 + +(m[2] || 0);
  };
  // a place closed for set dates (shut: {from, to, why}) is closed through them, whatever its hours say
  BR.isShut = r => !!(r && r.shut && BR.today() >= r.shut.from && BR.today() <= r.shut.to);
  BR.openNowR = r => BR.isShut(r) ? false : BR.openNow(r.hrs);
  // "Dec 25" for one day, "Dec 18–23" within a month, "Dec 28–Jan 3" across two
  const shutSpan = s => BR.fmtShort(s.from) + (s.from === s.to ? '' : '–' + (s.from.slice(0, 7) === s.to.slice(0, 7) ? BR.fmtShort(s.to).split(' ')[1] : BR.fmtShort(s.to)));
  const shutTxt = r => r && r.shut && BR.today() <= r.shut.to ? 'Closed ' + shutSpan(r.shut) +
    (r.shut.why ? ' (' + r.shut.why + ')' : '') + ', open again ' + BR.fmtShort(BR.addDays(r.shut.to, 1)) : '';
  BR.openNow = function (txt) {
    const t = String(txt || '').toLowerCase().replace(/[\u2013\u2014]/g, '-');
    if (!t || /closed for the season|^opening |temporarily closed|^pool season|check the schedule/.test(t)) return /closed/.test(t) ? false : null;
    if (/^open 24 hours|^24 hours/.test(t)) return true;
    const p = BR.lvParts(), nd = BR.dow(BR.today()), nm = p.hh * 60 + p.mi, spans = [];
    let lastO = null;
    for (const seg of t.split('·').map(x => x.trim())) {
      const dm = seg.match(/^(daily|(sun|mon|tue|wed|thu|fri|sat)[a-z]*(?:\s*-\s*(sun|mon|tue|wed|thu|fri|sat)[a-z]*)?)\b/);
      if (!dm) continue;
      const days = [];
      if (dm[1] === 'daily') days.push(0, 1, 2, 3, 4, 5, 6);
      else { const a = D3.indexOf(dm[2]), b = dm[3] ? D3.indexOf(dm[3]) : a; for (let i = a; ; i = (i + 1) % 7) { days.push(i); if (i === b) break; } }
      const rest = seg.slice(dm[0].length);
      // "Tue–Sun 24 hours": those days are open around the clock
      if (/^\s*(?:open\s+)?24 hours/.test(rest)) { days.forEach(d => spans.push([d, 0, 1440])); continue; }
      const tm = rest.match(/(\d{1,2}(?::\d\d)?\s*(?:am|pm)?|noon)\s*-\s*(\d{1,2}(?::\d\d)?\s*(?:am|pm)?|noon|midnight|late)/);
      let o = null, c = null;
      if (tm) {
        const ap2 = (tm[2].match(/am|pm/) || [])[0];
        c = tmin(tm[2], ap2);
        o = tmin(tm[1], (tm[1].match(/am|pm/) || [])[0]);
        if (o == null) { o = tmin(tm[1], ap2 || 'pm'); if (o != null && c != null && ap2 === 'pm' && o >= c) o -= 720; }
      } else {
        const u = rest.match(/until\s+(\d{1,2}(?::\d\d)?\s*(?:am|pm)|midnight)/);
        if (u && lastO != null) { o = lastO; c = tmin(u[1]); }
      }
      if (o == null || c == null) continue;
      if (c <= o) c += 1440;
      lastO = o;
      days.forEach(d => spans.push([d, o, c]));
    }
    if (!spans.length) return null;
    return spans.some(([d, o, c]) => (d === nd && nm >= o && nm < c) || (d === (nd + 6) % 7 && c > 1440 && nm < c - 1440));
  };
  const clock12 = hm => { const h = +hm.slice(0, 2), m = hm.slice(3, 5); return ((h + 11) % 12 + 1) + ':' + m + (h < 12 ? ' AM' : ' PM'); };
  BR.renderBrief = function () {
    const el = $('#brief'); if (!el || !BR.occ) return;
    const T = BR.today(), now = Date.now() / 1000, seen = new Set();
    const uniq = o => { const k = (o.k || o.t) + '|' + (o.v || ''); if (seen.has(k)) return false; seen.add(k); return true; };
    const all = BR.occ.filter(o => o.d === T);
    const fb = all.filter(o => o.fb).sort(BR.byTime).filter(uniq);
    const big = all.filter(o => o.tm && !o.ongoing && BIG_RX.test(o.v || '') && !(/\bsphere\b/i.test(o.v || '') && o.cat !== 'concert')).sort(BR.byTime).filter(uniq);
    const hot = all.filter(o => o.level >= 3 && !o.fb).sort((a, b) => (b.score - a.score) || BR.byTime(a, b)).filter(uniq).slice(0, 6);
    const row = o => '<li data-open="o:' + o.id + '" tabindex="0"><span class="bt">' + BR.timeHtml(o) + '</span><span><b>' + esc(o.t) + '</b><small>' +
      esc((o.v || '') + (evWhere(o) && evWhere(o) !== o.v ? ' · ' + evWhere(o) : '')) + '</small></span></li>';
    const list = (arr, none) => arr.length ? '<ul class="bl">' + arr.map(row).join('') + '</ul>' : '<p class="muted sm">' + none + '</p>';
    const box = (title, body, cls) => '<div class="bx' + (cls ? ' ' + cls : '') + '"><h5>' + title + '</h5>' + body + '</div>';
    const W = BR.WX && BR.WX.daily, i = W ? W.time.indexOf(T) : -1;
    let wx = '', wxs = '';
    if (i >= 0) {
      const c = BR.wxCode(W.weather_code[i]), cur = BR.WX.current || {}, ss = (W.sunset || [])[i] || '', gust = Math.round((W.wind_gusts_10m_max || [])[i] || 0);
      const hl = Math.round(W.temperature_2m_max[i]) + '° / ' + Math.round(W.temperature_2m_min[i]) + '°';
      wx = icon(c[0]) + '<b>' + hl + '</b> ' + esc(c[1]) + (cur.temperature_2m != null ? ' · now ' + Math.round(cur.temperature_2m) + '°' : '') +
        (ss ? ' · sunset ' + clock12(ss.slice(11, 16)) : '') + (gust >= 35 ? ' · <span class="warn">gusts to ' + gust + ' mph: rooftops, pool decks and helicopter tours may pause</span>' : '');
      wxs = hl + ' ' + c[1] + (ss ? ' · sunset ' + clock12(ss.slice(11, 16)) : '') + ' · ';
    }
    const N = (BR.D.news && BR.D.news.items) || [];
    const need = N.filter(x => x.ts > now - 2 * 86400 && (x.fb || NEED_RX.test(x.tab || ''))).sort((a, b) => (b.fb || 0) - (a.fb || 0) || b.ts - a.ts).slice(0, 6);
    const tips = BR.deskTips(T, T), hol = BR.holiday(T), offers = BR.offerList(5), trends = BR.trendChips(10);
    const KIND = { restaurant: 'Restaurant', cafe: 'Café', foodhall: 'Food hall', bar: 'Bar', nightclub: 'Nightclub', dayclub: 'Dayclub' };
    const openFb = ((BR.D.dining && BR.D.dining.items) || []).filter(r => r.fb && BR.openNowR(r) === true);
    const closed = localStorage.getItem('br-brief-closed') === T;
    el.innerHTML = '<details class="brief"' + (closed ? '' : ' open') + '><summary><span class="eyebrow">Today at the desk</span><b>' + esc(BR.fmtDay(T)) + '</b>' +
      (hol ? '<em>' + esc(hol) + '</em>' : '') + '<span class="bsum">' + esc(wxs) + fb.length + ' at Fontainebleau · ' + big.length + ' big crowd' + (big.length === 1 ? '' : 's') +
      ' in town</span><button type="button" class="btn sm" id="brief-copy">' + icon('copy') + ' Copy</button><button type="button" class="btn sm" id="brief-print">' + icon('print') + ' Print</button></summary>' +
      '<div class="bwx">' + (wx || '<span class="muted">Las Vegas weather loading…</span>') + '</div>' +
      (tips.length ? '<div class="btips">' + tips.map(t => '<p>' + t + '</p>').join('') + '</div>' : '') +
      '<div class="bgrid">' +
      box(icon('star') + ' Tonight at Fontainebleau', list(fb, 'Nothing listed at Fontainebleau today.'), 'fbx') +
      box('Open now at Fontainebleau', openFb.length ? '<ul class="bl bo">' + openFb.map(r => '<li data-open="r:' + esc(r.id) + '" tabindex="0"><span class="bt">' +
        esc(KIND[r.kind] || 'Place') + '</span><span><b>' + esc(r.n) + '</b><small>' + esc(String(r.hrs || '').split(' · ').slice(0, 2).join(' · ')) + '</small></span></li>').join('') +
        '</ul><p class="fine">From each place\'s listed hours, as of ' + (lp => clock12(String(lp.hh).padStart(2, '0') + ':' + String(lp.mi).padStart(2, '0')))(BR.lvParts()) + ': confirm before sending a guest.</p>' :
        '<p class="muted sm">Nothing on property shows open hours right now.</p>') +
      box('Big crowds in town · traffic', list(big, 'No stadium or arena events today.') + (big.length ? '<p class="fine">Expect heavy traffic and surge prices near these venues for about two hours before and after: book cars early.</p>' : '')) +
      box('Book first · high sell-out risk today', list(hot, 'Nothing with a high sell-out risk today.')) +
      box('Fontainebleau offers', offers ? '<ul class="offers">' + offers + '</ul>' : '<p class="muted sm">No offers loaded yet.</p>') +
      box('News to know · last 48 hours', need.length ? '<ul class="bn">' + need.map(x => '<li><a href="' + esc(safeUrl(x.u)) + '" target="_blank" rel="noopener noreferrer">' +
        (x.fb ? icon('star') + ' ' : '') + esc(x.t) + '</a><small>' + esc(x.s || '') + ' · ' + ago(x.ts) + ' · ' + esc(x.tab || '') + '</small></li>').join('') + '</ul>' :
        '<p class="muted sm">Nothing new in the last 48 hours.</p>') +
      box('Trending in Nevada searches', trends ? '<div class="trends">' + trends + '</div><p class="fine">What people here are searching now: tap one for its top story.</p>' : '<p class="muted sm">No trends loaded yet.</p>') +
      '</div></details>';
    const d = el.querySelector('details');
    d.addEventListener('toggle', () => { if (d.open) localStorage.removeItem('br-brief-closed'); else localStorage.setItem('br-brief-closed', T); });
    // Copy: the briefing as plain text for the team chat or an email
    el.querySelector('#brief-copy').addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation(); d.open = true;
      const sp = x => x.innerText.replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, ' · ').trim();
      const L = ['Today at the desk · ' + BR.fmtDay(BR.today())], wx = el.querySelector('.bwx'), tp = el.querySelector('.btips');
      if (wx) L.push(sp(wx)); if (tp) L.push(sp(tp));
      el.querySelectorAll('.bx').forEach(bx => {
        const h = bx.querySelector('h5'), rows = [...bx.querySelectorAll('li')].map(li => '• ' + sp(li)), tr = [...bx.querySelectorAll('.trend')].map(a => a.textContent.trim());
        if (!rows.length && !tr.length) return;
        L.push('', h ? h.textContent.trim().toUpperCase() : ''); L.push(...rows); if (tr.length) L.push(tr.join(' · '));
      });
      BR.copyOut(L.join('\n'), 'Briefing copied: paste it into the team chat or an email');
    });
    el.querySelector('#brief-print').addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation(); d.open = true;
      document.body.classList.add('printing-brief');
      const done = () => { document.body.classList.remove('printing-brief'); window.removeEventListener('afterprint', done); };
      window.addEventListener('afterprint', done);
      setTimeout(() => window.print(), 60);
    });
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
    const clubs = ((BR.D.dining && BR.D.dining.items) || []).filter(r => /^(night|day)club$/.test(r.kind))
      .sort((a, b) => (!!b.fb - !!a.fb) || ((a.kind === 'dayclub') - (b.kind === 'dayclub')) || a.n.localeCompare(b.n));
    el.innerHTML = '<div class="adult-block"><h3>Burlesque, revues &amp; adult shows <span class="count">' + shows.length + '</span></h3><div class="grid" id="adult-shows"></div></div>' +
      '<div class="adult-block"><h3>21+ club nights &amp; pool parties <span class="count">' + night.length + '</span></h3><div class="grid" id="adult-night"></div></div>' +
      '<div class="adult-block"><h3>Nightclub &amp; dayclub venues · hours, tables &amp; guest list <span class="count">' + clubs.length + '</span></h3><div class="grid" id="adult-clubs"></div></div>';
    lazyGrid($('#adult-shows'), shows, BR.showCard, 'No adult shows in these dates with the current filters.');
    lazyGrid($('#adult-night'), night, BR.showCard, 'No club nights in these dates with the current filters.');
    lazyGrid($('#adult-clubs'), clubs, BR.dinCard, 'No club venues listed.');
    $('#adult-sub').textContent = shows.length + ' adult shows, ' + night.length + ' club nights and ' + clubs.length + ' club venues · ' + BR.rangeLabel() + ' · valid ID required, 18+ or 21+ as marked';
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
    const list = R.filter(r => !/^(night|day)club$/.test(r.kind) && BR.passPlace(r, F) && (!DF.meal || (r.meal || []).includes(DF.meal) || (r.meal || []).includes('24h')) &&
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
    $('#din-sub').textContent = list.length + ' restaurants, bars & lounges · Fontainebleau first · booking links set for ' + BR.fmtDay(d) + ' at ' + BR.to12(tm) + ', party of ' + p + ' · nightclubs & dayclubs are under Adults Only';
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
    BR.renderPulse();
  };
  // Above the news: Fontainebleau's own offers (the hotel's promotions) and what Nevada is searching right now.
  BR.offerList = (max) => ((BR.D.news && BR.D.news.offers) || []).slice(0, max || 99).map(o => '<li><a href="' + esc(safeUrl(o.u)) +
    '" target="_blank" rel="noopener noreferrer"><b>' + esc(o.n) + '</b>' + (o.h ? '<span> · ' + esc(o.h) + '</span>' : '') + '</a></li>').join('');
  BR.trendChips = (max) => ((BR.D.news && BR.D.news.trends) || []).slice().sort((a, b) => (b.v || 0) - (a.v || 0)).slice(0, max || 14).map(t => {
    const n = (t.news || [])[0];
    return '<a class="trend' + (t.v ? ' v' : '') + '"' + (n ? ' href="' + esc(safeUrl(n.u)) + '" target="_blank" rel="noopener noreferrer" title="' +
      esc(n.t + (n.s ? ' (' + n.s + ')' : '')) + '"' : '') + '>' + esc(t.t) + (t.n ? ' <small>' + esc(t.n) + '</small>' : '') + '</a>';
  }).join('');
  BR.renderPulse = function () {
    const el = $('#news-pulse'); if (!el) return;
    const offers = BR.offerList(), trends = BR.trendChips(14);
    el.innerHTML = (offers ? '<div class="pulse-box"><div class="pulse-h">' + icon('star') + ' Fontainebleau offers now</div><ul class="offers">' + offers +
      '</ul><p class="fine">From the hotel\'s own offers page: open one for the terms before quoting.</p></div>' : '') +
      (trends ? '<div class="pulse-box"><div class="pulse-h">Trending in Nevada searches now</div><div class="trends">' + trends +
      '</div><p class="fine">Google\'s top searches in Nevada: what guests may bring up. Gold ones are about Las Vegas. Tap one for its top story.</p></div>' : '');
  };
  // The on-sale board never empties after a refresh: the next 7 days' on-sales, the last 7 days' (biggest first),
  // the shows newly listed this week ranked by expected demand, and this week's announcements in the news.
  const ANN_RX = /on sale|presale|pre-sale|tickets? (?:go|are|now|for)|announc|adds? (?:new |more |a |second |third )?(?:show|date|night)|residency|extends|returns to|coming to|\btour\b|lineup|headlin/i;
  const newsRow = i => '<a class="ni' + (i.fb ? ' fb' : '') + '" href="' + esc(safeUrl(i.u)) + '" target="_blank" rel="noopener noreferrer"><div><div class="ni-t">' +
    (i.fb ? icon('star') + ' ' : '') + esc(i.t) + '</div><div class="ni-m">' + esc(i.s || '') + ' · ' + ago(i.ts) + '</div></div><span class="ni-tab">' + esc(i.tab || '') + '</span></a>';
  BR.renderOnsale = function () {
    const now = Date.now() / 1000;
    const L = ((BR.D.events && BR.D.events.onsale) || []).filter(x => x.onsale_ts && x.onsale_ts > now - 7 * 86400).sort((a, b) => a.onsale_ts - b.onsale_ts);
    BR.onsaleList = L;
    const osCard = x => {
      const i = L.indexOf(x), d = x.onsale_date || BR.tsDate(x.onsale_ts), live = x.onsale_ts <= now, name = x.artist || x.event || '';
      const fb = BR.isFBVenue((x.event || '') + ' ' + (x.venue || '')), pr = BR.propOf(x.venue || '', x.event || '').prop;
      const vc = BR.vcUrl(name), tmok = TM_PROPS.has(pr) || TM_RX.test(x.ticket_url || '');
      return '<article class="card os' + (fb ? ' fb' : '') + '">' + (fb ? RIBBON : '') + '<div class="card-top"><span class="when">' + (live ? 'On sale since ' : 'On sale ') + esc(BR.fmtDay(d)) +
        (x.onsale_time && !live ? ' · ' + esc(x.onsale_time) : '') + '</span><span class="b ' + (/pre/i.test(x.kind || '') ? 'b-new' : 'b-top') + '">' + esc(x.kind || 'general') + '</span></div>' +
        '<h4 class="title">' + esc(name) + '</h4><div class="venue">' + esc(x.event && x.event !== name ? x.event : (x.venue || '')) + '</div>' +
        (x.note ? '<div class="feat">' + esc(x.note) + '</div>' : '') + '<div class="acts">' +
        (x.ticket_url ? ext(safeUrl(x.ticket_url), 'Tickets', 'btn tm') : tmok ? ext(BR.tmHref({ t: name }), 'Ticketmaster', 'btn tm') : '') +
        (vc ? ext(vc, 'Vegas.com', 'btn vc', 'This show on Vegas.com') : '') + (x.src_url ? ext(safeUrl(x.src_url), esc(x.src || 'Source'), 'btn ghost') : '') +
        (!x.ticket_url && !tmok && !vc && !x.src_url ? ext(BR.lookHref(name, x.venue), 'Look it up', 'btn ghost') : '') +
        (!live ? '<button type="button" class="ic" data-act="os-ics" data-i="' + i + '" title="Calendar reminder for the on-sale">' + icon('cal') + '</button>' : '') + '</div></article>';
    };
    const next7 = L.filter(x => x.onsale_ts > now && x.onsale_ts <= now + 7 * 86400), later = L.filter(x => x.onsale_ts > now + 7 * 86400);
    const past7 = L.filter(x => x.onsale_ts <= now).reverse();
    // listed for the first time this week: one card per show, the biggest (sell-out estimate) first, not shows that play all year
    const fresh = BR.groups(BR.occ.filter(o => o.fs && o.fs > now - 7 * 86400 && o.cat !== 'attraction' && !o.free))
      .filter(g => (BR.byKey.get(g.k) || []).length <= 12 || g.best.top || g.best.major)
      .sort((a, b) => (b.best.score - a.best.score) || (b.fb - a.fb) || BR.byTime(a.occ[0], b.occ[0])).slice(0, 24);
    const news = ((BR.D.news && BR.D.news.items) || []).filter(i => i.ts > now - 7 * 86400 && ANN_RX.test(i.t)).sort((a, b) => (b.fb || 0) - (a.fb || 0) || b.ts - a.ts).slice(0, 16);
    const block = (title, n, sub, body) => '<div class="os-block"><div class="os-h"><h3>' + title + '</h3><span class="count">' + n + '</span>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' + body + '</div>';
    const tmNote = BR.D.health && BR.D.health.ticketmaster_key === false ? ' Adding the free Ticketmaster key to the refresh brings in every Ticketmaster on-sale with its exact time.' : '';
    $('#onsale-body').innerHTML =
      block('Going on sale · next 7 days', next7.length, 'Calendar button = a reminder for the on-sale time.' + tmNote,
        next7.length ? '<div class="grid">' + next7.map(osCard).join('') + '</div>' : empty('No dated on-sales announced for the next 7 days yet.', 'sm')) +
      block('Newly listed this week · biggest first', fresh.length, 'Shows and dates the sources added in the last 7 days, ranked by the sell-out estimate',
        fresh.length ? '<div class="grid">' + fresh.map(BR.showCard).join('') + '</div>' : empty('New listings appear here as the sources add them: the listings refresh six times a day.', 'sm')) +
      (past7.length ? block('Went on sale · last 7 days', past7.length, '', '<div class="grid">' + past7.map(osCard).join('') + '</div>') : '') +
      block('Announced in the Las Vegas news this week', news.length, 'New shows, residencies, added dates and on-sales from the local outlets',
        news.length ? '<div class="news-list">' + news.map(newsRow).join('') + '</div>' : empty('No announcements in the news this week yet.', 'sm')) +
      (later.length ? block('Later on-sales', later.length, '', '<div class="grid">' + later.map(osCard).join('') + '</div>') : '');
  };

  /* ---------- Downtown & Fremont Street: everything in one place for a guest heading off the Strip ---------- */
  const DT_ORDER = ['sightseeing', 'museum', 'thrill', 'family', 'wellness', 'games', 'shopping', 'holiday', 'wedding'];
  BR.renderDowntown = function () {
    const el = $('#dt-body'); if (!el) return;
    const Fx = Object.assign({}, BR.F, { area: '', prop: '' });
    const shows = BR.groups(BR.occ.filter(o => o.area === 'Downtown' && BR.passEv(o, Fx))).sort(BR.groupSort);
    const A = ((BR.D.attractions && BR.D.attractions.items) || []).filter(a => a.area === 'Downtown' && BR.passPlace(a, Fx))
      .sort((a, b) => ((DT_ORDER.indexOf(a.cat) + 1 || 99) - (DT_ORDER.indexOf(b.cat) + 1 || 99)) || (!!b.top - !!a.top) || a.n.localeCompare(b.n));
    const R = ((BR.D.dining && BR.D.dining.items) || []).filter(r => r.area === 'Downtown' && BR.passPlace(r, Fx));
    const eat = R.filter(r => r.kind !== 'bar').sort((a, b) => (!!b.top - !!a.top) || a.n.localeCompare(b.n));
    const drink = R.filter(r => r.kind === 'bar').sort((a, b) => (!!b.top - !!a.top) || a.n.localeCompare(b.n));
    const sub = (t, n, id) => '<div class="dt-h"><h3>' + t + '</h3><span class="count">' + n + '</span></div><div class="grid" id="' + id + '"></div>';
    el.innerHTML = '<div class="dt-tips">' +
      '<p><b>Getting there:</b> about 15 minutes from Fontainebleau by car or rideshare (4 miles north). The Deuce bus runs 24 hours down the Strip to downtown.</p>' +
      '<p><b>Fremont Street Experience:</b> free and open all night under the canopy, with light shows on the canopy screen every evening and free live music on its stages most nights.</p>' +
      '<p><b>Fremont East &amp; the Arts District:</b> the cocktail bars and chef-owned restaurants locals go to, a short walk or ride from the canopy.</p></div>' +
      sub('Museums &amp; things to do', A.length, 'dt-attr') + sub('Shows &amp; events downtown · ' + esc(BR.rangeLabel()), shows.length, 'dt-shows') +
      sub('Restaurants &amp; quick bites', eat.length, 'dt-eat') + sub('Bars, lounges &amp; sportsbooks', drink.length, 'dt-drink');
    $('#dt-attr').innerHTML = A.map(a => BR.attrCard(a, BR.F.from)).join('') || empty('Nothing matches these filters.', 'sm');
    lazyGrid($('#dt-shows'), shows, BR.showCard, 'No downtown shows in these dates with the current filters.');
    $('#dt-eat').innerHTML = eat.map(BR.dinCard).join('') || empty('Nothing matches these filters.', 'sm');
    $('#dt-drink').innerHTML = drink.map(BR.dinCard).join('') || empty('Nothing matches these filters.', 'sm');
    $('#dt-sub').textContent = A.length + ' things to do, ' + shows.length + ' shows & events, ' + R.length + ' places to eat & drink · Fremont Street, Fremont East and the Arts District';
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
  // every guest type and tag is a button: it opens everything else that shares it, the same as typing it in the search
  const fchip = (q, label) => '<button type="button" class="fchip" data-find="' + esc(q) + '" title="Show everything: ' + esc(label) + '">' + esc(label) + '</button>';
  function guestBlock(g, tags, lead) {
    const gl = (g || []).filter(x => BR.GUEST_LABEL[x]);
    const tg = BR.uniq((lead || []).concat((tags || []).map(x => String(x).replace(/-/g, ' ').trim())).filter(Boolean));
    return (tg.length ? '<div class="m-sec"><h5>Tags <small>tap one to see everything with it</small></h5><div class="gchips tags">' + tg.map(x => fchip(x, x)).join('') + '</div></div>' : '') +
      (gl.length ? '<div class="m-sec"><h5>Good for <small>tap one to see everything for that guest</small></h5><div class="gchips">' + gl.map(x => fchip('@g:' + x, BR.GUEST_LABEL[x])).join('') + '</div></div>' : '');
  }
  const reviews = (n, where) => '<p class="fine m-rev">Reviews: ' + ext('https://www.tripadvisor.com/Search?q=' + encodeURIComponent(n + ' Las Vegas'), 'Tripadvisor', 'lnk') + ' · ' +
    ext('https://www.yelp.com/search?find_desc=' + encodeURIComponent(n + (where ? ' ' + where : '')) + '&find_loc=' + encodeURIComponent('Las Vegas, NV'), 'Yelp', 'lnk') + ' · ' +
    ext('https://www.google.com/search?q=' + encodeURIComponent(n + ' ' + (where || '') + ' Las Vegas reviews'), 'Google', 'lnk') + '</p>';
  const WALK = new Set(['Fontainebleau', 'Sahara', 'Circus Circus', 'Resorts World', 'Wynn & Encore', 'Las Vegas Convention Center']);
  BR.walkable = p => WALK.has(p);
  // directions with live traffic from Fontainebleau; on property a map is enough
  const mapDir = (n, where, fb, walk) => fb ? ext(BR.mapHref(n, where), icon('pin') + 'Map', 'btn ghost') :
    ext(BR.dirHref(n, where, walk), icon('pin') + (walk ? 'Walk there' : 'Directions'), 'btn ghost', 'Route and travel time from Fontainebleau');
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
      esc(BR.fmtDay(x.d)) + '</span><span class="mt">' + BR.timeHtml(x) + (x.lp ? ' <span class="mpr" title="Lowest ticket price on ' + esc(x.lps || 'the ticket site') + '">· from $' + x.lp + '</span>' : '') + '</span>' + BR.risk(x) + addBtn('o:' + x.id, '', x.t, x.d) + '</li>').join('');
    const cls = ref.fb ? 'fb' : ref.top ? 'top' : BR.isAdult(ref) ? 'adult' : '';
    if (!ref.prop) Object.assign(ref, BR.propOf(ref.h, ref.v));
    // what it is and where, always: the source's own words, Vegas.com's, the desk's note, or a plain line built from the listing
    const vi = BR.vcInfo(ref) || {}, about = BR.aboutOf(ref), facts = [];
    if (vi.len) facts.push('Run time ' + vi.len);
    if (vi.age) facts.push('Ages ' + vi.age);
    const low = occs.filter(x => x.lp && x.d >= BR.today()).sort((a, b) => a.lp - b.lp)[0];
    if (low) facts.push('Tickets from $' + low.lp + ' on ' + (low.lps || 'the ticket site') + (occs.length > 1 ? ' (' + BR.fmtDay(low.d) + '; each date’s price is in the list)' : ''));
    else if (vi.p) facts.push('Tickets from $' + vi.p + ' on Vegas.com');
    if (vi.r) facts.push('★ ' + vi.r + ' from ' + vi.rc.toLocaleString() + ' Vegas.com reviews');
    const where = BR.venueTxt(ref) + (ref.area && ref.area !== 'Fontainebleau' ? ' · ' + ref.area : '') + (BR.walkable(ref.prop) && !ref.fb ? ' · a short walk from Fontainebleau' : '');
    const own = ref.u && !/\/\/(www\.)?vegas\.com\//i.test(ref.u) ? safeUrl(ref.u) : '', vc = BR.vcUrl(ref);
    const links = (ref.bravo ? bravoBtn(ref.t, true) : '') + (BR.tmOk(ref) ? ext(BR.tmHref(ref), 'Ticketmaster', 'btn tm') : '') +
      (vc ? ext(vc, 'Vegas.com', 'btn vc', 'This show on Vegas.com') : '') + (own ? ext(own, TICKET_CATS.has(ref.cat) && !ref.free ? 'Official site' : 'Details', 'btn ghost') : '') +
      (ref.alt || []).filter(a => !/\/\/(www\.)?vegas\.com\//i.test(a.u)).map(a => ext(safeUrl(a.u), esc(a.s), 'btn ghost')).join('');
    const lead = [BR.catLabel(ref.cat).split(' · ')[0]].concat(ref.area === 'Downtown' ? ['downtown'] : [], BR.walkable(ref.prop) ? ['walk from Fontainebleau'] : [], ref.free ? ['free'] : []);
    BR.openModal('<div class="m-head ' + cls + '">' + (ref.fb ? RIBBON : '') + '<div class="eyebrow">' + esc(BR.catLabel(ref.cat)) + '</div><h3>' + esc(ref.t) +
      '</h3><div class="m-venue">' + esc(BR.venueTxt(ref)) + '</div><div class="badges">' + badges(ref) + '</div></div>' +
      '<div class="m-grid"><div class="m-main"><div class="m-sec m-about"><h5>What it is</h5><p>' + esc(about || BR.whatIs(ref)) + '</p>' +
      (about ? '<p class="fine">' + esc(BR.whatIs(ref)) + '</p>' : '') + (facts.length ? '<p class="m-facts">' + facts.map(esc).join(' · ') + '</p>' : '') + '</div>' +
      '<div class="m-sec"><h5>Dates &amp; times <small>' + occs.length + ' upcoming' + (inR ? ' · ' + inR + ' in the selected dates' : '') +
      '</small></h5>' + (occs.length ? '<ul class="m-dates">' + list + '</ul>' : '<p class="muted">No upcoming dates in the listings. Check with the box office.</p>') + '</div>' +
      (gs ? guidePattern(gs) : '') + (ref.feat ? '<div class="m-sec"><h5>Also billed</h5><p>' + esc(ref.feat.join(' · ')) + '</p></div>' : '') +
      (ref.note && ref.note !== about ? '<div class="m-sec"><h5>Desk note</h5><p>' + esc(ref.note) + '</p></div>' : '') + guestBlock(ref.g, ref.tags, lead) + '</div>' +
      '<div class="m-side"><div class="m-sec m-risk"><h5>Sell-out risk' + (o ? ' · ' + esc(BR.fmtDay(o.d)) : '') + '</h5>' + BR.risk(ref, true) + '<ul>' +
      (ref.why || []).map(w => '<li>' + esc(w) + '</li>').join('') + '</ul><p class="fine">An estimate from the listings, the calendar and the news, not live inventory. Check availability before quoting.</p></div>' +
      '<div class="m-sec m-links"><h5>Tickets &amp; links</h5>' + (links || ext(BR.lookHref(ref.t, ref.prop || ref.v), 'Look it up', 'btn ghost', 'Search for this listing by its exact name and place')) +
      ytBtn(BR.ytFor(ref)) +
      mapDir(ref.v || ref.t, evWhere(ref), ref.fb, BR.walkable(ref.prop)) + '</div>' + BR.shareBox(focusId ? 'o:' + focusId : 'k:' + key) +
      '<div class="m-sec"><h5>Where</h5><p>' + esc(where) + '</p>' + (pl => pl ? '<p class="fine">' + (pl.kind === 'bar' ? 'Before and after the show it is a bar: ' : pl.kind === 'restaurant' ? 'It is also a restaurant: ' :
        'The club itself: ') + '<button type="button" class="link-btn" data-open="r:' + esc(pl.id) + '">' + esc(pl.n) + ((pl.cuisine || []).length ? ' · ' + esc(pl.cuisine.slice(0, 2).join(', ')) : '') +
        '</button></p>' : '')(BR.placeFor(ref)) + '</div>' +
      (ref.aka && ref.aka.length ? '<p class="fine">Also listed as ' + esc(ref.aka.join(' · ')) + '</p>' : '') +
      '<p class="fine">Source: ' + esc((ref.srcs || [ref.src || 'Desk show guide']).filter(Boolean).join(' · ')) + '</p></div></div>');
  };
  BR.openAttr = function (id) {
    const a = BR.attrById.get(id); if (!a) return;
    const st = BR.openOn(a, BR.F.from), where = a.h && a.h !== a.n ? a.h : '';
    BR.openModal('<div class="m-head ' + (a.fb ? 'fb' : a.top ? 'top' : '') + '">' + (a.fb ? RIBBON : '') + '<div class="eyebrow">' + esc(ACAT[a.cat] || a.cat) + ' · ' + esc(a.area) +
      '</div><h3>' + esc(a.n) + '</h3><div class="m-venue">' + esc(where) + '</div><div class="badges">' + placeBadges(a) + '</div></div>' +
      '<div class="m-grid"><div class="m-main"><div class="m-sec"><h5>Hours</h5><p>' + esc(a.hrs) + '</p>' +
      (st.open ? '' : '<p class="warn">' + esc(st.why) + ' (' + esc(BR.fmtDay(BR.F.from)) + ')</p>') +
      (a.season ? '<p class="fine">Season: ' + esc(BR.fmtShort(a.season.from)) + ' – ' + esc(BR.fmtShort(a.season.to)) + '</p>' : '') + '</div>' +
      (a.d ? '<div class="m-sec m-about"><h5>What it is</h5><p>' + esc(a.d) + '</p></div>' : '') +
      (a.note ? '<div class="m-sec"><h5>Concierge note</h5><p>' + esc(a.note) + '</p></div>' : '') +
      guestBlock(a.g, a.tags, [(ACAT[a.cat] || '').split(' & ')[0].toLowerCase()].concat(a.area === 'Downtown' ? ['downtown'] : [], BR.walkable(BR.placeProp(a)) && !a.fb ? ['walk from Fontainebleau'] : [])) + '</div>' +
      '<div class="m-side"><div class="m-sec"><h5>Price · ages</h5><p>' + esc(a.price || '—') + ' · ' + esc(a.age === 'All' ? 'All ages' : a.age || 'All ages') + '</p></div>' +
      '<div class="m-sec m-links"><h5>Book &amp; links</h5>' + (a.bravo ? bravoBtn(a.n, true) : '') + (a.u ? ext(safeUrl(a.u), 'Official site', 'btn ghost') : ext(BR.lookHref(a.n, where), 'Look it up', 'btn ghost')) +
      ytBtn(BR.ytAttr(a)) + mapDir(a.n, where, a.fb, BR.walkable(BR.placeProp(a))) +
      '<button type="button" class="btn gold" data-act="add" data-ref="a:' + esc(a.id) + '">' + icon('plus') + 'Add to itinerary</button></div>' + BR.shareBox('a:' + a.id) + reviews(a.n, where) +
      '<p class="fine">' + (a.ver ? 'Hours verified ' + esc(BR.fmtShort(a.ver)) + '.' : 'Hours from public listings: confirm before quoting.') + '</p></div></div>');
  };
  BR.openDining = function (id) {
    const r = BR.dinById.get(id); if (!r) return;
    const where = r.h && r.h !== r.n ? r.h : '';
    BR.openModal('<div class="m-head ' + (r.fb ? 'fb' : r.top ? 'top' : '') + '">' + (r.fb ? RIBBON : '') + '<div class="eyebrow">' + esc(KIND[r.kind] || r.kind) + ' · ' + esc(r.area) +
      '</div><h3>' + esc(r.n) + '</h3><div class="m-venue">' + esc([where, r.chef ? 'Chef ' + r.chef : ''].filter(Boolean).join(' · ')) + '</div><div class="badges">' + placeBadges(r) + '</div></div>' +
      '<div class="m-grid"><div class="m-main">' + (r.d ? '<div class="m-sec m-about"><h5>What to expect</h5><p>' + esc(r.d) + '</p>' +
      ((r.known || []).length ? '<p class="m-facts">Known for: ' + r.known.map(esc).join(' · ') + '</p>' : '') + '</div>' : '') +
      '<div class="m-sec"><h5>Hours</h5><p>' + esc(r.hrs || '') + '</p>' + (shutTxt(r) ? '<p class="m-shut">' + esc(shutTxt(r)) + '.</p>' : '') + '</div>' +
      (r.diet ? '<div class="m-sec m-diet"><h5>Vegan · vegetarian · gluten-free</h5><p>' + esc(r.diet) + '</p><p class="fine">' +
        (r.dietv ? 'From their own menu or page, checked ' + esc(BR.fmtShort(r.dietv)) + '. ' : '') + 'For celiac or a serious allergy, tell the restaurant when booking.</p></div>' : '') +
      '<div class="m-sec"><h5>Cuisine · meals · price</h5><div class="gchips">' + (r.cuisine || []).map(c => fchip(c.toLowerCase(), c)).join('') +
      (r.meal || []).map(m => fchip((MEAL[m] || m).toLowerCase(), MEAL[m] || m)).join('') + (r.price ? '<span>' + esc(r.price) + '</span>' : '') + '</div></div>' +
      (r.note ? '<div class="m-sec"><h5>Concierge note</h5><p>' + esc(r.note) + '</p></div>' : '') +
      (st => st.length ? '<div class="m-sec onstage"><h5>' + (/^(night|day)club$/.test(r.kind) ? 'Who is playing here' : 'On stage here') + ' <span class="count">' + st.length + '</span></h5><ul>' +
        st.slice(0, 8).map(o => '<li data-open="o:' + esc(o.id) + '" tabindex="0"><b>' + esc(BR.fmtDay(o.d) + (o.tm ? ' · ' + o.tm : '')) + '</b> ' + esc(o.t) + '</li>').join('') +
        (st.length > 8 ? '<li class="more">+ ' + (st.length - 8) + ' more dates in the calendar</li>' : '') + '</ul></div>' : '')(BR.onStageAt(r)) +
      guestBlock(r.g, r.tags, [].concat(r.area === 'Downtown' ? ['downtown'] : [], BR.walkable(BR.placeProp(r)) && !r.fb ? ['walk from Fontainebleau'] : [])) + '</div>' +
      '<div class="m-side"><div class="m-sec m-links"><h5>Reserve &amp; links</h5>' + reserveBtn(r) + menuBtn(r, true) + (r.u ? ext(safeUrl(r.u), 'Official site', 'btn ghost') : '') +
      mapDir(r.n, where, r.fb, BR.walkable(BR.placeProp(r))) + '<button type="button" class="btn gold" data-act="add" data-ref="r:' + esc(r.id) + '">' + icon('plus') + 'Add to itinerary</button></div>' + BR.shareBox('r:' + r.id) +
      reviews(r.n, where) +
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
