"""Run python -m unittest test_twin44. Uses only local data."""
from collections import Counter
import json, math, re, unittest
from shapely.geometry import Polygon
from extract44 import PORTS, ROOT, Projection, extent, site
from twin44 import alignment, dimensions, length, polygons

def pairs(p):
    return list(zip(p[::2],p[1::2]))

class TestAirfields(unittest.TestCase):
    def test_measurements(self):
        self.assertEqual(0,length("7;8",300))
        self.assertEqual(0,length("1500",300))
        self.assertEqual(3.2,length("10'6\"",300))
        self.assertEqual((18.5,1,4),dimensions({"height":"18,5 m","building:levels":"4"}))
        self.assertEqual((12.4,2,4),dimensions({"building:levels":"4"}))
        self.assertEqual((0,0,0),dimensions({"building:levels":"unknown"}))

    def test_multipolygon(self):
        projection=Projection(site("HYD"))
        def member(role,coords):
            return {"role":role,"type":"way","geometry":[dict(zip(("lat","lon"),projection.gps(x,z))) for x,z in coords]}
        geometry=polygons({"type":"relation","members":[
            member("outer",[(0,0),(12,0),(12,12)]),
            member("outer",[(12,12),(0,12),(0,0)]),
            member("inner",[(2,2),(2,5),(5,5),(5,2),(2,2)])]},projection)
        self.assertTrue(geometry.is_valid)
        self.assertAlmostEqual(geometry.area,135,places=4)
        self.assertEqual(len(geometry.interiors),1)

    def test_alignment(self):
        lines=[["runway",[1,4050,1,120],60,"w1","09R/27L"],["runway",[1,0,1,120],60,"w2",""],
               ["runway",[1,4050,1,4260],60,"w3",""],["runway",[-210,0,-208,4200],45,"w4","09L/27R"]]
        result=alignment(lines,"HYD")
        self.assertEqual(result["start"],[1,0])
        self.assertEqual(result["end"],[1,4260])
        self.assertEqual(set(result["osm"]),{"w1","w2","w3"})
        self.assertFalse(result["uncertain"])
        self.assertTrue(result["split"])

    def test_hyderabad(self):
        d=self.read("HYD")
        ids={r[4]:r for r in d["buildings"]}
        self.assertEqual(ids["r13609059"][5],"terminal")
        self.assertGreater(ids["r13609059"][0],105000)
        self.assertEqual(ids["r3671846"][5],"tower")
        self.assertNotIn("w1016464108",ids)
        self.assertEqual(d["airport"][0][2],"r10734455")
        self.assertLess(max(d["source"]["alignment"]["endpointErrorM"]),10)
        self.assertGreaterEqual(sum(r[0]=="jet_bridge" for r in d["lines"]),40)
        secondary=next(r for r in d["lines"] if r[0]=="runway" and r[4]=="09L/27R")
        self.assertAlmostEqual(math.dist(secondary[1][:2],secondary[1][-2:]),3707,delta=12)

    @staticmethod
    def read(code):
        return json.loads((ROOT/f"public/twin44-{code}.json").read_text(encoding="ascii"))

    def test_all_sites(self):
        self.assertEqual(len(PORTS),36)
        for code in PORTS:
            with self.subTest(code=code):
                d=self.read(code)
                self.assertEqual(d["id"],code)
                src=d["source"]
                self.assertEqual(src["extent"],extent(code))
                self.assertIn("OpenStreetMap",src["author"])
                self.assertIn("odbl",src["license"])
                self.assertRegex(src["sha256"],r"^[0-9a-f]{64}$")
                self.assertRegex(src["date"],r"^\d{4}-\d{2}-\d{2}T")
                self.assertTrue(src["alignment"])
                a=src["audit"]
                self.assertEqual(a["outlines"],len(d["buildings"]))
                self.assertEqual(a["mappedBuildingObjects"]+sum(a["excluded"].values()),a["queriedBuildingObjects"])
                self.assertEqual(len({r[4] for r in d["buildings"]}),a["mappedBuildingObjects"])
                counter=Counter(r[3] for r in d["buildings"])
                self.assertEqual([counter[i] for i in range(3)],a["heightSources"])
                for layer in ["buildings","airport","pavement","land"]:
                    for row in d[layer]:
                        if layer=="buildings":
                            area,h,p,hk,id_,kind,levels,holes=row
                            self.assertIn(hk,(0,1,2))
                            self.assertEqual(hk==0,h==0)
                            if hk==2:self.assertAlmostEqual(levels*3.1,h,delta=0.06)
                        else: kind,p,id_,holes=row
                        self.assertRegex(id_,r"^[wr]\d+$")
                        self.assertTrue(all(len(path)>=6 and len(path)%2==0 for path in [p]+holes))
                        self.assertLess(max(map(abs,p)),40000)
                        shape=Polygon(pairs(p),[pairs(hole) for hole in holes])
                        self.assertTrue(shape.is_valid,(code,layer,id_))
                        if layer=="buildings":self.assertAlmostEqual(area,shape.area,delta=0.06)
                for kind,path,width,id_,ref in d["lines"]:
                    self.assertGreaterEqual(len(path),4)
                    self.assertEqual(len(path)%2,0)
                    self.assertRegex(id_,r"^w\d+$")
                    self.assertTrue(0<=width<=200)
                    self.assertLess(max(map(abs,path)),40000)
if __name__=="__main__":unittest.main()

