/* BleauRadar · itin.js — the guest itinerary: build it, then print it, email it,
   save it as an image or as a calendar file.  Kept on this computer only. */
'use strict';
(function (BR) {
  const KEY = 'br.itin.v1';
  const { esc } = BR;
  const $ = s => document.querySelector(s);
  const blank = () => ({ guest: '', party: 2, from: '', to: '', notes: '', items: [] });
  BR.itin = blank();
  BR.itinLoad = function () {
    try { const x = JSON.parse(localStorage.getItem(KEY) || 'null'); if (x && Array.isArray(x.items)) BR.itin = Object.assign(blank(), x); } catch (e) { /* private window */ }
  };
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(BR.itin)); } catch (e) { /* private window */ }
    $('#itin-count').textContent = BR.itin.items.length;
  }
  const sortItems = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.time || '') < (b.time || '') ? -1 : (a.time || '') > (b.time || '') ? 1 : 0;
  function byDay() {
    const m = new Map();
    BR.itin.items.slice().sort(sortItems).forEach(x => { if (!m.has(x.date)) m.set(x.date, []); m.get(x.date).push(x); });
    return [...m.entries()];
  }
  const desk = () => { const d = (BR.D && BR.D.config && BR.D.config.desk) || {}; return { name: d.name || 'Concierge', phone: d.phone || '', email: d.email || '', hours: d.hours || '' }; };
  const stayTxt = () => {
    const it = BR.itin; if (!it.from) return '';
    if (!it.to || it.from === it.to) return BR.fmtLong(it.from);
    const a = BR.fmtLong(it.from);
    return (it.from.slice(0, 4) === it.to.slice(0, 4) ? a.replace(/, \d{4}$/, '') : a) + ' – ' + BR.fmtLong(it.to);
  };
  const needItems = () => { if (BR.itin.items.length) return false; BR.toast('Add something to the itinerary first'); return true; };

  /* ---------- adding ---------- */
  BR.itemFromOcc = o => ({ kind: 'event', title: o.t, venue: BR.venueTxt(o), url: BR.safeUrl(o.u), fb: !!o.fb, top: !!o.top });
  BR.itemFromAttr = a => ({ kind: 'attraction', title: a.n, venue: BR.uniq([a.h && a.h !== a.n ? a.h : '', a.area].filter(Boolean)).join(' · '), url: BR.safeUrl(a.u), fb: !!a.fb, top: !!a.top });
  BR.itemFromDin = r => ({ kind: 'dining', title: r.n, venue: [r.h && r.h !== r.n ? r.h : '', r.area !== r.h ? r.area : ''].filter(Boolean).join(' · '), url: BR.safeUrl(r.u), fb: !!r.fb, top: !!r.top });
  BR.itinAdd = function (item) {
    if (!item.date) { BR.toast('Pick a date first'); return; }
    const it = BR.itin;
    item.id = 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    item.note = item.note || ''; item.time = item.time || '';
    it.items.push(item);
    if (!it.from || item.date < it.from) it.from = item.date;
    if (!it.to || item.date > it.to) it.to = item.date;
    save(); BR.renderItin();
    BR.toast('Added to the itinerary: ' + item.title);
  };
  BR.pickAdd = function (item, opt) {
    const times = opt.times || [];
    BR.openModal('<div class="m-head ' + (item.fb ? 'fb' : item.top ? 'top' : '') + '"><div class="eyebrow">Add to the itinerary</div><h3>' + esc(item.title) + '</h3><div class="m-venue">' + esc(item.venue || '') + '</div></div>' +
      '<form class="pick" id="pick"><label>Date <input type="date" name="d" value="' + esc(opt.date || '') + '"' + (opt.fixedDate ? ' readonly' : '') + ' required></label>' +
      (times.length > 1 ? '<label>Show time <select name="t">' + times.map(t => '<option value="' + esc(BR.to24(t)) + '">' + esc(t) + '</option>').join('') + '</select></label>'
        : '<label>Time <input type="time" name="t" step="900" value="' + esc(opt.time || '') + '"></label>') +
      '<label class="full">Note for the guest <input type="text" name="n" placeholder="Seats, confirmation number, dress code, meeting point…"></label>' +
      '<div class="full pick-acts"><button type="submit" class="btn gold">' + BR.icon('plus') + 'Add to itinerary</button><button type="button" class="btn ghost" data-act="close">Cancel</button></div></form>', 'small');
    $('#pick').addEventListener('submit', ev => {
      ev.preventDefault();
      const f = ev.target.elements;
      BR.itinAdd(Object.assign({}, item, { date: f.namedItem('d').value, time: f.namedItem('t').value, note: f.namedItem('n').value.trim() }));
      BR.closeModal();
    });
  };

  /* ---------- the drawer ---------- */
  BR.renderItin = function (fillMeta) {
    const it = BR.itin;
    $('#itin-count').textContent = it.items.length;
    if (fillMeta) {
      $('#it-guest').value = it.guest || ''; $('#it-party').value = it.party || '';
      $('#it-from').value = it.from || ''; $('#it-to').value = it.to || ''; $('#it-notes').value = it.notes || '';
    }
    const days = byDay();
    $('#it-list').innerHTML = days.length ? days.map(([d, items]) => '<div class="it-day"><h4>' + esc(BR.fmtLong(d)) +
      (BR.holiday(d) ? ' <span class="hol">' + esc(BR.holiday(d)) + '</span>' : '') + '</h4>' + items.map(x =>
        '<div class="it-item' + (x.fb ? ' fb' : x.top ? ' top' : '') + '" data-iid="' + esc(x.id) + '"><input type="time" step="900" value="' + esc(x.time || '') + '" data-f="time" aria-label="Time">' +
        '<div class="it-main"><div class="it-t">' + esc(x.title) + '</div><div class="it-v">' + esc(x.venue || '') + '</div>' +
        '<input type="text" class="it-note" value="' + esc(x.note || '') + '" data-f="note" placeholder="Note: seats, confirmation #, dress code…"></div>' +
        '<div class="it-acts"><input type="date" value="' + esc(x.date) + '" data-f="date" aria-label="Date"><button type="button" class="ic" data-act="it-del" title="Remove" aria-label="Remove">' +
        BR.icon('x') + '</button></div></div>').join('') + '</div>').join('')
      : BR.empty('Nothing here yet. Use the <b>+</b> on any show, restaurant or activity to build the guest’s plan, or add your own line below.');
  };
  BR.itinOpen = function () {
    const it = BR.itin;
    if (!it.from) { it.from = BR.F.from; it.to = BR.F.to; save(); }
    BR.renderItin(true);
    const d = $('#itin'); d.classList.add('open'); d.setAttribute('aria-hidden', 'false'); $('#scrim').hidden = false;
    $('#it-custom').elements.namedItem('cd').value = it.from || BR.F.from;
    setTimeout(() => $('#it-guest').focus(), 60);
  };
  BR.itinClose = function () { const d = $('#itin'); d.classList.remove('open'); d.setAttribute('aria-hidden', 'true'); $('#scrim').hidden = true; };
  const rowItem = el => { const row = el.closest('[data-iid]'); return row && BR.itin.items.find(x => x.id === row.dataset.iid); };
  BR.itinWire = function () {
    const meta = { 'it-guest': 'guest', 'it-party': 'party', 'it-from': 'from', 'it-to': 'to', 'it-notes': 'notes' };
    Object.keys(meta).forEach(id => $('#' + id).addEventListener('input', e => {
      BR.itin[meta[id]] = id === 'it-party' ? Math.max(0, parseInt(e.target.value, 10) || 0) : e.target.value; save();
    }));
    const list = $('#it-list');
    list.addEventListener('input', e => { if (e.target.dataset.f !== 'note') return; const x = rowItem(e.target); if (x) { x.note = e.target.value; save(); } });
    list.addEventListener('change', e => {
      const f = e.target.dataset.f; if (f !== 'time' && f !== 'date') return;
      const x = rowItem(e.target); if (!x || (f === 'date' && !e.target.value)) return;
      x[f] = e.target.value; save(); BR.renderItin();
    });
    list.addEventListener('click', e => {
      const b = e.target.closest('[data-act="it-del"]'); if (!b) return;
      const x = rowItem(b); if (!x) return;
      BR.itin.items = BR.itin.items.filter(y => y !== x); save(); BR.renderItin();
    });
    $('#it-custom').addEventListener('submit', e => {
      e.preventDefault();
      const f = e.target.elements, title = f.namedItem('ct').value.trim();
      if (!title) { f.namedItem('ct').focus(); return; }
      BR.itinAdd({ kind: 'custom', title, venue: f.namedItem('cv').value.trim(), date: f.namedItem('cd').value || BR.itin.from || BR.F.from, time: f.namedItem('ctm').value, url: '' });
      f.namedItem('ct').value = ''; f.namedItem('cv').value = ''; f.namedItem('ctm').value = '';
    });
    $('#itin-open').addEventListener('click', BR.itinOpen);
    $('#itin-close').addEventListener('click', BR.itinClose);
    $('#scrim').addEventListener('click', BR.itinClose);
    $('#it-print').addEventListener('click', BR.itinPrint);
    $('#it-png').addEventListener('click', BR.itinPNG);
    $('#it-ics').addEventListener('click', BR.itinICS);
    $('#it-copy').addEventListener('click', BR.itinCopy);
    $('#it-mail').addEventListener('click', BR.itinMail);
    $('#it-clear').addEventListener('click', BR.itinClear);
  };
  BR.itinClear = function () {
    const n = BR.itin.items.length;
    if (!n && !BR.itin.guest) return;
    if (!confirm('Start a new itinerary? This clears ' + n + ' item' + (n === 1 ? '' : 's') + ' and the guest details.')) return;
    BR.itin = blank(); save(); BR.renderItin(true);
  };

  /* ---------- exports ---------- */
  BR.itinText = function () {
    const it = BR.itin, dk = desk(), S = BR.settings || {}, L = ['YOUR LAS VEGAS ITINERARY' + (it.guest ? ' · ' + it.guest : '')];
    const stay = stayTxt(); if (stay) L.push(stay + (it.party ? ' · party of ' + it.party : ''));
    if (it.notes) L.push('', it.notes);
    byDay().forEach(([d, items]) => {
      L.push('', BR.fmtLong(d).toUpperCase());
      items.forEach(x => {
        L.push('  ' + (x.time ? BR.to12(x.time) : 'Anytime') + '  ·  ' + x.title + (x.venue ? ' — ' + x.venue : ''));
        if (x.note) L.push('      ' + x.note);
        if (x.url) L.push('      ' + x.url);
      });
    });
    L.push('', '—', (S.name ? S.name + ' · ' : '') + dk.name, [dk.phone, dk.email].filter(Boolean).join(' · '));
    return L.join('\n');
  };
  function sheetHtml() {
    const it = BR.itin, dk = desk(), S = BR.settings || {};
    return '<div class="ps"><div class="ps-h"><div class="ps-eyebrow">Concierge itinerary</div><h1>' + esc(it.guest || 'Your Las Vegas Itinerary') + '</h1><div class="ps-stay">' +
      esc(stayTxt()) + (it.party ? ' · party of ' + esc(it.party) : '') + '</div></div>' + (it.notes ? '<p class="ps-notes">' + esc(it.notes) + '</p>' : '') +
      byDay().map(([d, items]) => '<section class="ps-day"><h2>' + esc(BR.fmtLong(d)) + '</h2>' + items.map(x => '<div class="ps-item' + (x.fb ? ' fb' : '') + '"><div class="ps-time">' +
        esc(x.time ? BR.to12(x.time) : 'Anytime') + '</div><div><div class="ps-t">' + esc(x.title) + '</div>' + (x.venue ? '<div class="ps-v">' + esc(x.venue) + '</div>' : '') +
        (x.note ? '<div class="ps-n">' + esc(x.note) + '</div>' : '') + (x.url ? '<div class="ps-u">' + esc(x.url) + '</div>' : '') + '</div></div>').join('') + '</section>').join('') +
      '<div class="ps-f"><b>' + esc((S.name ? S.name + ' · ' : '') + dk.name) + '</b><br>' + esc([dk.phone, dk.email, dk.hours].filter(Boolean).join(' · ')) + '</div></div>';
  }
  BR.itinPrint = function () {
    if (needItems()) return;
    $('#print-sheet').innerHTML = sheetHtml();
    document.body.classList.add('printing-itin');
    const done = () => { document.body.classList.remove('printing-itin'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(() => window.print(), 60);
  };
  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  const fileBase = () => 'Itinerary' + (BR.itin.guest ? '-' + BR.itin.guest.replace(/[^\w]+/g, '-').replace(/^-+|-+$/g, '') : '') + (BR.itin.from ? '-' + BR.itin.from : '');
  BR.itinPNG = async function () {
    if (needItems()) return;
    try { await document.fonts.ready; } catch (e) { /* fall back to system fonts */ }
    const it = BR.itin, dk = desk(), S = BR.settings || {};
    const W = 1080, P = 72, inner = W - P * 2, serif = '"Bodoni Moda", Georgia, serif', sans = '"Nunito Sans", "Segoe UI", Arial, sans-serif';
    const c = document.createElement('canvas'), x = c.getContext('2d'), ops = [];
    let y = 0;
    const wrap = (t, font, width) => {
      x.font = font; const lines = []; let line = '';
      String(t).split(/\s+/).forEach(w => { const s = line ? line + ' ' + w : w; if (x.measureText(s).width > width && line) { lines.push(line); line = w; } else line = s; });
      if (line) lines.push(line); return lines;
    };
    const text = (t, font, color, left, width, lh, gap) => { wrap(t, font, width).forEach(l => { ops.push({ k: 't', t: l, font, color, x: left, y: y + lh * 0.78 }); y += lh; }); y += gap || 0; };
    const head = 250;
    ops.push({ k: 'r', x: 0, y: 0, w: W, h: head, c: '#041021' }, { k: 'r', x: 0, y: head - 5, w: W, h: 5, c: '#CDBA82' });
    y = 62;
    text('CONCIERGE ITINERARY', '800 19px ' + sans, '#CDBA82', P, inner, 28, 12);
    text(it.guest || 'Your Las Vegas Itinerary', '500 50px ' + serif, '#FFFFFF', P, inner, 60, 8);
    text(stayTxt() + (it.party ? ' · party of ' + it.party : ''), '600 23px ' + sans, '#C9D2E3', P, inner, 32, 0);
    y = Math.max(y, head) + 44;
    if (it.notes) text(it.notes, 'italic 400 23px ' + sans, '#4A5568', P, inner, 33, 24);
    byDay().forEach(([d, items]) => {
      text(BR.fmtLong(d), '600 33px ' + serif, '#041021', P, inner, 44, 8);
      ops.push({ k: 'r', x: P, y, w: 84, h: 3, c: '#82754A' }); y += 24;
      items.forEach(i => {
        const y0 = y, L = P + 168, w = inner - 168;
        ops.push({ k: 't', t: i.time ? BR.to12(i.time) : 'Anytime', font: '800 22px ' + sans, color: '#82754A', x: P, y: y + 27 });
        text(i.title, '800 26px ' + sans, '#0B1E3A', L, w, 35, 0);
        if (i.venue) text(i.venue, '400 21px ' + sans, '#5B6575', L, w, 30, 0);
        if (i.note) text(i.note, 'italic 400 21px ' + sans, '#2A3445', L, w, 30, 0);
        if (i.fb) ops.push({ k: 'r', x: P - 24, y: y0 + 6, w: 5, h: y - y0 - 6, c: '#CDBA82' });
        y += 22;
      });
      y += 18;
    });
    ops.push({ k: 'r', x: P, y, w: inner, h: 1, c: '#D9CBA0' }); y += 30;
    text((S.name ? S.name + ' · ' : '') + dk.name, '800 21px ' + sans, '#041021', P, inner, 30, 0);
    text([dk.phone, dk.email, dk.hours].filter(Boolean).join(' · '), '400 20px ' + sans, '#5B6575', P, inner, 30, 0);
    y += 48;
    c.width = W; c.height = Math.ceil(y);
    x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, W, c.height);
    ops.forEach(o => { if (o.k === 'r') { x.fillStyle = o.c; x.fillRect(o.x, o.y, o.w, o.h); } else { x.font = o.font; x.fillStyle = o.color; x.fillText(o.t, o.x, o.y); } });
    c.toBlob(b => { if (b) { download(b, fileBase() + '.png'); BR.toast('Image saved: attach it to the guest email or text'); } }, 'image/png');
  };
  const VTZ = ['BEGIN:VTIMEZONE', 'TZID:America/Los_Angeles', 'BEGIN:DAYLIGHT', 'TZOFFSETFROM:-0800', 'TZOFFSETTO:-0700', 'TZNAME:PDT', 'DTSTART:19700308T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU', 'END:DAYLIGHT', 'BEGIN:STANDARD', 'TZOFFSETFROM:-0700', 'TZOFFSETTO:-0800', 'TZNAME:PST', 'DTSTART:19701101T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU', 'END:STANDARD', 'END:VTIMEZONE'];
  const icsEsc = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  const icsFold = line => { const out = []; let s = line; while (s.length > 73) { out.push(s.slice(0, 73)); s = ' ' + s.slice(73); } out.push(s); return out.join('\r\n'); };
  const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  function icsEvent(o) {
    const L = ['BEGIN:VEVENT', 'UID:' + o.uid, 'DTSTAMP:' + stamp()];
    if (o.time) {
      const p = o.time.split(':').map(Number), end = p[0] * 60 + p[1] + (o.mins || 120), ed = BR.addDays(o.date, Math.floor(end / 1440)), em = end % 1440;
      L.push('DTSTART;TZID=America/Los_Angeles:' + o.date.replace(/-/g, '') + 'T' + BR.pad(p[0]) + BR.pad(p[1]) + '00',
        'DTEND;TZID=America/Los_Angeles:' + ed.replace(/-/g, '') + 'T' + BR.pad(Math.floor(em / 60)) + BR.pad(em % 60) + '00');
    } else {
      L.push('DTSTART;VALUE=DATE:' + o.date.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + BR.addDays(o.date, 1).replace(/-/g, ''));
    }
    L.push(icsFold('SUMMARY:' + icsEsc(o.title)));
    if (o.location) L.push(icsFold('LOCATION:' + icsEsc(o.location)));
    if (o.desc) L.push(icsFold('DESCRIPTION:' + icsEsc(o.desc)));
    if (o.url) L.push(icsFold('URL:' + o.url));
    L.push('END:VEVENT');
    return L;
  }
  BR.icsDownload = function (events, name) {
    const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BleauRadar//Concierge Assist//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH']
      .concat(VTZ, ...events.map(icsEvent), ['END:VCALENDAR']).join('\r\n') + '\r\n';
    download(new Blob([body], { type: 'text/calendar;charset=utf-8' }), name);
  };
  BR.itinICS = function () {
    if (needItems()) return;
    const dk = desk();
    BR.icsDownload(BR.itin.items.map(x => ({
      uid: x.id + '@bleauradar', title: x.title, location: [x.venue, 'Las Vegas, NV'].filter(Boolean).join(', '),
      desc: [x.note, x.url, 'Questions: ' + [dk.name, dk.phone].filter(Boolean).join(' ')].filter(Boolean).join('\n'), url: x.url, date: x.date, time: x.time,
    })), fileBase() + '.ics');
    BR.toast('Calendar file saved: it opens in Outlook, Google and Apple calendars');
  };
  BR.itinCopy = async function () {
    if (needItems()) return;
    const t = BR.itinText();
    try { await navigator.clipboard.writeText(t); BR.toast('Itinerary copied: paste it into an email or a text'); }
    catch (e) {
      const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); BR.toast('Itinerary copied'); } catch (e2) { BR.toast('This browser blocked copying'); }
      ta.remove();
    }
  };
  BR.itinMail = function () {
    if (needItems()) return;
    const it = BR.itin, subj = 'Your Las Vegas itinerary' + (it.guest ? ' · ' + it.guest : '') + (it.from ? ' · ' + BR.rangeTxt(it.from, it.to) : '');
    const href = 'mailto:?subject=' + encodeURIComponent(subj) + '&body=' + encodeURIComponent(BR.itinText());
    if (href.length > 1900) BR.toast('Long itinerary: if the email looks cut off, use Copy text and paste it in');
    location.href = href;
  };
})(window.BR);
