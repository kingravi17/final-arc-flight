"""Orthographic reference sheets from twin44 source packs, with no game rendering or screenshot inputs.
Run python atlas44.py <output directory> ALL under Windows with Pillow 11+.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from functools import lru_cache
from math import sin, cos, hypot, sqrt, radians
import base64,json,re,sys,zipfile
from extract44 import ROOT, PORTS, site

@lru_cache(None)
def face(sz,f):
    return ImageFont.truetype("C:/Windows/Fonts/"+["segoeui","segoeuib","consola","consolab"][f]+".ttf",sz)
cities=dict((a,(b,c)) for a,b,c in re.findall(r"id: '([A-Z]{3})'.*?city: '([^']+)'.*?name: '([^']+)'",(ROOT/"public/ports.js").read_text(encoding="utf8"),re.S))
def sheet(code,out):
    data=json.loads((ROOT/f"public/twin44-{code}.json").read_bytes())
    src=data["source"]
    x0,z0,x1,z1=src["extent"]
    xc,zc=(x1+x0)/2,(z1+z0)/2
    angle=radians(-10)
    a,b=cos(angle),sin(angle)
    m=site(code)
    H=0.69
    scale=min(3390/((z1-z0)*a-(x1-x0)*b),1490/H/((x1-x0)*a-(z1-z0)*b))
    def xy(x,z,y=0):
        return (1920+scale*((z-zc)*a-(x-xc)*b),1080+scale*(H*((x-xc)*a+(z-zc)*b)-y*sqrt(1-H*H)))
    def path(p):
        return [xy(x,z) for x,z in zip(p[::2],p[1::2])]
    bg="#0b202d";ground="#b6b69a";ink="#f5f1df";sub="#9ab4bd";accent="#ffb659";water="#3f8799"
    image=Image.new("RGB",(3840,2160),bg)
    draw=ImageDraw.Draw(image)
    def text(x,y,t,size,fill=ink,f=0,anchor="lt"):
        draw.text((x,y),t,font=face(size,f),anchor=anchor,fill=fill)
    def line(pts,c,n=1):draw.line(pts,fill=c,width=n,joint="curve")
    def poly(pts,c):draw.polygon(pts,fill=c)
    def box(x,z,u,v):
        return [xy(x,z),xy(x,v),xy(u,v),xy(u,z)]
    extent=box(x0,z0,x1,z1)
    poly([(u,v+23) for u,v in extent],"#354b50")
    poly(extent,ground)
    # Underlay water from the same 40 m WorldCover resampling used by the simulator.
    cover=bytearray()
    for byte in base64.b64decode(m["land"]):cover.extend([byte>>4]*((byte&15)+1))
    for j in range(384):
        z=(j-192)*40
        if z>=z1 or z+40<=z0:continue
        for span in re.finditer(b"\x07+",cover[j*384:(j+1)*384]):
            x=max(x0,40*(span.start()-192));u=min(x1,40*(span.end()-192))
            if x<u:poly(box(x,max(z,z0),u,min(z+40,z1)),water)
    colors=dict(grass="#a4b583",grassland="#a4b583",meadow="#b5c490",farmland="#c4af79",orchard="#839b74",forest="#5e806c",wood="#5e806c",scrub="#87996c",beach="#ddcc9b",sand="#dac896",water=water,reservoir=water,basin=water,wetland="#609a92",industrial="#aba99e",residential="#b9af9e",commercial="#a9a79d",construction="#b79d84")
    for kind,p,id_,holes in data["land"]:
        poly(path(p),colors.get(kind,"#bdba9c"))
        for hole in holes:poly(path(hole),ground)
    for k,p,_,holes in reversed(data["airport"]):
        q=path(p);line(q+[q[0]],"#567a65",3)
    for k,p,_,holes in data["pavement"]:
        poly(path(p),"#d6d2be")
        for hole in holes:poly(path(hole),ground)
    for mode in range(3):
        for k,p,w,id_,ref in data["lines"]:
            rank=2 if k=="runway" else 1 if k in ("taxiway","parking_position","taxilane","jet_bridge","holding_position") else 0
            if mode!=rank:continue
            pts=path(p)
            if rank==0:
                n=max(1,round(scale*(w or (12 if k in ("primary","motorway","trunk") else 5))))
                line(pts,"#938f82",n+1);line(pts,"#e8dcc0",n)
            elif rank==1:
                if k=="jet_bridge":line(pts,"#605c55",max(2,int(scale*6)))
                elif k=="parking_position":line(pts,"#dca450",1)
                else:
                    line(pts,"#767e79",max(2,int((w or 19)*scale*.8)))
                    line(pts,"#ecbf65",1)
            else:
                n=int((w or (src["alignment"] or {}).get("widthM") or 45)*scale*H)
                line(pts,"#dfdac8",n+4);line(pts,"#273c46",n)
                (s,t),(u,v)=pts[0],pts[-1];d=hypot(u-s,v-t)
                if d>25:
                    for start in range(0,int(d)-10,26):
                        line([(s+(u-s)*f/d,t+(v-t)*f/d) for f in (start,start+10)],ink,2)
    blocks=[]
    for area,h,p,hk,id_,kind,l,holes in data["buildings"]:
        ht=h or (67 if kind=="tower" else min(29,max(13,sqrt(area)*.085)) if kind=="terminal" else 14 if kind=="hangar" else min(20,max(3.8,sqrt(area)*.29)))
        ht=min(180,max(2,ht))
        pts=path(p);rise=max(.95,ht*scale*sqrt(1-H*H))
        blocks.append((max(y for x,y in pts),pts,rise,kind,holes))
        poly([(x+rise*.75,y+rise*.42) for x,y in pts],"#7b8070")
    for _,pts,rise,kind,holes in sorted(blocks,key=lambda q:q[0]):
        top=[(x,y-rise) for x,y in pts]
        for j,(x,y) in enumerate(pts):
            u,v=pts[j-1]
            poly([(u,v),(x,y),top[j],top[j-1]],"#65757b" if (u-x)*(v-y)>0 else "#a09c8c")
        poly(top,accent if kind in ("terminal","tower") else ink)
        for hole in holes:poly([(x,y-rise) for x,y in path(hole)],"#888a79")
    # Clip the drawing to the mapped extent, including ways crossing the selection.
    tl,tr,br,bl=extent
    for pts in ([tl,tr,(tr[0],0),(0,0),(0,tl[1])],[tr,br,(3840,br[1]),(3840,0),(tr[0],0)],[br,bl,(bl[0],2160),(3840,2160),(3840,br[1])],[bl,tl,(0,tl[1]),(0,2160),(bl[0],2160)]):
        poly(pts,bg)
    line(extent+[extent[0]],"#c8ceb8",3)
    city,name=cities[code]
    text(130,61,"FINAL ARC   /   AIRPORT ATLAS",34,accent,3)
    text(127,138,code,95,ink,1)
    text(420,146,city,77,ink,1)
    text(3720,65,"REFERENCE MAP     /     "+str(sorted(PORTS).index(code)+1).zfill(2)+" OF 36",33,accent,3,"rt")
    text(3720,151,name,43,ink,0,"rt")
    text(3720,220,f"{(x1-x0)/1000:.1f} × {(z1-z0)/1000:.1f} km    /    OSM {src['date'][:10]}",30,sub,2,"rt")
    # North in the same foreshortened view as the data.
    u,v=xy(xc-sin(m["ang"]),zc+cos(m["ang"]));u-=1920;v-=1080
    n=hypot(u,v);u/=n;v/=n
    cx,cy=238,433
    draw.ellipse((cx-89,cy-89,cx+89,cy+89),outline="#52717a",width=2)
    poly([(cx+65*u,cy+65*v),(cx-32*u+21*v,cy-32*v-21*u),(cx-17*u,cy-17*v),(cx-32*u-21*v,cy-32*v+21*u)],accent)
    text(cx+117*u,cy+117*v,"N",36,ink,3,"mm")
    align=src["alignment"] or {}
    draw.rectangle((0,1900,3840,2160),fill=bg)
    line([(120,1908),(3720,1908)],"#43616a",2)
    metrics=[("RUNWAY",align.get("ref") or src["runway"]),("BUILDING OUTLINES",f"{len(blocks):,}"),("TAGGED HEIGHTS",f"{src['audit']['heightSources'][1]:,}"),("TAXIWAY SEGMENTS",f"{sum(q[0]=='taxiway' for q in data['lines']):,}")]
    for i,(k,v) in enumerate(metrics):
        x=130+490*i;text(x,1941,k,28,sub,3);text(x,1985,v,45,ink,1)
    for i,(c,label) in enumerate([(accent,"Terminal / tower"),(ink,"Buildings"),("#d6d2be","Aprons"),(water,"Water")]):
        x=2170+400*i;draw.rectangle((x,1958,x+33,1991),fill=c);text(x+51,1956,label,33,ink)
    text(2170,2016,"Orthographic projection   /   Untagged heights estimated   /   No navigation use",28,sub)
    text(130,2094,"© OpenStreetMap contributors  ·  ODbL 1.0  ·  openstreetmap.org/copyright",27,sub)
    text(3718,2094,"© ESA WorldCover 2021  ·  Modified Copernicus Sentinel data (2021)  ·  CC BY 4.0",27,sub,0,"rt")
    image.save(out/(code+".png"),compress_level=2)
    print(code,flush=True)

if __name__=="__main__":
    out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True)
    for code in (["HYD"]+sorted(set(PORTS)-{"HYD"}) if sys.argv[2]=="ALL" else sys.argv[2:]):
        sheet(code,out)
    if sys.argv[2]=="ALL":
        with zipfile.ZipFile(out/"airport-atlas.zip","w") as z:
            for c in sorted(PORTS):z.write(out/(c+".png"),c+".png")

