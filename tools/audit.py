"""BleauRadar weekly audit (started with Audit #001, 17 Dec 2026).

Checks every place's website and menu link, lists the restaurants with no menu button and the places with no site or
a thin description, the sources that brought nothing, the bot's errors and the transit facts' age. Writes
data/audit.json (for the next audit to compare with) and AUDIT.md (to read on GitHub). Standard library only.
Run: python tools/audit.py
"""
import json
import os
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
BLOCKING = (401, 403, 405, 429, 503, 999)     # the site turns robots away: the link may well work for a person
# Audit #001 lesson (17 Dec 2026): Pizza Rock drops a robot's connection yet opens in a browser; the malls answer robots with 307 loops


def load(name, default=None):
    try:
        with open(os.path.join(DATA, name), encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return default


def check(url):
    """("ok" | "blocked" | "broken", status or reason). HEAD first; many sites refuse HEAD, so GET decides."""
    for method in ("HEAD", "GET"):
        try:
            req = urllib.request.Request(url, method=method, headers={
                "User-Agent": UA, "Accept": "text/html,application/xhtml+xml,*/*", "Accept-Language": "en-US,en;q=0.9"})
            with urllib.request.urlopen(req, timeout=20) as r:
                return "ok", r.status
        except urllib.error.HTTPError as e:
            if method == "HEAD":
                continue
            return ("blocked" if e.code in BLOCKING or 300 <= e.code < 400 else "broken"), e.code
        except Exception as e:
            if method == "HEAD":
                continue
            why = str(e)[:70]
            return ("blocked" if "closed connection" in why or "timed out" in why else "broken"), why
    return "broken", "no answer"


def main():
    t0 = time.time()
    din = [r for r in (load("dining.json", {}) or {}).get("items") or [] if not r.get("closed")]
    att = [a for a in (load("attractions.json", {}) or {}).get("items") or [] if not a.get("closed")]
    places = [("Dining", r) for r in din] + [("Activity", a) for a in att]
    links = {}
    for kind, x in places:
        for field, label in (("u", "site"), ("menu", "menu")):
            if x.get(field):
                links.setdefault(x[field], []).append("%s · %s (%s)" % (x.get("n"), kind.lower(), label))
        for m in x.get("menus") or []:        # each menu the place lists: breakfast, dinner, late night...
            if len(m) > 1 and m[1] and (len(m) < 3 or m[2] >= time.strftime("%Y-%m-%d")):
                links.setdefault(m[1].split("#")[0], []).append("%s · %s (%s menu)" % (x.get("n"), kind.lower(), m[0].lower()))
    with ThreadPoolExecutor(max_workers=10) as ex:
        res = dict(zip(links, ex.map(check, links)))
    row = lambda u: {"url": u, "why": str(res[u][1]), "used_by": links[u]}
    broken = [row(u) for u in links if res[u][0] == "broken"]
    blocked = [row(u) for u in links if res[u][0] == "blocked"]
    eat = [r for r in din if r.get("kind") in ("restaurant", "cafe", "foodhall")]
    h = load("health.json", {}) or {}
    tr = load("transit.json", {}) or {}
    today = datetime.now(timezone.utc).date()
    ages = {"Vegas Loop stations": (tr.get("loop") or {}).get("stations_checked"),
            "Fontainebleau's Loop fares": (tr.get("loop") or {}).get("fb_checked"),
            "Monorail hours and fares": (tr.get("mono") or {}).get("checked")}
    out = {
        "at": today.isoformat(),
        "seconds": round(time.time() - t0),
        "counts": {"events": h.get("events"), "venues": h.get("venues"), "dining": len(din), "attractions": len(att),
                   "links_checked": len(links), "ok": sum(1 for v in res.values() if v[0] == "ok")},
        "broken": broken,
        "blocked": blocked,
        "no_menu": sorted("%s · %s" % (r["n"], r.get("h") or r.get("area") or "") for r in eat if not r.get("menu") and not r.get("menus")),
        "no_site": sorted("%s · %s" % (x["n"], k.lower()) for k, x in places if not x.get("u")),
        "thin_description": sorted(x["n"] for _k, x in places if len(x.get("d") or "") < 40),
        "sources_with_nothing": sorted(k for k, v in (h.get("sources") or {}).items() if isinstance(v, int) and v == 0 and "marks" not in k),
        "bot_errors": h.get("errors") or {},
        "transit_stale": sorted(k for k, v in ages.items()
                                if not v or (today - datetime.strptime(v, "%Y-%m-%d").date()).days > 14),
    }
    with open(os.path.join(DATA, "audit.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)

    c = out["counts"]
    md = ["# BleauRadar weekly audit · %s" % out["at"], "",
          "%s events at %s venues · %d dining places · %d activities · %d links checked, %d answered."
          % (c["events"], c["venues"], c["dining"], c["attractions"], c["links_checked"], c["ok"]), ""]

    def block(title, items, fmt=str):
        md.append("## %s: %d" % (title, len(items)))
        md.extend("- " + fmt(i) for i in items) if items else md.append("- none")
        md.append("")
    block("Broken links (fix these)", broken, lambda r: "%s: %s (%s)" % ("; ".join(r["used_by"]), r["url"], r["why"]))
    block("Sites that turn robots away (open each once by hand)", blocked, lambda r: "%s: %s (%s)" % ("; ".join(r["used_by"]), r["url"], r["why"]))
    block("Restaurants with no menu button", out["no_menu"])
    block("Places with no website", out["no_site"])
    block("Places with a thin description", out["thin_description"])
    block("Sources that brought nothing on the last run", out["sources_with_nothing"])
    block("Bot errors on the last run", ["%s: %s" % kv for kv in out["bot_errors"].items()])
    block("Transit facts older than two weeks", out["transit_stale"])
    with open(os.path.join(ROOT, "AUDIT.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(md))
    print("audit: %d links, %d broken, %d blocked, %d restaurants with no menu, %d places with no site (%ds)"
          % (len(links), len(broken), len(blocked), len(out["no_menu"]), len(out["no_site"]), out["seconds"]))


if __name__ == "__main__":
    main()
