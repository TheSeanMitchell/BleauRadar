/* BleauRadar · core.js
   Dates (always Las Vegas time), data loading, the merge of the desk's own lists
   with the live listings, and the sell-out estimate.  No dependencies. */
'use strict';
window.BR = window.BR || {};
(function (BR) {
  /* ---------- text & links ---------- */
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ESC[c]);
  const safeUrl = u => {
    if (!u) return '';
    try { const x = new URL(String(u), location.href); return /^https?:$/.test(x.protocol) ? x.href : ''; }
    catch (e) { return ''; }
  };
  const fold = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const uniq = a => Array.from(new Set(a));

  /* ---------- dates: plain 'YYYY-MM-DD' strings on the Las Vegas calendar ---------- */
  const TZ = 'America/Los_Angeles';
  const pad = n => String(n).padStart(2, '0');
  const iso = (y, m, d) => y + '-' + pad(m) + '-' + pad(d);
  const utc = ds => { const p = String(ds).split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); };
  const fromUTC = t => iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
  const addDays = (ds, n) => { const t = utc(ds); t.setUTCDate(t.getUTCDate() + n); return fromUTC(t); };
  const dow = ds => utc(ds).getUTCDay();
  const diffDays = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
  const days = (a, b) => { const out = []; for (let d = a; d <= b && out.length < 400; d = addDays(d, 1)) out.push(d); return out; };
  const monthEnd = ds => { const t = utc(ds); return fromUTC(new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0))); };
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const WDL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MOL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const fmtDay = ds => { const t = utc(ds); return WD[t.getUTCDay()] + ', ' + MO[t.getUTCMonth()] + ' ' + t.getUTCDate(); };
  const fmtShort = ds => { const t = utc(ds); return MO[t.getUTCMonth()] + ' ' + t.getUTCDate(); };
  const fmtChip = ds => { const t = utc(ds); return WD[t.getUTCDay()] + ' ' + (t.getUTCMonth() + 1) + '/' + t.getUTCDate(); };
  const fmtLong = ds => { const t = utc(ds); return WDL[t.getUTCDay()] + ', ' + MOL[t.getUTCMonth()] + ' ' + t.getUTCDate() + ', ' + t.getUTCFullYear(); };
  const fmtMonth = ds => { const t = utc(ds); return MOL[t.getUTCMonth()] + ' ' + t.getUTCFullYear(); };
  const PARTS = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
  function lvParts(date) {
    const o = {};
    PARTS.formatToParts(date || new Date()).forEach(p => { o[p.type] = p.value; });
    return { y: +o.year, m: +o.month, d: +o.day, hh: (+o.hour) % 24, mi: +o.minute };
  }
  const today = () => { const p = lvParts(); return iso(p.y, p.m, p.d); };
  const tsDate = ts => { const p = lvParts(new Date(ts * 1000)); return iso(p.y, p.m, p.d); };
  const tsTime = ts => { const p = lvParts(new Date(ts * 1000)); return to12(pad(p.hh) + ':' + pad(p.mi)); };
  const rangeTxt = (a, b) => (!b || a === b) ? fmtDay(a) : fmtDay(a) + ' – ' + fmtDay(b);

  /* ---------- show times ---------- */
  const TRX = /(\d{1,2})(?::(\d{2}))?\s*([AaPp])\.?[Mm]?/;
  function mins(tm) {               // minutes after midnight; small hours count as the same night
    const m = TRX.exec(tm || ''); if (!m) return -1;
    let v = (+m[1] % 12) * 60 + (+m[2] || 0) + (/p/i.test(m[3]) ? 720 : 0);
    return v < 300 ? v + 1440 : v;
  }
  function to24(tm) { const m = TRX.exec(tm || ''); if (!m) return ''; return pad((+m[1] % 12) + (/p/i.test(m[3]) ? 12 : 0)) + ':' + pad(+m[2] || 0); }
  function to12(hm) {
    if (!hm || !/^\d{1,2}:\d{2}/.test(hm)) return '';
    const p = hm.split(':'), h = +p[0];
    return ((h % 12) || 12) + ':' + p[1].slice(0, 2) + ' ' + (h >= 12 ? 'PM' : 'AM');
  }
  const splitTimes = tm => String(tm || '').split(/\s*(?:&|,|\/|\band\b)\s*/).map(s => s.trim()).filter(s => TRX.test(s));

  /* The desk guide prints times like "*4:30pm & 7pm*, 9pm" — starred times are tentative. */
  function guideTimes(s) {
    if (!s || /^\s*off\s*$/i.test(s)) return [];
    const out = [], rx = /\*|(\d{1,2})(?::(\d{2}))?\s*([ap])?m?/gi; let star = false, m;
    while ((m = rx.exec(s))) {
      if (m[0] === '*') { star = !star; continue; }
      out.push({ h: +m[1], mi: +(m[2] || 0), ap: (m[3] || '').toLowerCase(), tent: star });
    }
    let last = 'p';
    for (let i = out.length - 1; i >= 0; i--) { if (out[i].ap) last = out[i].ap; else out[i].ap = last; }
    const seen = new Set();
    return out.filter(x => x.h >= 1 && x.h <= 12)
      .map(x => ({ t: x.h + ':' + pad(x.mi) + ' ' + (x.ap === 'a' ? 'AM' : 'PM'), tent: x.tent }))
      .filter(x => !seen.has(x.t) && seen.add(x.t))
      .sort((a, b) => mins(a.t) - mins(b.t));
  }
  function parseDark(s) {
    const set = new Set();
    String(s || '').split(/[;,]/).forEach(p => {
      const r = /(\d+)\s*[-–]\s*(\d+)/.exec(p);
      if (r) { for (let i = +r[1]; i <= +r[2]; i++) set.add(i); }
      else if (/\d/.test(p)) set.add(parseInt(p, 10));
    });
    return set;
  }

  /* ---------- where things are ---------- */
  // "Collins" is the lobby bar only when it is the venue ("Oscar Alejandro at Collins"), never a name ("Phil Collins")
  const FB_RX = /fontainebleau|bleau ?live|\bliv\b|oasis ice rink|\bazul\b|nowhere lounge|bleau bar|bleau isle|(?:^|\bat |@ ?)collins\b|^collins$/i;
  const isFBVenue = s => FB_RX.test(s || '');
  // Every Las Vegas resort and major venue: name, area, how its rooms are named in the listings, official site, kind.
  // The order matters: the first match wins, so rooms named after a show or a club sit with their own resort.
  const R_ = (n, area, rx, u, kind) => [n, area, rx, u || '', kind || 'Resort'];
  const PROPS = [
    R_('Fontainebleau', 'Fontainebleau', FB_RX, 'https://www.fontainebleaulasvegas.com'),
    R_('Sphere', 'Center Strip', /\bsphere\b/i, 'https://www.thesphere.com', 'Venue'),
    R_('Allegiant Stadium', 'South Strip', /allegiant/i, 'https://www.allegiantstadium.com', 'Stadium'),
    R_('T-Mobile Arena', 'South Strip', /t-?mobile arena|toshiba plaza/i, 'https://www.t-mobilearena.com', 'Arena'),
    R_('Resorts World', 'North Strip', /resorts world|\bzouk\b|\bayu\b|crockfords|conrad las vegas|hilton las vegas|famous foods/i, 'https://www.rwlasvegas.com'),
    R_('Wynn & Encore', 'North Strip', /\bwynn\b|\bencore\b|^xs\b|\bxs nightclub|\bdelilah\b|\bebc\b/i, 'https://www.wynnlasvegas.com'),
    R_('Sahara', 'North Strip', /\bsahara\b(?!\s*ave)|magic mike/i, 'https://www.saharalasvegas.com'),
    R_('The STRAT', 'North Strip', /\bstrat\b|stratosphere/i, 'https://thestrat.com'),
    R_('Circus Circus', 'North Strip', /circus circus|adventuredome/i, 'https://www.circuscircus.com'),
    R_('Las Vegas Festival Grounds', 'North Strip', /festival grounds/i, '', 'Venue'),
    R_('Westgate', 'Off-Strip', /westgate/i, 'https://www.westgateresorts.com/hotels/nevada/las-vegas/westgate-las-vegas-resort-casino/'),
    R_('Las Vegas Convention Center', 'Off-Strip', /convention center|\blvcc\b/i, 'https://www.lvcc.com', 'Venue'),
    R_('Venetian & Palazzo', 'Center Strip', /venetian|palazzo|\btao\b|voltaire|atomic saloon|grand canal/i, 'https://www.venetianlasvegas.com'),
    R_('Treasure Island', 'Center Strip', /treasure island|myst[eè]re/i, 'https://treasureisland.com'),
    R_('Caesars Palace', 'Center Strip', /caesars palace|colosseum|absinthe|\bomnia\b|spiegeltent|forum shops|nobu hotel|qua baths/i, 'https://www.caesars.com/caesars-palace'),
    R_('Harrah\'s', 'Center Strip', /harrah/i, 'https://www.caesars.com/harrahs-las-vegas'),
    R_('The LINQ', 'Center Strip', /\blinq\b|jimmy kimmel|high roller|brooklyn bowl|magician'?s room|mat franco/i, 'https://www.caesars.com/linq'),
    R_('Flamingo', 'Center Strip', /flamingo(?! rd)|bugsy/i, 'https://www.caesars.com/flamingo-las-vegas'),
    R_('Horseshoe', 'Center Strip', /horseshoe|bally'?s|laugh factory|x rocks|jubilee theat/i, 'https://www.caesars.com/horseshoe-las-vegas'),
    R_('Vanderpump Hotel (was The Cromwell)', 'Center Strip', /vanderpump hotel|cromwell|drai'?s/i, 'https://www.caesars.com/vanderpump-hotel'),
    R_('Paris Las Vegas', 'Center Strip', /\bparis\b|eiffel/i, 'https://www.caesars.com/paris-las-vegas'),
    R_('Bellagio', 'Center Strip', /bellagio|\bo theat/i, 'https://bellagio.mgmresorts.com'),
    R_('The Cosmopolitan', 'Center Strip', /cosmopolitan|\bcosmo\b|marquee|the chelsea/i, 'https://cosmopolitanlasvegas.mgmresorts.com'),
    R_('Planet Hollywood', 'Center Strip', /planet hollywood|zappos theat|bakkt|\bv[1-3]? (v )?theat|saxe theat|miracle mile|sin city theat|ph live/i, 'https://www.caesars.com/planet-hollywood'),
    R_('ARIA & Vdara', 'Center Strip', /\baria\b|vdara|\bjewel\b|liquid pool|shops at crystals|toca madera/i, 'https://aria.mgmresorts.com'),
    R_('Waldorf Astoria', 'Center Strip', /waldorf/i, ''),
    R_('Park MGM & NoMad', 'Center Strip', /park mgm|nomad|dolby live|on the record|eataly/i, 'https://parkmgm.mgmresorts.com'),
    R_('MGM Grand', 'South Strip', /mgm grand|k[aà] theat|hakkasan|wet republic|palm tree beach|copperfield|garden arena|jabbawockeez/i, 'https://mgmgrand.mgmresorts.com'),
    R_('New York-New York', 'South Strip', /new york.new york|\bnyny\b|big apple coaster/i, 'https://newyorknewyork.mgmresorts.com'),
    R_('Excalibur', 'South Strip', /excalibur|thunderland|thunder from down under|tournament of kings/i, 'https://excalibur.mgmresorts.com'),
    R_('Luxor', 'South Strip', /\bluxor\b|blue man|carrot top|atrium showroom|fantasy theat|battlebots/i, 'https://luxor.mgmresorts.com'),
    R_('Mandalay Bay', 'South Strip', /mandalay|michelob ultra arena|house of blues|michael jackson one|\bmj one\b|shark reef|daylight beach|tailgate beach|four seasons|\bw las vegas|delano/i, 'https://mandalaybay.mgmresorts.com'),
    R_('AREA15', 'Off-Strip', /area ?15|omega mart|john wick|portal at|a-lot/i, 'https://area15.com', 'Venue'),
    R_('Virgin Hotels', 'Off-Strip', /virgin hotels?|theater at virgin|24 oxford/i, 'https://virginhotelslv.com'),
    R_('Palms', 'Off-Strip', /\bpalms\b|pearl concert|ghostbar|apex social/i, 'https://www.palms.com'),
    R_('Rio', 'Off-Strip', /\brio\b|penn ?& ?teller theat|comedy cellar|voodoo/i, 'https://www.riolasvegas.com'),
    R_('Gold Coast', 'Off-Strip', /gold coast/i, 'https://goldcoast.boydgaming.com'),
    R_('The Orleans', 'Off-Strip', /orleans/i, 'https://orleans.boydgaming.com'),
    R_('South Point', 'Off-Strip', /south point/i, 'https://southpointcasino.com'),
    R_('Tuscany', 'Off-Strip', /tuscany|copa room/i, 'https://www.tuscanylv.com'),
    R_('Alexis Park', 'Off-Strip', /alexis park|athena showlounge|pegasus showroom|modern showrooms/i, 'https://www.alexispark.com'),
    R_('Ahern Hotel', 'Off-Strip', /\bahern\b/i, 'https://www.ahernhotel.com'),
    R_('Silver Sevens', 'Off-Strip', /silver sevens|delirious comedy/i, 'https://www.silversevenscasino.com'),
    R_('Silverton', 'Off-Strip', /silverton/i, 'https://www.silvertoncasino.com'),
    R_('Palace Station', 'Off-Strip', /palace station/i, 'https://www.palacestation.com'),
    R_('Santa Fe Station', 'Off-Strip', /santa fe station|chrome showroom/i, 'https://www.santafestation.com'),
    R_('Boulder Station', 'Off-Strip', /boulder station|railhead/i, 'https://www.boulderstation.com'),
    R_('Sam\'s Town', 'Off-Strip', /sam'?s town/i, 'https://samstownlv.boydgaming.com'),
    R_('Aliante', 'Off-Strip', /aliante/i, 'https://aliante.com'),
    R_('Thomas & Mack · UNLV', 'Off-Strip', /thomas ?& ?mack|\bunlv\b|cox pavilion|nicholas j\.? horn|artemus ham/i, 'https://www.unlvtickets.com', 'Arena'),
    R_('Las Vegas Motor Speedway', 'Off-Strip', /motor speedway|\blvms\b/i, 'https://www.lvms.com', 'Venue'),
    R_('Town Square', 'Off-Strip', /town square/i, 'https://tslv.com', 'Venue'),
    R_('Circa', 'Downtown', /\bcirca\b|stadium swim|legacy club/i, 'https://www.circalasvegas.com'),
    R_('Golden Nugget', 'Downtown', /golden nugget/i, 'https://www.goldennugget.com/las-vegas/'),
    R_('The D', 'Downtown', /\bthe d\b/i, 'https://www.thed.com'),
    R_('Plaza', 'Downtown', /plaza hotel|^plaza\b|oscar'?s steak/i, 'https://www.plazahotelcasino.com'),
    R_('El Cortez', 'Downtown', /el cortez/i, 'https://elcortezhotelcasino.com'),
    R_('Downtown Grand', 'Downtown', /downtown grand/i, 'https://www.downtowngrand.com'),
    R_('Four Queens', 'Downtown', /four queens|hugo'?s cellar/i, 'https://www.fourqueens.com'),
    R_('Fremont Hotel', 'Downtown', /fremont hotel|fremont casino/i, 'https://fremont.boydgaming.com'),
    R_('Golden Gate', 'Downtown', /golden gate/i, 'https://www.goldengatecasino.com'),
    R_('Binion\'s', 'Downtown', /binion/i, 'https://www.binions.com'),
    R_('Main Street Station', 'Downtown', /main street station/i, 'https://mainstreet.boydgaming.com'),
    R_('California', 'Downtown', /california hotel|\bthe cal\b/i, 'https://thecal.boydgaming.com'),
    R_('Notoriety', 'Downtown', /notoriety/i, 'https://www.notorietylive.com', 'Venue'),
    R_('The Smith Center', 'Downtown', /smith center|reynolds hall|myron'?s|symphony park/i, 'https://www.thesmithcenter.com', 'Venue'),
    R_('Fremont Street & Arts District', 'Downtown', /fremont|slotzilla|container park|arts district|mob museum|neon museum|downtown las vegas/i, 'https://fremontstreetexperience.com', 'Venue'),
    R_('Red Rock Resort', 'Summerlin', /red rock (casino|resort)/i, 'https://www.redrockresort.com'),
    R_('Durango', 'Summerlin', /durango/i, 'https://www.durangoresort.com'),
    R_('Summerlin & Las Vegas Ballpark', 'Summerlin', /las vegas ballpark|summerlin|suncoast|rampart/i, '', 'Venue'),
    R_('Green Valley Ranch', 'Henderson', /green valley ranch/i, 'https://www.greenvalleyranch.com'),
    R_('M Resort', 'Henderson', /\bm resort\b/i, 'https://www.themresort.com'),
    R_('Henderson', 'Henderson', /henderson|lee'?s family forum|dollar loan center|sunset station|lake las vegas/i, '', 'Venue'),
  ];
  const AREAS = ['Fontainebleau', 'North Strip', 'Center Strip', 'South Strip', 'Downtown', 'Off-Strip', 'Summerlin', 'Henderson', 'Day trip'];
  // smaller places that are not a resort still get their part of town, so the area filter finds them
  const AREA_ONLY = [
    [/backstage bar|doberman drawing|third street|fremont east|downtown container|usual place|lamarre theater|stage lounge/i, 'Downtown'],   // The Usual Place: S Maryland Pkwy; LaMarre: 1510 S Main St
    [/grey witch/i, 'Henderson'],
    [/m[aá]s por favor|hamburger mary|uncommons|guest house social/i, 'Off-Strip'],   // 3879 Spring Mountain Rd; 1700 E Flamingo Rd; Durango & 215; 6635 S Las Vegas Blvd
    [/ethel m\b|ethel m chocolate/i, 'Henderson'],
    [/opportunity village|winchester dondero|desert breeze/i, 'Off-Strip'],
    [/pavilion center/i, 'Summerlin'],
    [/hard rock cafe/i, 'South Strip'],
    [/\bprimm\b|hoover dam|red rock canyon|valley of fire|grand canyon|mount charleston|lake mead/i, 'Day trip'],
  ];
  function propOf() {
    for (let i = 0; i < arguments.length; i++) {
      const n = arguments[i]; if (!n) continue;
      for (const p of PROPS) if (p[2].test(n)) return { prop: p[0], area: p[1] };
    }
    for (let i = 0; i < arguments.length; i++) {
      const n = arguments[i]; if (!n) continue;
      for (const a of AREA_ONLY) if (a[0].test(n)) return { prop: '', area: a[1] };
    }
    return { prop: '', area: '' };
  }

  /* ---------- vocabulary ---------- */
  const CATS = [
    ['concert', 'Concerts'], ['headliner', 'Headliners & Residencies'], ['cirque', 'Cirque du Soleil'],
    ['production', 'Production Shows & Musicals'], ['comedy', 'Comedy'], ['magic', 'Magic & Mentalism'],
    ['tribute', 'Tribute Shows'], ['sports', 'Sports'], ['nightlife', 'Nightclubs & Lounges'],
    ['dayclub', 'Pool & Dayclubs'], ['holiday', 'Holiday & Seasonal'], ['festival', 'Festivals & Special Events'],
    ['attraction', 'Exhibits & Experiences'], ['adult', 'Adults Only · Burlesque & Revues'],
  ];
  const CAT_LABEL = Object.fromEntries(CATS);
  // guest types: 21 pointed ones, each with one line saying what it brings up (Audit #001 found "Large group" on 199 of 209 shows)
  const GUESTS = [
    ['first-timer', 'First time in Vegas'], ['romance', 'Date night · anniversary'], ['family', 'Family · kids & teens'],
    ['bachelor', "Bachelor · guys' trip"], ['bachelorette', "Bachelorette · girls' trip"], ['party', 'Party · clubs & pools'],
    ['group', 'Big group (8+)'], ['business', 'Business · convention'], ['vip', 'VIP · big spender'], ['budget', 'Free & cheap'],
    ['sports', 'Sports fan'], ['foodie', 'Foodie'],
    ['couple-older', 'Older guests · easy pace'], ['music', 'Music lover'], ['culture', 'Arts & culture'], ['thrill', 'Thrills & active'],
    ['relax', 'Spa, pool & relax'], ['photo', 'Photo spots'], ['access', 'Easy mobility'], ['lgbtq', 'LGBTQ+'], ['veteran', 'Been before · something new'],
  ];
  const GUEST_LABEL = Object.fromEntries(GUESTS);
  const GUEST_DEF = {
    'first-timer': 'The Vegas classics: Sphere, Cirque du Soleil, big residencies, the fountains, the sign, the High Roller, signature restaurants.',
    romance: 'Dinner with a view, Cirque and headliners, gondolas and quiet bars: dates, anniversaries, proposals, honeymoons.',
    family: 'All-ages shows, family attractions and kid-friendly food; 18+ and 21+ listings never appear.',
    bachelor: 'Clubs, pool parties, comedy, fights and games, steakhouses and burlesque for a guys’ trip.',
    bachelorette: 'Male revues, clubs and dayclubs, drag, brunch, spas and party dinners for a girls’ trip.',
    party: 'Nightclubs, dayclubs, club nights and late, loud dinners.',
    group: 'Food halls, family-style and private dining, comedy, games and festivals that take a crowd.',
    business: 'Conventions, near-LVCC and on-property dining, power steakhouses and quick polished bites.',
    vip: 'Top-tier shows, $$$$ dining, bottle service, helicopters and private experiences.',
    budget: 'Free sights, $ eats, food halls and tribute shows.',
    sports: 'Games, fights, the rodeo, sportsbooks and bars to watch the game.',
    foodie: 'Chef-driven, Michelin, tasting menus, omakase and food events.',
    'couple-older': 'Headliners, tribute and magic shows, Cirque, musicals and calm dining.',
    music: 'Concerts, residencies, festivals, tribute shows and live-music bars.',
    culture: 'Symphony, ballet, Broadway, museums, galleries and the Arts District.',
    thrill: 'Zip lines, SkyJump, helicopters, racing, golf and hikes.',
    relax: 'Spas, pools and quiet lounges.',
    'photo': 'Views, fountains, neon, the sign, holiday lights and rooftops.',
    access: 'On property at Fontainebleau or easy, seated and close by.',
    lgbtq: 'Drag, Pride and LGBTQ+ bars and shows.',
    veteran: 'Downtown, the Arts District, speakeasies, classic old-Vegas rooms and hidden gems.',
  };
  // the old 31 types fold into the new ones, so the desk's curated lists keep working ("guys'/ladies' night" were too loose to mean a bachelor or bachelorette party)
  const G_ALIAS = { teens: 'family', engaged: 'romance', newlyweds: 'romance', anniversary: 'romance', active: 'thrill' };
  const normG = g => uniq((g || []).map(k => G_ALIAS[k] || k).filter(k => GUEST_LABEL[k]));
  const CAT_G = {   // who a live listing suits when it does not say: pointed, never everyone
    concert: ['music'],
    headliner: ['music', 'first-timer', 'romance', 'couple-older'],
    cirque: ['first-timer', 'romance', 'couple-older', 'culture', 'family'],
    production: ['culture', 'couple-older', 'romance'],
    comedy: ['group', 'bachelor'],
    magic: ['first-timer', 'couple-older', 'family'],
    tribute: ['music', 'couple-older', 'budget'],
    adult: ['party'],
    sports: ['sports', 'group'],
    nightlife: ['party', 'bachelor', 'bachelorette', 'vip'],
    dayclub: ['party', 'bachelor', 'bachelorette'],
    holiday: ['family', 'photo', 'romance'],
    festival: ['music', 'group', 'party'],
    attraction: [],
  };
  // extra guest types a live listing earns from its own words
  const G_RX = [
    [/\bdrag\b|rupaul|jinkx|\bpride\b|\bqueer|lgbt/i, ['lgbtq', 'bachelorette']],
    [/symphony|orchestra|ballet|nutcracker|opera|gospel|smith center|philharmonic|in concert|broadway|musical|museum|film festival|jazz/i, ['culture']],
    [/\bfree\b/i, ['budget']],
    [/\bkids?\b|family|disney(?! adults?)|\bsanta\b(?! fe)|hot wheels|monster jam|ice show|on ice|puppet show|puppets\b|children/i, ['family']],
    [/new year|countdown|nye\b/i, ['party', 'vip', 'romance']],
    [/christmas|holiday|lights|winter/i, ['photo', 'family']],
    [/rodeo|\bnfr\b|bull riding/i, ['sports', 'group']],
    [/\brun\b|5k|marathon|golf|tournament|basketball|hockey|football|baseball|boxing|ufc|\bfight|soccer|raiders|golden knights|\baces\b/i, ['sports']],
    [/racing|supercar|exotic car|drift|speedway|nascar/i, ['thrill', 'sports']],
    [/wine|beer|culinary|tasting|chef|food festival|food truck/i, ['foodie']],
    [/convention|expo|\bces\b|trade show|summit|conference/i, ['business']],
    [/male revue|magic mike|chippendales|thunder from down under|hunks/i, ['bachelorette', 'party']],
    [/burlesque|absinthe|\bopium\b|fantasy|x country|topless|atomic saloon/i, ['bachelor', 'bachelorette', 'group']],
    [/hypno/i, ['group', 'bachelorette']],
    [/\broast\b|raunchy|uncensored/i, ['bachelor']],
    [/sphere|cirque|\bo\b by cirque|mystere|myst[eè]re|\bk[aà]\b/i, ['first-timer']],
  ];
  // the desk's own entries keep their guest types and gain the category's (no kids for 18+ and 21+)
  const gWith = (g, cat, age, t) => {
    let x = normG(g).concat(CAT_G[cat] || [], ...G_RX.filter(r => r[0].test(t || '')).map(r => r[1]));
    if (/18\+|21\+/.test(age || '')) x = x.filter(k => k !== 'family');
    if (cat !== 'tribute' && !/\bfree\b/i.test(t || '')) x = x.filter(k => k !== 'budget');      // a show is only "free & cheap" when it is free or a tribute
    if (/\bufc\b|boxing|\bmma\b|fight night/i.test(t || '')) x = x.filter(k => k !== 'family');      // fights: not a family pick
    return uniq(x);
  };
  const WORK_SKIP =/\bmidget|\bavn\b|adult film|\bporn|\bxxx\b|strip club|gentlem[ae]n'?s club/i;
  const RX = {
    cirque: /cirque|^["“]?o["”]?$|\bk[aà]\b|myst[eè]re|michael jackson one|\bmj one\b|mad apple/i,
    magic: /magic|magician|illusion|mentalis|mind ?read|criss angel|mat franco|shin lim|penn ?& ?teller|copperfield|mac king|nathan burton|\bpiff\b|now you see me|mind ?2 ?mind|hypno|colin cloud|farrell dillon|goldrake|enrique de leon|tyler reid|mark bautista|conjur|banachek|jen kramer|xavier mortimer|\bteller\b|lucy darling/i,
    tribute: /tribute|purple reign|\bmj live\b|rat pack|carpenters|piano man|motown|king comes home|\belvis\b|beatles|fab four|fourever fab|bee gees|\babba\b|legends in concert|sinatra|red corvette|spazmatics|ikons of rock|next best thing to the king|bronx wanderers|all shook up|queen selena|revisiting creedence|turn the page|lennon and mccartney|concert experience|tower of power experience|america - the show|spirit of the king|ultimate elvis/i,
    headliner: /terry fator|gordie brown|wayne newton|^wayne:|frankie moreno|barry manilow|engelbert humperdinck|donny osmond|clint holmes|mac king/i,
    production: /musical|\bballet\b|\bopera\b|shakespeare|broadway|burn the floor|nutcracker|theatre company|tournament of kings|on ice\b|the outsiders/i,
    comedy: /comedy|comedian|stand-?up|\blaugh|improv|\broast\b|tape face|jimmy failla|jamie lissow|ron white|steve trevi/i,
    adult: /burlesque|strips? back|male revue|chippendales|thunder from down under|magic mike|x burlesque|x country|\bfantasy\b|absinthe|\brouge\b|zombie burlesque|atomic saloon|topless|dita von teese|\bopium\b|forty deuce|sex tips|hypnotist after dark|stripper 101|x rocks|puppetry of the penis|disney adults/i,
    holiday: /christmas|holiday|santa|nutcracker|new year|\bnye\b|hanukkah|winter wonderland|ice rink|countdown|lunar new year|valentine/i,
  };
  function catOf(e) {
    const g = e.gr || '', ty = e.ty || '', t = e.t || '', v = e.v || '';
    if (g === 'sports' || ty === 'sports') return 'sports';
    if (g === 'nightclub' || g === 'lounge' || ty === 'club' || ty === 'lounge') return 'nightlife';
    if (g === 'dayclub' || ty === 'pool') return 'dayclub';
    if (g === 'adult' || RX.adult.test(t) || /forty deuce/i.test(v)) return 'adult';
    if (/magician'?s room/i.test(v) || RX.magic.test(t)) return 'magic';   // the engine files magicians under comedy
    if (g === 'comedy') return 'comedy';
    if (g === 'festival' || g === 'special' || g === 'culinary' || g === 'wellness' || ty === 'festival' || ty === 'special') return RX.holiday.test(t) ? 'holiday' : 'festival';
    if (g === 'attraction') return 'attraction';
    if (g === 'headliner' || ty === 'residency' || ty === 'sphere') return 'headliner';
    if (RX.production.test(t) && !/\bin concert\b/i.test(t)) return 'production';
    if (g === 'concert' || ty === 'concert' || ty === 'arena' || ty === 'stadium') return RX.holiday.test(t) ? 'holiday' : 'concert';
    if (RX.cirque.test(t)) return 'cirque';
    if (RX.magic.test(t)) return 'magic';
    if (RX.tribute.test(t)) return 'tribute';
    if (RX.comedy.test(t)) return 'comedy';
    if (RX.holiday.test(t)) return 'holiday';
    const ec = e.cat || '';
    if (/\bdj\b|dance part|nightclub/i.test(ec)) return 'nightlife';
    if (/comedy/i.test(ec)) return 'comedy';
    if (RX.headliner.test(t)) return 'headliner';
    if (RX.production.test(t)) return 'production';
    if (/concert|live music/i.test(ec)) return 'concert';
    return '';      // a theater listing that says nothing: decided in fromScraped
  }

  /* ---------- the same show under two names ---------- */
  const STOP = new Set(('the a an by of and at in on with live show shows las vegas lv presents presented starring featuring feat ft ' +
    'cirque du soleil tickets ticket tour residency concert experience official night nights vs 2026 2027').split(' '));
  const toks = t => {      // a name made only of common words ("Vegas! The Show") keeps them, or it would match nothing
    const all = fold(t).replace(/[’'"“”]/g, '').replace(/&/g, ' and ').split(/[^a-z0-9+]+/).filter(Boolean), w = all.filter(x => !STOP.has(x));
    return w.length ? w : all.filter(x => !/^(the|a|an|at|of|and|in|on)$/.test(x));
  };
  const within = (a, b) => b.length > 0 && b.every(w => a.includes(w));     // every word of b is in a
  function sameName(a, b) {
    if (!a.length || !b.length) return false;
    const A = new Set(a), B = new Set(b);
    const s = A.size <= B.size ? A : B, l = s === A ? B : A;
    for (const w of s) if (!l.has(w)) return false;
    if (s.size === l.size) return true;
    return s.size >= 2 || [...s].join('').length >= 5;
  }
  const propOk = (a, b) => !a.prop || !b.prop || a.prop === b.prop;

  /* ---------- the sell-out estimate (transparent, explainable) ---------- */
  const CAT_BASE = { sports: 30, headliner: 24, concert: 20, festival: 16, holiday: 12, comedy: 12, cirque: 12, magic: 10, nightlife: 10, production: 8, dayclub: 6, adult: 6, tribute: 5, attraction: 0 };
  const PEAKS = [
    { from: '2026-12-03', to: '2026-12-12', pts: 6, why: 'NFR week: the city is full' },
    { from: '2026-12-24', to: '2027-01-01', pts: 12, why: 'Holiday peak, Christmas to New Year' },
    { from: '2027-02-05', to: '2027-02-07', pts: 4, why: 'Lunar New Year weekend' },
    { from: '2027-02-12', to: '2027-02-14', pts: 6, why: "Valentine's weekend" },
  ];
  // room size and run length decide how much "one date only" or a weekend really means
  const BIG_V = /sphere|t-mobile arena|allegiant stadium|mgm grand garden|michelob ultra arena|thomas & mack|orleans arena|colosseum|dolby live|bleaulive|ph live|encore theater|venetian theatre|resorts world theat|theat(er|re) at resorts world|pearl concert|smith center|reynolds hall|theater at virgin|festival grounds|motor speedway|las vegas ballpark/i;
  const SMALL_V = /comedy club|comedy caf|comedy cellar|laugh factory|wiseguys|delirious|improv\b|house of tape|magicians room|showlounge|alexis park|pegasus|athena|modern showroom|copa room|dragon room|\bv[1-4]? theater|saxe theater|atrium showroom|thunderland|backstage bar|billiards|swan dive|grey witch|substance|usual place|railhead|bel-aire|llama lot|taqueria|tiki|\bbar\b|\bpub\b|tavern|lounge|brewery|beer park|ahern|silver sevens|copa|notoriety/i;
  const MINOR_RX = /\bwhl\b|vanguards|silver knights|aviators|lights fc|\bunlv\b|g league|high school|junior/i;
  const TRADE_RX = /\bces\b|convention|trade show|\bexpo\b|conference|summit|market week/i;
  function score(o, cnt) {
    let s = CAT_BASE[o.cat] != null ? CAT_BASE[o.cat] : 8;
    const why = [], add = (p, w) => { s += p; if (w) why.push(w); };
    if (o.buzz && /sold out/i.test(o.buzz)) add(40, 'Reported sold out in the news: check resale and waitlists');
    else if (o.buzz) add(22, 'High demand reported in the news');
    if (o.top) add(14, o.gid ? 'On the desk show guide' : 'Top-tier act or event');
    if (o.major) add(8, 'Major headliner or venue');
    if (o.prop === 'Sphere') add(8, 'Sphere shows sell quickly');
    const n = cnt[o.k] || 1, vv = (o.v || '') + ' ' + (o.prop || ''), big = BIG_V.test(vv), small = !big && SMALL_V.test(vv);
    if (!o.ongoing && n <= 2) add(big ? 16 : small ? 4 : 10, n === 1 ? 'One date only' + (big ? ' in a big room' : '') : 'Only two dates');
    else if (!o.ongoing && n <= 6) add(big ? 8 : small ? 2 : 5, 'Limited run: ' + n + ' dates');
    else if (n >= 40) add(-8, 'Plays most nights');
    const wd = dow(o.d);
    if (wd === 5 || wd === 6) add(8, wd === 5 ? 'Friday night' : 'Saturday night');
    PEAKS.forEach(p => { if (o.d >= p.from && o.d <= p.to) add(p.pts, p.why); });
    if (o.d.slice(5) === '12-31') add(8, "New Year's Eve");
    if (o.isNew) add(5, 'Just announced: early demand');
    if (o.tent) add(-4, 'Tentative performance');
    if (o.free) s = Math.min(s, 20);
    // what rarely sells out stays low however the points add up, unless the news says otherwise
    const peakDay = PEAKS.some(p => o.d >= p.from && o.d <= p.to) || o.d.slice(5) === '12-31';
    const capTo = (c, w) => { if (s > c) { s = c; why.push(w); } };
    if (TRADE_RX.test(o.t)) { s = 0; why.length = 0; why.push('Trade show: badges and registration, not tickets'); }
    else if (!(o.buzz && /sold out/i.test(o.buzz))) {
      if (n >= 40) capTo(peakDay ? 44 : 34, peakDay ? 'Long-running show: busy on peak nights' : 'Long-running show: seats are usually available');
      if (small) capTo(peakDay ? 44 : 34, 'Small room or club night: rarely sells out' + (peakDay ? ' except peak nights' : ''));
      if (MINOR_RX.test(o.t + ' ' + (o.v || ''))) capTo(30, 'Minor-league or college event: seats usually available');
      if (o.cat === 'attraction' || /multiple dates and times|exhibition/i.test(o.t)) capTo(20, 'Timed entry: rarely sells out');
    }
    s = Math.max(0, Math.min(100, s));
    o.score = s; o.why = why; o.level = s >= 58 ? 4 : s >= 40 ? 3 : s >= 24 ? 2 : 1;
  }

  /* ---------- building one list of everything that happens on a date ---------- */
  const SEL_RX = /\s+[—–-]\s+select dates$/i;
  const base = () => ({ k: '', t: '', v: '', h: '', prop: '', area: '', d: '', tm: '', cat: 'festival', age: '', fb: false, top: false,
    bravo: false, major: false, g: [], tags: [], u: '', tmu: '', src: '', note: '', isNew: false, buzz: '', tent: false, tents: null,
    sel: false, ongoing: '', free: false, feat: null, alt: null, desc: '', fs: 0, vc: '', ecat: '', lp: 0, lps: '' });
  let CATV = [];
  function fromScraped(e, pp) {
    let cat = catOf(e), guess = false;
    if (!cat) { const tk = toks(e.t), hit = tk.length >= 2 && CATV.find(x => sameName(tk, x.tk) || within(x.tk, tk)); cat = hit ? hit.cat : 'concert'; guess = !hit; }
    const fb = !!e.fb || isFBVenue(e.v);
    return Object.assign(base(), {
      k: 's:' + toks(e.t).join(' ') + '|' + (fb ? 'Fontainebleau' : pp.prop || fold(e.v)),
      t: e.t, v: e.v || '', prop: fb ? 'Fontainebleau' : pp.prop || e.v || '', area: fb ? 'Fontainebleau' : pp.area, d: e.d, tm: e.tm || '',
      cat, age: cat === 'adult' ? '18+' : (cat === 'nightlife' || cat === 'dayclub') ? '21+' : '', fb, top: e.ty === 'sphere', major: !!e.major,
      g: uniq((CAT_G[cat] || []).concat(...G_RX.filter(r => r[0].test(e.t + ' ' + (e.v || '') + ' ' + (e.cat || ''))).map(r => r[1])))
        .filter(k => !((k === 'family' || k === 'teens') && (/^(adult|nightlife|dayclub)$/.test(cat) || /\bufc\b|boxing|\bmma\b|\bfight night\b/i.test(e.t || '')))), guess, u: e.u || '', tmu: e.tmu || '', src: e.src || '', isNew: !!e.new, buzz: e.buzz || '', free: !!e.free || /\bfree\b/i.test(e.t || ''),
      img: e.img || '', desc: e.desc || '', fs: e.fs || 0, vc: e.vc || '', ecat: e.cat || '', lp: e.lp || 0, lps: e.lps || '',
      srcs: uniq([e.src].concat(e.also || []).filter(Boolean)),
    });
  }
  function absorb(o, e, tk, own) {
    if (e.u && e.u !== o.u) {
      if (!o.u) o.u = e.u;
      else { o.alt = o.alt || []; if (o.alt.length < 3 && !o.alt.some(a => a.u === e.u)) o.alt.push({ u: e.u, s: e.src || 'Listing' }); }
    }
    if (e.tmu) o.tmu = e.tmu;
    if (e.desc && !o.desc) o.desc = e.desc;
    if (e.vc && !o.vc) o.vc = e.vc;
    // a date's lowest ticket price: the lower one wins unless it is under 30% of the other (a parking pass or add-on)
    if (e.lp && (!o.lp || (e.lp < o.lp && e.lp >= 0.3 * o.lp) || o.lp < 0.3 * e.lp)) { o.lp = e.lp; o.lps = e.lps || e.src || ''; }
    if (e.fs && (!o.fs || e.fs < o.fs)) o.fs = e.fs;
    if (e.buzz) o.buzz = e.buzz;
    if (e.new) o.isNew = true;
    if (e.major) o.major = true;
    if (e.fb) o.fb = true;
    if (!o.tm && e.tm) o.tm = e.tm;
    if (o.cat === 'comedy' && tk.length > own.length && e.t !== o.t) { o.feat = o.feat || []; if (!o.feat.includes(e.t)) o.feat.push(e.t); }
    o.srcs = uniq((o.srcs || [o.src]).concat(e.src ? [e.src] : [], e.also || []));
  }
  const nameRx = list => {
    const xs = (list || []).map(s => fold(s).trim()).filter(Boolean).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return xs.length ? new RegExp('(^|[^a-z0-9])(' + xs.join('|') + ')($|[^a-z0-9])') : null;
  };

  BR.build = function () {
    // from today on: the finder never shows yesterday, so search and the date lists must not either
    const D = BR.D || {}, T = today(), from = T, horizon = addDays(T, 200);
    // places: guest types also follow their own tags (a rooftop suits photos, a sportsbook sports fans, a $ spot value-minded guests)
    const TAG_G = [[/views|rooftop|fountain/i, ['photo']], [/romantic|proposal/i, ['romance']], [/proposal/i, ['engaged']], [/special-occasion|celebration/i, ['anniversary']],
      [/late-night|24-hours/i, ['party']], [/hidden-gem|speakeasy/i, ['veteran']], [/cheap eats|value/i, ['budget']], [/watch the game|sportsbook|sports bar/i, ['sports']], [/live music|live jazz|jazz/i, ['music']]];
    [D.dining, D.attractions].forEach(L => ((L && L.items) || []).forEach(x => {
      const t = (x.tags || []).join(' '), g = (x.g || []).concat(...TAG_G.filter(r => r[0].test(t)).map(r => r[1]));
      if (x.price === '$' && /restaurant|cafe|foodhall/.test(x.kind || '')) g.push('budget');
      x.g = uniq(g);
    }));
    const cfg = D.config || {}, topRx = nameRx(cfg.top_names), bravoRx = nameRx(cfg.bravo_names);
    const occ = []; let seq = 0;
    const push = o => { o.id = 'o' + (seq++); occ.push(o); return o; };

    // 1 · the desk show guide: authoritative for its month, every listed show is gold and sold through BRAVO
    const guide = D.guide || {}, G = guide.shows || [], gm = guide.month || '';
    const gFirst = gm ? gm + '-01' : '', gLast = gm ? monthEnd(gFirst) : '';
    const gIdx = G.map(s => ({ s, tk: toks(s.t), pp: propOf(s.h, s.v) }));
    const gOcc = new Map();
    if (gm) gIdx.forEach(gi => {
      const s = gi.s, dark = parseDark(s.dark);
      days(gFirst > from ? gFirst : from, gLast).forEach(d => {
        if (dark.has(+d.slice(8))) return;
        const raw = (s.w || [])[(dow(d) + 6) % 7], tt = guideTimes(raw);
        if (!tt.length) return;
        gOcc.set(s.id + '|' + d, push(Object.assign(base(), {
          k: 'g:' + s.id, gid: s.id, t: s.t, v: s.v, h: s.h, prop: gi.pp.prop || s.h, area: gi.pp.area, d,
          tm: tt.map(x => x.t).join(' & '), tents: tt.map(x => x.tent), tent: tt.every(x => x.tent), raw,
          cat: s.cat, age: s.age || '', top: true, bravo: true, fb: isFBVenue(s.v + ' ' + s.h),
          g: gWith(s.g, s.cat, s.age, s.t), tags: s.tags || [], u: s.u || '', src: 'Desk show guide',
        })));
      });
    });

    // 2 · the desk's dated notes (sports, Sphere, Fontainebleau programmes, holidays)
    const C = (D.curated && D.curated.events) || [];
    const cByDate = new Map(), cRuns = [];
    C.forEach((c, i) => {
      const pp = propOf(c.h, c.v), tk = toks(c.t);
      // one key per show and property, so separate desk notes for the same show (single nights, runs) share one card
      const cfb = !!c.fb || isFBVenue((c.v || '') + ' ' + (c.h || ''));
      const ck = 'c:' + toks(c.t.replace(SEL_RX, '')).join(' ') + '|' + (cfb ? 'Fontainebleau' : pp.prop || fold(c.v || c.h || ''));
      const mk = d => push(Object.assign(base(), {
        k: ck, cid: i, t: c.t, v: c.v || '', h: c.h || '', prop: pp.prop || c.h || c.v || '', area: pp.area, d,
        tm: c.tm || '', cat: c.cat || 'festival', age: c.age || '', fb: cfb,
        top: !!c.top, bravo: !!c.bravo, g: gWith(c.g, c.cat, c.age, c.t), tags: c.tags || [], u: c.u || '', src: c.src || 'Desk notes', note: c.note || '',
        sel: !!c.sel, ongoing: (!c.d && c.from && !c.weekly && !c.sel) ? c.to : '', free: (c.tags || []).includes('free'),
      }));
      if (c.d) {
        if (c.d >= from) { const o = mk(c.d); if (!cByDate.has(c.d)) cByDate.set(c.d, []); cByDate.get(c.d).push({ o, tk, pp }); }
        return;
      }
      if (!c.from || !c.to) return;
      let ds = days(c.from > from ? c.from : from, c.to);
      if (c.weekly) ds = ds.filter(d => c.weekly.includes(WD[dow(d)].toLowerCase()));
      cRuns.push({ i, ck, c, tk, pp, made: ds.map(mk), covered: false });
    });

    // 3 · the live listings, folded into the desk's entries wherever they are the same show
    const E = (D.events && D.events.events) || [], gSeen = {};
    CATV = []; E.forEach(e => { const c = catOf(e); if (/^(comedy|magic|concert|headliner|tribute|production|adult)$/.test(c)) CATV.push({ tk: toks(e.t), cat: c }); });
    E.forEach(e => {
      if (!e.d || e.d < from || e.d > horizon || WORK_SKIP.test(e.t || '')) return;
      const tk = toks(e.t), pp = propOf(e.v);
      // the same show: the same name, or (at the same resort) a longer listing name holding the desk's short one ("MJ Live")
      const gi = gIdx.find(g => (sameName(tk, g.tk) && propOk(pp, g.pp)) || (pp.prop && pp.prop === g.pp.prop && within(tk, g.tk)));
      if (gi) {
        if (!(gSeen[gi.s.id] > e.d)) gSeen[gi.s.id] = e.d;
        if (gm && e.d >= gFirst && e.d <= gLast) { const o = gOcc.get(gi.s.id + '|' + e.d); if (o) absorb(o, e, tk, gi.tk); return; }
        push(Object.assign(fromScraped(e, pp), {
          k: 'g:' + gi.s.id, gid: gi.s.id, t: gi.s.t, v: gi.s.v, h: gi.s.h, prop: gi.pp.prop || gi.s.h, area: gi.pp.area || pp.area,
          cat: gi.s.cat, age: gi.s.age || '', top: true, bravo: true, g: gi.s.g || [], tags: gi.s.tags || [], u: gi.s.u || e.u || '',
          fb: isFBVenue(gi.s.v + ' ' + gi.s.h),
        }));
        return;
      }
      const same = (cByDate.get(e.d) || []).find(x => sameName(tk, x.tk) && propOk(pp, x.pp));
      if (same) { absorb(same.o, e, tk, same.tk); return; }
      const run = cRuns.find(r => e.d >= r.c.from && e.d <= r.c.to && sameName(tk, r.tk) && propOk(pp, r.pp));
      if (run) {
        const c = run.c, hit = run.made.find(o => o.d === e.d);
        if (c.sel) run.covered = true;
        if (hit) { hit.real = true; hit.sel = false; absorb(hit, e, tk, run.tk); return; }
        push(Object.assign(fromScraped(e, pp), {
          k: run.ck, cid: run.i, t: c.t.replace(SEL_RX, ''), top: !!c.top, bravo: !!c.bravo,
          fb: !!c.fb || !!e.fb, g: c.g || [], tags: c.tags || [], cat: c.cat || 'festival', note: c.note || '', real: true,
        }));
        return;
      }
      const o = push(fromScraped(e, pp)), ft = fold(e.t);
      if (topRx && topRx.test(ft)) o.top = true;
      if (bravoRx && bravoRx.test(ft)) o.bravo = true;
      if (e.end && e.ts && e.end - e.ts > 20 * 3600) {        // multi-day programmes: on every day they run
        const last = tsDate(e.end - 60), stop = addDays(e.d, 31);
        o.ongoing = last;
        days(addDays(e.d, 1), [last, stop, horizon].sort()[0]).forEach(d => { push(Object.assign({}, o, { d, tm: '' })); });
      }
    });
    // a desk-guide show whose listing the site cuts short (O, Mystère and MJ ONE list only about two weeks ahead) carries on
    // in its usual weekly pattern for two months past the guide month, marked "Usual schedule" so nobody quotes a date
    // without checking it. A show whose listing simply ends is never carried on: it may be closing.
    const CUT = ((D.events && D.events.cut) || []).map(c => ({ tk: toks(c[0]), pp: propOf(c[1]) }));
    if (gm && CUT.length) {
      const until = [addDays(gLast, 62), horizon].sort()[0];
      gIdx.forEach(gi => {
        if (!CUT.some(c => (sameName(c.tk, gi.tk) && propOk(c.pp, gi.pp)) || (c.pp.prop && c.pp.prop === gi.pp.prop && within(c.tk, gi.tk)))) return;
        const s = gi.s, after = gSeen[s.id] > gLast ? gSeen[s.id] : gLast, start = addDays(after, 1);
        days(start > from ? start : from, until).forEach(d => {
          const raw = (s.w || [])[(dow(d) + 6) % 7], tt = guideTimes(raw);
          if (!tt.length) return;
          push(Object.assign(base(), {
            k: 'g:' + s.id, gid: s.id, t: s.t, v: s.v, h: s.h, prop: gi.pp.prop || s.h, area: gi.pp.area, d,
            tm: tt.map(x => x.t).join(' & '), tents: tt.map(() => true), tent: true, usual: true, raw,
            cat: s.cat, age: s.age || '', top: true, bravo: true, fb: isFBVenue(s.v + ' ' + s.h),
            g: gWith(s.g, s.cat, s.age, s.t), tags: s.tags || [], u: s.u || '', src: 'Desk show guide · usual weekly schedule',
          }));
        });
      });
    }
    const drop = new Set();
    cRuns.forEach(r => { if (r.covered) r.made.forEach(o => { if (!o.real) drop.add(o.id); }); });
    // one event under two names from two sources ("Ella Langley: The Dandelion Tour" and "Ella Langley, Flatland Cavalry & Kassi Ashton";
    // three names for the Las Vegas Bowl): the same room, date and start time plus a shared name word is one listing
    const GENERIC = new Set(('tribute band party holiday christmas xmas brunch dinner comedy comedian magic music special edition event events ' +
      'celebration festival weekend friday saturday sunday monday tuesday wednesday thursday year years day night').split(' '));
    const slots = new Map(), reKey = new Map(), VS = /\bvs\.?\s/i;
    occ.forEach(o => {
      if (!o.tm || !o.v || drop.has(o.id) || o.d < from) return;      // desk entries (pushed first) absorb; only live listings are dropped
      const sk = o.d + '|' + o.tm.split(/\s*&\s*/)[0] + '|' + (o.prop || fold(o.v).replace(/[^a-z0-9]+/g, ' ').trim());
      const tk = toks(o.t).filter(w => w.length >= 4 && !/^\d+$/.test(w) && !GENERIC.has(w));
      const list = slots.get(sk) || [], p = o.k[0] === 's' && list.find(x => x.tk.some(w => tk.includes(w)));
      if (!p) { list.push({ o, tk }); slots.set(sk, list); return; }
      absorb(p.o, { u: o.u, tmu: o.tmu, desc: o.desc, vc: o.vc, lp: o.lp, lps: o.lps, fs: o.fs, buzz: o.buzz, new: o.isNew, major: o.major, fb: o.fb, tm: o.tm, src: o.src, also: o.srcs }, [], []);
      if (p.o.guess && !o.guess) Object.assign(p.o, { cat: o.cat, g: o.g, age: o.age || p.o.age, guess: false });
      p.o.aka = uniq((p.o.aka || []).concat(o.t));
      if (VS.test(o.t) && !VS.test(p.o.t)) { p.o.aka.push(p.o.t); p.o.t = o.t; }      // the listing that names the teams wins
      p.o.aka = p.o.aka.filter(x => x !== p.o.t);
      p.tk = uniq(p.tk.concat(tk));
      drop.add(o.id);
      if (o.k !== p.o.k) reKey.set(o.k, p.o.k);
    });
    const all = occ.filter(o => !drop.has(o.id) && o.d >= from);
    if (reKey.size) all.forEach(o => { if (reKey.has(o.k)) o.k = reKey.get(o.k); });
    // a listing for a desk-noted show on a night the desk did not list still belongs on the same card
    const cKeys = new Set(all.filter(o => o.k[0] === 'c').map(o => o.k.slice(2)));
    all.forEach(o => { if (o.k[0] === 's' && cKeys.has(o.k.slice(2))) o.k = 'c:' + o.k.slice(2); });
    all.forEach(o => {                // guest types: on-property for first stays, romance for proposals, never kids at 18+/21+
      let g = normG(o.g);
      if (o.fb) g.push('access');                        // on property: no cab, no long walk
      if (o.area === 'Downtown' && !o.fb) g.push('veteran');
      if (/18\+|21\+/.test(o.age || '')) g = g.filter(k => k !== 'family' && k !== 'teens');
      // New Year's Eve parties are for grown-ups; fireworks, hockey and the cactus garden stay family-friendly
      if (/new year|countdown|\bnye\b/i.test(o.t) && !o.fb && !/fireworks|knights|ethel m|cactus|america'?s party|family|kids/i.test(o.t)) g = g.filter(k => k !== 'family' && k !== 'teens');
      o.g = uniq(g);
    });

    // 4 · times, counts and the sell-out estimate
    const dates = {};
    all.forEach(o => {
      o.times = splitTimes(o.tm); o.mins = mins(o.tm);
      (dates[o.k] = dates[o.k] || new Set()).add(o.d);
    });
    const cnt = {}; Object.keys(dates).forEach(k => { cnt[k] = dates[k].size; });
    // "just announced" means a new limited run, not fresh dates for a show that plays all year
    all.forEach(o => { if (o.isNew && (cnt[o.k] > 6 || o.cat === 'attraction')) o.isNew = false; score(o, cnt); });

    BR.occ = all;
    BR.byId = new Map(all.map(o => [o.id, o]));
    BR.byKey = new Map();
    all.slice().sort(byTime).forEach(o => { if (!BR.byKey.has(o.k)) BR.byKey.set(o.k, []); BR.byKey.get(o.k).push(o); });
    // guest types a place earns from its own tags, so every guest-type chip finds good matches
    const enrich = (x, rules) => {
      if (x._g) return; x._g = 1;
      const s = [(x.tags || []).join(' '), (x.known || []).join(' '), (x.cuisine || []).join(' '), x.n, x.kind, x.cat].join(' ');
      let g = (x.g || []).slice();
      rules.forEach(([rx, add]) => { if (rx.test(s)) g = g.concat(add); });
      if (x.fb) g.push('access');
      x.g = uniq(normG(g));
    };
    const DIN_G = [
      [/views|rooftop|revolving|glass dome|photo|neon|Lake of Dreams|fountain/i, ['photo', 'romance']],
      [/sports.bar|watch the game|UFC|football/i, ['sports', 'guys']],
      [/romantic|proposal|special.occasion|celebration|date night/i, ['anniversary', 'newlyweds', 'engaged']],
      [/healthy|smoothies|wellness/i, ['active', 'relax']],
      [/tasting.menu|michelin|celebrity.chef|omakase|caviar|fine dining/i, ['foodie', 'vip']],
      [/quick|food hall|foodhall|casual|budget|cheap eats|good value|24.hours|burgers|pizza|tacos/i, ['budget']],
      [/buffet/i, ['family', 'group', 'first-timer', 'access']],
      [/classic.vegas|iconic|Rat Pack|1950s|old.school|tableside|supper/i, ['first-timer', 'veteran', 'couple-older']],
      [/live.music|piano|jazz/i, ['music']],
      [/brunch|bottomless|endless Champagne/i, ['ladies', 'bachelorette', 'group']],
      [/cafe|coffee|bakery|pastry|food hall|foodhall/i, ['access', 'family']],
      [/speakeasy|hidden|tiki/i, ['veteran']],
      [/drag/i, ['lgbtq']],
    ];
    const ATT_G = [
      [/views|photo|light|iconic|garden|\bsign\b|fountain|wheel|neon|art/i, ['photo']],
      [/\bfree\b/i, ['budget']],
      [/spa|pool|massage|hydrotherapy|wellness/i, ['relax']],
      [/museum|history|exhibit|art\b|science/i, ['culture', 'access']],
      [/hiking|golf|zipline|climb|kayak|bowling|laser tag|go-karts|ski/i, ['active']],
      [/thrill|coaster|SkyJump|zipline|supercars|shooting|helicopter/i, ['thrill']],
      [/wedding|vow|chapel/i, ['engaged', 'newlyweds', 'romance']],
      [/shopping|outlet|luxury/i, ['ladies', 'vip']],
    ];
    ((D.dining && D.dining.items) || []).forEach(r => enrich(r, DIN_G));
    ((D.attractions && D.attractions.items) || []).forEach(a => enrich(a, ATT_G));
    BR.attrById = new Map(((D.attractions && D.attractions.items) || []).map(a => [a.id, a]));
    BR.dinById = new Map(((D.dining && D.dining.items) || []).map(r => [r.id, r]));
    BR.guideById = new Map(G.map(s => [s.id, s]));
    BR.builtFor = T;
  };

  /* ---------- filters ---------- */
  const isAdult = o => o.cat === 'adult' || o.cat === 'nightlife' || o.cat === 'dayclub' || /18\+|21\+/.test(o.age || '');
  const isFamily = o => !isAdult(o) && !/1[3-7]\+/.test(o.age || '') &&
    ((o.g || []).includes('family') || (['sports', 'holiday', 'magic', 'cirque', 'attraction'].includes(o.cat) && !(o.cat === 'holiday' && /new year|countdown|\bnye\b/i.test(o.t))) || /^(all|[0-9]\+|1[0-2]\+)$/i.test(o.age || ''));
  const priceLevel = p => !p || /free/i.test(p) ? 0 : (String(p).match(/\$/g) || []).length;
  function guestOk(g, F) {
    if (!F.guests.size) return true;
    g = g || [];
    return F.gAll ? [...F.guests].every(x => g.includes(x)) : g.some(x => F.guests.has(x));
  }
  BR.passEv = function (o, F) {
    if (o.d < F.from || o.d > F.to) return false;
    if (F.fb && !o.fb) return false;
    if (F.top && !o.top && !o.fb) return false;
    if (F.bravo && !o.bravo) return false;
    if (F.cat && o.cat !== F.cat) return false;
    if (F.prop && o.prop !== F.prop) return false;
    if (F.area && o.area !== F.area) return false;
    if (F.age === 'family' && !isFamily(o)) return false;
    if (F.age === 'noadult' && isAdult(o)) return false;
    if (F.age === 'adult' && !isAdult(o)) return false;
    return guestOk(o.g, F);
  };
  const placeProp = x => x.fb ? 'Fontainebleau' : (propOf(x.h, x.n).prop || x.h || '');
  BR.placeProp = placeProp;
  BR.passPlace = function (x, F) {          // attractions and dining
    if (F.fb && !x.fb) return false;
    if (F.top && !x.top && !x.fb) return false;
    if (F.bravo && !x.bravo) return false;
    if (F.area && x.area !== F.area) return false;
    if (F.prop && placeProp(x) !== F.prop) return false;
    if (F.price !== '' && priceLevel(x.price) !== +F.price) return false;
    const adult = /18\+|21\+/.test(x.age || '') || x.kind === 'nightclub' || x.kind === 'dayclub';
    if ((F.age === 'family' || F.age === 'noadult') && adult) return false;
    if (F.age === 'family' && !(x.g || []).includes('family') && !/^all$/i.test(x.age || '')) return false;
    if (F.age === 'adult' && !adult) return false;
    return guestOk(x.g, F);
  };

  /* ---------- order ---------- */
  const cmpD = (a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0;
  function byRisk(a, b) { return (b.fb - a.fb) || (b.score - a.score) || cmpD(a, b) || (a.mins - b.mins) || a.t.localeCompare(b.t); }
  function byTime(a, b) { return cmpD(a, b) || (a.mins - b.mins) || (b.fb - a.fb) || (b.score - a.score) || a.t.localeCompare(b.t); }
  function byAZ(a, b) { return a.t.localeCompare(b.t) || cmpD(a, b) || (a.mins - b.mins); }
  BR.sorter = () => BR.F && BR.F.sort === 'time' ? byTime : BR.F && BR.F.sort === 'az' ? byAZ : byRisk;
  BR.groups = function (list) {           // one entry per show, carrying every date it plays
    const m = new Map();
    list.forEach(o => {
      let g = m.get(o.k);
      if (!g) m.set(o.k, g = { k: o.k, occ: [], best: o, fb: o.fb });
      g.occ.push(o);
      if (o.score > g.best.score) g.best = o;
      if (o.fb) g.fb = true;
    });
    const out = [...m.values()];
    out.forEach(g => g.occ.sort(byTime));
    return out;
  };
  BR.groupSort = (a, b) => (b.fb - a.fb) || (b.best.score - a.best.score) || cmpD(a.occ[0], b.occ[0]) || a.best.t.localeCompare(b.best.t);

  /* ---------- places: open on a given day? ---------- */
  BR.openOn = function (x, d) {
    if (x.season && (d < x.season.from || d > x.season.to)) return { open: false, why: 'Season ' + fmtShort(x.season.from) + ' – ' + fmtShort(x.season.to) };
    if (x.days) {
      const list = String(x.days).split(',').map(s => s.trim().toLowerCase());
      if (!list.includes(WD[dow(d)].toLowerCase())) return { open: false, why: 'Closed ' + WD[dow(d)] + 's' };
    }
    return { open: true, why: '' };
  };

  /* ---------- holidays and city moments shown on the calendar ---------- */
  const HOL_MD = { '12-24': 'Christmas Eve', '12-25': 'Christmas', '12-31': "New Year's Eve", '01-01': "New Year's Day", '02-14': "Valentine's Day", '03-17': "St. Patrick's Day", '05-05': 'Cinco de Mayo', '07-04': 'Independence Day', '10-31': 'Halloween' };
  const HOL_D = { '2026-11-26': 'Thanksgiving', '2027-01-18': 'MLK Day', '2027-02-06': 'Lunar New Year', '2027-02-15': "Presidents' Day", '2027-03-28': 'Easter', '2027-05-09': "Mother's Day", '2027-05-31': 'Memorial Day' };
  BR.holiday = d => HOL_D[d] || HOL_MD[d.slice(5)] || '';

  /* ---------- data ---------- */
  async function getJSON(name) {
    const r = await fetch('data/' + name, { cache: 'no-cache' });
    if (!r.ok) throw new Error(name + ' → HTTP ' + r.status);
    return r.json();
  }
  BR.load = async function () {
    const names = ['config', 'events', 'news', 'guide', 'curated', 'attractions', 'dining', 'health', 'vegascom', 'youtube', 'transit'];
    const res = await Promise.allSettled(names.map(n => getJSON(n + '.json')));
    const D = {}; BR.loadErrors = [];
    res.forEach((r, i) => {
      D[names[i]] = r.status === 'fulfilled' ? r.value : null;
      if (r.status !== 'fulfilled' && names[i] !== 'transit') { BR.loadErrors.push(names[i]); console.warn('BleauRadar: could not load', names[i], r.reason); }
    });
    // a place the desk file marks closed stays in the file with its reason but never reaches the page; BR.CLOSED keeps
    // the names and reasons, so a search for one says why it is not there
    BR.CLOSED = [];
    ['dining', 'attractions'].forEach(n => { if (D[n] && Array.isArray(D[n].items)) {
      D[n].items.forEach(x => { if (x.closed) BR.CLOSED.push({ n: x.n, h: x.h || '', why: String(x.closed) }); });
      D[n].items = D[n].items.filter(x => !x.closed);
    } });
    BR.D = D;
    return D;
  };

  Object.assign(BR, {
    TZ, esc, safeUrl, fold, uniq, pad, iso, addDays, dow, diffDays, days, monthEnd, WD, MO, fmtDay, fmtShort, fmtChip, fmtLong, fmtMonth,
    lvParts, today, tsDate, tsTime, rangeTxt, mins, to24, to12, splitTimes, guideTimes, isFBVenue, propOf, PROPS, AREAS,
    CATS, CAT_LABEL, GUESTS, GUEST_LABEL, GUEST_DEF, normG, catLabel: c => CAT_LABEL[c] || 'Event', isAdult, isFamily, priceLevel, byRisk, byTime, byAZ,
  });
})(window.BR);
