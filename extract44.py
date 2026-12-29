"""Cache bounded OSM extracts for selected runway sites. Do not call from game clients."""
from pathlib import Path
import argparse, json, math, time, re
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parent
HOST = "https://overpass-api.de/api/interpreter"
USER = "FinalArcScenery/1.1 (+https://github.com/kingravi17/final-arc-flight)"
LIMIT = 40 * 1024 * 1024
BUDGET = 600 * 1024 * 1024
PORTS = {k: (r, int(l)) for k,r,l in re.findall(
    r"id: '([A-Z]{3})'.*?rwy: '([^']+)'.*?len: (\d+)", (ROOT/"public/ports.js").read_text(encoding="utf8"), re.S)}
def site(code):
    if code not in PORTS:
        raise ValueError(code)
    return json.loads((ROOT/f"public/site-{code}.js").read_text(encoding="utf-8-sig").removeprefix("export default ").strip().rstrip(";"))

class Projection:
    """Match the local frame used by detail38, including its spherical Earth approximation."""
    def __init__(self, data):
        self.lat, self.lon = data["lat"], data["lon"]
        self.a, self.b = math.cos(data["ang"]), math.sin(data["ang"])
        self.n = 111319.4908
        self.e = self.n * math.cos(math.radians(self.lat))

    def local(self, lat, lon):
        east, north = (lon - self.lon) * self.e, (lat - self.lat) * self.n
        return east*self.a - north*self.b, east*self.b + north*self.a

    def gps(self, x, z):
        return self.lat + (-x*self.b + z*self.a)/self.n, self.lon + (x*self.a + z*self.b)/self.e

def extent(code):
    if code == "HYD":
        return [-4200, -5800, 4200, 6000]
    return [-1550, -1500, 1550, PORTS[code][1]+700]

def query(code):
    ll = Projection(site(code)).gps
    x0, z0, x1, z1 = extent(code)
    polygon = " ".join(f"{lat:.6f} {lon:.6f}" for lat, lon in (ll(x,z) for x,z in ((x0,z0),(x1,z0),(x1,z1),(x0,z1))))
    tags = ["building","aeroway","landuse","natural","highway","area:aeroway","building:part","waterway"]
    return '[out:json][timeout:65];(' + ''.join('wr["'+k+'"](poly:"'+polygon+'");' for k in tags) + ');out geom;'

def download(code, root):
    path = root / (code+".json")
    if path.is_file():
        return 0
    q = query(code)
    with urlopen(Request(HOST+"?"+urlencode({"data":q}),headers={"User-Agent":USER}),timeout=95) as r:
        body = r.read(LIMIT+1)
    if len(body)>LIMIT:
        raise ValueError("Individual airport payload exceeds budget")
    data=json.loads(body)
    if "remark" in data or not data.get("elements") or not data.get("osm3s",{}).get("timestamp_osm_base"):
        raise ValueError(data.get("remark","No records or source date"))
    path.with_suffix(".query").write_text(q,encoding="ascii")
    path.with_suffix(".part").write_bytes(body)
    path.with_suffix(".part").replace(path)
    print(code, len(data["elements"]), len(body), flush=True)
    return len(body)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("cache",type=Path)
    p.add_argument("codes",nargs="+",help="Designators or ALL")
    args=p.parse_args()
    args.cache.mkdir(exist_ok=True,parents=True)
    total=sum(f.stat().st_size for f in args.cache.glob("*.json"))
    failures=[]
    for code in (PORTS if args.codes==["ALL"] else args.codes):
        if code not in PORTS: raise ValueError(code)
        if (args.cache / (code+".json")).is_file(): continue
        if total+LIMIT>BUDGET: raise ValueError("Cache size budget reached")
        try: total += download(code,args.cache)
        except Exception as exc:
            failures.append(code)
            total += LIMIT
            print(code,exc,flush=True)
            if isinstance(exc,HTTPError) and exc.code==429:
                delay=exc.headers.get("Retry-After","")
                time.sleep(max(65,int(delay) if delay.isdigit() else 0))
        time.sleep(6)
    if failures: raise SystemExit("Incomplete downloads: "+" ".join(failures))
if __name__=="__main__":
    main()

