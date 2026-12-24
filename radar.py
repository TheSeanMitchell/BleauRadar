#!/usr/bin/env python3
"""
BleauRadar data bot - builds the live data behind the concierge site.

  data/events.json   every Las Vegas event we can find: shows, concerts, sports, clubs and dayclubs,
                     Fontainebleau's own events calendar, Ticketmaster (optional key), plus "going on sale soon"
  data/news.json     Las Vegas-only news, Fontainebleau first
  data/health.json   how the last build went, source by source
  data/seen.json     when each event was first seen (drives "Just announced")
  data/newscheck.json  where each Google News story really leads and the date its own page gives

It reuses Party Portal's proven Las Vegas scrapers: ppengine.py is Party Portal's bot.py, unchanged.
Standard library only (Python 3.8+). Nothing is ever invented: when a source fails, the last good file stays.

Optional secret: TICKETMASTER_API_KEY (free key from developer.ticketmaster.com) adds Ticketmaster's
official event links, prices and on-sale times.
"""
import os
import re
import sys
import base64
import email.utils
import hashlib
import json
import time
import html as htmllib
import urllib.request
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ROOT)
import ppengine as pp  # noqa: E402  (Party Portal's engine)

DATA = os.path.join(ROOT, "data")
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
      "Chrome/126.0 Safari/537.36")
HORIZON_DAYS = 200
NOW = int(time.time())
STATS, ERRORS = {}, {}

# BleauRadar wants every date of every show, not Party Portal's "next 3 dates" summary, and a longer horizon.
pp.LV_HORIZON_DAYS = 180
pp.LV_CV_MAX_PAGES = 5
pp._lv_squash_nightly = lambda evs, now: evs

# More Concerts.Vegas listings: rooms with their own page (Voltaire's neighbours at the Venetian and Palazzo theatres,
# the Chelsea, Westgate's International Theater, Harrah's Cabaret, the V Theater rooms, Mystere, the clubs), resort
# listings the engine never read (Planet Hollywood, Caesars Palace) and the cross-venue show and club guides.
CV_MORE = [   # each checked 12 Dec 2026 to list its own room's events (pages that only repeat a resort listing are left out)
    "venue/o-theater-bellagio/", "venue/mystere-theatre-at-treasure-island-las-vegas/",
    "venue/jabbawockeez-theater-at-the-mgm-grand/", "venue/the-underground-theater-at-mgm-grand/",
    "venue/magic-mike-theater-at-sahara-hotel-casino/", "venue/laugh-factory-at-horseshoe-las-vegas/",
    "venue/x-rocks-theater-at-horseshoe-las-vegas/", "venue/flamingo-showroom-at-flamingo-las-vegas/",
    "venue/rio-showroom-at-rio-las-vegas-events/", "venue/v-theater-planet-hollywood-resort-casino/",
    "venue/v1-v-theater-planet-hollywood-resort-casino/", "venue/v2-v-theater-upstairs-showroom-planet-hollywood-resort-casino/",
    "venue/v3-v-theater-planet-hollywood-resort-casino/", "venue/the-dragon-room-at-stratosphere-las-vegas/",
    "venue/wiseguys-comedy-cafe-town-square/", "venue/modern-showrooms-at-alexis-park/",
    "venue/pegasus-showroom-at-alexis-park/", "venue/the-chelsea-at-the-cosmopolitan-of-las-vegas-events/",
    "venue/the-theatre-at-resorts-world-las-vegas-events/", "venue/nicholas-j-horn-theatre/",
    "venue/xs-nightclub-at-wynn-las-vegas/", "venue/omnia-las-vegas-at-caesars-palace/",
    "planet-hollywood/", "shows/caesars-palace/", "nightclubs/", "dj-schedule/",
    # a show's own page reaches further than its room's page when the room hosts several shows (checked 12 Dec 2026)
    "tickets/dita-von-teese/", "tickets/atomic-saloon-show/", "tickets/thunder-from-down-under/",
    "tickets/tournament-of-kings/", "tickets/x-burlesque/", "tickets/x-rocks-sexy-revue/",
    "tickets/wow-the-vegas-spectacular/", "tickets/vegas-the-show/", "tickets/mj-live-michael-jackson-tribute/",
    "tickets/mac-king-comedy-magic-show/", "tickets/shin-lim/", "tickets/steve-falcons-comedy-hypnosis-hour/",
    "tickets/cirque-du-soleil-michael-jackson-one/", "tickets/the-nutcracker/", "tickets/l8nite/",
]
for _p in CV_MORE:
    if _p not in pp.LV_CV_PAGES:
        pp.LV_CV_PAGES.append(_p)
# 13 Dec 2026: Concerts.Vegas moved to a new site and renamed these pages (the old addresses answer 404). Its pages now
# hold about 20 dates and load the rest in the browser, so later dates come from the last good read (see the guard in main).
CV_RENAMED = {"venue/t-mobile-arena-events/": "venue/t-mobile-arena/",
              "venue/mgm-grand-garden-arena-events/": "venue/mgm-grand-garden-arena/",
              "venue/las-vegas-festival-grounds-events/": "venue/las-vegas-festival-grounds/",
              "venue/las-vegas-motor-speedway-events/": "venue/las-vegas-motor-speedway/",
              "venue/colosseum-events/": "venue/the-colosseum-at-caesars-palace/",
              "venue/penn-teller-theater-at-rio-las-vegas/": "venue/penn-and-teller-theater-at-rio-las-vegas/",
              "venue/backstage-bar-billiards/": "venue/backstage-bar-and-billiards/",
              "venue/spiegeltent-at-caesars-palace-events/": "venue/spiegeltent-at-caesars-palace/",
              "venue/thomas-mack-center/": "venue/thomas-and-mack-center/",
              "magic-shows/": "shows/magic/", "adult-shows/": "shows/adult/"}
pp.LV_CV_PAGES[:] = list(dict.fromkeys(CV_RENAMED.get(_p, _p) for _p in pp.LV_CV_PAGES))
for _o, _n in CV_RENAMED.items():
    if _o in pp.LV_CV_SHORT:
        pp.LV_CV_SHORT[_n] = pp.LV_CV_SHORT.pop(_o)
# 18 Dec 2026: these listing pages answer 404 on the new site; their rooms' dates come from the all-dates read below
CV_GONE = {"venue/downtown-las-vegas-events-center-events/", "venue/myrons-at-the-smith-center/",
           "venue/orleans-showroom-at-the-orleans-hotel/", "venue/criss-angel-theater-at-planet-hollywood-resort-casino/",
           "venue/chippendales-theater-at-planet-hollywood-resort-casino/", "venue/david-copperfield-theater-at-mgm-grand-events/",
           "venue/house-of-tape-in-the-underground-theater/", "venue/copa-room-at-tuscany-suites-casino/",
           "venue/delirious-comedy-club-silver-sevens-hotel-casino/", "venue/agave-ballroom-at-durango-casino-resort/",
           "shows/paris/", "burlesque-shows/", "attractions/", "venue/jabbawockeez-theater-at-the-mgm-grand/",
           "venue/v-theater-planet-hollywood-resort-casino/", "venue/v1-v-theater-planet-hollywood-resort-casino/",
           "venue/v2-v-theater-upstairs-showroom-planet-hollywood-resort-casino/", "venue/v3-v-theater-planet-hollywood-resort-casino/",
           "venue/omnia-las-vegas-at-caesars-palace/"}
# every Las Vegas date to the horizon, read through the site's own "Load More" call (see cv_all)
CV_ALL = "all-las-vegas-dates/"
pp.LV_CV_PAGES[:] = [_p for _p in pp.LV_CV_PAGES if _p not in CV_GONE] + [CV_ALL]
# A listing is read to the horizon. Resort and category listings print no "Upcoming Events: N" line, so the engine
# stopped after their first page (about one week: Dita Von Teese showed three dates). Pages 1-2 are read on every
# run; later pages are re-read about twice a day and kept in data/cv_cache.json in between, to stay light on the site.
CV_CACHE_FILE = "cv_cache.json"
CV_DEEP_EVERY = 11 * 3600
CV_CAP = {"city/las-vegas/": 2, "this-week/": 4, "venue/bodies-the-exhibition-at-the-luxor-hotel/": 2,
          "venue/battlebots-arena/": 4, "venue/athena-showlounge-at-alexis-park/": 6, "nightclubs/": 6, "dj-schedule/": 6}
CV_STATE = {"deep": True, "cache": {}, "new": {}, "cut": {}, "cut_old": set()}


# Ticket prices (BleauRadar Audit #001, 18 Dec 2026). A parking pass or other add-on must never pass for the ticket
# price: Vegas.com showed Olivia Rodrigo "from $43" (its page-level price came from a resale add-on) while the seats on
# the same page started at $443 and Concerts.Vegas listed $508-514. Each date now carries its own lowest price.
ADDON_RX = re.compile(r"\bparking\b|\bgarage\b|\blot [a-z0-9]{1,3}\b|\bupgrade\b|\badd[- ]?ons?\b|\bvoucher\b|gift card|"
                      r"\bshuttle\b|\btailgate\b|\blounge access\b|\bmerch\w*\b|\bsouvenir\b|\bfast ?lane\b|\bcoat check\b", re.I)


def _offer_low(offers):
    """The lowest ticket price in a schema.org offers block, add-ons left out; 0 when there is none."""
    if isinstance(offers, dict):
        offers = [offers]
    low = 0.0
    for o in offers if isinstance(offers, list) else []:
        if not isinstance(o, dict) or ADDON_RX.search(" ".join(str(o.get(k) or "") for k in ("name", "category", "description", "url"))):
            continue
        for k in ("price", "lowPrice"):
            try:
                p = float(str(o.get(k) or "").replace("$", "").replace(",", ""))
            except ValueError:
                continue
            if p >= 5 and (not low or p < low):
                low = p
    return int(round(low)) if low else 0


CLUB_SKIP_RX = re.compile(r"female|ladies|women|\btable\b|bottle|booth|cabana|bungalow|daybed|sofa|minimum|reservation", re.I)


def _page_offers(url):
    """Every schema.org offer on one listing's own page (Eventbrite, LIV and Drai's nights all carry them)."""
    h = _uv_get(url)
    out = []

    def walk(x):
        if isinstance(x, dict):
            o = x.get("offers")
            if o:
                out.extend(o if isinstance(o, list) else [o])
            for k, v in x.items():
                if k != "offers":
                    walk(v)
        elif isinstance(x, list):
            for v in x:
                walk(v)
    for b in re.findall(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', h, re.S):
        try:
            walk(json.loads(b))
        except ValueError:
            continue
    return [o for o in out if isinstance(o, dict)]


def _club_low(offers):
    """A club night's "from" price: general admission for everyone - the women's price and tables or bottles never set it
    (LIV, 18 Dec 2026: women $27, men $38, tables $750 -> from $38)."""
    keep = [o for o in offers if not CLUB_SKIP_RX.search(str(o.get("name") or "") + " " + str(o.get("category") or ""))]
    low = _offer_low(keep) or _offer_low([o for o in offers if not re.search(r"\btable\b|bottle|booth|cabana|bungalow|minimum",
                                                                           str(o.get("name") or ""), re.I)])
    return low if low and low < 300 else 0


def _all_free(offers):
    vals = []
    for o in offers:
        for k in ("price", "lowPrice", "highPrice"):
            try:
                vals.append(float(str(o.get(k)).replace("$", "")))
            except (TypeError, ValueError):
                pass
    return bool(vals) and max(vals) == 0


def _prior_prices(src):
    """Last build's prices for one source, so a night whose page could not be read this run keeps its price."""
    return {e.get("u"): (e.get("lp"), e.get("lps"), e.get("free")) for e in (load_json("events.json", {}).get("events") or [])
            if e.get("src") == src and (e.get("lp") or e.get("free"))}


def price_nights(evs, src, label, days=60, club=False, workers=4):
    """Each night's own page -> its lowest real price (lp, lps = label), or free when every ticket is $0."""
    prior = _prior_prices(src)
    todo = [e for e in evs if e.get("u") and e["ts"] <= NOW + days * 86400]

    def one(e):
        try:
            offers = _page_offers(e["u"])
        except Exception:
            return e, None
        return e, offers
    got = 0
    with ThreadPoolExecutor(workers) as ex:
        for e, offers in ex.map(one, todo):
            if offers:
                low = _club_low(offers) if club else _offer_low(offers)
                if low:
                    e["lp"], e["lps"] = low, label
                    got += 1
                elif _all_free(offers):
                    e["free"] = 1
                    got += 1
            elif e["u"] in prior:
                lp, lps, fr = prior[e["u"]]
                if lp:
                    e["lp"], e["lps"] = lp, lps
                if fr:
                    e["free"] = 1
    STATS[label + " prices"] = "%d of %d nights in the next %d days" % (got, len(todo), days)
    return evs


def _drop_addons(prices):
    """One show's prices across its dates: one under a third of the middle price is an add-on a resale site listed as
    its cheapest item (a parking pass, an upgrade), not a seat."""
    ps = sorted(p for p in prices if p)
    if len(ps) < 2:
        return ps
    mid = ps[len(ps) // 2]
    return [p for p in ps if p >= 0.35 * mid]


# Owner's rule (18 Dec 2026): a short list of words never appears on the site. Stories, trends and listings that
# use them are left out, a description's sentence that uses one is dropped, and tracking tags come off every link.
# The list is kept encoded so the code does not spell it out.
OFF_LIST = re.compile(base64.b64decode("XGJBXC4/SVwuPyg/IVtBLVphLXpdKXwoP2k6YXJ0aWZpY2lhbCBpbnRlbGxpZ2VuY2V8Y2hhdCA/Z3B0fFxib3BlbiA/YWlcYnxcYmFudGhyb3BpY1xifFxiY2xhdWRlXGJ8XGJncHQtP1xkfFxibGxtcz9cYnxcYmNoYXQgP2JvdHM/XGJ8bWFjaGluZSBsZWFybmluZ3xcYmNvcGlsb3RcYnxcYmdlbmVyYXRpdmVcYnxkZWVwZmFrZSk=").decode())
TRACK_RX = re.compile(r"(?i)^(utm_[a-z]+|fbclid|gclid|dclid|msclkid|mc_[a-z]+|_hs[a-z]+|ref_src|igshid)=")


def off_list(s):
    """A description without the sentences that use a word on OFF_LIST ("" when nothing is left)."""
    if not s or not OFF_LIST.search(s):
        return s
    s = re.sub(r",\s*([^,.;]{1,30}?)\s*,", lambda m: "," if OFF_LIST.fullmatch(m.group(1)) else m.group(0), s)  # one item of a series
    return " ".join(x for x in re.split(r"(?<=[.!?])\s+", s) if not OFF_LIST.search(x)).strip()


def clean_url(u):
    """A link without tracking tags (utm_source=... and the like)."""
    if not isinstance(u, str) or "?" not in u:
        return u
    base, _, q = u.partition("?")
    q, _, frag = q.partition("#")
    keep = [p for p in q.split("&") if p and not TRACK_RX.match(p)]
    return base + ("?" + "&".join(keep) if keep else "") + ("#" + frag if frag else "")


def tidy(events, news, trends, offers, vc):
    """The last pass before anything is written: OFF_LIST and clean links on every listing, story, trend and offer."""
    drop = 0
    for e in list(events):
        if OFF_LIST.search(e.get("t") or ""):
            events.remove(e)
            drop += 1
            continue
        for k in ("u", "vu", "tmu", "vc"):
            if e.get(k):
                e[k] = clean_url(e[k])
        if e.get("desc"):
            e["desc"] = off_list(e["desc"])
            if not e["desc"]:
                del e["desc"]
    for xs in (news, offers):
        for x in list(xs or []):
            if OFF_LIST.search((x.get("t") or "") + " " + (x.get("d") or "")):
                xs.remove(x)
                drop += 1
            elif x.get("u"):
                x["u"] = clean_url(x["u"])
    for r in list(trends or []):
        if OFF_LIST.search((r.get("t") or "") + " " + " ".join(n.get("t") or "" for n in r.get("news") or [])):
            trends.remove(r)
            drop += 1
    for v in ((vc or {}).get("info") or {}).values():
        if v.get("d"):
            v["d"] = off_list(v["d"])
            if not v["d"]:
                del v["d"]
    STATS["left out by the word list"] = drop


def _cv_events(page):
    """Every schema.org Event on one Concerts.Vegas page -> (events, how many dated items the page held)."""
    out, n_ld = [], 0
    for blk in pp._LD_RE.finditer(page):
        try:
            data = json.loads(htmllib.unescape(blk.group(1).strip()))
        except Exception:
            try:
                data = json.loads(blk.group(1).strip())
            except Exception:
                continue
        for it in pp._ld_items(data):
            s = str(it.get("startDate") or "")
            m = re.match(r"(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d))?", s)
            if not m or not it.get("name"):
                continue
            n_ld += 1
            if re.match(r"\s*parking\b", str(it.get("name")), re.I):
                continue
            y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
            hh, mi = (int(m.group(4)), int(m.group(5))) if m.group(4) else (None, 0)
            loc = it.get("location") or {}
            if isinstance(loc, list):
                loc = loc[0] if loc else {}
            vname = (loc.get("name") if isinstance(loc, dict) else "") or ""
            ent = it.get("mainEntityOfPage")
            url = it.get("url") or (ent.get("@id") if isinstance(ent, dict) else ent) or it.get("@id") or ""
            if not isinstance(url, str) or not url.startswith("http"):
                url = ""
            t = it.get("@type", "")
            ev = pp.lv_event(it.get("name"), vname, y, mo, d, hh, mi, url, "Concerts.Vegas",
                             " ".join(t) if isinstance(t, list) else str(t))
            lp = _offer_low(it.get("offers"))
            if lp:
                ev["lp"], ev["lps"] = lp, "Concerts.Vegas"
            if len(s) > 16 and re.search(r"[+-]\d\d:\d\d$|Z$", s):
                try:
                    ev["ts"] = int(datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp())
                except Exception:
                    pass
            out.append(ev)
    return out, n_ld


# 18 Dec 2026: the new site no longer pages by ?pagenum= (page 2 answers page 1 again); its "Load More" button and month
# tabs call a Next.js server action instead: a POST to a page with a Next-Action header and the list's filters, answered
# with plain JSON (100 dates a call, every field the listing shows). The action id changes when the site is rebuilt, so
# a refused id is looked up again among the ids in the site's own scripts.
CV_ACTION = ["f2bcc2161581bcee8d148507885a41dc51644fd2"]
CV_LAS_VEGAS = 2355          # the site's id for the city of Las Vegas


def _cv_post(action, page, per=100, start=None, end=None):
    f = {"cities": [CV_LAS_VEGAS], "performers": None, "categoriesExc": None, "venues": None, "keyword": "", "country": "all",
         "states": None, "page": page, "perPage": per, "onlyVip": "No", "onlyMgt": "No", "showParkingEvents": "No",
         "hideOpenDated": True, "openDatedPerformers": [], "autoWithManually": "No", "minPrice": None, "eventsAbove": 0,
         "datePeriods": "none", "startDate": start, "endDate": end, "lat": None, "lng": None, "geoPoints": None}
    req = urllib.request.Request("https://concerts.vegas/comedy/", data=json.dumps([f]).encode("utf-8"), method="POST",
                                 headers={"User-Agent": UA, "Next-Action": action, "Accept": "text/x-component",
                                          "Content-Type": "text/plain;charset=UTF-8"})
    txt = urllib.request.urlopen(req, timeout=45).read().decode("utf-8", "replace")
    m = re.search(r"^1:(\{.*)$", txt, re.M)
    d = json.loads(m.group(1)) if m else {}
    if not isinstance(d.get("results"), list):
        raise ValueError("no list in the answer")
    return d


def _cv_find_action():
    """The site was rebuilt: try each action id in its scripts until one answers with dates."""
    page = pp._fetch_page("https://concerts.vegas/comedy/")
    for src in dict.fromkeys(re.findall(r'<script[^>]+src="(/_next/static/chunks/[^"]+)"', page)):
        try:
            js = pp._fetch_page("https://concerts.vegas" + src)
        except Exception:
            continue
        for aid in dict.fromkeys(re.findall(r'\("([0-9a-f]{40,42})"\)', js)):
            try:
                if _cv_post(aid, 1, 1)["results"]:
                    return aid
            except Exception:
                continue
    raise ValueError("no working action id in the site's scripts")


def _cv_api_event(it):
    """One date from the site's own list -> the same event dict the page reader makes."""
    s = str(it.get("datetimeOffset") or it.get("datetimeLocal") or "")
    m = re.match(r"(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)", s)
    name = it.get("name") or ""
    if not m or not name or re.match(r"\s*parking\b", name, re.I):
        return None
    v = it.get("venue") or {}
    cats = " ".join(str(c.get("slug") or "") for c in it.get("categories") or [] if isinstance(c, dict))
    ev = pp.lv_event(name, v.get("name") or "", int(m.group(1)), int(m.group(2)), int(m.group(3)), int(m.group(4)),
                     int(m.group(5)), "https://concerts.vegas/event/%s/" % it["slug"] if it.get("slug") else "", "Concerts.Vegas",
                     "SportsEvent" if "sport" in cats else "Event")
    try:
        if float(it.get("minPrice") or 0) > 0:
            ev["lp"], ev["lps"] = int(round(float(it["minPrice"]))), "Concerts.Vegas"
    except (TypeError, ValueError):
        pass
    try:
        ev["ts"] = int(datetime.fromisoformat(str(it["datetimeOffset"]).replace("Z", "+00:00")).timestamp())
    except Exception:
        pass
    return ev


def cv_all():
    """Every Las Vegas date on Concerts.Vegas up to the horizon. The site answers at most 10,000 dates to one question
    and Las Vegas holds more, so it is asked a month at a time, 100 dates a call, six calls at once."""
    horizon = time.time() + pp.LV_HORIZON_DAYS * 86400
    day = datetime.fromtimestamp(NOW - 86400, timezone.utc).date()
    try:
        _cv_post(CV_ACTION[0], 1, 1)
    except Exception as e:
        log("  [CV] the Load More call was refused (%s): looking for its new id" % e)
        CV_ACTION[0] = _cv_find_action()

    def get(job):
        p, a, b = job
        for _ in range(2):
            try:
                return _cv_post(CV_ACTION[0], p, 100, a, b)
            except Exception as e:
                err = e
        raise ValueError("%s page %d: %s" % (a, p, err))
    seen, raw, calls = set(), [], 0
    while datetime(day.year, day.month, day.day, tzinfo=timezone.utc).timestamp() <= horizon:
        nxt = day.fromordinal(day.toordinal() + 31)
        a, b = day.isoformat(), nxt.isoformat()
        first = get((1, a, b))
        pages = min(99, -(-int(first.get("count") or 0) // 100))
        with ThreadPoolExecutor(6) as ex:
            got = [first] + list(ex.map(get, [(p, a, b) for p in range(2, pages + 1)]))
        calls += len(got)
        for d in got:
            for it in d["results"]:
                if it.get("id") not in seen:
                    seen.add(it.get("id"))
                    raw.append(it)
        day = nxt
    out = [e for e in map(_cv_api_event, raw) if e and NOW - 43200 <= e.get("ts", NOW) <= horizon]
    log("  [CV] all Las Vegas dates: %d from %d calls" % (len(out), calls))
    return out


def cv_listing(path):
    """One Concerts.Vegas listing, every page up to the horizon (replaces the engine's reader). Never raises.
    A listing that stops while its pages are still full (the site answers page 2 with page 1 again, a page fails, or
    the page cap is reached) is "cut": the shows still running at that point go on past what the site showed."""
    if path == CV_ALL:
        if CV_STATE["deep"]:
            try:
                evs = cv_all()
                CV_STATE["new"][path] = evs
                return path, evs
            except Exception as e:
                log("  [CV WARN] all Las Vegas dates: %s - the last good read serves" % e)
        return path, [e for e in CV_STATE["cache"].get(path, []) if e.get("ts", 0) >= NOW - 43200]
    horizon = time.time() + pp.LV_HORIZON_DAYS * 86400
    cap = CV_CAP.get(path) or (10 if path.startswith("venue/") else 14)
    out, deep, first, last, cut = [], [], None, 0, False
    for pg in range(1, cap + 1):
        if pg >= 3 and not CV_STATE["deep"]:
            out.extend(e for e in CV_STATE["cache"].get(path, []) if e.get("ts", 0) >= NOW - 43200)
            cut = path in CV_STATE["cut_old"]
            last = max([last] + [e["ts"] for e in out])
            break
        u = "https://concerts.vegas/" + path + ("" if pg == 1 else "?pagenum=%d" % pg)
        try:
            page = pp._fetch_page(u)
        except Exception as e:
            log("  [CV WARN] %s: %s" % (u, e))
            cut = pg > 1
            break
        evs, n = _cv_events(page)
        key = evs and (evs[0]["artist"], evs[0]["ts"])
        if pg > 1 and key and key == first:        # a page number past the end can answer with page 1 again
            cut = True                             # (O, Mystère and MJ ONE list only about two weeks this way)
            break
        first = first or key
        out.extend(evs)
        if pg >= 3:
            deep.extend(evs)
        last = max([last] + [e["ts"] for e in evs])
        if n < 30 or last > horizon:
            break
    else:
        pp.CV_PAGE_COVER[path] = last
        cut = True
    if cut and last:        # the shows on in the last week the listing reached: their dates go on past it
        CV_STATE["cut"][path] = {(e["artist"], e.get("venue") or ""): e["date"] for e in sorted(out, key=lambda e: e["ts"])
                                 if e["ts"] >= last - 7 * 86400}
    if CV_STATE["deep"]:
        CV_STATE["new"][path] = deep
    return path, out


pp._cv_ld_page = cv_listing


def log(*a):
    print(*a, flush=True)


def load_json(name, default):
    try:
        with open(os.path.join(DATA, name), encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return default


def write_json(name, obj, lines_key=None):
    """Write atomically. lines_key: that list is written one item per line (small diffs, easy to read)."""
    path = os.path.join(DATA, name)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        if lines_key:
            head = {k: v for k, v in obj.items() if k != lines_key}
            h = json.dumps(head, ensure_ascii=False, separators=(",", ":"))
            body = ",\n".join(json.dumps(x, ensure_ascii=False, separators=(",", ":")) for x in obj[lines_key])
            f.write(h[:-1] + ("," if head else "") + '"%s":[\n%s\n]}\n' % (lines_key, body))
        else:
            json.dump(obj, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


def fetch(url, timeout=20, accept="*/*"):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": accept,
                                               "Accept-Language": "en-US,en;q=0.9"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", "replace")


STOP = set(("the a an and of at in on with live las vegas tour show shows presents featuring feat ft special "
            "guest guests tickets ticket night nights residency evening world concert vs v").split())


def norm(s):
    return re.sub(r"[^a-z0-9]+", "", (s or "").lower().replace("&", "and"))


def tokens(s):
    return [w for w in re.findall(r"[a-z0-9]+", (s or "").lower().replace("&", " and "))
            if w not in STOP and len(w) > 1]


def lv_today():
    return pp.lv_dt(NOW).strftime("%Y-%m-%d")


def lv_date_of(ts):
    return pp.lv_dt(ts).strftime("%Y-%m-%d")


FB_VENUE_RX = re.compile(r"bleau\s?live|fontainebleau|\bliv\b|oasis ice rink|\bazul\b|nowhere lounge|^nowhere\b|"
                         r"\bcollins\b|bleau bar|bleau isle|the tavern at fontainebleau", re.I)

# ───────────────────────── 1. Fontainebleau's own events calendar (iCal, server-rendered) ─────────────────────────
FB_BASE = "https://www.fontainebleaulasvegas.com"
FB_ICAL = FB_BASE + "/events-calendar/list/?ical=1"
FB_KIND = [  # (category regex, type, group)
    (r"bleaulive", "concert", "headliner"),
    (r"nightlife|\bliv\b", "club", "nightclub"),
    (r"live music", "lounge", "lounge"),
    (r"live entertainment|comedy|magic", "theater", "show"),
    (r"sport", "sports", "sports"),
    (r"culinary|dining", "dining", "culinary"),
    (r"wellness|fitness", "wellness", "wellness"),
]


def _ics_unescape(s):
    return htmllib.unescape(s.replace("\\,", ",").replace("\\;", ";").replace("\\n", " ").replace("\\N", " ")
                            .replace("\\\\", "\\")).strip()


def parse_ics(text):
    text = re.sub(r"\r?\n[ \t]", "", text)
    out = []
    for block in text.split("BEGIN:VEVENT")[1:]:
        block = block.split("END:VEVENT")[0]
        ev = {}
        for line in block.splitlines():
            if ":" not in line:
                continue
            k, v = line.split(":", 1)
            name = k.split(";")[0].upper()
            if name in ("SUMMARY", "DTSTART", "DTEND", "URL", "LOCATION", "CATEGORIES", "UID", "DESCRIPTION"):
                ev[name] = v.strip()
        if ev.get("SUMMARY") and ev.get("DTSTART"):
            out.append(ev)
    return out


def clean_desc(s, limit=320):
    """A listing's own words, one or two plain sentences: no markup, links, hashtags or "buy tickets" lines."""
    s = htmllib.unescape(re.sub(r"<[^>]+>", " ", s or ""))
    s = re.sub(r"https?://\S+|www\.\S+|#\w+", " ", s)
    s = re.sub(r"(?i)\b(buy|get|purchase) (your )?tickets?\b[^.]*\.?|\bclick here\b[^.]*\.?|\bfor more (info|information)\b[^.]*\.?", " ", s)
    s = re.sub(r"\s+", " ", s).strip(" -–—·|")
    if len(s) < 25:
        return ""
    if len(s) > limit:
        cut = s[:limit]
        stop = max(cut.rfind(". "), cut.rfind("! "), cut.rfind("? "))
        s = cut[:stop + 1] if stop > 60 else cut.rsplit(" ", 1)[0] + "…"
    return s


def _ics_dt(v):
    m = re.match(r"(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?(Z?)", v or "")
    if not m:
        return None
    y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
    if m.group(4) is None:
        return y, mo, d, None, 0
    hh, mi = int(m.group(4)), int(m.group(5))
    if m.group(6) == "Z":                       # UTC -> Las Vegas wall clock
        import calendar as _c
        loc = pp.lv_dt(_c.timegm((y, mo, d, hh, mi, 0, 0, 0, 0)))
        return loc.year, loc.month, loc.day, loc.hour, loc.minute
    return y, mo, d, hh, mi


def fb_calendar():
    out, seen = [], set()
    horizon = lv_date_of(NOW + HORIZON_DAYS * 86400)
    url, last_max = FB_ICAL, ""
    for _page in range(16):
        try:
            text = fetch(url, accept="text/calendar,*/*")
        except Exception:
            time.sleep(5)        # its Cloudflare errors (HTTP 525 on 12 Dec 2026) often clear on a second try
            try:
                text = fetch(url, accept="text/calendar,*/*")
            except Exception as e:
                ERRORS["Fontainebleau calendar"] = str(e)[:140]
                break
        new, maxd = 0, last_max
        for ev in parse_ics(text):
            dt = _ics_dt(ev["DTSTART"])
            if not dt:
                continue
            key = (ev.get("UID") or ev.get("URL") or ev["SUMMARY"]) + "|" + ev["DTSTART"]
            if key in seen:
                continue
            seen.add(key)
            new += 1
            y, mo, d, hh, mi = dt
            date = "%04d-%02d-%02d" % (y, mo, d)
            ts = pp.lv_ts(y, mo, d, hh if hh is not None else 12, mi)
            end_ts = 0
            de = _ics_dt(ev.get("DTEND", ""))
            if de:
                end_ts = pp.lv_ts(de[0], de[1], de[2], de[3] if de[3] is not None else 23, de[4])
            if max(ts, end_ts) < NOW - 43200:
                continue
            maxd = max(maxd, date)
            cats = _ics_unescape(ev.get("CATEGORIES", ""))
            loc = _ics_unescape(ev.get("LOCATION", "")).split(",")[0].strip() or "Fontainebleau Las Vegas"
            if re.match(r"\d", loc):
                loc = "Fontainebleau Las Vegas"
            ty, gr = "special", "special"
            for rx, t, g in FB_KIND:
                if re.search(rx, cats + " " + loc, re.I):
                    ty, gr = t, g
                    break
            e = {"t": _ics_unescape(ev["SUMMARY"])[:110], "v": loc, "d": date,
                 "tm": pp._clock(hh, mi) if hh is not None else "", "ts": ts, "ty": ty, "gr": gr,
                 "u": ev.get("URL", "") or FB_BASE + "/events-calendar/", "src": "Fontainebleau Las Vegas",
                 "fb": 1}
            if cats:
                e["cat"] = cats[:60]
            desc = clean_desc(_ics_unescape(ev.get("DESCRIPTION", "")))
            if desc:
                e["desc"] = desc          # "Holiday Sweets" alone says nothing: the calendar's own line says what and where
            if end_ts and end_ts - ts > 36 * 3600:
                e["end"] = end_ts
            out.append(e)
        if not new or not maxd or maxd <= last_max or maxd > horizon:
            break
        last_max = maxd
        url = FB_ICAL + "&tribe-bar-date=" + maxd
        time.sleep(0.7)
    STATS["Fontainebleau calendar"] = len(out)
    return out


# ───────────────────────── 1b. Vegas4Locals events calendar (public WordPress events feed): festivals, holiday, sports ──
V4L_API = "https://www.vegas4locals.com/wp-json/tribe/events/v1/events"
V4L_KIND = [  # (category regex, type, group); first match wins
    (r"sport|rodeo|racing|fight|boxing|golf tournament", "sports", "sports"),
    (r"comedy", "theater", "comedy"),
    (r"magic", "theater", "show"),
    (r"concert|live music", "concert", "concert"),
    (r"theat|performing arts|broadway|dance|ballet|opera|symphony", "theater", "theater"),
    (r"night ?life|club|dj", "club", "nightclub"),
    (r"pool|day ?club", "pool", "dayclub"),
    (r"holiday|seasonal|christmas|new year", "festival", "festival"),
    (r"festival|fair|parade|celebration|cultural|family|free|car show|food|drink|beer|wine|spirit|market|art|exhibit|museum|convention|trade show",
     "festival", "festival"),
]
V4L_SKIP = re.compile(r"church|\bmass\b|worship|bible|support group|meeting|webinar|volunteer|job fair|class(es)?\b|workshop|"
                      r"open mic|karaoke|bingo|trivia|happy hour|ladies night special|networking|blood drive|seminar", re.I)
V4L_SKIP_CAT = re.compile(r"religio|education|business|health|kids classes|meetup", re.I)


def v4l_title(t, venue):
    """'Brad Williams: The Big & Small Tour at Palazzo Theatre' -> 'Brad Williams: The Big & Small Tour'; the venue
    is shown on its own line, and the shorter name matches the same show from the other sources."""
    t = re.sub(r"\s+tickets?$", "", t, flags=re.I).strip()
    words = lambda s: set(re.findall(r"[a-z0-9]+", htmllib.unescape(s or "").lower()))
    vt = words(venue) - {"las", "vegas", "the", "at", "resort", "hotel", "casino", "and", "of"}
    m = re.search(r"\s+(?:at|@)\s+(?:the\s+)?(.+)$", t, flags=re.I)
    generic = re.compile(r"(christmas|christmas (eve|day)( \w+)?|new year.?s (eve|day)( \w+)?|nye( \w+)?|thanksgiving( \w+)?|"
                         r"brunch|dinner|party|fireworks|countdown|holiday \w+)", re.I)
    if m and (words(m.group(1)) & (vt | {"vegas"})) and len(t) - len(m.group(0)) >= 4 and not generic.fullmatch(t[:m.start()].strip()):
        t = t[:m.start()]
    t = re.sub(r"\s+in las vegas\b.*$", "", t, flags=re.I)
    t = re.sub(r"\s+las vegas\s+(20\d\d)$", r" \1", t, flags=re.I)
    return t.strip(" -–—:") or t


def v4l_calendar():
    out = []
    horizon = lv_date_of(NOW + HORIZON_DAYS * 86400)
    start = lv_date_of(NOW)
    for page in range(1, 25):
        url = "%s?start_date=%s&end_date=%s&per_page=50&page=%d" % (V4L_API, start, horizon, page)
        try:
            j = json.loads(fetch(url, accept="application/json"))
        except Exception as e:
            if page == 1:
                ERRORS["Vegas4Locals"] = str(e)[:140]
            break
        for ev in j.get("events") or []:
            t = htmllib.unescape(re.sub(r"<[^>]+>", "", ev.get("title") or "")).strip()
            t = v4l_title(t, htmllib.unescape(((ev.get("venue") or {}) if isinstance(ev.get("venue"), dict) else {}).get("venue") or ""))
            ven = ev.get("venue") or {}
            if isinstance(ven, list):
                ven = ven[0] if ven else {}
            v = htmllib.unescape(ven.get("venue") or "").strip()
            city = (ven.get("city") or "").lower()
            cats = " ".join(htmllib.unescape(c.get("name") or "") for c in ev.get("categories") or [])
            if not t or not v or V4L_SKIP.search(t) or (cats and V4L_SKIP_CAT.search(cats) and not re.search(r"holiday|sport|festival", cats, re.I)):
                continue
            if city and not re.search(r"las vegas|henderson|north las vegas|paradise|summerlin|boulder city|primm|jean|mesquite", city):
                continue
            m = re.match(r"(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})", ev.get("start_date") or "")
            if not m:
                continue
            y, mo, d, hh, mi = (int(x) for x in m.groups())
            allday = bool(ev.get("all_day")) or (hh, mi) == (0, 0)
            ts = pp.lv_ts(y, mo, d, 12 if allday else hh, 0 if allday else mi)
            e = {"t": t[:110], "v": v[:80], "d": "%04d-%02d-%02d" % (y, mo, d), "tm": "" if allday else pp._clock(hh, mi), "ts": ts,
                 "ty": "festival", "gr": "festival", "u": ev.get("website") or ev.get("url") or "", "src": "Vegas4Locals"}
            for rx, ty, gr in V4L_KIND:
                if re.search(rx, cats, re.I):
                    e["ty"], e["gr"] = ty, gr
                    break
            if re.search(r"\bfree\b", cats + " " + (ev.get("cost") or ""), re.I):
                e["free"] = 1
            cd = ev.get("cost_details") if isinstance(ev.get("cost_details"), dict) else {}
            vals = []
            for x in cd.get("values") or []:
                try:
                    vals.append(float(str(x).replace(",", "")))
                except ValueError:
                    pass
            if any(x >= 5 for x in vals) and not ADDON_RX.search(t):     # the listing's own ticket price ("$31.49 – $47.49")
                e["lp"], e["lps"] = int(round(min(x for x in vals if x >= 5))), "Vegas4Locals"
            if cats:
                e["cat"] = cats[:60]
            desc = clean_desc(ev.get("excerpt") or ev.get("description") or "")
            if desc:
                e["desc"] = desc
            out.append(e)
        if page >= int(j.get("total_pages") or 1):
            break
        time.sleep(0.5)
    STATS["Vegas4Locals"] = len(out)
    return out


# ───────────────────────── 1c. Vegas.com: every show it sells, with its description, rating, price and showtimes ──
# The desk books a lot through Vegas.com. Each show page carries schema.org data: a one-line description, the star rating
# and review count, the lowest price, an FAQ (what to expect, run time, ages, where) and the next performances.
# The show list is read once a day; each run re-reads the shows read longest ago (about a day and a half for all of them).
VC_LIST = "https://www.vegas.com/shows/"
VC_PER_RUN = 45
VC_GROUP = {"adult": "adult", "comedy": "comedy", "concerts": "concert", "magic": "show", "cirque-du-soleil": "show",
            "production": "show", "tribute": "show", "family": "show", "headliners": "headliner", "variety": "show"}


VLV_KIND = [  # visitlasvegas.com categories -> (type, group); first match wins
    (r"sport|martial|boxing|rodeo|racing|basketball|hockey|football|soccer|golf", "sports", "sports"),
    (r"comedy", "theater", "comedy"),
    (r"magic", "theater", "show"),
    (r"edm|\bdjs?\b|night ?life|nightclub", "club", "nightclub"),
    (r"day ?club|pool", "pool", "dayclub"),
    (r"tribute|special events|production", "theater", "show"),
    (r"concert|music", "concert", "concert"),
    (r"theat|broadway|dance|ballet|opera|symphony|performing", "theater", "theater"),
    (r"holiday|christmas|new year|festival|family|food|art|exhibit", "festival", "festival"),
]


def visit_lv(days=60):
    """visitlasvegas.com, the LVCVA's own calendar (added in BleauRadar Audit #001, 17 Dec 2026: 526 events in the next
    month, 234 of them shows the site had missed, among them Fontainebleau's NYE fireworks party at the Oasis Ice Rink).
    Read in pages of 200 (one bigger request is refused). Only single-day events are kept: a repeating series carries
    its first date, not each night's, and a wrong date is worse than a missing one."""
    base = "https://www.visitlasvegas.com"
    tok = fetch(base + "/plugins/core/get_simple_token/", timeout=20).strip()
    if not re.fullmatch(r"[0-9a-f]{16,64}", tok):
        raise ValueError("visitlasvegas.com gave no token")
    day0 = lv_today()
    t0 = datetime.strptime(day0, "%Y-%m-%d").replace(tzinfo=timezone.utc)
    win = (t0.strftime("%Y-%m-%dT08:00:00.000Z"), datetime.fromtimestamp(t0.timestamp() + days * 86400, timezone.utc).strftime("%Y-%m-%dT08:00:00.000Z"))
    out, seen, skip = [], set(), 0
    while skip < 2000:
        q = {"filter": {"date_range": {"start": {"$date": win[0]}, "end": {"$date": win[1]}}},
             "options": {"limit": 200, "skip": skip, "count": True,
                         "fields": {"title": 1, "startDate": 1, "endDate": 1, "location": 1, "absoluteUrl": 1, "url": 1,
                                    "startTime": 1, "times": 1, "categories": 1}}}
        url = (base + "/includes/rest_v2/plugins_events_events_by_date/find/?json="
               + urllib.parse.quote(json.dumps(q, separators=(",", ":"))) + "&token=" + tok)
        j = json.loads(fetch(url, timeout=40, accept="application/json"))
        docs = (j.get("docs") or {}).get("docs") or []
        for x in docs:
            t, v = (x.get("title") or "").strip(), re.sub(r"\s+At\s+", " at ", (x.get("location") or "").strip())
            if not t or not v or x.get("_id") in seen or V4L_SKIP.search(t):
                continue
            seen.add(x.get("_id"))
            try:
                s = datetime.strptime(x["startDate"][:19], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=timezone.utc).timestamp()
                e_ = datetime.strptime(x["endDate"][:19], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=timezone.utc).timestamp()
            except Exception:
                continue
            if e_ - s > 26 * 3600:                 # a series or a run: its own dates are not in this feed
                continue
            dd = pp.lv_dt(s + 6 * 3600)              # the feed's day starts at midnight Las Vegas time
            date = dd.strftime("%Y-%m-%d")
            if date < day0:
                continue
            m = re.search(r"(\d{1,2})(?::(\d\d))?\s*([ap])\.?m", x.get("times") or "", re.I)
            if m:
                hh, mi = int(m.group(1)) % 12 + (12 if m.group(3).lower() == "p" else 0), int(m.group(2) or 0)
            elif re.match(r"\d\d:\d\d", x.get("startTime") or ""):
                hh, mi = int(x["startTime"][:2]), int(x["startTime"][3:5])
            else:
                hh = mi = None
            allday = hh is None or (hh, mi) == (0, 0)
            cats = " · ".join(c.get("catName") or "" for c in x.get("categories") or [] if c.get("catName") not in ("Default", "Ticketed Events"))
            e = {"t": t[:110], "v": v[:80], "d": date, "tm": "" if allday else pp._clock(hh, mi),
                 "ts": pp.lv_ts(dd.year, dd.month, dd.day, 12 if allday else hh, 0 if allday else mi),
                 "ty": "festival", "gr": "festival", "u": x.get("absoluteUrl") or (base + (x.get("url") or "")), "src": "Visit Las Vegas"}
            for rx, ty, gr in VLV_KIND:
                if re.search(rx, cats + " " + t, re.I):
                    e["ty"], e["gr"] = ty, gr
                    break
            if cats:
                e["cat"] = cats[:60]
            out.append(e)
        skip += 200
        if skip >= int(j.get("docs", {}).get("count") or 0) or not docs:
            break
        time.sleep(1.5)
    STATS["Visit Las Vegas"] = len(out)
    return out


def liv_calendar():
    """LIV Las Vegas and LIV Beach at Fontainebleau, from the club's own events page (Audit #001, 18 Dec 2026): every
    night it lists, with the DJ or artist and the door time, about six months ahead (other sites had 14 of them)."""
    base = "https://www.livnightclub.com"
    # the club's site turns GitHub's runners away as a browser (403) but serves a named bot, like Fontainebleau's own site
    req = urllib.request.Request(base + "/las-vegas/events/", headers={
        "User-Agent": "Mozilla/5.0 (compatible; BleauRadarBot/1.0; +https://theseanmitchell.github.io/BleauRadar/)"})
    h = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace")
    out, seen = [], set()
    for m in re.finditer(r'<a [^>]*data-liv-event-id="([^"]+)"[^>]*>(.*?)</a>', h, re.S):
        tag, body = m.group(0), m.group(2)

        def g(k):
            x = re.search(k + r'="([^"]*)"', tag)
            return htmllib.unescape(x.group(1)).strip() if x else ""
        name, date = g("data-liv-event-name"), g("data-liv-event-date")
        if not name or not re.match(r"\d{4}-\d\d-\d\d$", date) or (m.group(1), date) in seen:
            continue
        seen.add((m.group(1), date))
        y, mo, d = map(int, date.split("-"))
        tm = re.search(r"\|\s*(\d{1,2})(?::(\d\d))?\s*([ap])\.?m", body, re.I)
        hh, mi = (int(tm.group(1)) % 12 + (12 if tm.group(3).lower() == "p" else 0), int(tm.group(2) or 0)) if tm else (22, 30)
        beach = "beach" in (g("data-liv-venue-name") + g("data-liv-venue-key")).lower()
        e = {"t": name[:110], "v": "LIV Beach" if beach else "LIV Las Vegas", "d": date, "tm": pp._clock(hh, mi) if tm else "",
             "ts": pp.lv_ts(y, mo, d, hh, mi) + (86400 if tm and hh < 6 else 0), "ty": "pool" if beach else "club",
             "gr": "dayclub" if beach else "nightclub", "u": urllib.parse.urljoin(base, g("href")), "src": "LIV Las Vegas", "fb": 1}
        out.append(e)
    STATS["LIV Las Vegas"] = len(out)
    return price_nights(out, "LIV Las Vegas", "LIV Las Vegas", club=True)


# The clubs' own booking calendars (Audit #001 major update, 18 Dec 2026): TAO Group and Zouk Group sell every night
# through the same booking system, whose month view lists each night with the DJ or artist; the door time is on
# each night's own page. (manageents, venue id, the name the desk knows it by, dayclub?)
UV_VENUES = [("61", "1108", "Marquee Nightclub", 0), ("61", "1109", "Marquee Dayclub", 1), ("61", "1112", "TAO Nightclub", 0),
             ("61", "1113", "TAO Beach Dayclub", 1), ("61", "1085", "Hakkasan Nightclub", 0), ("61", "1089", "OMNIA Nightclub", 0),
             ("61", "40911541686", "OMNIA Dayclub", 1), ("61", "1117", "Palm Tree Beach Club", 1),
             ("1017", "505115", "Zouk Nightclub", 0)]
UV_BASE = "https://booketing.com"


def _uv_get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    return urllib.request.urlopen(req, timeout=25).read().decode("utf-8", "replace")


def club_calendars():
    """Marquee, TAO, Hakkasan, OMNIA, Palm Tree and Zouk: six months of nights from each club's own calendar."""
    out, seen, timed, fails = [], set(), 0, []
    today = lv_today()
    months = []
    y, m = int(today[:4]), int(today[5:7])
    for _ in range(6):
        months.append("%02d%02d01" % (y % 100, m))
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    for ent, vid, name, day in UV_VENUES:
        for mo in months:
            try:
                h = _uv_get(UV_BASE + "/uvcore/house/uvcore.proxy.html?action=uvpx_loadcalmonth&sourcecode=microsite&sourceloc=house"
                            "&manageents=%s&venueid=%s&feedtoken=venuecodes=VEN%s&fd=%s" % (ent, vid, vid, mo))
            except Exception as e:        # one refused month is skipped; refused everywhere = the reader failed (last_good)
                fails.append(str(e))
                if len(fails) >= 6 and not out:
                    raise
                time.sleep(2)
                continue
            for td in h.split("<td class='")[1:]:
                dm = re.search(r"uvtddate-(\d{4}-\d\d-\d\d)", td)
                if not dm or dm.group(1) < today:
                    continue
                for a in re.finditer(r"<a href='([^']+)'.*?<div class='name'>([^<]*)</div>", td, re.S):
                    href, t = a.group(1), htmllib.unescape(a.group(2)).strip()
                    if not t or href in seen:
                        continue
                    seen.add(href)
                    yy, mm, dd = map(int, dm.group(1).split("-"))
                    out.append({"t": t[:110], "v": name, "d": dm.group(1), "tm": "", "ts": pp.lv_ts(yy, mm, dd, 11 if day else 22, 30),
                                "ty": "pool" if day else "club", "gr": "dayclub" if day else "nightclub",
                                "u": UV_BASE + href, "src": "Club calendar (official)"})
            time.sleep(0.6)
    for e in sorted(out, key=lambda e: e["ts"]):           # each night's own page gives its door time
        if e["ts"] > NOW + 45 * 86400 or timed >= 140:
            continue
        try:
            p = re.sub(r"<[^>]+>", " ", _uv_get(e["u"]))
        except Exception:
            continue
        tm = re.search(r"Doors Open:\s*(\d{1,2})(?::(\d\d))?\s*([AP])\.?M", p, re.I)
        if tm:
            hh, mi = int(tm.group(1)) % 12 + (12 if tm.group(3).upper() == "P" else 0), int(tm.group(2) or 0)
            y, mo_, d = map(int, e["d"].split("-"))
            e["tm"], e["ts"] = pp._clock(hh, mi), pp.lv_ts(y, mo_, d, hh, mi) + (86400 if hh < 6 else 0)
            timed += 1
        time.sleep(0.5)
    STATS["Club calendars (TAO Group, Zouk)"] = "%d nights, %d with door times" % (len(out), timed)
    return out


FSE = "https://fremontstreetexperience.com"


def _fse_lineup(url):
    """'Main Street (between Circa and Golden Gate): 8pm Dr Rock, 11pm Sugar · 1st Street Stage ...' from a night's page."""
    p = htmllib.unescape(_uv_get(url))
    lines = [x.strip() for x in re.split(r"<[^>]+>", p) if x.strip()]
    try:
        i = next(k for k, x in enumerate(lines) if re.match(r"Tonight.s Lineup", x))
    except StopIteration:
        return ""
    stages, cur = [], None
    for k in range(i + 1, min(i + 80, len(lines))):
        x = lines[k]
        if re.match(r"Parking$|Get Directions|Featured Event", x):
            break
        slot = re.match(r"(\d{1,2}(?::\d\d)?\s*[ap]m)\s*[–-]\s*\d{1,2}(?::\d\d)?\s*[ap]m:\s*(.+)$", x, re.I)
        if slot and cur is not None:
            if not re.fullmatch(r"dj|house music", slot.group(2).strip(), re.I):
                cur[1].append("%s %s" % (slot.group(1).replace(" ", ""), slot.group(2).strip()))
        elif k + 1 < len(lines) and lines[k + 1].startswith("In between"):
            cur = [x + " (" + lines[k + 1][3:].strip() + ")", []]
            stages.append(cur)
    return " · ".join("%s: %s" % (s, ", ".join(a)) for s, a in stages if a).replace("Queenss", "Queens")[:420]


def fremont_calendar():
    """Fremont Street Experience's own calendar (major update, 18 Dec 2026): the free live music on its stages every
    night with that night's bands (the next 10 nights), and its special nights such as the New Year's Eve countdown."""
    today = lv_today()
    y, m, d = map(int, today.split("-"))
    end = datetime.fromtimestamp(NOW + 90 * 86400, timezone.utc).strftime("%Y-%m-%d")
    j = json.loads(fetch(FSE + "/wp-admin/admin-ajax.php?action=eventorganiser-fullcal&start=%s&end=%s&timeformat=g%%3Ai%%20a"
                         "&category=live-entertainment%%2Cspecial-event%%2Choliday-event%%2Cfree-concerts%%2C" % (today, end),
                         accept="application/json"))
    out, lined = [], 0
    for x in sorted(j, key=lambda x: x.get("start") or ""):
        s, e2 = x.get("start") or "", x.get("end") or ""
        m1 = re.match(r"(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)", s)
        if not m1 or s[:10] < today:
            continue
        yy, mo, dd, hh, mi = map(int, m1.groups())
        t = htmllib.unescape(x.get("title") or "").strip()
        nightly = re.match(r"free live entertainment", t, re.I)
        e = {"t": "Free live music on Fremont Street" if nightly else t[:110], "v": "Fremont Street Experience", "d": s[:10],
             "tm": pp._clock(hh, mi), "ts": pp.lv_ts(yy, mo, dd, hh, mi), "ty": "festival", "gr": "festival",
             "u": x.get("url") or FSE + "/calendar/", "src": "Fremont Street Experience"}
        m2 = re.match(r"(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)", e2)
        if m2:
            e["end"] = pp.lv_ts(*map(int, m2.groups()))
        if nightly:
            e["free"] = 1                 # only the nightly stages are free (the New Year's Eve countdown is ticketed)
            e["desc"] = "Free live bands and DJs on the Fremont Street Experience stages under the Viva Vision canopy, all evening."
            if lined < 10 and x.get("url"):
                try:
                    lu = _fse_lineup(x["url"])
                except Exception:
                    lu = ""
                if lu:
                    e["desc"] = "Free on the Fremont Street stages tonight. " + lu
                    lined += 1
                time.sleep(0.4)
        out.append(e)
    STATS["Fremont Street Experience"] = "%d nights, %d with the night's lineup" % (len(out), lined)
    return out


VL_SKIP = re.compile(r"happy hour|\bspecials?\b|\bdeals?\b|all[- ]you[- ]can|bottomless|\bbrunch every|every (day|night|week)|"
                     r"weekly|daily|nightly|saturdays\b|sundays\b|mondays\b|tuesdays\b|wednesdays\b|thursdays\b|fridays\b|"
                     r"\bmenu\b|tasting menu|cocktails? (menu|program)|\bpop-?up bar\b|for beginners|lecture|calligraphy|"
                     r"\bclass\b|paint and sip|sip and paint", re.I)
VL_CAT = {"sports": ("sports", "sports"), "concerts": ("concert", "concert"), "food & drink": ("festival", "festival"),
          "nightlife": ("club", "nightclub"), "conventions": ("festival", "festival"), "around town": ("festival", "festival"),
          "shows & entertainment": ("theater", "theater")}


def vegaslocal_events():
    """vegaslocal.com's events feed (major update, 18 Dec 2026): local concerts, games, holiday nights and food events with
    the venue and a one-line description. Only dated events: open-ended promotions and weekly specials are left out."""
    out, seen = [], set()
    today = lv_today()
    for page in range(1, 16):
        try:
            j = json.loads(fetch("https://vegaslocal.com/wp-json/bighead-mobile/v1/events?page=%d" % page, accept="application/json"))
        except Exception as e:
            if page == 1:
                raise
            break
        for it in j.get("items") or []:
            t = htmllib.unescape(it.get("title") or "").strip()
            v = htmllib.unescape(it.get("venue") or "").strip()
            u = clean_url(it.get("canonicalUrl") or "")
            st, en = it.get("startAt") or "", it.get("endAt") or ""
            m = re.match(r"(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)", st)
            if not t or not v or not u or u in seen or not m:
                continue
            seen.add(u)
            cat = it.get("category") or ""
            if V4L_SKIP.search(t) or VL_SKIP.search(t) or EB_SKIP.search(t):
                continue
            y, mo, d, hh, mi = map(int, m.groups())
            if st[:10] < today:
                continue                     # an open-ended run that began earlier has no date to list
            allday = (hh, mi) == (0, 0)
            e = {"t": v4l_title(t, v)[:110], "v": v[:80], "d": st[:10], "tm": "" if allday else pp._clock(hh, mi),
                 "ts": pp.lv_ts(y, mo, d, 19 if allday else hh, 0 if allday else mi), "ty": "festival", "gr": "festival",
                 "u": u, "src": "Vegas Local"}
            m2 = re.match(r"(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)", en)
            if m2 and it.get("endKnown") and en[:10] > st[:10]:
                if (datetime.strptime(en[:10], "%Y-%m-%d") - datetime(y, mo, d)).days > 10:
                    continue                 # a run longer than ten days is a standing promotion, not an event
                e["end"] = pp.lv_ts(*map(int, m2.groups()))
            if cat.lower() in VL_CAT:
                e["ty"], e["gr"] = VL_CAT[cat.lower()]
            else:
                for rx, ty, gr in V4L_KIND:
                    if re.search(rx, cat + " " + t, re.I):
                        e["ty"], e["gr"] = ty, gr
                        break
            if re.search(r"comedy|comedian|stand-?up", t, re.I):
                e["ty"], e["gr"] = "theater", "comedy"
            if re.search(r"golden knights|raiders|\baces\b|silver knights|aviators|lights fc|\bvs\.? ", t, re.I):
                e["ty"], e["gr"] = "sports", "sports"
            desc = clean_desc(it.get("excerpt") or "")
            if desc:
                e["desc"] = desc
            if cat:
                e["cat"] = cat[:40]
            out.append(e)
        if page >= int(j.get("pages") or 1):
            break
        time.sleep(0.4)
    STATS["Vegas Local"] = len(out)
    return out


EB_CATS = ["music", "performing-arts", "nightlife", "holiday", "food-and-drink"]   # an event under two pages keeps the first
EB_KIND = {"music": ("concert", "concert"), "performing-arts": ("theater", "theater"), "nightlife": ("club", "nightclub"),
           "holiday": ("festival", "festival"), "food-and-drink": ("festival", "festival")}
EB_SKIP = re.compile(r"gayvn|\bavn\b|adult (film|star)|speed dating|singles mixer|\bexpo booth|vendor (booth|spot)|"
                     r"\bmastermind\b|investor|real estate|\bcrypto|certification|bootcamp|masterclass|course\b|\bupgrade\b|bondage|fetish|\bkink|lingerie|\bstripper", re.I)
EB_SKIP_VENUE = re.compile(r"restaurant of the (week|month)|online|\btba\b|cabaret|gentlem[ae]n|\bto be announced\b|^tba$", re.I)


def eventbrite_vegas():
    """Eventbrite's Las Vegas category pages (major update, 18 Dec 2026): parties, crawls, local concerts, comedy and food
    nights the big ticket sites miss. Each page carries about 20 events as schema.org data (name, date, place, link)."""
    out, seen, failed, last = [], set(), [], ""
    for cat in EB_CATS:
        for page in (1, 2):
            try:
                h = fetch("https://www.eventbrite.com/d/nv--las-vegas/%s--events/?page=%d" % (cat, page), accept="text/html")
            except Exception as e:
                if page == 1:
                    failed.append(cat)
                    last = str(e)[:140]
                break
            for b in re.findall(r'<script type="application/ld\+json">(.*?)</script>', h, re.S):
                try:
                    j = json.loads(b)
                except ValueError:
                    continue
                for it in (j.get("itemListElement") or []) if isinstance(j, dict) else []:
                    ev = it.get("item") or {}
                    u, t = clean_url(ev.get("url") or ""), htmllib.unescape(ev.get("name") or "").strip()
                    loc = ev.get("location") or {}
                    v = htmllib.unescape(loc.get("name") or "").strip()
                    city = ((loc.get("address") or {}).get("addressLocality") or "").lower()
                    sd, ed = (ev.get("startDate") or "")[:10], (ev.get("endDate") or "")[:10]
                    if not u or u in seen or not t or not v or not re.match(r"\d{4}-\d\d-\d\d$", sd):
                        continue
                    seen.add(u)
                    if V4L_SKIP.search(t) or EB_SKIP.search(t + " " + (ev.get("description") or "")) or EB_SKIP_VENUE.search(v):
                        continue
                    if city and not re.search(r"las vegas|henderson|paradise|summerlin|boulder city|enterprise|spring valley", city):
                        continue
                    y, mo, d = map(int, sd.split("-"))
                    e = {"t": v4l_title(t, v)[:110], "v": v[:80], "d": sd, "tm": "", "ts": pp.lv_ts(y, mo, d, 19, 0),
                         "ty": "festival", "gr": "festival", "u": u, "src": "Eventbrite"}
                    if re.match(r"\d{4}-\d\d-\d\d$", ed) and ed > sd:
                        y2, m2, d2 = map(int, ed.split("-"))
                        if (datetime(y2, m2, d2) - datetime(y, mo, d)).days > 7:
                            continue                      # month-long "events" are standing offers, not nights out
                        e["end"] = pp.lv_ts(y2, m2, d2, 23, 0)
                    e["ty"], e["gr"] = EB_KIND[cat]
                    if re.search(r"comedy|comedian|stand-?up", t, re.I):
                        e["ty"], e["gr"] = "theater", "comedy"
                    elif re.search(r"\bmagic|magician|illusion", t, re.I):
                        e["ty"], e["gr"] = "theater", "show"
                    elif cat == "nightlife" and re.search(r"\bband\b|live music|concert|\brock\b|\bjazz\b|\bblues\b|tribute|\bpunk\b|\bmetal\b", t, re.I):
                        e["ty"], e["gr"] = "concert", "concert"
                    desc = clean_desc(ev.get("description") or "")
                    if desc:
                        e["desc"] = desc
                    e["cat"] = cat.replace("-", " ").title()
                    out.append(e)
            time.sleep(0.6)
    if failed:       # Eventbrite turns GitHub's runners away now and then (HTTP 405): a refused page keeps its last good events
        names = set(c.replace("-", " ").title() for c in failed)
        keep = [e for e in (load_json("events.json", {}).get("events") or []) if e.get("src") == "Eventbrite"
                and e.get("cat") in names and e.get("u") not in seen and max(e.get("ts", 0), e.get("end", 0)) >= NOW - 43200]
        out += keep
        STATS["Eventbrite (kept from the last build)"] = "%d (%s refused: %s)" % (len(keep), ", ".join(failed), last)
    STATS["Eventbrite"] = len(out)
    return price_nights(out, "Eventbrite", "Eventbrite", days=60)


def drais_calendar():
    """Drai's After Hours, Nightclub and Beachclub from the group's own events page (each night, artist and start time)."""
    h = _uv_get("https://www.draisgroup.com/events/")
    out, seen = [], set()
    for card in h.split('class="event-card w-dyn-item"')[1:]:
        txt = [x.strip() for x in re.split(r"<[^>]+>", card) if x.strip()]
        dts = [(i, x) for i, x in enumerate(txt) if re.match(r"[A-Z][a-z]+ \d{1,2}, 20\d\d \d{1,2}:\d\d [AP]M$", x)]
        if not dts:
            continue
        i, when = dts[-1]
        name = htmllib.unescape(txt[i + 1]) if i + 1 < len(txt) else ""
        loc = re.search(r'itemprop="location".*?itemprop="name" content="([^"]*)"', card, re.S)
        venue = htmllib.unescape(loc.group(1)) if loc else "Drai's"
        url = re.search(r'href="(https://speakeasygo\.com/[^"]+)"', card)
        try:
            dt = datetime.strptime(when, "%B %d, %Y %I:%M %p")
        except ValueError:
            continue
        if not name or (name, when, venue) in seen:
            continue
        seen.add((name, when, venue))
        beach = "beach" in venue.lower()
        out.append({"t": name[:110], "v": venue, "d": dt.strftime("%Y-%m-%d"), "tm": pp._clock(dt.hour, dt.minute),
                    "ts": pp.lv_ts(dt.year, dt.month, dt.day, dt.hour, dt.minute), "ty": "pool" if beach else "club",
                    "gr": "dayclub" if beach else "nightclub", "u": htmllib.unescape(url.group(1)) if url else "https://www.draisgroup.com/events/",
                    "src": "Drai's (official)"})
    STATS["Drai's"] = len(out)
    return price_nights(out, "Drai's (official)", "Drai's", days=45, club=True)


def _faq(ld, rx):
    for q in ld:
        if re.search(rx, q.get("name") or "", re.I):
            a = (q.get("acceptedAnswer") or {}).get("text") or ""
            return clean_desc(a, 420)
    return ""


def vc_show(u):
    page = fetch(u, timeout=30)
    prod, faq = None, []
    for block in re.findall(r'<script[^>]+application/ld\+json[^>]*>(.*?)</script>', page, re.S):
        try:
            j = json.loads(block)
        except Exception:
            continue
        for it in (j if isinstance(j, list) else j.get("@graph") or [j]):
            if not isinstance(it, dict):
                continue
            if it.get("@type") == "Product" and not prod:
                prod = it
            elif it.get("@type") == "FAQPage":
                faq = it.get("mainEntity") or []
    if not prod:
        return None
    info = {"n": htmllib.unescape(prod.get("name") or "").strip(), "at": NOW}
    about = _faq(faq, r"what (should|can) (i|you|we) expect|what is .* about") or clean_desc(prod.get("description") or "", 420)
    if about:
        info["d"] = about
    rt = prod.get("aggregateRating") or {}
    if rt.get("ratingValue") and int(rt.get("reviewCount") or 0) >= 5:
        info["r"], info["rc"] = round(float(rt["ratingValue"]), 1), int(rt["reviewCount"])
    top = _offer_low(prod.get("offers"))           # the page's "from" price: can be a resale add-on (see ADDON_RX)
    run = _faq(faq, r"how long")
    m = re.search(r"(\d{2,3})\s*(?:-|to)?\s*(?:\d{2,3})?\s*minutes|(\d(?:\.\d)?)\s*hours?", run or "", re.I)
    if m:
        info["len"] = (m.group(1) + " min") if m.group(1) else (m.group(2) + " hr")
    age = _faq(faq, r"\bage|kids|children|minimum")
    m = re.search(r"\b(\d{1,2})\s*(?:\+|and (?:over|older|up)|years? (?:of age )?(?:and|or) (?:older|over|up))", age or "", re.I)
    if m:
        info["age"] = m.group(1) + "+"
    elif re.search(r"all ages|family[- ]friendly|any age", age or "", re.I):
        info["age"] = "All ages"
    evs, venue = [], ""
    for ev in prod.get("event") or []:
        if not isinstance(ev, dict):
            continue
        loc = ev.get("location") or {}
        venue = venue or htmllib.unescape(loc.get("name") or "").strip()
        sm = re.match(r"(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})", ev.get("startDate") or "")
        if sm:
            evs.append([int(x) for x in sm.groups()] + [_offer_low(ev.get("offers"))])
    real = set(_drop_addons([e[5] for e in evs]))
    for e in evs:                                  # each date's own lowest price, add-ons dropped (0 = none listed)
        if e[5] not in real:
            e[5] = 0
    lows = [e[5] for e in evs if e[5]]
    # the page's price stands unless it is far under every real date's price (then it was an add-on)
    p = top if top and (not lows or top >= 0.5 * min(lows)) else (min(lows) if lows else 0)
    if p:
        info["p"] = p
    info["pv"] = 2                                  # prices read date by date (older entries are read again first)
    if venue:
        info["v"] = venue[:90]
    info["ev"] = sorted(evs)[:80]
    return info


def vegascom(prior):
    out = {"updated": int(prior.get("updated") or 0), "src": VC_LIST, "shows": list(prior.get("shows") or []),
           "info": dict(prior.get("info") or {})}
    if NOW - out["updated"] > 20 * 3600 or len(out["shows"]) < 100:
        try:
            page = fetch(VC_LIST, timeout=40)
            urls = sorted(set(re.findall(r'https://www\.vegas\.com/shows/[a-z0-9-]+/[a-z0-9-]+/', page)))
            if len(urls) >= 100:          # a short or broken read keeps yesterday's list
                out["shows"], out["updated"] = urls, NOW
        except Exception as e:
            ERRORS["Vegas.com show list"] = str(e)[:140]
    live = set(out["shows"])
    out["info"] = {u: v for u, v in out["info"].items() if u in live}
    old = [v for v in out["info"].values() if v.get("pv") != 2]
    for v in old:                                  # a price read before 18 Dec 2026 may be an add-on's: not shown again
        v.pop("p", None)
    todo = sorted(out["shows"], key=lambda u: ((out["info"].get(u) or {}).get("pv") == 2, (out["info"].get(u) or {}).get("at", 0)))
    todo = todo[:max(VC_PER_RUN, len(old) + 5)]

    def one(u):
        try:
            return u, vc_show(u)
        except Exception:
            return u, None
    got = 0
    with ThreadPoolExecutor(max_workers=4) as ex:
        for u, info in ex.map(one, todo):
            if info:
                out["info"][u] = info
                got += 1
    STATS["Vegas.com shows read"] = "%d this run, %d of %d on file" % (got, len(out["info"]), len(out["shows"]))
    return out


def vc_events(vc):
    """Vegas.com's dated performances as listings (merged with the other sources' copies of the same show)."""
    out, last = [], lv_date_of(NOW + 75 * 86400)
    for u, info in (vc.get("info") or {}).items():
        name, venue = info.get("n") or "", info.get("v") or ""
        if not name or not venue:
            continue
        grp = VC_GROUP.get(u.split("/shows/")[1].split("/")[0], "show")
        for y, mo, d, hh, mi, *more in info.get("ev") or []:
            date = "%04d-%02d-%02d" % (y, mo, d)
            ts = pp.lv_ts(y, mo, d, hh, mi)
            if ts < NOW - 43200 or date > last:
                continue
            e = {"t": name[:110], "v": venue, "d": date, "tm": pp._clock(hh, mi), "ts": ts, "ty": "theater",
                 "gr": grp, "u": u, "src": "Vegas.com", "vc": u}
            if more and more[0] and info.get("pv") == 2:
                e["lp"], e["lps"] = more[0], "Vegas.com"
            if info.get("d"):
                e["desc"] = info["d"]
            out.append(e)
    STATS["Vegas.com performances"] = len(out)
    return out


# ───────────────────────── 2. Ticketmaster Discovery API (optional, needs TICKETMASTER_API_KEY) ─────────────────────────
TM_KEY = os.environ.get("TICKETMASTER_API_KEY", "").strip()
TM_SKIP = re.compile(r"\bparking\b|\bupgrade\b|gift card|voucher|\bshuttle\b|test event|\bdo not use\b|"
                     r"\bpremium seating\b|season ticket|\bdeposit\b", re.I)


def ticketmaster_vegas():
    if not TM_KEY:
        STATS["Ticketmaster"] = "no key"
        return [], []
    out, onsale, seen = [], [], set()
    start = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(NOW - 6 * 3600))
    end = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(NOW + HORIZON_DAYS * 86400))
    for page in range(5):                                   # Discovery allows 1,000 results per query (5 x 200)
        q = urllib.parse.urlencode({"apikey": TM_KEY, "latlong": "36.1147,-115.1728", "radius": "30",
                                    "unit": "miles", "size": "200", "page": str(page), "sort": "date,asc",
                                    "startDateTime": start, "endDateTime": end, "locale": "*"})
        try:
            data = json.loads(fetch("https://app.ticketmaster.com/discovery/v2/events.json?" + q,
                                    accept="application/json"))
        except Exception as e:
            ERRORS["Ticketmaster"] = str(e)[:140]
            break
        for ev in (data.get("_embedded") or {}).get("events") or []:
            try:
                name = (ev.get("name") or "").strip()
                st = (ev.get("dates") or {}).get("start") or {}
                ld = st.get("localDate")
                if not name or not ld or TM_SKIP.search(name):
                    continue
                y, mo, d = (int(x) for x in ld.split("-"))
                lt = st.get("localTime") or ""
                hh, mi = (int(lt[:2]), int(lt[3:5])) if len(lt) >= 5 else (None, 0)
                venue = (((ev.get("_embedded") or {}).get("venues") or [{}])[0].get("name") or "").strip()
                key = (norm(name), ld, norm(venue)[:12])
                if key in seen:
                    continue
                seen.add(key)
                cls = (ev.get("classifications") or [{}])[0]
                seg = ((cls.get("segment") or {}).get("name") or "").lower()
                genre = ((cls.get("genre") or {}).get("name") or "")
                ty = "sports" if seg == "sports" else "theater" if seg == "arts & theatre" else "concert"
                e = {"t": name[:110], "v": venue, "d": ld, "tm": pp._clock(hh, mi) if hh is not None else "",
                     "ts": pp.lv_ts(y, mo, d, hh if hh is not None else 19, mi), "ty": ty,
                     "gr": "sports" if ty == "sports" else "theater" if ty == "theater" else "concert",
                     "u": ev.get("url") or "", "src": "Ticketmaster", "tmu": ev.get("url") or ""}
                if genre and genre.lower() not in ("undefined", "other"):
                    e["genre"] = genre
                pr = ev.get("priceRanges") or []
                if pr and pr[0].get("min") and not ADDON_RX.search(str(pr[0].get("type") or "")):
                    lo, hi = pr[0].get("min"), pr[0].get("max") or pr[0].get("min")
                    e["pr"] = "$%d" % lo + ("–$%d" % hi if hi and hi > lo else "")
                    if lo >= 5:
                        e["lp"], e["lps"] = int(round(lo)), "Ticketmaster"
                code = ((ev.get("dates") or {}).get("status") or {}).get("code") or ""
                if code and code != "onsale":
                    e["st"] = code
                imgs = sorted((i for i in ev.get("images") or [] if i.get("ratio") == "16_9" and i.get("width", 0) <= 1100),
                              key=lambda i: -i.get("width", 0))
                if imgs:
                    e["img"] = imgs[0]["url"]
                out.append(e)
                sales = ev.get("sales") or {}
                pub = ((sales.get("public") or {}).get("startDateTime") or "")
                for kind, when, label in [("general", pub, "General on-sale")] + [
                        ("presale", (p.get("startDateTime") or ""), p.get("name") or "Presale")
                        for p in (sales.get("presales") or [])]:
                    if not when:
                        continue
                    import calendar as _c
                    ots = _c.timegm(time.strptime(when[:19], "%Y-%m-%dT%H:%M:%S"))
                    if NOW < ots < NOW + 45 * 86400:
                        loc = pp.lv_dt(ots)
                        onsale.append({"event": name, "artist": name, "venue": venue, "onsale_ts": ots,
                                       "onsale_date": loc.strftime("%Y-%m-%d"),
                                       "onsale_time": pp._clock(loc.hour, loc.minute), "kind": kind,
                                       "label": label[:60], "show_date": ld, "src": "Ticketmaster",
                                       "src_url": ev.get("url") or ""})
            except Exception:
                continue
        pg = data.get("page") or {}
        if page + 1 >= int(pg.get("totalPages") or 0):
            break
        time.sleep(0.3)
    STATS["Ticketmaster"] = len(out)
    return out, onsale


# ───────────────────────── 3. Merge every source into one calendar ─────────────────────────
def from_pp(e):
    ts = int(e.get("ts") or 0)
    o = {"t": e.get("artist") or e.get("name") or "", "v": e.get("venue") or e.get("city") or "Las Vegas",
         "d": e.get("date") or (lv_date_of(ts) if ts else ""), "tm": e.get("time", ""),
         "ts": ts, "ty": e.get("type", ""), "gr": e.get("group", ""), "u": e.get("url", ""),
         "src": e.get("src", "")}
    for a, b in (("venue_url", "vu"), ("end_ts", "end"), ("major", "major"), ("tk", "tk"), ("dateLabel", "dl"),
                 ("curated", "cur"), ("lp", "lp"), ("lps", "lps")):
        if e.get(a):
            o[b] = e[a]
    return o


SRC_RANK = {"Fontainebleau Las Vegas": 0, "LIV Las Vegas": 0.5, "Club calendar (official)": 0.6, "Drai's (official)": 0.6, "Concerts.Vegas": 2, "Ticketmaster": 3, "Vegas4Locals": 4, "Eventbrite": 4.5, "Vegas Local": 4.6, "Vegas.com": 5}


def _absorb(base, other):
    """Fold a duplicate into the entry we keep."""
    for k in ("tmu", "pr", "img", "st", "genre", "vu", "cat", "end", "dl", "desc", "vc"):
        if other.get(k) and not base.get(k):
            base[k] = other[k]
    if other.get("lp"):                 # the lower price wins, unless it is under 30% of the other (an add-on, see ADDON_RX)
        a, b = base.get("lp") or 0, other["lp"]
        if not a or (b < a and b >= 0.3 * a) or a < 0.3 * b:
            base["lp"], base["lps"] = b, other.get("lps") or other.get("src") or ""
    if other.get("tm") and not base.get("tm"):
        base["tm"], base["ts"] = other["tm"], other["ts"]
    for k in ("fb", "major", "cur"):
        if other.get(k):
            base[k] = other[k]
    if other.get("tk"):
        base["tk"] = sorted(set(base.get("tk") or []) | set(other["tk"]))
    if other.get("src") and other["src"] != base.get("src"):
        base.setdefault("also", [])
        if other["src"] not in base["also"]:
            base["also"].append(other["src"])
        if other["src"] == "Ticketmaster" and other.get("u"):
            base["tmu"] = base.get("tmu") or other["u"]


def same_show(a, b):
    ta, tb = set(tokens(a["t"])), set(tokens(b["t"]))
    if not ta or not tb:
        return False
    small, big = (ta, tb) if len(ta) <= len(tb) else (tb, ta)
    if not small <= big:
        return False
    va, vb = set(tokens(a["v"])), set(tokens(b["v"]))
    return bool(va & vb) or (FB_VENUE_RX.search(a["v"]) and FB_VENUE_RX.search(b["v"])) or not va or not vb


def merge(all_events):
    exact = {}
    for e in sorted(all_events, key=lambda x: SRC_RANK.get(x.get("src"), 1)):
        if not e.get("t") or not e.get("d"):
            continue
        k = (e["d"], norm(e["t"])[:30], norm(e["v"])[:10], e.get("tm", ""))
        if k in exact:
            _absorb(exact[k], e)
        else:
            exact[k] = dict(e)
    by_day = {}
    for e in exact.values():
        by_day.setdefault(e["d"], []).append(e)
    out = []
    for day, evs in by_day.items():
        evs.sort(key=lambda x: SRC_RANK.get(x.get("src"), 1))
        kept = []
        for e in evs:                       # the same show from two sources (or twice from one) -> one entry
            twin = next((k for k in kept if same_show(k, e)
                         and (not k.get("tm") or not e.get("tm") or k["tm"] == e["tm"])), None)
            if twin is not None:
                _absorb(twin, e)
            else:
                kept.append(e)
        groups = []                         # one card per show per day: "7:00 PM & 9:30 PM"
        for e in sorted(kept, key=lambda x: x["ts"]):
            g = next((g for g in groups if same_show(g[0], e)), None)
            if g is not None:
                g.append(e)
            else:
                groups.append([e])
        for g in groups:
            base = g[0]
            times = []
            for x in g:
                if x.get("tm") and x["tm"] not in times:
                    times.append(x["tm"])
                if x is not base:
                    _absorb(base, x)
            if len(times) > 1:
                base["tm"] = " & ".join(times)
                base["times"] = times
            out.append(base)
    for e in out:
        if FB_VENUE_RX.search(e.get("v", "")) or e.get("src") == "Fontainebleau Las Vegas":
            e["fb"] = 1
    out.sort(key=lambda x: (x["ts"], x["t"]))
    return out


# ───────────────────────── 4. Las Vegas-only news desk ─────────────────────────
NEWS_TABS = ["Fontainebleau", "Trending Online", "Deals & Promos", "Pop-ups & Limited", "Openings & Closings",
             "Shows & Residencies", "Concerts & Tickets", "Nightlife", "Dining & Chefs", "Holiday & Events", "Sports",
             "Resorts & Casinos", "City & Travel", "More Vegas"]


def gn(q, days=4):
    return ("https://news.google.com/rss/search?q=" + urllib.parse.quote_plus(q + " when:%dd" % days)
            + "&hl=en-US&gl=US&ceid=US:en")


# (label, Google News query, local Las Vegas outlet?)
NEWS_QUERIES = [
    ("Fontainebleau", '"Fontainebleau Las Vegas"', False),
    ("Fontainebleau venues", 'BleauLive OR "LIV Las Vegas" OR "LIV Beach" OR "Oasis Ice Rink" Fontainebleau', False),
    ("Residencies", '"Las Vegas residency" OR "Vegas residency" OR "residency in Las Vegas"', False),
    ("Shows", '"Las Vegas" (show OR cirque OR magician OR comedian OR headliner) (announces OR opens OR returns OR debut OR extends)', False),
    ("Sphere", '"Sphere" "Las Vegas" (show OR concert OR residency OR film OR experience)', False),
    ("Concerts", '"Las Vegas" (concert OR tour OR "on sale" OR presale) (T-Mobile OR Allegiant OR "Dolby Live" OR Colosseum OR "Resorts World" OR "Encore Theater" OR BleauLive OR "PH Live" OR "Michelob Ultra")', False),
    ("Dining", '"Las Vegas" (restaurant OR chef OR steakhouse OR dining) (opens OR opening OR new OR closes OR michelin OR menu)', False),
    ("Nightlife", '"Las Vegas" (nightclub OR dayclub OR "pool party" OR "DJ residency")', False),
    ("Strip", '"Las Vegas Strip" (casino OR resort OR hotel OR attraction)', False),
    ("Openings", '"Las Vegas" ("now open" OR opening OR closing OR "will close" OR reopen) (Strip OR casino OR attraction OR resort OR restaurant)', False),
    ("Holiday", '"Las Vegas" (Christmas OR holiday OR "New Year\'s Eve" OR fireworks OR "Lunar New Year")', False),
    ("Things to do", '"Las Vegas" ("things to do" OR "this weekend")', False),
    ("Sports", '"Las Vegas" (Raiders OR "Golden Knights" OR Aces OR UFC OR boxing OR NFR OR "Las Vegas Bowl" OR "Grand Prix")', False),
    ("Travel", '"Harry Reid" airport OR LVCVA OR "Las Vegas Convention Center" OR "Las Vegas" tourism', False),
    # local guides with no working feed of their own, read through Google News (Audit #001, 17 Dec 2026). Newsrooms
    # with a feed of their own are read only through it (23 Dec 2026): Google re-dated their old stories as new.
    ("Las Vegas Advisor", 'site:lasvegasadvisor.com', True),
    ("Las Vegas Magazine", 'site:lasvegasmagazine.com', True),
    ("vegaslocal.com", 'site:vegaslocal.com', True),
    ("Billboard", 'site:billboard.com "Las Vegas"', False),
    ("Variety", 'site:variety.com "Las Vegas"', False),
    ("Travel Weekly", 'site:travelweekly.com "Las Vegas"', False),
    ("Robb Report", 'site:robbreport.com "Las Vegas"', False),
    # the desk's list of local sites (13 Dec 2026): those with no feed of their own are read through Google News
    ("Eater", 'site:eater.com "Las Vegas"', False),
    ("KNPR", 'site:knpr.org (Las Vegas OR Strip OR casino OR restaurant OR show OR events)', True),
    ("Vegas Magazine", 'site:vegasmagazine.com', True),
    ("BroadwayWorld", 'site:broadwayworld.com "Las Vegas"', False),
    ("Thrillist", 'site:thrillist.com "Las Vegas"', False),
    ("Travel + Leisure", 'site:travelandleisure.com "Las Vegas"', False),
    ("Conde Nast Traveler", 'site:cntraveler.com "Las Vegas"', False),
    ("Visit Las Vegas", 'site:visitlasvegas.com OR site:lvcva.com', True),
    ("World Casino Directory", 'site:worldcasinodirectory.com "Las Vegas"', False),
    ("Las Vegas Locally", 'site:lasvegaslocally.com', True),
    ("Fremont Street", '"Fremont Street Experience" OR "Downtown Las Vegas" (concert OR event OR opens OR festival)', False),
    # 13 Dec 2026: what guests ask about before the papers catch up - deals and hotel offers, pop-ups, club nights,
    # what is going viral, conventions in town and road closures
    ("Deals", '"Las Vegas" (deals OR "happy hour" OR discount OR "special offer" OR "locals discount" OR "free admission" OR "dining special")', False),
    ("Hotel offers", '"Las Vegas" (resort OR hotel OR casino) (package OR promotion OR "room rate" OR staycation OR "resort credit" OR "special offer")', False),
    ("Pop-ups", '"Las Vegas" ("pop-up" OR "pop up" OR "limited-time" OR "limited time" OR "one night only" OR takeover OR "holiday market")', False),
    ("Club nights", '"Las Vegas" (LIV OR XS OR Omnia OR Hakkasan OR Marquee OR Zouk OR "Drai\'s" OR "Encore Beach Club" OR "Wet Republic" OR "On The Record" OR Tao) (DJ OR lineup OR residency OR "New Year\'s Eve" OR party)', False),
    ("Viral", '"Las Vegas" (viral OR TikTok OR Instagram OR influencer OR Reddit OR "social media" OR trending)', False),
    ("Conventions", '"Las Vegas" (convention OR conference OR expo OR "trade show") (attendees OR "this week" OR "kicks off" OR returns)', False),
    ("Road closures", '"Las Vegas" ("road closure" OR "road closures" OR "traffic alert" OR "lane closures" OR "Strip closure" OR detour)', False),
    ("Fontainebleau offers", 'Fontainebleau "Las Vegas" (offer OR package OR promotion OR "happy hour" OR menu OR "New Year\'s Eve")', False),
]

# Local newsrooms' own feeds: every story, not only what Google News picks (label, RSS address, local outlet?)
NEWS_FEEDS = [
    ("Las Vegas Sun", "https://lasvegassun.com/feeds/headlines/all/", True),
    ("FOX5 Las Vegas", "https://www.fox5vegas.com/arc/outboundfeeds/rss/?outputType=xml&size=50", True),
    ("8 News Now", "https://www.8newsnow.com/feed/", True),
    ("KTNV", "https://www.ktnv.com/news.rss", True),           # 23 Dec 2026: index.rss held only 3 stories
    ("Vital Vegas", "https://www.casino.org/vitalvegas/feed/", True),
    ("Casino.org", "https://www.casino.org/news/feed/", False),
    # each checked 13 Dec 2026 to answer with fresh stories
    ("News 3 Las Vegas", "https://news3lv.com/news/local.rss", True),
    ("News 3 Las Vegas", "https://news3lv.com/news/entertainment.rss", True),
    ("Top of Las Vegas", "https://topoflasvegas.com/feed/", True),            # restaurant and show openings and closings
    ("VegasNews.com", "https://www.vegasnews.com/feed/", True),
    ("Las Vegas Then and Now", "https://lasvegasthenandnow.com/feed/", True),
    ("Vegas Advantage", "https://vegasadvantage.com/feed/", True),
    ("Electronic Vegas", "https://electronic.vegas/feed/", True),
    ("The Nevada Independent", "https://thenevadaindependent.com/feed", False),
    ("Nevada Current", "https://nevadacurrent.com/feed/", False),
    ("Review-Journal", "https://www.reviewjournal.com/feed/", True),
    ("Eater Vegas", "https://vegas.eater.com/rss/index.xml", True),     # Atom: openings and the best-of lists
    # BleauRadar Audit #001 (17 Dec 2026): the local papers and guides the desk reads, each checked for fresh stories
    ("Las Vegas Weekly", "https://lasvegasweekly.com/feeds/headlines/ae/", True),        # "What to do in Las Vegas this week"
    ("Las Vegas Weekly", "https://lasvegasweekly.com/feeds/headlines/nightlife/", True),
    ("Las Vegas Weekly", "https://lasvegasweekly.com/feeds/headlines/news/", True),
    ("VegasInc", "https://vegasinc.lasvegassun.com/feeds/headlines/all/", True),         # resort business, fireworks, openings
    # Audit #001, 18 Dec 2026: the rest of the desk's list of local sites, each checked to answer with stories from this week
    # (dormant ones were left out: Access Vegas, iFun Vegas, Vegas Primer, Shane Loves Vegas, Vegas Girl, 360 News, Las Vegas
    # Casino News, Las Vegas Nightclubs; no feed at all: Las Vegas Advisor, Las Vegas Magazine, Vegas Magazine, Las Vegas Locally,
    # vegaslocal.com and World Casino Directory, which come in through the Google News site searches above)
    ("Neon (Review-Journal)", "https://neon.reviewjournal.com/feed/", True),            # shows, nightlife, dining
    ("Desert Companion", "https://knpr.org/desert-companion.rss", False),                # KNPR's arts and food magazine
    ("Spotlight Vegas", "https://spotlight.vegas/feed/", True),
    ("CDC Gaming", "https://cdcgaming.com/feed/", False),                                  # casino business (Vegas stories only)
    ("New Game Network", "https://newgamenetwork.com/feed/", False),
    ("The LINQ Promenade", "https://linqpromenade.com/events/feed/", True),              # its restaurants' holiday menus and specials
    # 23 Dec 2026: the newsrooms' fuller section feeds, and the ticket papers read from their own feeds (each checked
    # to answer with this week's stories, every one dated)
    ("8 News Now", "https://www.8newsnow.com/news/local-news/feed/", True),
    ("8 News Now", "https://www.8newsnow.com/entertainment/feed/", True),
    ("Review-Journal", "https://www.reviewjournal.com/local/feed/", True),
    ("Review-Journal", "https://www.reviewjournal.com/business/casinos-gaming/feed/", True),
    ("Las Vegas Sun", "https://lasvegassun.com/feeds/headlines/business/", True),
    ("TicketNews", "https://www.ticketnews.com/feed/", False),
    ("Pollstar", "https://news.pollstar.com/feed/", False),
]
SPANISH = set("un una en el los del para con que por inaugura celebra anuncia nuevo nueva est\u00e1 m\u00e1s a\u00f1o".split())

VEGAS_STRICT = re.compile(
    r"\bvegas\b|\bthe strip\b|fremont street|fontainebleau|bellagio|caesars palace|\bwynn\b|venetian|palazzo|"
    r"\bmgm grand\b|cosmopolitan|resorts world|\bsahara las vegas\b|\bthe strat\b|circa (?:resort|las vegas)|"
    r"golden nugget|mandalay bay|\bluxor\b|excalibur|park mgm|new york-new york|planet hollywood|\blinq\b|"
    r"harrah'?s las vegas|horseshoe las vegas|treasure island|area ?15|allegiant stadium|t-mobile arena|"
    r"golden knights|\bvgk\b|las vegas raiders|las vegas aces|\bnfr\b|national finals rodeo|reid international|"
    r"\blvcva\b|\bunlv\b|bleau ?live|dolby live|the colosseum|henderson, nev|summerlin|sphere (?:las vegas|residency)", re.I)
# A local outlet's story with no "Vegas" in the title must still name a Las Vegas place or venue.
VENUE_RX = re.compile(
    r"fontainebleau|bellagio|caesars|\bwynn\b|\bencore\b|venetian|palazzo|\bmgm\b|\baria\b|cosmopolitan|"
    r"resorts world|sahara|\bstrat\b|\bcirca\b|golden nugget|mandalay|luxor|excalibur|park mgm|planet hollywood|"
    r"flamingo|\blinq\b|harrah|horseshoe|treasure island|\bpalms\b|virgin hotels|area ?15|\bsphere\b|allegiant|"
    r"t-mobile arena|dolby live|colosseum|\bthe strip\b|\bstrip\b|las vegas blvd|fremont|downtown las vegas|"
    r"red rock casino|green valley ranch|south point|durango casino|westgate|hard rock|\braiders\b|"
    r"golden knights|\bvgk\b|\baces\b|\bnfr\b|reid (?:international )?airport|convention center", re.I)
# Every kept story must be about something a concierge would be asked about.
TOPIC_RX = re.compile(
    r"residenc|cirque|magic|comed|musical|theat|headlin|concert|\btours?\b|tickets?|on sale|presale|\bsphere\b|"
    r"\bshows?\b|perform|restaurant|chef|dining|steakhouse|menu|brunch|buffet|food hall|cocktail|\bbars?\b|lounge|"
    r"nightclub|dayclub|pool party|\bdjs?\b|casino|resort|hotel|\bstrip\b|suites?|attraction|museum|exhibit|"
    r"experience|ice rink|firework|new year|\bnye\b|christmas (?:show|lights|market|display|events?|eve|day|tree|"
    r"village|spectacular|dinner|brunch|buffet)|holiday (?:shows?|lights|market|display|events?|celebration|"
    r"spectacular|train|brunch|menu|dinner|tea)|lunar new year|festival|things to do|this weekend|"
    r"where to (?:see|eat|go|watch|celebrate)|\bopen(?:s|ing|ed)?\b|\bclos(?:e|es|ing|ed)\b|debut|raiders|"
    r"golden knights|\bvgk\b|\baces\b|\bufc\b|boxing|\bnfr\b|rodeo|grand prix|\bf1\b|stadium|arena|convention|"
    r"airport|flights?|touris|visitors|shopping|\bspa\b|golf|helicopter|wedding|chapel|\bnba\b|\bmlb\b|athletics|"
    r"jackpot|fontainebleau|\bwynn\b|caesars|\bmgm\b|venetian|bellagio|cosmopolitan|resorts world|\bcirca\b|"
    r"sahara|\bstrat\b|\blinq\b|luxor|mandalay|area ?15|traffic|road closures?|closures|detours?|monorail|"
    r"rideshare|parking|resort fees?|deals?|promo|happy hours?|discount|pop[- ]?ups?|limited[- ]time|takeover|viral|"
    r"tiktok|instagram|reddit|influencer|social media|trending|expo|conference", re.I)
OFFTOPIC_RX = re.compile(
    r"\b(shooting|stabb\w*|murder\w*|homicide|killed|killing|kills|gunfire|gunman|obituary|arrest\w*|charged|"
    r"sentenced|police|cops|crash|collision|fatal\w*|suspect|court|judge|trial|lawsuit|sued|election|ballot|"
    r"senator|congress\w*|governor|legislat\w*|schools?|ccsd|students?|teachers?|wildfire|missing|abuse|assault|"
    r"robbery|burglar\w*|fentanyl|overdose|homeless\w*|eviction|mortgage|stocks?|shares|earnings call|"
    r"weather service|school district|sheriff|indicted|guilty|prison|jail|reservation codes|"
    r"live ?stream\w*|watch (?:free|online|live)|crash\w*|fleeing|fled|disturbance|911)\b", re.I)
# Stories about somewhere else that only share a Vegas name (Wynn Al Marjan, Rome's Colosseum, Sands in Macau)
AWAY_RX = re.compile(r"al marjan|ras al khaimah|\bmaca[uo]\b|\brome\b|\bitaly\b|atlantic city|\bdubai\b|abu dhabi|"
                     r"singapore|\bosaka\b|\bjapan\b|bahamas|biloxi|\breno\b|lake tahoe", re.I)


def _spam(t):
    """Stream-spam titles: decorated letters (U+1D400-1D7FF), full-width forms, '**'."""
    return "**" in t or any(0x1D400 <= ord(c) <= 0x1D7FF or 0xFF01 <= ord(c) <= 0xFF5E for c in t)
TAB_RULES = [(t, re.compile(rx, re.I)) for t, rx in [
    ("Fontainebleau", r"fontainebleau|bleau ?live|\bliv (?:las vegas|beach|nightclub)\b|oasis ice rink"),
    ("Trending Online", r"\bviral\b|tiktok|instagram|influencer|reddit|social media|\btrending\b|backlash|outrage|"
                        r"\bmemes?\b|youtuber|content creator|fans (?:react|slam|blast)|internet (?:reacts|is)"),
    ("Deals & Promos", r"\bdeals\b|\bpromo(?:tions?)?\b|happy hours?|discount|\bbogo\b|special offers?|\bpackages?\b|"
                       r"savings?|half[- ]off|\d+% off|\bfree (?:show|drinks?|parking|admission|entry|things|events?|"
                       r"tickets?|concerts?|fun)|cheap|bargain|staycation|locals? (?:deals?|rates?|discounts?)|"
                       r"\bcomp(?:s|ed)?\b|price (?:drop|cut)|under \$\d+|for \$\d+|resort credit"),
    # weather, traffic and the airport tell the desk how guests get around today: ahead of openings, holidays and sports
    ("City & Travel", r"lane closures?|road closures?|street closures?|traffic|detours?|freeway|\bi-15\b|\bairport\b|\breid\b|"
                      r"\bflights?\b|\bweather\b|forecast|\bwinds?\b|gusty|\bchilly\b|cold (?:weather|front|snap)|\bfreez|\brain\b|"
                      r"\bstorms?\b|\btemps\b|temperatures?|heat (?:wave|warning)|\bski\b|chairlift|lee canyon|mount charleston|mt\.? charleston|"
                      r"hoover dam|valley of fire"),
    ("Pop-ups & Limited", r"pop[- ]?ups?\b|limited[- ]time|one[- ]night[- ]only|one weekend only|limited run|"
                          r"for a limited|holiday market|christmas market|night market"),
    ("Sports", r"raiders|golden knights|\bvgk\b|\baces\b|\bufc\b|boxing|\bnfr\b|rodeo|grand prix|\bf1\b|\bnfl\b|"
               r"\bnhl\b|\bnba\b|\bwnba\b|\bmlb\b|athletics|las vegas bowl|super bowl|march madness|playoff|"
               r"\bgame\b|\bmatch\b|\bfight\b|championship"),
    ("Shows & Residencies", r"residenc|cirque|magic|magician|comedian|comedy|musical|\bshows?\b|theat|burlesque|"
                            r"tribute|headlin|sphere|spectacular"),
    ("Concerts & Tickets", r"concert|(?<!take a )(?<!a guided )(?<!walking )\btour\b(?! (?:of|the|through|inside))|tickets?|on sale|presale|lineup|album|perform"),
    ("Nightlife", r"nightclub|dayclub|\bclub\b|\bdjs?\b|pool party|nightlife|lounge|\bedc\b|after ?party"),
    ("Dining & Chefs", r"restaurant|chef|dining|steakhouse|menu|brunch|buffet|sushi|pizza|bakery|cocktail|\bbars?\b|"
                       r"eatery|food hall|michelin|tasting|omakase|burger|\bcafe\b|coffee|dessert|\beat\b"),
    ("Holiday & Events", r"christmas|holiday|new year|\bnye\b|firework|lunar|thanksgiving|halloween|valentine|easter|"
                         r"parade|things to do|this weekend|\bevents?\b|celebrat|ice rink|santa|festival"),
    ("Openings & Closings", r"\bopen(?:s|ing|ed)?\b|now open|clos(?:e|es|ing|ed|ure)\b|reopen|debut|shutter|"
                            r"last day|farewell|coming soon|groundbreaking|implosion|demolition|renovat"),
    ("Resorts & Casinos", r"casino|resort|hotel|\bstrip\b|gaming|suites?|\btower\b|operator|acquisition|union|"
                          r"workers|layoff|resort fee|parking|revenue|visitation"),
    ("City & Travel", r"airport|\breid\b|flights?|airline|traffic|convention|\bces\b|touris|visitors|lvcva|"
                      r"monorail|\bloop\b|brightline|rail"),
]]
NEWS_STOP = set(("the a an and or of to in for on at with from by is are was be as it its this that new las vegas "
                 "vegas says will after over more than into about".split()))


# Copy-paste and machine-written outlets that only repeat other papers' stories (seen in news.json, 13 Dec 2026)
# index and search pages that read like headlines, and places named Las Vegas that are not the city
NEWS_JUNK = re.compile(r"ticket . hotel packages|\bsearch results\b|\| news, weather, sports|topic chip|las vegas trail|santa rosa county|navarre|"
                       r"las vegas,? (?:new mexico|nm)\b|\blas vegas (?:nm|n\.m\.)", re.I)
NEWS_SKIP_SRC = re.compile(r"wisevoter|hoodline|deeparrival|rus tourism|travelhost|newsbreak|bvm sports|a to z sports|"
                           r"knowledia|newsbytes|headtopics|biztoc|britannica|wikipedia|tripadvisor|upgraded points|yelp", re.I)
_WD = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
_MON = {m: i + 1 for i, m in enumerate("jan feb mar apr may jun jul aug sep oct nov dec".split())}
_WDATE_RX = re.compile(r"\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday),? (jan|feb|mar|apr|may|jun|jul|aug|"
                       r"sep|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?\b", re.I)
_YDATE_RX = re.compile(r"\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2}(?:st|nd|rd|th)?,? (20\d\d)\b",
                       re.I)


def _stale(t):
    """A story about a day already gone: 'Sunday, April 20' is a Sunday only in 2025 (Google News re-dates old
    pages), or an explicit date in an earlier year with no word of this year or the next."""
    today = datetime.fromtimestamp(NOW, timezone.utc).date()
    for wd, mon, day in _WDATE_RX.findall(t):
        good = False
        for yy in (today.year - 1, today.year, today.year + 1):
            try:
                d0 = datetime(yy, _MON[mon.lower()[:3]], int(day)).date()
            except ValueError:
                continue
            if d0.weekday() == _WD.index(wd.lower()) and -10 <= (d0 - today).days <= 400:
                good = True
        if not good:
            return True
    m = _YDATE_RX.search(t)
    if m and int(m.group(1)) < today.year and not re.search(r"\b(?:%d|%d)\b" % (today.year, today.year + 1), t):
        return True
    return False


def _names(t):
    """Two-word proper names in a title (Sophie Cunningham), for the one viral story told by six outlets."""
    return set(re.findall(r"\b([A-Z][a-z]+ [A-Z][a-z]+)\b", t)) - {"Las Vegas", "Golden Knights", "New Year", "Sin City"}


def _sig(title):
    return set(w for w in re.findall(r"[a-z0-9']+", title.lower()) if len(w) > 2 and w not in NEWS_STOP)


# Google News re-dates old pages from some newsrooms: on 23 Dec 2026, 38 of the 50 News 3 (KSNV) stories and 30 of
# the 33 TicketNews stories it gave as this week's were months old (the oldest a year), and so were an F1 piece from
# June, a 2020 airport-lounge list and a 2018 KTNV story. The newsrooms' own feeds date every story truly. So a Google
# result from a newsroom read through its own feed is dropped (that feed has its new stories), and every other Google
# result is opened once and kept only when the publisher's own page dates it within the week.
OWN_FEED_SITES = re.compile(
    r"(?:^|\.)(?:news3lv\.com|ksnv\.com|ktnv\.com|8newsnow\.com|fox5vegas\.com|reviewjournal\.com|lasvegassun\.com|"
    r"lasvegasweekly\.com|casino\.org|vitalvegas\.com|vegas\.eater\.com|topoflasvegas\.com|vegasnews\.com|"
    r"lasvegasthenandnow\.com|vegasadvantage\.com|electronic\.vegas|thenevadaindependent\.com|nevadacurrent\.com|"
    r"spotlight\.vegas|cdcgaming\.com|newgamenetwork\.com|linqpromenade\.com|ticketnews\.com|pollstar\.com)$", re.I)
# the same newsrooms by the names Google gives them (a story kept from an earlier run carries no address of its source)
OWN_FEED_NAMES = re.compile(r"\b(?:KSNV|News 3 Las Vegas|KTNV|KLAS|8 News Now|FOX5 (?:Las )?Vegas|FOX 5 Las Vegas|"
                            r"Review-Journal|Las Vegas Sun|Las Vegas Weekly|VegasInc|Casino\.org|Vital Vegas|Eater Vegas|"
                            r"Top of Las Vegas|VegasNews|Las Vegas Then and Now|Vegas Advantage|Electronic Vegas|"
                            r"Nevada Independent|Nevada Current|Spotlight Vegas|CDC Gaming|New Game Network|TicketNews|"
                            r"Pollstar)\b|news3lv|ktnv\.com|8newsnow|fox5vegas|reviewjournal|lasvegassun", re.I)
# reference and booking pages that Google re-dates: never news
EVERGREEN_SITES = re.compile(r"(?:^|\.)(?:britannica\.com|wikipedia\.org|tripadvisor\.[a-z.]+|yelp\.com|expedia\.com|"
                             r"booking\.com|hotels\.com|kayak\.com|lonelyplanet\.com|frommers\.com|fodors\.com|"
                             r"upgradedpoints\.com)$", re.I)
NEWS_CHECK_FILE = "newscheck.json"
NEWS_CHECK = {}       # Google News link (hashed) -> [publisher's address, publish time (0 = its page gave none), first seen]
NEWS_CHECK_MAX = 300  # links opened in one run; the rest wait for the next run
_GN_ID_RX = re.compile(r"news\.google\.com/(?:rss/)?articles/([A-Za-z0-9_-]{20,})")
_PUB_RX = [
    re.compile(r"<meta[^>]+(?:property|name|itemprop)=[\"'](?:article:published_time|og:published_time|datePublished|"
               r"pubdate|publishdate|publish-date|parsely-pub-date|sailthru\.date|dc\.date\.issued|date)[\"'][^>]*?"
               r"content=[\"']([^\"']+)", re.I),
    re.compile(r"<meta[^>]+content=[\"']([^\"']+)[\"'][^>]*(?:property|name|itemprop)=[\"'](?:article:published_time|"
               r"og:published_time|datePublished|pubdate|publishdate|parsely-pub-date)[\"']", re.I),
    re.compile(r"\"datePublished\"\s*:\s*\"([^\"]+)\""),
    re.compile(r"<time[^>]+datetime=[\"']([^\"']+)", re.I),
]
_URL_DATE_RX = re.compile(r"/(20\d\d)[/-](\d\d)[/-](\d\d)(?:/|-|$)|[/_-](20\d\d)(\d\d)(\d\d)(?:[/_.-]|$)")


def _host(u):
    return re.sub(r"^www\.", "", urllib.parse.urlparse(u or "").netloc.lower())


def _nk(gid):
    return hashlib.sha1(gid.encode()).hexdigest()[:16]


def _get_text(url, data=None, headers=None, limit=600000):
    h = {"User-Agent": UA, "Accept-Language": "en-US,en;q=0.9"}
    h.update(headers or {})
    for attempt in range(3):          # Google answers a burst with 429: wait, then ask again
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=h), timeout=25) as r:
                return r.geturl(), (r.read(limit) if limit else r.read()).decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503) or attempt == 2:
                raise
            time.sleep((4, 10)[attempt])


def _when(s):
    """A date as pages write it (ISO 8601 or e-mail style) -> Unix time, or 0."""
    s = (s or "").strip()
    try:
        d = datetime.fromisoformat(s.replace("Z", "+00:00"))
        return int((d if d.tzinfo else d.replace(tzinfo=timezone.utc)).timestamp())
    except ValueError:
        pass
    try:
        return int(email.utils.parsedate_to_datetime(s).timestamp())
    except (TypeError, ValueError, IndexError):
        pass
    m = re.match(r"(20\d\d)-(\d\d)-(\d\d)", s)
    if m:
        try:
            return int(datetime(int(m.group(1)), int(m.group(2)), int(m.group(3)), tzinfo=timezone.utc).timestamp())
        except ValueError:
            pass
    return 0


def _gn_resolve(gid):
    """The publisher's own address behind a Google News link. Google's article page carries a signature that its own
    batchexecute call turns into the address (the way news.google.com opens a story); older links hold it plainly."""
    try:
        raw = base64.urlsafe_b64decode(gid + "=" * (-len(gid) % 4))
        i = raw.find(b"http")
        if i >= 0 and b"AU_yqL" not in raw:
            return re.split(rb"[\x00-\x1f\x7f-\xff]", raw[i:])[0].decode("ascii", "replace")
    except (ValueError, TypeError):
        pass
    _u, page = _get_text("https://news.google.com/rss/articles/%s?oc=5" % gid, limit=0)
    sg, ts = re.search(r'data-n-a-sg="([^"]+)"', page), re.search(r'data-n-a-ts="([^"]+)"', page)
    if not (sg and ts):
        return ""
    inner = ('["garturlreq",[["X","X",["X","X"],null,null,1,1,"US:en",null,1,null,null,null,null,null,0,1],'
             '"X","X",1,[1,1,1],1,1,null,0,0,null,0],"%s",%s,"%s"]' % (gid, ts.group(1), sg.group(1)))
    body = "f.req=" + urllib.parse.quote(json.dumps([[["Fbv4je", inner, None, "generic"]]]))
    _u, resp = _get_text("https://news.google.com/_/DotsSplashUi/data/batchexecute", data=body.encode(),
                         headers={"Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"})
    real = json.loads(json.loads(resp.split("\n\n")[1])[0][2])[1]
    return real if isinstance(real, str) and real.startswith("http") else ""


def _page_pub(url):
    """When the publisher's own page says the story came out (article meta, JSON-LD or <time>), else the date in
    its address; 0 when the page gives none or turns the reader away."""
    try:
        final, text = _get_text(url)
    except Exception:
        final, text = url, ""
    for rx in _PUB_RX:
        m = rx.search(text)
        if m:
            ts = _when(htmllib.unescape(m.group(1)))
            if ts:
                return ts
    m = _URL_DATE_RX.search(final) or _URL_DATE_RX.search(url)
    if m:
        g = [x for x in m.groups() if x]
        try:
            return int(datetime(int(g[0]), int(g[1]), int(g[2]), tzinfo=timezone.utc).timestamp())
        except ValueError:
            pass
    return 0


def _gn_check(gid):
    """[publisher's address, publish time, first seen] for one Google News link, or None when Google would not say."""
    try:
        real = _gn_resolve(gid)
    except Exception:
        return None
    return [real, _page_pub(real), NOW] if real else None


def save_news_check():
    """newscheck.json: one link per line, kept 14 days after it was first seen."""
    keep = {k: v for k, v in NEWS_CHECK.items() if isinstance(v, list) and len(v) == 3 and v[2] >= NOW - 14 * 86400}
    path = os.path.join(DATA, NEWS_CHECK_FILE)
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        f.write('{"at":%d,"links":{\n' % NOW + ",\n".join(
            json.dumps(k) + ":" + json.dumps(v, ensure_ascii=False) for k, v in sorted(keep.items())) + "\n}}\n")
    os.replace(path + ".tmp", path)


def vegas_news(prior_items):
    raw = []

    def run(q):
        label, query, local = q
        # undated=0: a story whose feed gives no readable date is never taken as new
        items = pp._fetch_rss(label, query if query.startswith("http") else gn(query), undated=0)
        return [(ts, t, l, s, local, d or _host(l)) for ts, t, l, s, d, _n in items]
    with ThreadPoolExecutor(max_workers=6) as ex:
        for res in ex.map(run, NEWS_QUERIES + NEWS_FEEDS):
            raw.extend(res)
    STATS["news raw"] = len(raw)
    cutoff = NOW - 7 * 86400
    why = {}

    def drop(k):
        why[k] = why.get(k, 0) + 1
    cand = [r for r in raw if r[0] >= cutoff]
    for it in prior_items or []:
        if it.get("ts", 0) >= cutoff:
            cand.append((it["ts"], it["t"], it["u"], it.get("s", ""), it.get("local", False), it.get("d", "")))
    # 1 . the quick checks, on every story
    passed = []
    for ts, title, link, src, local, dom in cand:
        t = pp.strip_source(htmllib.unescape(title or "")).strip()
        if len(t) < 24:
            continue
        if _stale(t) or NEWS_SKIP_SRC.search(src or "") or NEWS_JUNK.search(t):
            drop("stale or copy site")
            continue
        fb = bool(TAB_RULES[0][1].search(t))
        if not fb:
            if pp.why_promo(t, src or ""):
                drop("promo")
                continue
            if _spam(t) or OFFTOPIC_RX.search(t) or AWAY_RX.search(t) or sum(w in SPANISH for w in re.findall(r"[a-z\u00e1\u00e9\u00ed\u00f3\u00fa\u00f1]+", t.lower())) >= 2:
                drop("off-topic")
                continue
            if not VEGAS_STRICT.search(t) and not (local and VENUE_RX.search(t)):
                drop("not Vegas")
                continue
            if not TOPIC_RX.search(t) and not VENUE_RX.search(t):
                drop("not a concierge topic")
                continue
        g = _GN_ID_RX.search(link or "")
        if g and (OWN_FEED_SITES.search(dom or "") or OWN_FEED_NAMES.search(src or "")):
            drop("Google copy of a newsroom read from its own feed")
            continue
        passed.append((ts, t, link, src, local, dom, g.group(1) if g else "", fb))
    # 2 . every Google result is opened once (remembered in newscheck.json) and dated by the publisher's own page
    todo, seen_k = [], set()
    for p in passed:
        if p[6]:
            k = _nk(p[6])
            if k not in NEWS_CHECK and k not in seen_k:
                seen_k.add(k)
                todo.append(p[6])
    opened = 0
    if todo:
        t_end = time.time() + 300

        def check(gid):
            return gid, (_gn_check(gid) if time.time() < t_end else None)
        with ThreadPoolExecutor(max_workers=3) as ex:
            for gid, res in ex.map(check, todo[:NEWS_CHECK_MAX]):
                if res:
                    NEWS_CHECK[_nk(gid)] = res
                    opened += 1
    STATS["news dated by their own pages"] = {"opened": opened, "not answered": len(todo) - opened,
                                              "remembered": len(NEWS_CHECK)}
    final = []
    for ts, t, link, src, local, dom, gid, fb in passed:
        if gid:
            c = NEWS_CHECK.get(_nk(gid))
            if c:
                real, pub, first = c
                rdom = _host(real)
                if OWN_FEED_SITES.search(rdom):
                    drop("Google copy of a newsroom read from its own feed")
                    continue
                if EVERGREEN_SITES.search(rdom):
                    drop("reference page, not news")
                    continue
                if pub:
                    if pub < cutoff:
                        drop("old story (its own page's date)")
                        continue
                    ts = min(pub, NOW)
                elif ts < NOW - 2 * 86400 or first < NOW - 3 * 86400:
                    drop("date not confirmed")
                    continue
                link, dom = real, rdom
            else:                    # Google would not say where it leads: asked again next run, never shown unchecked
                drop("date not confirmed")
                continue
        final.append((ts, t, link, src, local, dom, fb))
    final.sort(key=lambda x: -x[0])
    # 3 . one card per story, sorted into the desk's tabs
    kept, sigs = [], []
    for ts, t, link, src, local, dom, fb in final:
        tab = next((name for name, rx in TAB_RULES if rx.search(t)), "More Vegas")
        s = _sig(t)
        nm = _names(t) if tab == "Trending Online" else set()
        dup = False
        for i, s2 in enumerate(sigs):
            if s and s2 and len(s & s2) / max(1, len(s | s2)) >= 0.5 or (
                    nm and kept[i]["tab"] == tab and nm & _names(kept[i]["t"])):
                kept[i]["n"] = kept[i].get("n", 1) + 1
                dup = True
                break
        if dup:
            continue
        if tab == "Openings & Closings" and re.search(r"registration|deadline|applications?|voting|nominations?|entries|polls?", t, re.I):
            tab = "More Vegas"        # "Early bird registration closes Dec 25" is not a closing
        item = {"t": t, "u": link, "s": src, "ts": int(ts), "tab": tab}
        if dom and dom != "news.google.com":
            item["d"] = dom
        if fb:
            item["fb"] = 1
        if local:
            item["local"] = True
        kept.append(item)
        sigs.append(s)
    # every Raiders and Aces player story would fill half the desk: the newest 40 sports stories stay
    sport = sorted((k for k in kept if k["tab"] == "Sports"), key=lambda k: -k["ts"])[40:]
    if sport:
        gone = set(id(k) for k in sport)
        kept = [k for k in kept if id(k) not in gone]
    kept.sort(key=lambda x: (-x.get("fb", 0) if x["ts"] > NOW - 3 * 86400 else 0, -x["ts"]))
    STATS["news kept"] = len(kept)
    STATS["news filtered"] = why
    return kept[:320]


def nv_trends():
    """Google's daily search trends for Nevada - what people here are looking up now: the term, about how many
    searches, and its top two stories. A term about Las Vegas (a venue, a team, the Strip) is marked v=1."""
    req = urllib.request.Request("https://trends.google.com/trending/rss?geo=US-NV",
                                 headers={"User-Agent": "Mozilla/5.0 (compatible; BleauRadarBot/1.0)"})
    raw = urllib.request.urlopen(req, timeout=25).read().decode("utf-8", "replace")
    out = []
    for it in re.findall(r"<item>(.*?)</item>", raw, re.S):
        def tag(name, s=it):
            m = re.search(r"<%s>(.*?)</%s>" % (name, name), s, re.S)
            return htmllib.unescape(re.sub(r"<!\[CDATA\[|\]\]>", "", m.group(1))).strip() if m else ""
        term = tag("title")
        if not term:
            continue
        ts = 0
        try:
            ts = int(datetime.strptime(tag("pubDate"), "%a, %d %b %Y %H:%M:%S %z").timestamp())
        except ValueError:
            pass
        news = []
        for ni in re.findall(r"<ht:news_item>(.*?)</ht:news_item>", it, re.S):
            nt, nu, ns = tag("ht:news_item_title", ni), tag("ht:news_item_url", ni), tag("ht:news_item_source", ni)
            if nt and nu.startswith("http"):
                news.append({"t": nt, "u": nu, "s": ns})
        row = {"t": term, "n": tag("ht:approx_traffic"), "ts": ts, "news": news[:2]}
        if VEGAS_STRICT.search(term + " " + " ".join(x["t"] for x in news)):
            row["v"] = 1
        out.append(row)
    STATS["trends"] = len(out)
    return out[:20]


FB_SITE = "https://www.fontainebleaulasvegas.com"


def fb_offers():
    """Fontainebleau Las Vegas's own special offers and packages (the hotel's promotions) from its offers pages:
    name, headline and the official page. Only offer and package pages are kept, not dining or show cards."""
    out, seen = [], set()
    for path in ("/special-offers/", "/offers/"):
        try:
            req = urllib.request.Request(FB_SITE + path, headers={
                "User-Agent": "Mozilla/5.0 (compatible; BleauRadarBot/1.0; +https://theseanmitchell.github.io/BleauRadar/)"})
            h = urllib.request.urlopen(req, timeout=25).read().decode("utf-8", "replace")
        except Exception as e:
            log("[WARN] offers %s: %s" % (path, e))
            continue
        found = re.findall(r"<h2[^>]*>\s*<a href='(https://www\.fontainebleaulasvegas\.com/[^']+)'[^>]*"
                           r"aria-label='([^']*)'>([^<]+)</a>", h)
        m = re.search(r"class='more-special-offers'>(.*?)</ul>", h, re.S)
        if m:
            found += [(u, n, "") for u, n in re.findall(
                r"href='(https://www\.fontainebleaulasvegas\.com/[^']+)'\s*>\s*([^<]+?)\s*</a>", m.group(1))]
        for u, n, hd in found:
            n, hd = htmllib.unescape(n).strip(), htmllib.unescape(hd).strip()
            if u in seen or not re.search(r"/special-offers/.|/offers/.|package", u + " " + n, re.I):
                continue
            seen.add(u)
            same = hd.replace("\u2013", "-").lower() == n.replace("\u2013", "-").lower()
            out.append({"n": n or hd, "h": hd if hd and not same else "", "u": u})
    STATS["fb offers"] = len(out)
    return out[:16]


BUZZ_RX = re.compile(r"sold[- ]out|sells? out|selling fast|added? (?:a )?(?:second|third|fourth|new|more|another) "
                     r"(?:show|date|night)|adds? (?:more |new )?(?:shows|dates|nights)|due to (?:popular|overwhelming|high) "
                     r"demand|extends? (?:residency|run)|extra (?:show|date)", re.I)


def buzz_marks(events, news_items):
    hits = 0
    heads = [(n["t"], n["ts"]) for n in news_items if BUZZ_RX.search(n["t"]) and n["ts"] > NOW - 21 * 86400]
    if not heads:
        return 0
    for e in events:
        tk = [w for w in tokens(e["t"]) if len(w) > 2][:4]
        if not tk or len("".join(tk)) < 5:
            continue
        for h, _ts in heads:
            hl = h.lower()
            if all(re.search(r"\b%s\b" % re.escape(w), hl) for w in tk):
                e["buzz"] = "Sold out reported" if re.search(r"sold[- ]out|sells? out", h, re.I) else "High demand reported"
                hits += 1
                break
    return hits


# ───────────────────────── 5. Build ─────────────────────────
def mark_new(events, seen):
    """"Just announced" = a date a source listed for the first time in the last 5 days. Never new: whatever a
    source brought the first time it was read, the first build of this key scheme, a mass of keys in one run
    (a source glitch or a renamed venue, not 400 announcements in four hours), and dates that only now came
    inside the reading window."""
    since = int(seen.get("__since2__") or NOW)
    srcs = seen.get("__src__") or {}
    # "quiet" keys (never announced) sit 30 days back, outside every "new" window; the first build marked them 6 days back
    old, fresh = NOW - 30 * 86400, []
    if not seen.get("__quiet30__"):
        for k, v in list(seen.items()):
            if k.startswith("2|") and isinstance(v, (int, float)) and v < since:
                seen[k] = since - 30 * 86400
    key = lambda e: "2|%s|%s|%s" % (norm(e["t"])[:40], norm(e["v"])[:20], e["d"])
    for e in events:
        e.pop("new", None)            # a kept-over listing must not carry an old flag
        src = (e.get("src") or "?").split(" \u00b7")[0].strip()[:40]
        srcs.setdefault(src, NOW)
        k = key(e)
        if k not in seen:
            # Vegas.com lists each show's next few dozen performances, so its far end moves every day: never an announcement
            quiet = (e["ts"] > NOW + 170 * 86400 or srcs[src] > NOW - 12 * 3600 or since > NOW - 3600
                     or src == "Vegas.com")
            seen[k] = old if quiet else NOW
            if not quiet:
                fresh.append(k)
    if len(fresh) > 400:
        for k in fresh:
            seen[k] = old
    for e in events:
        first = seen.get(key(e), 0)
        if first > NOW - 5 * 86400:
            e["new"] = 1
        if first > NOW - 8 * 86400:
            e["fs"] = int(first)          # first listed: the on-sale board ranks the last 7 days' biggest announcements
    STATS["just announced"] = sum(1 for e in events if e.get("new"))
    STATS["listed in the last 7 days"] = sum(1 for e in events if e.get("fs", 0) > NOW - 7 * 86400)
    seen = {k: v for k, v in seen.items() if k.startswith("2|") and isinstance(v, (int, float)) and v > NOW - 400 * 86400}
    seen["__since2__"], seen["__src__"], seen["__quiet30__"] = since, srcs, 1
    return seen


def transit():
    """Getting around: the Vegas Loop keeps opening stations and fares and hours change, so every run re-reads the
    Boring Company's station list, Fontainebleau's own Loop answers and the monorail's hours and fares into
    transit.json. A part that cannot be read keeps its last good value, and the page has built-in defaults too."""
    old = load_json("transit.json", {})
    loop, mono = dict(old.get("loop") or {}), dict(old.get("mono") or {})

    def lines(url):
        raw = fetch(url, timeout=25, accept="text/html")
        raw = re.sub(r"(?is)<(script|style|noscript|svg)[^>]*>.*?</\1>", " ", raw)
        txt = htmllib.unescape(re.sub(r"(?s)<[^>]+>", "\n", raw))
        return [x for x in (re.sub(r"\s+", " ", y).strip() for y in txt.split("\n")) if x]

    def after(L, label, n, ok=lambda seq: True):
        """The n lines after the first line that starts with label and whose follow-on passes ok (menus repeat labels)."""
        for k, x in enumerate(L):
            if x.startswith(label) and ok(L[k + 1:k + 1 + n]):
                return L[k + 1:k + 1 + n]
        return []

    price = re.compile(r"\$\d+(?:\.\d\d)?$")
    try:
        L = lines("https://www.boringcompany.com/vegas-loop")
        a = L.index("Active", L.index("View Stations"))
        s = L.index("Opening Soon", a)
        active, soon = L[a + 1:s], []
        for x in L[s + 1:s + 30]:
            if x.endswith(" Station") or x in ("Station Feed", "View Stations"):
                break
            soon.append(x)
            if re.match(r"And \d+ more", x):
                break
        if 5 <= len(active) <= 60 and all(len(x) <= 40 for x in active + soon):
            loop.update(active=active, soon=soon, stations_checked=lv_today())
        else:
            ERRORS.append("transit: the Loop station list looked wrong (%d active)" % len(active))
    except Exception as e:
        ERRORS.append("transit: Loop stations: %s" % e)
    try:
        L = lines("https://www.fontainebleaulasvegas.com/information/parking-travel/")
        fares = {}
        for key, lab in (("single", "Single Ride:"), ("round", "Round Trip:"), ("day", "Day Pass:")):
            m = next((re.search(r"\$\d+(?:\.\d\d)?", x) for x in L if x.startswith(lab)), None)
            if m:
                fares[key] = m.group(0)
        direct = []
        for x in after(L, "Guests can travel directly", 12):
            if x.endswith("?") or len(x) > 60:
                break
            direct.append(x)
        if len(fares) == 3:
            loop["fares"] = fares
        if 2 <= len(direct) <= 12:
            loop["direct"] = direct
        if len(fares) == 3 or direct:
            loop["fb_checked"] = lv_today()
        else:
            ERRORS.append("transit: Fontainebleau's Loop answers were not found")
    except Exception as e:
        ERRORS.append("transit: Fontainebleau's Loop answers: %s" % e)
    try:
        L = lines("https://www.lvmonorail.com/")
        h = after(L, "Monorail Station Hours", 6, lambda q: bool(q) and q[0].endswith(":"))
        hours = [[h[k].rstrip(":"), h[k + 1]] for k in range(0, len(h) - 1, 2) if h[k].endswith(":")]
        L = lines("https://www.lvmonorail.com/tickets/")
        has2 = lambda q: sum(1 for x in q if price.match(x)) >= 2
        one = [x for x in after(L, "One-Ride", 6, has2) if price.match(x)]
        day = [x for x in after(L, "1-Day Pass", 6, has2) if price.match(x)]
        if len(hours) >= 2:
            mono["hours"] = hours
        if len(one) >= 2 and len(day) >= 2:
            mono["fares"] = {"one": one[0], "one_e": one[1], "day": day[0], "day_e": day[1]}
        if len(hours) >= 2 or len(one) >= 2:
            mono["checked"] = lv_today()
        else:
            ERRORS.append("transit: the monorail's hours and fares were not found")
    except Exception as e:
        ERRORS.append("transit: monorail: %s" % e)
    write_json("transit.json", {"loop": loop, "mono": mono})
    log("[Transit] Loop: %d open, %d coming, one ride %s · monorail: %d hour rows, one ride %s"
        % (len(loop.get("active") or []), len(loop.get("soon") or []), (loop.get("fares") or {}).get("single", "?"),
           len(mono.get("hours") or []), (mono.get("fares") or {}).get("one", "?")))


def main():
    t0 = time.time()
    log("[BleauRadar bot] " + datetime.now(timezone.utc).isoformat())
    os.makedirs(DATA, exist_ok=True)
    prior_ev = load_json("events.json", {})
    prior_news = load_json("news.json", {})
    NEWS_CHECK.update((load_json(NEWS_CHECK_FILE, {}) or {}).get("links") or {})
    seen = load_json("seen.json", {})
    cvc = load_json(CV_CACHE_FILE, {})
    # a deep read the site turned away is tried again only after the same wait, the last good cache serving meanwhile
    CV_STATE["deep"] = NOW - max(int(cvc.get("at") or 0), int(cvc.get("tried") or 0)) > CV_DEEP_EVERY
    if not CV_STATE["deep"]:
        CV_STATE["cut_old"] = set(cvc.get("cut") or [])
    for e in cvc.get("events") or []:      # every run, so a refused deep read still serves the last good one
        e.update({"src": "Concerts.Vegas", "city": "Las Vegas", "region": "vegas"})
        e.setdefault("time", "")
        CV_STATE["cache"].setdefault(e.pop("_p", ""), []).append(e)
    STATS["Concerts.Vegas later pages"] = "read now" if CV_STATE["deep"] else "from the cache of %s" % (
        datetime.fromtimestamp(int(cvc.get("at") or 0), timezone.utc).strftime("%Y-%m-%d %H:%M UTC"))

    def safe(name, fn, default):
        try:
            return fn()
        except Exception as e:
            ERRORS[name] = str(e)[:160]
            log("  [ERROR] %s: %s" % (name, e))
            return default

    vg = safe("Party Portal Vegas scrapers", pp.scrape_vegas_all, [])
    STATS["Party Portal Vegas scrapers"] = len(vg)
    if CV_STATE["deep"]:
        keep = ("artist", "venue", "type", "group", "date", "ts", "time", "url", "venue_url", "lp", "lps")
        rows = [dict({k: e[k] for k in keep if e.get(k)}, _p=p) for p, evs in sorted(CV_STATE["new"].items()) for e in evs]
        if len(rows) >= 200:              # a failed read keeps the last good cache (and tries again next run)
            write_json(CV_CACHE_FILE, {"at": NOW, "cut": sorted(CV_STATE["cut"]), "events": rows}, lines_key="events")
        elif cvc.get("events"):           # turned away: the last good cache serves the next runs, a new try in 11 hours
            cvc["tried"] = NOW
            write_json(CV_CACHE_FILE, cvc, lines_key="events")
            # 18 Dec 2026: the new site ignores ?pagenum= (page 2 answers page 1 again) and loads later dates only
            # through its own buttons, so this read finds none: say so instead of "read now"
            STATS["Concerts.Vegas later pages"] = "tried now, none found: kept the cache of %s" % (
                datetime.fromtimestamp(int(cvc.get("at") or 0), timezone.utc).strftime("%Y-%m-%d %H:%M UTC"))
        STATS["Concerts.Vegas later-page events"] = len(rows)
    cur = safe("Party Portal curated", lambda: pp.lv_curated_events(NOW, vg), [])
    fests = safe("festivals", lambda: [f for f in pp.festivals_json(NOW) if f.get("region") == "vegas"], [])
    for f in fests:
        f.setdefault("artist", f.get("name") or f.get("title") or "")
    fbev = safe("Fontainebleau calendar", fb_calendar, [])
    tmev, tm_onsale = safe("Ticketmaster", ticketmaster_vegas, ([], []))
    v4l = safe("Vegas4Locals", v4l_calendar, [])
    vlv = safe("Visit Las Vegas", visit_lv, [])
    liv = safe("LIV Las Vegas", liv_calendar, [])
    clubs = safe("Club calendars", club_calendars, [])
    drais = safe("Drai's", drais_calendar, [])
    ebv = safe("Eventbrite", eventbrite_vegas, [])
    fse = safe("Fremont Street Experience", fremont_calendar, [])
    vle = safe("Vegas Local", vegaslocal_events, [])

    def last_good(src, got, name):
        """A source that fails this run keeps its listings from the last build for the dates it could not read: the
        Fontainebleau site answered HTTP 525 on its second page on 12 Dec 2026, which dropped 57 of its 88 dates."""
        if name not in ERRORS:
            return got
        reach = max([e["d"] for e in got] or [""])          # its pages come in date order: what it read, it read in full
        keep = [e for e in (prior_ev or {}).get("events") or []
                if e.get("src") == src and e.get("d", "") > reach and max(e.get("ts", 0), e.get("end", 0)) >= NOW - 43200]
        if keep:
            STATS[name + " (kept from the last build)"] = len(keep)
            log("  [KEEP] %s failed after %s: %d later listings kept from the last build" % (name, reach or "the start", len(keep)))
        return got + keep
    fbev = last_good("Fontainebleau Las Vegas", fbev, "Fontainebleau calendar")
    v4l = last_good("Vegas4Locals", v4l, "Vegas4Locals")
    vlv = last_good("Visit Las Vegas", vlv, "Visit Las Vegas")
    liv = last_good("LIV Las Vegas", liv, "LIV Las Vegas")
    clubs = last_good("Club calendar (official)", clubs, "Club calendars")
    drais = last_good("Drai's (official)", drais, "Drai's")
    ebv = last_good("Eventbrite", ebv, "Eventbrite")
    fse = last_good("Fremont Street Experience", fse, "Fremont Street Experience")
    vle = last_good("Vegas Local", vle, "Vegas Local")
    vc = safe("Vegas.com", lambda: vegascom(load_json("vegascom.json", {})), None)
    vcev = safe("Vegas.com performances", lambda: vc_events(vc), []) if vc else []
    log("  sources: Party Portal %d, curated %d, festivals %d, Fontainebleau %d, Ticketmaster %d, Vegas4Locals %d, Vegas.com %d, Visit Las Vegas %d"
        % (len(vg), len(cur), len(fests), len(fbev), len(tmev), len(v4l), len(vcev), len(vlv)))

    pp_list = [e for e in vg + cur + fests if e.get("region", "vegas") == "vegas"]
    safe("ticket marks", lambda: pp.lv_ticket_marks(pp_list), None)
    work_skip = re.compile(r"\bmidget|\bavn\b|adult film|\bporn|\bxxx\b|strip club|gentlem[ae]n'?s club", re.I)
    events = merge([e for e in [from_pp(x) for x in pp_list] + fbev + tmev + v4l + vcev + vlv + liv + clubs + drais + ebv + fse + vle if not work_skip.search(e.get("t") or "")])
    events = [e for e in events if max(e["ts"], e.get("end", 0)) >= NOW - 43200
              and e["ts"] <= NOW + HORIZON_DAYS * 86400]

    seen = mark_new(events, seen)

    onsale = safe("on-sale feeds", lambda: pp.build_onsale((prior_ev or {}).get("onsale") or []), [])
    allsale, keys = [], set()
    generic = {"tickets", "ticket", "presale", "pre sale", "on sale", "onsale", "las vegas", "vegas", "show", "shows",
               "concert", "concerts", "event", "events", "new", "announcement", "tour", "residency"}
    for a in (onsale or []) + tm_onsale:
        nm = norm(a.get("artist") or a.get("event") or "")
        if not nm or nm in generic:               # a headline with no act in it ("TICKETS ON SALE FOR ...") is not an alert
            continue
        k = (nm[:30], a.get("onsale_date"), a.get("kind"))
        # kept a week after it goes on sale: the board shows the last 7 days as well as the next 7
        if k in keys or not a.get("onsale_ts") or a["onsale_ts"] < NOW - 7 * 86400:
            continue
        keys.add(k)
        allsale.append(a)
    allsale.sort(key=lambda a: a["onsale_ts"])

    news = safe("news", lambda: vegas_news((prior_news or {}).get("items") or []), [])
    safe("news check file", save_news_check, None)
    trends = safe("trends", nv_trends, [])
    offers = safe("offers", fb_offers, [])
    STATS["buzz marks"] = buzz_marks(events, news or (prior_news or {}).get("items") or [])

    # One bad read must not cost the desk thousands of shows (13 Dec 2026: 8,187 listings fell to 2,718 when
    # Concerts.Vegas turned the runner away part-way): when it answers with far fewer future listings than last time,
    # the last good listings this run is missing stay until a good read replaces them.
    if prior_ev and prior_ev.get("events"):
        today_s = datetime.fromtimestamp(NOW - 8 * 3600, timezone.utc).strftime("%Y-%m-%d")
        old = [e for e in prior_ev["events"] if e.get("src") == "Concerts.Vegas" and e.get("d", "") >= today_s]
        n_new = sum(1 for e in events if e.get("src") == "Concerts.Vegas")
        if len(old) >= 500 and n_new < 0.6 * len(old):
            have = set((norm(e["t"])[:40], e["d"], e.get("tm", "")) for e in events)
            day = {}
            for e in events:
                day.setdefault(e["d"], []).append(e)
            # the same show that day under another source (a club's own listing with no door time, 18 Dec 2026) is not re-added
            add = [e for e in old if (norm(e["t"])[:40], e["d"], e.get("tm", "")) not in have
                   and not any(same_show(x, e) for x in day.get(e["d"], []))]
            events.extend(add)
            events.sort(key=lambda e: (e.get("ts") or 0, e["t"]))
            STATS["kept from the last good Concerts.Vegas read"] = len(add)
            log("[KEEP] Concerts.Vegas answered %d of %d listings: %d kept from the last good read" % (n_new, len(old), len(add)))

    by_show = {}             # across a show's dates: a price under 35% of its middle price is an add-on, not a seat
    for e in events:
        if e.get("lp"):
            by_show.setdefault((norm(e["t"])[:40], norm(e["v"])[:12]), []).append(e)
    n_addon = 0
    for xs in by_show.values():
        real = set(_drop_addons([x["lp"] for x in xs]))
        for x in xs:
            if x["lp"] not in real:
                x.pop("lp")
                x.pop("lps", None)
                n_addon += 1
    # a resale price far over the box office is not the price a guest pays (Menopause The Musical "from $1,173",
    # KA "$1,246", an Elvis tribute "$1,173" where Vegas.com sells it from $58): left out, Vegas.com's price shows instead
    vcp = {u: (i or {}).get("p") or 0 for u, i in ((vc or {}).get("info") or {}).items()}
    lows, n_high = {}, 0
    for e in events:
        if e.get("lp"):
            lows[norm(e["t"])[:40]] = min(lows.get(norm(e["t"])[:40], e["lp"]), e["lp"])
    for e in events:
        if not e.get("lp") or e.get("lps") == "Vegas.com":
            continue
        ref, low = vcp.get(e.get("vc") or "", 0), lows.get(norm(e["t"])[:40], e["lp"])
        if (ref and e["lp"] > 3 * ref) or e["lp"] > 4 * low or (e["lp"] > 500 and e.get("gr") in ("show", "comedy", "theater", "magic", "")):
            e.pop("lp")
            e.pop("lps", None)
            n_high += 1
    STATS["resale prices far over the box office left out"] = n_high
    STATS["dates with a price"] = sum(1 for e in events if e.get("lp"))
    STATS["prices left out as add-ons"] = n_addon
    tidy(events, news, trends, offers, vc)
    n_gone = len(events)
    events[:] = [e for e in events if not page_gone(e)]
    STATS["listings left out: page gone (desk read)"] = n_gone - len(events)
    if len(events) >= 60:
        # show -> the last date its listing reached, when the site cut that listing short (see cv_listing) and no other
        # listing of the same show reaches further (KÀ is cut on its theatre's page but runs to June on MGM Grand's)
        reach = {}
        for e in events:
            k = norm(e["t"])[:40]
            reach[k] = max(reach.get(k, ""), e["d"])
        cut = {}
        for m in CV_STATE["cut"].values():
            for (t, v), d in m.items():
                if d >= reach.get(norm(t)[:40], ""):
                    cut[(t, v)] = max(cut.get((t, v), ""), d)
        write_json("events.json", {"updated": int(time.time()), "horizon_days": HORIZON_DAYS, "count": len(events),
                                   "cut": sorted([t, v, d] for (t, v), d in cut.items()),
                                   "onsale": allsale, "events": events}, lines_key="events")
        log("[OK] events.json: %d events, %d on-sale alerts" % (len(events), len(allsale)))
    else:
        log("[KEEP] only %d events parsed - events.json left unchanged" % len(events))
    if news:
        write_json("news.json", {"updated": int(time.time()), "tabs": NEWS_TABS,
                                 "trends": trends or (prior_news or {}).get("trends") or [],
                                 "offers": offers or (prior_news or {}).get("offers") or [], "items": news}, lines_key="items")
        log("[OK] news.json: %d stories" % len(news))
    else:
        log("[KEEP] no news passed - news.json left unchanged")
    write_json("seen.json", seen)
    if vc and len(vc.get("shows") or []) >= 100:          # one show per line: small diffs
        path = os.path.join(DATA, "vegascom.json")
        with open(path + ".tmp", "w", encoding="utf-8") as f:
            f.write('{"updated":%d,"src":%s,\n"shows":%s,\n"info":{\n' % (vc["updated"], json.dumps(vc["src"]), json.dumps(vc["shows"])))
            f.write(",\n".join(json.dumps(u) + ":" + json.dumps(v, ensure_ascii=False, separators=(",", ":"))
                               for u, v in sorted(vc["info"].items())))
            f.write("\n}}\n")
        os.replace(path + ".tmp", path)

    try:
        transit()
    except Exception as e:
        ERRORS["transit"] = str(e)[:160]

    def within(days):
        return sum(1 for e in events if e["ts"] <= NOW + days * 86400)
    kinds = {}
    for e in events:
        kinds[e.get("gr") or e.get("ty") or "?"] = kinds.get(e.get("gr") or e.get("ty") or "?", 0) + 1
    write_json("health.json", {
        "built_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "build_seconds": round(time.time() - t0, 1),
        "events": len(events), "next_7_days": within(7), "next_30_days": within(30), "next_90_days": within(90),
        "fontainebleau_events": sum(1 for e in events if e.get("fb")),
        "venues": len(set(e["v"] for e in events)), "by_group": kinds,
        "onsale_alerts": len(allsale), "news": len(news or []),
        "ticketmaster_key": bool(TM_KEY), "sources": STATS, "party_portal_sources": dict(pp.CAL_STATS),
        "errors": ERRORS,
    })
    log("[Done] %.1f s" % (time.time() - t0))


def seed_liv():
    """Run on a desk computer with `python radar.py --liv` (or --desk): some clubs' sites turn GitHub's runners away (LIV
    answers 403), so their nights are read here and written into events.json; every refresh on GitHub keeps them
    (last_good) until the next read here. --desk also reads the TAO Group/Zouk calendars and Drai's."""
    d = load_json("events.json", {})
    readers = [("LIV Las Vegas", liv_calendar, 20)]
    if "--desk" in sys.argv:
        readers += [("Club calendar (official)", club_calendars, 20), ("Drai's (official)", drais_calendar, 10), ("Eventbrite", eventbrite_vegas, 40)]
    evs = d.get("events") or []
    for src, fn, least in readers:
        try:
            got = fn()
        except Exception as e:
            print(src, "failed:", e)
            continue
        if len(got) < least:
            print("%s gave %d nights - kept the old ones" % (src, len(got)))
            continue
        evs = [e for e in evs if e.get("src") != src] + got
        print(src, "nights written:", len(got))
    evs = prune_dead(evs)
    d["events"] = sorted(evs, key=lambda e: (e.get("ts") or 0, e["t"]))
    d["count"] = len(d["events"])
    write_json("events.json", d, lines_key="events")
    if "--desk" in sys.argv:          # a backup for GitHub: every Las Vegas date from Concerts.Vegas, kept as the last good read
        try:
            keep = ("artist", "venue", "type", "group", "date", "ts", "time", "url", "venue_url", "lp", "lps")
            rows = [dict({k: e[k] for k in keep if e.get(k)}, _p=CV_ALL) for e in cv_all()]
            if len(rows) >= 200:
                write_json(CV_CACHE_FILE, {"at": NOW, "cut": [], "events": rows}, lines_key="events")
            print("Concerts.Vegas dates written:", len(rows))
        except Exception as e:
            print("Concerts.Vegas dates failed:", e)


GONE_FILE = "gone.json"
_GONE = None


def page_gone(e):
    """A listing the desk read found taken down (its only page answers 404/410): GitHub's refreshes leave it out too."""
    global _GONE
    if _GONE is None:
        _GONE = set((load_json(GONE_FILE, {}).get("urls") or {}).keys())
    return bool(_GONE) and not e.get("also") and e.get("u") in _GONE


def prune_dead(evs):
    """Desk read: a listing kept from an older read whose only page now answers 404/410 (the site took it down, 18 Dec 2026:
    about 1 in 20 Visit Las Vegas pages) is dropped, so no button leads to a missing page."""
    cand = [e for e in evs if e.get("src") in ("Visit Las Vegas", "Eventbrite", "Vegas4Locals") and not e.get("also") and e.get("u")]

    def dead(e):
        try:
            urllib.request.urlopen(urllib.request.Request(e["u"], headers={"User-Agent": UA}), timeout=20).read(2000)
            return False
        except urllib.error.HTTPError as x:
            return x.code in (404, 410)
        except Exception:
            return False
    with ThreadPoolExecutor(6) as ex:
        gone = [e for e, d_ in zip(cand, ex.map(dead, cand)) if d_]
    ids = set(id(e) for e in gone)
    for e in gone:
        print("  dropped (page gone):", e["src"], e["d"], e["t"][:60])
    # remembered for 60 days, so GitHub's refreshes (which never read these pages) stop adding them back
    g = load_json(GONE_FILE, {}).get("urls") or {}
    g.update({e["u"]: lv_today() for e in gone})
    cutoff = datetime.fromtimestamp(NOW - 60 * 86400, timezone.utc).strftime("%Y-%m-%d")
    write_json(GONE_FILE, {"urls": {u: d for u, d in sorted(g.items()) if d >= cutoff}})
    print("dead-link check: %d pages read, %d gone" % (len(cand), len(gone)))
    return [e for e in evs if id(e) not in ids]


if __name__ == "__main__":
    seed_liv() if ("--liv" in sys.argv or "--desk" in sys.argv) else main()
