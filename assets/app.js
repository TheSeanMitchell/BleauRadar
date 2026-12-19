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
    // the guest types the desk is asked for most show first; the rest open with "+ more" (a chosen one always shows)
    const TOP_G = /^(First time|Date night|Family|Bachelor|Party|Big group|Business|VIP|Free & cheap|Sports fan|Foodie)/;
    const extra = BR.GUESTS.filter(g => !TOP_G.test(g[1])).length;
    $('#guest-chips').innerHTML = BR.GUESTS.map(g => BR.chip(g[0], g[1], null, false, 'guest').replace('class="chip', 'title="' + esc(BR.GUEST_DEF[g[0]] || '') + '" class="chip' + (TOP_G.test(g[1]) ? '' : ' gx'))).join('') +
      (extra ? '<button type="button" class="chip gmore" id="g-more" aria-expanded="false">+ ' + extra + ' more guest types</button>' : '');
    const gm = $('#g-more');
    if (gm) gm.addEventListener('click', e => {
      e.stopPropagation();
      const on = $('#guest-chips').classList.toggle('all');
      gm.setAttribute('aria-expanded', String(on)); gm.textContent = on ? 'Fewer guest types' : '+ ' + extra + ' more guest types';
    });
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
    // what each chosen guest type brings up, in one line, so the desk learns them by using them
    const gd = $('#g-def'), sel = [...F.guests];
    if (gd) { gd.hidden = !sel.length; gd.innerHTML = sel.map(k => '<b>' + esc(BR.GUEST_LABEL[k] || k) + ':</b> ' + esc(BR.GUEST_DEF[k] || '')).join('<br>'); }
    $('#f-gall').closest('label').hidden = sel.length < 2;
  }
  BR.refresh = function () {
    const F = BR.F;
    BR.cur = BR.occ.filter(o => BR.passEv(o, F));
    BR.curByDay = new Map();
    BR.cur.forEach(o => { if (!BR.curByDay.has(o.d)) BR.curByDay.set(o.d, []); BR.curByDay.get(o.d).push(o); });
    syncFinder();
    BR.renderSummary(); BR.renderBrief(); BR.renderGlance(); BR.renderRows(); BR.renderCalendar();
    BR.renderEnt(); BR.renderAdults(); BR.renderAttr(); BR.renderDining(); BR.renderDowntown(); BR.renderResorts();
  };

  /* ---------- search: anything a guest asks at the desk ---------- */
  const APOS = /[’'‘`]/g;          // "drais" finds Drai's, "gilleys" finds Gilley's
  // what a guest says → the words the listings use: "steak" finds every steakhouse, "burlesque" every revue, "breakfast" every
  // café and diner. A word ending in $ must be the whole word ("bar$" is not "barbecue", "spa$" is not "Spanish").
  const CONCEPTS = [
    [/^(steaks?|steakhouses?|steak ?house|chophouses?|prime rib|wagyu|ribeye|stake|stake ?house)$/, ['steak', 'chophouse', 'prime rib', 'wagyu', 'porterhouse']],
    [/^burgers?$/, ['burger']],
    [/^(seafood|fish|oysters?|lobsters?|crabs?|shellfish|raw bar|shrimp)$/, ['seafood', 'oyster', 'fish$', 'lobster', 'crab', 'raw bar', 'crudo', 'ceviche', 'shrimp', 'sushi']],
    [/^(sushi|omakase|sashimi|hand ?rolls?)$/, ['sushi', 'omakase', 'handroll', 'sashimi', 'kaiseki']],
    [/^pizzas?$/, ['pizza']],
    [/^(italian|pasta)$/, ['italian', 'pasta', 'pizza']],
    [/^(mexican|tacos?|tex mex|burritos?)$/, ['mexican', 'taco', 'mezcal', 'tequila', 'burrito']],
    [/^(chinese|dim sum|cantonese|dumplings?|noodles?)$/, ['chinese', 'dim sum', 'cantonese', 'dumpling', 'peking', 'noodle']],
    [/^asian$/, ['asian', 'chinese', 'japanese', 'thai', 'korean', 'sushi', 'noodle', 'vietnamese']],
    [/^(japanese|ramen|izakaya)$/, ['japanese', 'sushi', 'ramen', 'izakaya', 'teppanyaki', 'kaiseki', 'robata']],
    [/^(korean|korean bbq|kbbq)$/, ['korean']],
    [/^(french|bistro|brasserie)$/, ['french', 'bistro', 'brasserie']],
    [/^(greek|mediterranean)$/, ['greek', 'mediterranean']],
    [/^(bbq|barbecue|barbeque|smokehouse)$/, ['bbq', 'barbecue']],
    [/^(breakfast|pancakes?|eggs?|bagels?|omelets?|omelettes?|diner|waffles?)$/, ['breakfast', 'pancake', 'bagel', 'diner', 'omelet', 'waffle', 'croissant']],
    [/^brunch$/, ['brunch']],
    [/^lunch$/, ['lunch']],
    [/^(dinner|supper)$/, ['dinner', 'supper']],
    [/^(late|late night|after midnight|24 ?hours?|24 7|open late|midnight|after hours)$/, ['late night', '24 hours', 'after hours']],
    [/^(coffee|cafes?|espresso|latte)$/, ['coffee', 'cafe', 'espresso', 'bakery']],
    [/^(desserts?|sweets?|bakery|bakeries|pastry|pastries|cakes?|chocolate|ice cream|gelato|donuts?|doughnuts?|cookies?|candy)$/, ['dessert', 'pastry', 'pastries', 'bakery', 'sweets', 'chocolate', 'ice cream', 'gelato', 'doughnut', 'cake', 'milkshake', 'candy']],
    [/^(vegans?|plant based|vegan options|dairy free)$/, ['vegan', 'plant based']],
    [/^(vegetarians?|veggie|veggies|meatless|meat free|no meat|vegetarian options|vegetarian vegan|vegan vegetarian)$/, ['vegetarian', 'vegan', 'plant based']],
    [/^(gluten free|gluten|no gluten|celiac|coeliac|gf|wheat free|gluten free options)$/, ['gluten free', 'celiac']],
    [/^(healthy|salads?|smoothies?|juice)$/, ['healthy', 'vegan', 'smoothie', 'salad', 'wellness']],
    [/^buffets?$/, ['buffet']],
    [/^(cheap eats|cheap food|budget food|cheap restaurants?|affordable food|quick bites?)$/, ['cheap eats', 'budget eats', 'quick']],
    [/^(cheap|budget|affordable|inexpensive|value|deals?)$/, ['budget', 'cheap', 'value', 'free$', 'deal']],
    [/^free$/, ['free$']],
    [/^(romantic|romance|date|date night|anniversary|proposal|propose|honeymoon)$/, ['romantic', 'romance', 'date night', 'proposal', 'anniversary', 'special occasion']],
    [/^(kids?|family|families|children|child|all ages|kid friendly|toddlers?)$/, ['family', 'kid', 'children', 'all ages']],
    [/^(views?|rooftops?|skyline|observation)$/, ['view', 'rooftop', 'skyline', 'observation']],
    [/^(concerts?|music|live music|bands?|gigs?)$/, ['concert', 'live music', 'symphony', 'orchestra', 'jazz']],
    [/^(comedy|comedians?|stand ?up|funny|laughs?)$/, ['comedy', 'comedian', 'stand up', 'laugh']],
    [/^(magic|magicians?|illusions?|illusionists?|mentalists?|mentalism)$/, ['magic', 'magician', 'illusion', 'mentalis']],
    [/^(burlesque|revues?|strip ?shows?|sexy|male revue|chippendales|showgirls?|topless)$/, ['burlesque', 'revue', 'cabaret', 'topless', 'sexy', 'showgirl', 'chippendales']],
    [/^(adult|adults|adults only|18|21|grown ups?)$/, ['adults only', 'burlesque', 'revue']],
    [/^(cirque|acrobats?|acrobatics|cirque du soleil)$/, ['cirque', 'acrobat']],
    [/^(clubs?|nightclubs?|dancing|djs?|nightlife|party|partying)$/, ['nightclub', 'club$', 'dj$', 'djs$', 'lounge', 'dayclub']],
    [/^(pools?|dayclubs?|pool party|pool parties|cabanas?)$/, ['pool', 'dayclub', 'cabana']],
    [/^(spa|spas|massages?|relax|facials?)$/, ['spa$', 'spas$', 'massage', 'facial'], 1],      // never "Spanish"
    [/^(shop|shops|shopping|mall|malls|outlets?|stores?|boutiques?)$/, ['shopping', 'shops', 'mall$', 'outlet', 'boutique']],
    [/^(art|arts|galler(y|ies)|murals?)$/, ['art$', 'arts$', 'gallery', 'museum', 'exhibit', 'mural', 'immersive', 'meow wolf']],
    [/^(museums?|history|exhibits?|exhibitions?)$/, ['museum', 'exhibit', 'history']],
    [/^(golf|golfing|driving range|mini golf|putting)$/, ['golf', 'driving range', 'putting']],
    [/^(helicopters?|grand canyon|hoover dam|day trips?)$/, ['helicopter', 'grand canyon', 'hoover dam', 'day trip']],
    [/^tours?$/, ['tour$', 'tours$', 'helicopter', 'grand canyon']],
    [/^(hike|hikes|hiking|outdoors?|nature|desert)$/, ['hiking', 'hike', 'outdoor', 'nature', 'red rock', 'valley of fire', 'canyon']],
    [/^(thrill|thrills|rides?|roller ?coasters?|coasters?|zip ?lines?|ziplining)$/, ['thrill', 'coaster', 'zipline', 'zip line', 'ride$', 'rides$', 'skyjump']],
    [/^(sports?|games?|hockey|football|basketball|baseball|boxing|ufc|fights?|nfl|nhl)$/, ['sports', 'hockey', 'football', 'basketball', 'baseball', 'boxing', 'ufc', 'raiders', 'golden knights', 'aces$', 'nfr$', 'rodeo', 'soccer', 'fight']],
    [/^(weddings?|chapels?|married|marry|vows?|elvis weddings?)$/, ['wedding', 'chapel', 'vow']],
    [/^(christmas|holidays?|santa|holiday lights|xmas)$/, ['christmas', 'holiday', 'santa', 'lights', 'ice rink', 'winter']],
    [/^(new years?|new years eve|nye|fireworks|countdown)$/, ['new year', 'nye$', 'countdown', 'firework']],
    [/^(downtown|fremont|fremont street|old vegas|arts district|fremont east)$/, ['downtown', 'fremont', 'arts district']],
    // "walk" means near Fontainebleau, never a name with Walk in it (Walker, Wine Walk): the third field keeps the raw word out
    [/^(walk|walking|walkable|walking distance|nearby|near by|near here|close by|next door)$/, ['walk from fontainebleau'], 1],
    [/^(cocktails?|bars?|drinks?|lounges?|mixology)$/, ['cocktail', 'bar$', 'bars$', 'lounge', 'speakeasy', 'tiki', 'mezcal']],
    [/^(speakeasy|speakeasies|hidden bars?)$/, ['speakeasy', 'hidden']],
    [/^(wine|wine bars?)$/, ['wine']],
    [/^(beer|brewery|breweries|pub|pubs)$/, ['beer', 'brewery', 'pub$', 'pubs$']],
    [/^(sports ?bars?|watch the game|sportsbooks?|game day)$/, ['sportsbook', 'sports bar', 'watch the game']],
    [/^(fancy|upscale|luxury|vip|fine dining|splurge|michelin)$/, ['luxury', 'vip$', 'tasting menu', 'michelin', 'fine dining', 'celebrity chef']],
    [/^(quick|fast|grab and go|food court|food hall|quick bites?|snacks?)$/, ['quick', 'food hall', 'cheap eats', 'counter']],
    [/^(hidden gems?|gems?|locals?|local favou?rites?|off strip|off the strip)$/, ['hidden gem', 'local favorite', 'off strip']],
    [/^(near|nearby|close by|walk|walking|walkable|near fontainebleau|walking distance)$/, ['walk from fontainebleau']],
    [/^(shows?|entertainment|productions?)$/, ['show$', 'shows$']],
    [/^(drag|drag shows?|drag brunch)$/, ['drag$']],
    [/^(country|western|cowboy|rodeo)$/, ['country', 'western', 'cowboy', 'rodeo', 'nfr$']],
    [/^(edm|house music|techno|electronic)$/, ['edm$', 'house$', 'dj$', 'electronic']],
    // real asks the listings have few or no words for: the third field keeps the raw word to whole words (1), so a
    // near-spelled name ("Whitney" for whiskey, "SlotZilla" for slots, "Busy Boss" for bus tour) never answers them while
    // a real name still does ("Scotch 80 Prime", the San Jose Sharks, the Pittsburgh Penguins), or keeps it out (2)
    [/^(whiske?ys?|whiskies|bourbons?|scotch|whiske?y bars?|bourbon bars?)$/, ['whiskey', 'whisky', 'bourbon'], 1],
    [/^(sake|sake bars?)$/, ['sake$'], 1],
    [/^(pho|vietnamese|banh mi|bun bo hue)$/, ['pho$', 'vietnamese', 'banh mi'], 1],
    [/^(casinos?|gambl(e|ing)|blackjack|craps|roulette|baccarat|slots?|slot machines?|table games?|video poker|pai gow)$/, ['casino games', 'table games'], 2],
    [/^(bikes?|biking|bicycles?|cycling|e ?bikes?|bike rentals?|bike tours?)$/, ['bike$', 'bikes$', 'bicycle', 'cycling', 'biking', 'e bike'], 1],
    [/^(boats?|boating|boat tours?|boat rides?|kayaks?|kayaking|paddle ?board(ing)?|lake cruises?)$/, ['boat tour', 'boat ride', 'kayak', 'lake cruise', 'paddleboard', 'paddle board'], 1],
    [/^(exotic cars?|supercars?|race cars?|drive a (ferrari|lamborghini|supercar)|ferrari|lamborghini|track driving|stock cars?|driving experiences?)$/, ['supercar', 'exotics racing', 'track driving', 'race car', 'stock car'], 1],
    [/^(racing|races?|race track|racetrack|nascar|motorsports?|grand prix|speedway)$/, ['nascar', 'grand prix', 'speedway', 'racetrack', 'supercar', 'exotics racing', 'stock car'], 1],
    [/^(zoos?|petting zoo|animals?|wildlife|aquariums?|sharks?|dolphins?|lions?|flamingos|penguins?)$/, ['aquarium', 'shark reef', 'wildlife', 'flamingos', 'zoo$'], 1],
    [/^(hot ?pots?|shabu|shabu ?shabu)$/, ['hot pot', 'hotpot', 'shabu'], 1],
    [/^(bus tours?|city tours?|sightseeing|sightseeing tours?|hop on hop off|big bus|night tours?|strip tours?)$/, ['sightseeing', 'city tour', 'big bus', 'bus tour', 'strip at night'], 1],
    [/^(ghosts?|ghost tours?|haunted|haunted tours?|haunted houses?|paranormal|spooky)$/, ['haunted', 'paranormal', 'ghost', 'horror'], 1],
    [/^(guns?|gun ranges?|shooting|shooting ranges?|machine guns?|firearms?)$/, ['shooting range', 'machine gun', 'guns$'], 1],
    [/^(wine tasting|wine tastings|wineries|winery|vineyards?|sommelier)$/, ['wine']],
    [/^(national parks?|zion|zion national park|bryce|bryce canyon|death valley|lake mead)$/, ['national park', 'lake mead', 'red rock', 'valley of fire', 'hoover dam'], 1],
    [/^(volcano|mirage volcano|the mirage|mirage|secret garden)$/, ['volcano'], 1],
    [/^(water ?parks?|water slides?|lazy rivers?|wet n wild|cowabunga( bay| canyon)?)$/, ['water park', 'lazy river', 'water slide'], 1],
    [/^(mimosas?|bottomless mimosas|bottomless brunch|bloody marys?)$/, ['brunch']],
    [/^(private dining|private rooms?|private dining rooms?|private party|private events?)$/, ['private dining', 'private room', 'group dining'], 1],
    [/^(chihuly|glass ceiling|fiori di como)$/, ['chihuly', 'fiori di como'], 1],
  ];
  const QSTOP = new Set('a an the for in on at to of and or with best good great top some any place places spot spots something somewhere where what me find get want looking go eat eating drink drinking do things thing please is are there can i we'.split(' '));
  // Downtown Summerlin is a mall in Summerlin: it must not answer "downtown"
  const WORDS = s => ' ' + BR.fold(s).replace(APOS, '').replace(/[^a-z0-9+]+/g, ' ').replace(/\bdowntown summerlin\b/g, 'summerlin').trim() + ' ';
  const SHOWY = new Set(['production', 'cirque', 'magic', 'comedy', 'headliner', 'tribute', 'adult']);
  function buildIndex() {
    const idx = [], walk = p => BR.walkable && BR.walkable(p) ? ' walk from fontainebleau' : '';
    BR.byKey.forEach((occs, k) => {
      const o = occs[0], best = occs.reduce((a, b) => b.score > a.score ? b : a);
      const vi = BR.vcInfo(o) || {};
      idx.push({ type: 'Shows & events', ref: 'k:' + k, k, t: o.t, fb: !!o.fb, top: !!o.top, score: best.score, g: best.g, cat: o.cat,
        sub: BR.venueTxt(o) + ' · next ' + BR.fmtDay(o.d) + (occs.length > 1 ? ' · ' + occs.length + ' dates' : ''),
        hs: WORDS([o.t, (o.aka || []).join(' '), o.area === 'Downtown' ? 'downtown' : '', BR.catLabel(o.cat), SHOWY.has(o.cat) ? 'show' : '', o.ecat, (o.tags || []).join(' '), o.free ? 'free' : ''].join(' ')),
        // the spelling fixer learns a show's own name only from shows that stay (the desk guide, residencies, 8+ dates): a one-night
        // title is mostly people's names, and "whiskey" must never turn into "Whitney" or "chihuly" into "Chihuahuas"
        vw: o.top || o.fb || occs.length >= 8 ? null : WORDS([BR.catLabel(o.cat), SHOWY.has(o.cat) ? 'show' : '', o.ecat, (o.tags || []).join(' '), o.free ? 'free' : ''].join(' ')),
        hay: WORDS([o.t, o.v, o.h, o.prop, o.area, BR.catLabel(o.cat), SHOWY.has(o.cat) ? 'show' : '', o.ecat, (o.tags || []).join(' '), (o.feat || []).join(' '),
          o.desc, vi.d, o.note, o.free ? 'free' : '', /18\+|21\+/.test(o.age || '') ? 'adults only' : '', walk(o.prop)].join(' ')) });
    });
    ((BR.D.guide && BR.D.guide.shows) || []).forEach(s => {
      if (BR.byKey.has('g:' + s.id)) return;
      idx.push({ type: 'Shows & events', ref: 'g:' + s.id, t: s.t, fb: BR.isFBVenue(s.v + ' ' + s.h), top: true, score: 0, g: s.g, cat: s.cat, sub: s.v + ' · ' + s.h + ' · on the desk guide',
        hs: WORDS([s.t, BR.catLabel(s.cat), 'show', (s.tags || []).join(' ')].join(' ')), hay: WORDS([s.t, s.v, s.h, BR.catLabel(s.cat), 'show', (s.tags || []).join(' '), s.d].join(' ')) });
    });
    ((BR.D.attractions && BR.D.attractions.items) || []).forEach(a => idx.push({ type: 'Attractions & activities', ref: 'a:' + a.id, t: a.n, fb: !!a.fb, top: !!a.top, g: a.g, x: a,
      sub: [BR.ACAT[a.cat], a.h && a.h !== a.n ? a.h : '', a.area].filter(Boolean).join(' · '),
      hs: WORDS([a.n, BR.ACAT[a.cat], (a.tags || []).join(' '), a.area === 'Downtown' ? 'downtown' : ''].join(' ')),
      hay: WORDS([a.n, a.h, a.area, BR.ACAT[a.cat], (a.tags || []).join(' '), a.note, a.d, /free/i.test(a.price || '') ? 'free' : '', a.price === '$' ? 'budget' : '', walk(BR.placeProp(a))].join(' ')) }));
    ((BR.D.dining && BR.D.dining.items) || []).forEach(r => idx.push({ type: /^(night|day)club$/.test(r.kind) ? 'Nightclubs & dayclubs' : 'Dining & bars', ref: 'r:' + r.id, t: r.n, fb: !!r.fb, top: !!r.top, g: r.g, x: r,
      sub: [(r.cuisine || []).join(', '), r.h && r.h !== r.n ? r.h : r.area, r.price].filter(Boolean).join(' · '),
      hs: WORDS([r.n, (r.cuisine || []).join(' '), (r.tags || []).join(' '), (r.known || []).join(' '), (r.meal || []).map(m => BR.MEAL[m] || m).join(' '), BR.KIND[r.kind], r.area === 'Downtown' ? 'downtown' : ''].join(' ')),
      hay: WORDS([r.n, r.h, r.area, (r.cuisine || []).join(' '), (r.tags || []).join(' '), (r.known || []).join(' '), r.chef, (r.meal || []).map(m => BR.MEAL[m] || m).join(' '),
        BR.KIND[r.kind], 'food dining eat', r.note, r.d, r.price === '$' ? 'budget cheap eats' : r.price === '$$$$' ? 'luxury fine dining' : '', walk(BR.placeProp(r))].join(' ')) }));
    BR.sIdx = idx;
  }
  // a typed word → the forms to look for: a guest's word through CONCEPTS, otherwise the word (and its singular) at a word start
  function alts(w) {
    const c = CONCEPTS.find(x => x[0].test(w));
    if (c) return c[1].concat(w.length > 2 && c[2] !== 2 ? [c[2] ? w + '$' : w] : []);
    const a = [w];
    if (w.length > 3 && /s$/.test(w)) a.push(w.slice(0, -1));
    if (w.length > 4 && /es$/.test(w)) a.push(w.slice(0, -2));
    return a;
  }
  const hit = (hay, a) => a.endsWith('$') ? hay.includes(' ' + a.slice(0, -1) + ' ') : hay.includes(' ' + a);
  function parseQ(q) {
    const raw = BR.fold(q).replace(APOS, '').replace(/[^a-z0-9+ ]+/g, ' ').trim().replace(/\s+/g, ' ');
    if (!raw) return [];
    if (CONCEPTS.some(x => x[0].test(raw))) return [alts(raw)];         // "date night", "late night", "pool party", "hidden gems"
    let words = raw.split(' '), kept = words.filter(w => !QSTOP.has(w));
    if (!kept.length) kept = words;
    // two words that make one idea ("fine dining", "sports bar", "grand canyon") stay together
    const out = [];
    for (let i = 0; i < kept.length; i++) {
      const two = kept[i] + ' ' + kept[i + 1];
      if (i + 1 < kept.length && CONCEPTS.some(x => x[0].test(two))) { out.push(alts(two)); i++; } else out.push(alts(kept[i]));
    }
    return out;
  }
  // a word typed a letter off ("stake", "burlesk", "sushie") finds the nearest word the listings use
  let VOC = null;
  function vocab() {
    if (VOC && VOC.src === BR.sIdx) return VOC.m;
    const m = new Map(), add = s => String(s || '').split(' ').forEach(w => { if (w.length >= 3 && !/\d/.test(w)) m.set(w, (m.get(w) || 0) + 1); });
    BR.sIdx.forEach(x => add(x.vw || x.hs));
    CONCEPTS.forEach(c => { add(WORDS(c[0].source.replace(/[\^$()?|*+.[\]\\]/g, ' '))); c[1].forEach(a => add(WORDS(a))); });
    VOC = { src: BR.sIdx, m }; return m;
  }
  function dist(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    const d = [];
    for (let i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      let lo = 1e9;
      for (let j = 1; j <= b.length; j++) {
        let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2][j - 2] + 1);
        d[i][j] = v; if (v < lo) lo = v;
      }
      if (lo > max) return max + 1;
    }
    return d[a.length][b.length];
  }
  function fixQ(q) {
    const V = vocab(), words = BR.fold(q).replace(APOS, '').replace(/[^a-z0-9+ ]+/g, ' ').trim().split(/\s+/);
    let changed = false;
    const out = words.map(w => {
      if (w.length < 4 || V.has(w) || QSTOP.has(w)) return w;
      // one letter off up to 7 letters, two from 8 ("restaraunt"): two changes in a short word make a different word ("boat" is not "goat")
      const max = w.length >= 8 ? 2 : 1; let best = '', bd = max + 1, bf = 0;
      // and the first letter stays: a guest rarely mistypes it ("stroller" is not "roller", "biking" is not "hiking")
      V.forEach((f, v) => { if (v[0] !== w[0]) return; const dd = dist(w, v, max); if (dd < bd || (dd === bd && f > bf)) { best = v; bd = dd; bf = f; } });
      if (best && bd <= max) { changed = true; return best; }
      if (w.length >= 6) {           // further off ("burlesk"): the most common word starting the same way
        const pre = w.slice(0, 5); let pb = '', pf = 0;
        V.forEach((f, v) => { if (v.length > pre.length && v.startsWith(pre) && f > pf) { pb = v; pf = f; } });
        if (pb) { changed = true; return pb; }
      }
      return w;
    });
    return changed ? out.join(' ') : '';
  }
  function match(q, noFix) {
    const groups = parseQ(q); if (!groups.length) return [];
    const bare = s => BR.fold(s).replace(APOS, '').replace(/[^a-z0-9+]+/g, ' ').trim(), pb = bare(q);
    const pq = pb.split(' ').filter(w => !QSTOP.has(w) || w === 'of').join(' '), multi = pq.indexOf(' ') > 0;
    const res = [];
    BR.sIdx.forEach(x => {
      let rel = 0;
      for (const a of groups) {
        if (a.some(w => hit(x.hs, w))) rel += 2; else if (a.some(w => hit(x.hay, w))) rel += 1; else return;
      }
      const t = bare(x.t);
      // a name typed in full or a whole word of it comes first ("ka" puts KÀ before Kaskade)
      x.sw = t === pb ? 3 : (' ' + t + ' ').includes(' ' + pb + ' ') ? 2 : t.startsWith(pb) ? 1 : 0;
      // two or more words found together, in that order ("valley of fire"), before the same words found apart (Coachella Valley Firebirds)
      x.ph = multi && x.hs.includes(' ' + pq) ? 1 : 0;
      x.rel = rel; res.push(x);
    });
    // a guest's word (steak, brunch) ranks by relevance, Fontainebleau first; a name ranks the names that match it first
    const qn = BR.fold(q).replace(APOS, '').replace(/[^a-z0-9+ ]+/g, ' ').trim(), isC = w => CONCEPTS.some(x => x[0].test(w));
    const concept = isC(qn) || qn.split(/\s+/).some(isC);
    res.sort((a, b) => ((b.sw === 3) - (a.sw === 3)) || (b.ph - a.ph) || (concept ? 0 : ((b.sw >= 2) - (a.sw >= 2))) || (b.rel - a.rel) || (b.fb - a.fb) || (b.top - a.top) ||
      (b.sw - a.sw) || ((b.score || 0) - (a.score || 0)) || a.t.localeCompare(b.t));
    // a fix that finds nothing either is never shown ("urgent care" is not "urgent cafe")
    if (!res.length && !noFix) { const f = fixQ(q); if (f) { const r2 = match(f, true); if (r2.length) { r2.fixed = f; return r2; } } }
    return res;
  }
  BR.searchMatch = match;
  // "airport", "uber", "monorail", "weather": Getting Around, which has every way to each place (the Airport card for the airport);
  // "parking" and "valet" go to the Parking line of Guest needs, which has the prices
  const GO_Q = /^(?:(?:how (?:do (?:i|we|they)|to|can (?:i|we|they)) get to|getting to|ride to|directions to|way to)\s+(?:the\s+)?)?(airport|the airport|harry reid|harry reid airport|mccarran|uber|ubers|lyft|lyfts|rideshare|ride share|rideshares|taxi|taxis|cab|cabs|limo|limos|car service|black car|shuttle|shuttles|monorail|the monorail|vegas loop|the loop|loop|tesla|teslas|tesla tunnel|boring company|bus|buses|the deuce|deuce|rtc|rental car|rental cars|car rental|rent a car|directions|getting around|transportation|transport|transit|traffic|road closures|lvcc|convention center|las vegas convention center|weather|forecast|weather forecast)\??$/i;
  const GO_TIP = [[/airport|harry reid|mccarran/, 'Airport: every way there is on the Harry Reid card.', 0],
    [/lvcc|convention center/, 'Convention Center: walkable from here, or the Loop to any hall.', 1],
    [/uber|lyft|rideshare|ride share|taxi|cab|limo|car service|black car|shuttle/, 'Rideshare pickup: Level V1, South Lobby. Each place below has an Uber button.'],
    [/loop|tesla|boring/, 'Vegas Loop: Level V1, far lane of Rideshare Pickup.'],
    [/monorail/, 'Monorail: nearest station is SAHARA, about half a mile north.'],
    [/bus|deuce|rtc/, 'The Deuce: the Circus Circus stop across the Strip, around the clock.'],
    [/rental|rent a car/, 'Rental cars: Harry Reid Airport’s site, with its rental car companies, is under Transit, airport & roads.', 'links'],
    [/weather|forecast/, 'Forecast: the National Weather Service link is under Transit, airport & roads.', 'links'],
    [/traffic|road/, 'Traffic and closures: Nevada 511 is under Transit, airport & roads.', 'links']];
  BR.goGetting = q => {
    const s = BR.fold(q), sec = document.getElementById('getting'); if (!sec) return;
    const tip = GO_TIP.find(x => x[0].test(s)), at = tip && tip[2] != null ? tip[2] : null;
    const el = at === 'links' ? document.querySelector('#getting-body .gt-grid') : at != null ? document.querySelectorAll('#getting-body .gd')[at] : null;
    (el || sec).scrollIntoView({ behavior: 'smooth', block: el ? 'center' : 'start' });
    if (el) { el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 2600); }
    BR.toast(tip ? tip[1] : 'Getting Around: rideshare, the Loop, the monorail, the bus, and every way to each place.');
  };
  // "bachelorette", "guys trip", "big group", "wheelchair": that guest type's own list
  const GUEST_Q = [[/^(bachelorettes?|bachelorette party|girls trip|girls weekend|girls night( out)?|hen party|hen do|ladies night)$/, 'bachelorette'],
    [/^(bachelors?|bachelor party|guys trip|guys weekend|boys trip|boys weekend|stag party|stag do)$/, 'bachelor'],
    [/^(large groups?|big groups?|groups?|group dinner|group of \d+)$/, 'group'], [/^(conventions?|business trip|business travell?ers?|conference)$/, 'business'],
    [/^(first time|first timers?|first time in vegas|first visit)$/, 'first-timer'], [/^(foodies?)$/, 'foodie'],
    [/^(lgbtq\+?|lgbt|gay|gay bars?|queer)$/, 'lgbtq'], [/^(wheelchair|wheelchairs|accessible|accessibility|mobility|disabled|handicap|handicapped|ada)$/, 'access'],
    [/^(seniors?|older guests?|elderly)$/, 'couple-older'], [/^(photo spots?|instagram|instagrammable|selfies?)$/, 'photo'],
    [/^(thrills?|adrenaline|thrill seekers?)$/, 'thrill'], [/^(been before|something new|repeat guests?|regulars?)$/, 'veteran'],
    [/^(teens?|teenagers?|tweens?|teen friendly|for teens|for teenagers|with teens|with teenagers)$/, 'family']];
  const inStay = x => { if (!x.k) return false; const F = BR.F; return (BR.byKey.get(x.k) || []).some(o => o.d >= F.from && o.d <= F.to); };
  // "open now", "what's open", "restaurants open now" ask for the Open now list ("open" alone and "now open" stay searches for new openings)
  const OPEN_Q = /^(?:(?:what['’]?s|whats|what is|who['’]?s|anything|places?|restaurants?|food|bars?|kitchens?)\s+)?open(?:\s+right)?\s+now\??$|^(?:what['’]?s|whats|what is|who['’]?s|anything)\s+open\??$/i;
  function runSearch(q) {
    const box = $('#qres');
    if (!q.trim()) { showQuick(); return; }
    if (OPEN_Q.test(q.trim())) { box.innerHTML = '<button type="button" class="qall" data-find="@open">' + BR.icon('clock') + 'Open now: every place open this minute, Fontainebleau first<span>Enter</span></button>'; box.hidden = false; return; }
    if (GO_Q.test(q.trim())) { box.innerHTML = '<button type="button" class="qall" data-find="' + esc(q.trim()) + '">' + BR.icon('search') + esc((GO_TIP.find(x => x[0].test(BR.fold(q))) || [0, 'Getting Around: every way there, with maps and an Uber button'])[1]) + '<span>Enter</span></button>'; box.hidden = false; return; }
    // "pharmacy", "gym", "hangover", "FedEx", "lost and found": that line of Guest needs (Getting Around)
    { const nd = BR.needFor && BR.needFor(q); if (nd) { box.innerHTML = '<button type="button" class="qall" data-find="' + esc(q.trim()) + '">' + BR.icon('search') + esc(nd.tip) + '<span>Enter</span></button>'; box.hidden = false; return; } }
    { const gq = BR.fold(q).replace(/[’']/g, '').replace(/[^a-z0-9+ ]+/g, ' ').trim(), gw = GUEST_Q.find(x => x[0].test(gq));
      if (gw) { box.innerHTML = '<button type="button" class="qall" data-find="@g:' + gw[1] + '">' + BR.icon('search') + 'Good for: ' + esc(BR.GUEST_LABEL[gw[1]] || gw[1]) + '<span>Enter</span></button>'; box.hidden = false; return; } }
    const dq = dayOf(q);
    if (dq && !dq.rest) { box.innerHTML = '<button type="button" class="qall" data-find="' + esc(q.trim()) + '">' + BR.icon('clock') + (dq.tom ? 'Everything on tomorrow' : 'Tonight: what starts next') + '<span>Enter</span></button>'; box.hidden = false; return; }
    let res = match(dq ? dq.rest : q);
    if (dq) { const fx = res.fixed; res = res.filter(x => x.type !== 'Shows & events' || (BR.byKey.get(x.k) || []).some(o => o.d === dq.d)); res.fixed = fx; }
    const qq = dq ? q.trim() : res.fixed || q.trim();
    let html = (res.fixed ? '<div class="qfix">Nothing for “' + esc(q.trim()) + '”: showing <b>' + esc(res.fixed) + '</b></div>' : '') +
      (res.length ? '<button type="button" class="qall" data-find="' + esc(qq) + '">' + BR.icon('search') + 'Show all ' + res.length + ' results for “' + esc(qq) + '”<span>Enter</span></button>' : '') + '';
    ['Shows & events', 'Attractions & activities', 'Dining & bars', 'Nightclubs & dayclubs'].forEach(g => {
      let r = res.filter(x => x.type === g); if (!r.length) return;
      if (g === 'Shows & events') r = r.filter(inStay).concat(r.filter(x => !inStay(x)));
      html += '<div class="qg"><div class="qg-h">' + g + ' <span>' + r.length + '</span></div>' + r.slice(0, 8).map(x => '<button type="button" class="qr' + (x.fb ? ' fb' : x.top ? ' top' : '') +
        '" data-open="' + esc(x.ref) + '"><b>' + (x.fb ? BR.icon('star') + ' ' : '') + esc(x.t) + (g === 'Shows & events' && inStay(x) ? ' <em>in their dates</em>' : '') + '</b><span>' + esc(x.sub) + '</span></button>').join('') +
        (r.length > 8 ? '<button type="button" class="qmore" data-find="' + esc(q.trim()) + '">+' + (r.length - 8) + ' more · show them all</button>' : '') + '</div>';
    });
    // the Las Vegas news that names what was typed (every word of it), Fontainebleau first, newest next
    const nw = BR.fold(dq ? dq.rest : q).replace(APOS, '').split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !QSTOP.has(w));
    const nws = nw.length ? ((BR.D.news && BR.D.news.items) || []).filter(n => { const t = ' ' + BR.fold(n.t).replace(APOS, '').replace(/[^a-z0-9]+/g, ' '); return nw.every(w => t.includes(' ' + w)); })
      .sort((a, b) => (b.fb || 0) - (a.fb || 0) || b.ts - a.ts).slice(0, 4) : [];
    // Fontainebleau's own offers (from its special-offers page) that name what was typed, or every offer for "offer", "deal", "package" or "promo"
    const ofw = nw.filter(w => !/^(offers?|deals?|packages?|promos?|promotions?|specials?|fontainebleau|hotel)$/.test(w)), anyOffer = nw.length > ofw.length;
    const ofs = (anyOffer || ofw.length) ? ((BR.D.news && BR.D.news.offers) || []).filter(o => { const t = ' ' + BR.fold(o.n + ' ' + (o.h || '')).replace(APOS, '').replace(/[^a-z0-9]+/g, ' ');
      return ofw.every(w => t.includes(' ' + w)); }).slice(0, ofw.length ? 4 : 8) : [];
    if (ofs.length) html += '<div class="qg"><div class="qg-h">Fontainebleau offers <span>' + ofs.length + '</span></div>' + ofs.map(o => '<a class="qr qn" href="' +
      esc(BR.safeUrl(o.u)) + '" target="_blank" rel="noopener noreferrer"><b>' + BR.icon('star') + ' ' + esc(o.n) + '</b><span>' + esc(o.h && o.h !== o.n ? o.h : 'Fontainebleau special offer') + '</span></a>').join('') + '</div>';
    if (nws.length) html += '<div class="qg"><div class="qg-h">In the Las Vegas news <span>' + nws.length + '</span></div>' + nws.map(n => '<a class="qr qn" href="' +
      esc(BR.safeUrl(n.u)) + '" target="_blank" rel="noopener noreferrer"><b>' + (n.fb ? BR.icon('star') + ' ' : '') + esc(n.t) + '</b><span>' + esc((n.s || '') +
      (n.tab ? ' · ' + n.tab : '')) + '</span></a>').join('') + '</div>';
    // nothing listed: a dated desk note may still answer it ("volcano": the Mirage closed in 2024); a place the desk
    // holds back as closed says so above whatever else matched
    box.innerHTML = html ? ((BR.closedNote && BR.closedNote(q)) || '') + html : ((BR.deskNote && BR.deskNote(q)) || '') + '<div class="qnone">No matches for “' + esc(q) + '”. Try one word: steak, brunch, burlesque, kids, rooftop, museum…</div>';
    box.hidden = false;
  }
  // "comedy tonight", "magic tomorrow": the day word picks the date, the rest is what the guest wants
  const DAYW = /\b(tonight|today|this evening|tomorrow night|tomorrow|tmrw)\b/g;
  function dayOf(q) {
    const f = BR.fold(q), m = f.match(DAYW); if (!m) return null;
    const tom = /tom|tmrw/.test(m[0]), T = BR.lvParts().hh < 5 ? BR.addDays(BR.today(), -1) : BR.today();   // after midnight it is still last night
    return { d: tom ? BR.addDays(T, 1) : T, tom, word: tom ? 'tomorrow' : 'tonight', rest: f.replace(DAYW, ' ').replace(/\b(on|for|at|this|whats|what is|what s)\b/g, ' ').replace(/\s+/g, ' ').trim() };
  }
  BR.dayOf = dayOf;
  function closeSearch() { const b = $('#qres'); if (b) { b.hidden = true; } }
  function showQuick() { const b = $('#qres'); if (b) { b.innerHTML = BR.quickHtml(); b.hidden = false; } }

  /* ---------- the results sheet: everything for one word or tag, with tickets, menus and + to the itinerary ---------- */
  BR.find = function (q) {
    q = String(q || '').trim(); if (!q) return;
    closeSearch(); if (!$('#modal').hidden) BR.closeModal();
    if (q === '@tonight') { BR.tonight(); return; }
    if (q === '@open') { BR.openNowSheet(); return; }
    // "open now", "what's open", "restaurants open now": the Open now list ("open" alone and "now open" stay searches for new openings)
    if (OPEN_Q.test(q)) { $('#q').value = ''; BR.openNowSheet(); return; }
    if (GO_Q.test(q)) { $('#q').value = ''; BR.goGetting(q); return; }
    { const nd = BR.needFor && BR.needFor(q); if (nd) { $('#q').value = ''; BR.goNeed(nd); return; } }
    { const gq = BR.fold(q).replace(/[’']/g, '').replace(/[^a-z0-9+ ]+/g, ' ').trim(), gw = GUEST_Q.find(x => x[0].test(gq)); if (gw && q.indexOf('@g:') !== 0) { BR.find('@g:' + gw[1]); return; } }
    const guest = q.indexOf('@g:') === 0 ? q.slice(3) : '';
    let label = guest ? (BR.GUEST_LABEL[guest] || guest) : q;
    $('#q').value = guest ? '' : q;
    const dq = guest ? null : dayOf(q);
    if (dq && !dq.rest) {
      if (!dq.tom) { BR.tonight(); return; }
      const r = whenRange('tomorrow'); setRange(r[0], r[1], r[2], 'tomorrow');
      document.getElementById('calendar').scrollIntoView({ behavior: 'smooth', block: 'start' }); BR.toast('Showing tomorrow: ' + BR.fmtDay(r[0])); return;
    }
    const res = guest ? BR.sIdx.filter(x => (x.g || []).includes(guest)).sort((a, b) => (b.fb - a.fb) || (b.top - a.top) || ((b.score || 0) - (a.score || 0)) || a.t.localeCompare(b.t)) : match(dq ? dq.rest : q);
    const F = BR.F, A = dq ? dq.d : F.from, B = dq ? dq.d : F.to, now = [], later = [], guideOnly = [];
    res.filter(x => x.type === 'Shows & events').forEach(x => {
      if (!x.k) { if (!dq) guideOnly.push(x); return; }
      const occ = BR.byKey.get(x.k) || [], ins = occ.filter(o => o.d >= A && o.d <= B), list = ins.length ? ins : occ;
      if (!list.length || (dq && !ins.length)) return;
      const g = { k: x.k, occ: list, best: list.reduce((a, b) => b.score > a.score ? b : a), fb: list.some(o => o.fb) };
      (ins.length ? now : later).push(g);
    });
    later.sort((a, b) => BR.byTime(a.occ[0], b.occ[0]));
    const attr = res.filter(x => x.type === 'Attractions & activities').map(x => x.x);
    const din = res.filter(x => x.type === 'Dining & bars').map(x => x.x), club = res.filter(x => x.type === 'Nightclubs & dayclubs').map(x => x.x);   // clubs never sit with the food
    if (res.fixed) label = res.fixed;
    if (dq) label = (res.fixed || dq.rest) + ' ' + dq.word;
    const nShown = now.length + later.length + guideOnly.length + attr.length + din.length + club.length, inTxt = dq ? (dq.tom ? 'Tomorrow' : 'Tonight') : 'In their dates';
    if (!guest && res.length) BR.remember(label);
    BR.lastFind = { label: guest ? 'Good for ' + label : label, now, later, attr, din, club,
      order: ['S', 'A', 'D', 'N'].map(t => [res.findIndex(r => r.type[0] === t), t]).sort((a, b) => (a[0] < 0 ? 1e9 : a[0]) - (b[0] < 0 ? 1e9 : b[0])).map(x => x[1]) };
    const sec = (id, title, n) => n ? '<div class="rs-sec" id="rs-' + id + '"><div class="rs-sh"><h3>' + title + '</h3><span class="count">' + n + '</span></div><div class="grid" id="rs-g-' + id + '"></div></div>' : '';
    const jump = [['now', inTxt, now.length], ['later', 'Later dates', later.length + guideOnly.length], ['attr', 'Things to do', attr.length], ['din', 'Dining & bars', din.length], ['club', 'Nightclubs & dayclubs', club.length]]
      .filter(j => j[2]).map(j => '<button type="button" class="chip" data-rs="' + j[0] + '">' + j[1] + '<span class="n">' + j[2] + '</span></button>').join('');
    $('#results-body').innerHTML = BR.rsHead(guest ? 'Good for' : 'Everything for', '“' + esc(label) + '”', (res.fixed ? 'Nothing for “' + esc(q) + '”, so this is “' + esc(res.fixed) + '” · ' : '') +
      nShown + ' matches · ' + (dq ? 'shows on ' + esc(BR.fmtDay(dq.d)) + ' only' : 'shows sorted with the guest’s dates first (' + esc(BR.rangeLabel()) + ')') + ' · tap any card for details, tickets and menus') +
      (jump ? '<div class="chips rs-jump">' + jump + '</div>' : '') +
      (BR.deskNote ? BR.deskNote(q + ' ' + label) : '') +
      (nShown ? '' : BR.empty('Nothing found for “' + esc(label) + '”. Try one word a guest would use: steak, brunch, burlesque, kids, rooftop, museum, pool, golf…')) +
      // the group holding the best match comes first: restaurants for "steak", shows for "burlesque", things to do for "museum"
      [['S', sec('now', dq ? 'Shows &amp; events ' + dq.word + ' · ' + esc(BR.fmtDay(dq.d)) : 'Shows &amp; events in their dates · ' + esc(BR.rangeLabel()), now.length) + sec('later', 'Shows &amp; events on later dates', later.length + guideOnly.length)],
       ['A', sec('attr', 'Things to do', attr.length)], ['D', sec('din', 'Dining &amp; bars', din.length)], ['N', sec('club', 'Nightclubs &amp; dayclubs · 21+', club.length)]]
        .map(x => [res.findIndex(r => r.type[0] === x[0]), x[1]]).sort((a, b) => (a[0] < 0 ? 1e9 : a[0]) - (b[0] < 0 ? 1e9 : b[0])).map(x => x[1]).join('');
    if (now.length) BR.lazyGrid($('#rs-g-now'), now, BR.showCard);
    if (later.length || guideOnly.length) {
      BR.lazyGrid($('#rs-g-later'), later, BR.showCard);
      $('#rs-g-later').insertAdjacentHTML('afterbegin', guideOnly.map(x => '<article class="card show top" data-open="' + esc(x.ref) + '" tabindex="0"><div class="card-top"><span class="when">On the desk guide</span></div><h4 class="title">' +
        esc(x.t) + '</h4><div class="venue">' + esc(x.sub) + '</div></article>').join(''));
    }
    if (attr.length) BR.lazyGrid($('#rs-g-attr'), attr, a => BR.attrCard(a, F.from));
    if (din.length) BR.lazyGrid($('#rs-g-din'), din, BR.dinCard);
    if (club.length) BR.lazyGrid($('#rs-g-club'), club, BR.dinCard);
    const sh = $('#results'); sh.hidden = false; sh.scrollTop = 0; document.body.classList.add('rs-open');
  };
  BR.closeResults = () => { const sh = $('#results'); if (sh && !sh.hidden) { sh.hidden = true; document.body.classList.remove('rs-open'); return true; } return false; };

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

  /* ---------- how to use it: one short page for a new tester ---------- */
  function openHelp() {
    const li = a => '<li>' + a + '</li>';
    BR.openModal('<div class="m-head"><div class="eyebrow">Help</div><h3>How to use BleauRadar</h3><div class="m-venue">The desk\u2019s one screen for shows, dining, activities and the guest\u2019s plan</div></div>' +
      '<div class="m-sec help"><h5>Find it fast</h5><ul>' + [
        'Type what the guest says in the search box: <b>steak</b>, <b>brunch</b>, <b>kids</b>, <b>rooftop</b>, <b>comedy tonight</b>, <b>magic tomorrow</b>, or a show or a name. Small typos are fine.',
        'Press <kbd>/</kbd> to jump to the search box, <kbd>Enter</kbd> to see everything that matches, <kbd>Esc</kbd> to close a window.',
        'An empty search box shows <b>Quick asks</b>: one tap for Tonight, steak, brunch, kids, free and the other questions the desk hears most.',
        'At the start of a shift, read <b>Today at the desk</b> at the top of the overview: the weather and sunset, tonight at Fontainebleau, what is open on property now, big crowds and traffic, what to book first, the hotel\'s offers and the news to know. <b>Copy</b> puts it in the team chat or an email; <b>Print</b> puts it on paper.',
        '<b>Open now</b> (a Quick ask) lists every restaurant, cafe, bar and club open this minute by its listed hours, Fontainebleau first. Typing <b>open now</b> or <b>what\'s open</b> opens it too. A search also shows the Las Vegas news and the Fontainebleau offers that name what you typed.',
        'Set the guest\u2019s <b>Arriving</b> and <b>Departing</b> dates and tap a <b>guest type</b>: every section then shows what fits that stay.',
      ].map(li).join('') + '</ul></div>' +
      '<div class="m-sec help"><h5>Help the guest</h5><ul>' + [
        'Tap any card for the details: what it is, dates and times, where, the sell-out estimate and the booking buttons (BRAVO first, then Ticketmaster or Vegas.com).',
        '<b>Send to the guest</b> in every window copies or emails the name, time, place, booking link and directions, signed from the desk (Text on a phone or tablet).',
        '<b>+</b> adds a show, restaurant or activity to the guest\u2019s <b>Itinerary</b> (top right): print it, email it, save it as a picture or a calendar file. <b>New itinerary</b> keeps the old one under Recent.',
        'Every results list has <b>Copy list</b> and <b>Print list</b>.',
      ].map(li).join('') + '</ul></div>' +
      '<div class="m-sec help"><h5>Read it right</h5><ul>' + [
        'Gold cards are the desk\u2019s top picks; the ribbon marks Fontainebleau; dark red marks adults only.',
        'Sell-out risk is an estimate from the listings, the calendar and the news, not live inventory: check availability before quoting.',
        'Hours marked <b>Verified</b> were checked on the venue\u2019s own site; any other hours: confirm before quoting.',
        'The listings refresh several times a day; a banner appears if they are more than 18 hours old.',
      ].map(li).join('') + '</ul></div>', 'small');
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
    if (t.id === 'results') { BR.closeResults(); return; }
    if (!t.closest('.search')) closeSearch();
    // a tag, a guest type, a meal or "show all": everything that shares it, in the results sheet
    const fd = t.closest('[data-find]');
    if (fd) { e.preventDefault(); e.stopPropagation(); BR.find(fd.dataset.find); return; }
    const rs = t.closest('[data-rs]');
    if (rs) { const s = document.getElementById('rs-' + rs.dataset.rs); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const act = t.closest('[data-act]');
    if (act) {
      const a = act.dataset.act;
      if (a === 'rs-close') { BR.closeResults(); return; }
      if (a === 'rs-copy') { BR.listCopy(); return; }
      if (a === 'rs-print') { BR.listPrint(); return; }
      if (a === 'share') { e.preventDefault(); BR.share(act.dataset.how, act.dataset.ref); return; }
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
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || '') && !e.target.isContentEditable) {
      e.preventDefault(); const q = $('#q'); q.focus(); q.select(); if (!q.value.trim()) showQuick(); return;
    }
    if (e.key === 'Escape') {
      if (!$('#modal').hidden) BR.closeModal();
      else if ($('#itin').classList.contains('open')) BR.itinClose();
      else if (!$('#qres').hidden) closeSearch();
      else BR.closeResults();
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
    q.addEventListener('focus', () => { if (q.value.trim()) runSearch(q.value); else showQuick(); });
    // Enter: a name typed in full opens that listing; anything else ("steak", "burlesque", "kids") opens every match
    q.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || !q.value.trim()) return;
      e.preventDefault();
      const res = match(q.value);
      // a full name opens it; a guest's word (steak, art, kids) always opens the full list; one whole-word name match opens it
      const qn = BR.fold(q.value).replace(APOS, '').replace(/[^a-z0-9+ ]+/g, ' ').trim(), isC = w => CONCEPTS.some(x => x[0].test(w));
      const concept = isC(qn) || qn.split(/\s+/).some(isC) || !!dayOf(q.value), exact = res.filter(x => x.sw === 3);
      if (exact.length === 1 || (!concept && (res.length === 1 || (res[0] && res[0].sw >= 2 && !(res[1] && res[1].sw >= 2))))) { closeSearch(); BR.remember(q.value); BR.openRef((exact[0] || res[0]).ref); }
      else BR.find(q.value);
    });
    $('#settings-open').addEventListener('click', openSettings);
    $('#help-open').addEventListener('click', openHelp);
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
        '&daily=weather_code,sunset,temperature_2m_max,temperature_2m_min,wind_speed_10m_max,wind_gusts_10m_max&temperature_unit=fahrenheit&wind_speed_unit=mph' +
        '&timezone=America%2FLos_Angeles&forecast_days=7');
      if (!r.ok) throw new Error('weather ' + r.status);
      BR.WX = await r.json();
      const c = BR.WX.current || {}, code = BR.wxCode(c.weather_code);
      $('#wx-now').innerHTML = BR.icon(code[0]) + '<b>' + Math.round(c.temperature_2m) + '°</b><span>' + esc(code[1]) + '</span>';
      $('#wx-now').title = 'Las Vegas now · wind ' + Math.round(c.wind_speed_10m || 0) + ' mph';
      const s = $('#wx-strip'); if (s) s.innerHTML = BR.wxStrip();
      BR.renderBrief();
      if (BR.diffDays(BR.F.from, BR.F.to) < 10) BR.renderCalendar();
    } catch (e) { $('#wx-now').innerHTML = ''; }
  }
  async function reload() {
    try { await BR.load(); } catch (e) { return; }
    BR.vcReset(); BR.build(); buildIndex();
    const F = BR.F, T = BR.today();
    if (F.from < T) { const n = BR.diffDays(F.from, F.to); F.from = T; if (F.to < T) F.to = BR.addDays(T, n); if (F.sel < T) F.sel = T; }
    BR.renderGuide(); BR.renderNews(); BR.renderOnsale(); BR.refresh(); BR.renderFooter(); BR.staleCheck();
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
    BR.refresh(); BR.renderFooter(); BR.renderItin(); BR.renderQuick(); BR.renderGetting(); BR.staleCheck();
    const boot = $('#boot'); if (boot) boot.remove();
    document.body.classList.remove('booting');
    spy(); weather();
    // the page is long: a Top button appears once the desk has scrolled away from the search and the briefing
    const up = document.createElement('button');
    up.type = 'button'; up.className = 'to-top'; up.setAttribute('aria-label', 'Back to the top'); up.textContent = '↑ Top';
    up.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
    document.body.appendChild(up);
    window.addEventListener('scroll', () => up.classList.toggle('show', window.scrollY > 1400), { passive: true });
    setInterval(weather, 30 * 60 * 1000);
    setInterval(() => BR.renderBrief(), 10 * 60 * 1000);      // open-now and tonight stay current through a shift
    setInterval(reload, 60 * 60 * 1000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window.BR);
