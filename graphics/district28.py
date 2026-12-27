# Final Arc 28 · Procedural neighbourhoods for distant oblique views.
# Units are metres. Quadrants tile independently in X and Y. No imported imagery.
from pathlib import Path
import math, json, hashlib, zipfile, random, time
import torch as T
import torch.nn.functional as F
import numpy as np
from PIL import Image
from scipy.spatial import Voronoi
from IPython.display import FileLink, display

assert T.cuda.is_available(), 'Select a GPU accelerator first'
gpu=[T.cuda.get_device_name(i) for i in range(T.cuda.device_count())]
out=Path('/kaggle/working')
print('District workshop',gpu,flush=True)
start=time.monotonic()
n=2048
side=200
scale=n/side
meta=dict(version=28,hardware=gpu,torch=str(T.__version__),files={},cells=[],side_m=side,
    recipe='Periodic Voronoi streets, inset frontage strips, compound roof volumes, torch CUDA 2x relief, directional height shadows, horizon occlusion, street emission, wrap-filtered mip.',
    color_space='sRGB', layout='2x2 row major, independent periodic quadrants without gutters')
def E(a):return a[...,None]
def sat(x):return x.clamp(0,1)
def smooth(a,b,q):
    x=sat((q-a)/(b-a))
    return x*x*(3.-2.*x)
def blur(x,k):
    if x.ndim==2:return blur(E(x),k)[:,:,0]
    q=x.permute(2,0,1)[None]
    q=F.avg_pool2d(F.pad(q,(k,k,0,0),'circular'),(1,2*k+1),1)
    q=F.avg_pool2d(F.pad(q,(0,0,k,k),'circular'),(2*k+1,1),1)
    return q[0].permute(1,2,0)
def heading(a):return math.cos(a),math.sin(a)
def shift(x,y,a,u,v):
    c,s=heading(a)
    return x+c*u-s*v,y+s*u+c*v

@T.inference_mode()
def bake(k):
    d=T.device('cuda',k%len(gpu))
    seed=58333+1379*k
    gen=T.Generator(device=d).manual_seed(seed)
    rng=random.Random(seed)
    R,U,pick=rng.random,rng.uniform,rng.choice
    india,gulf,alps,night=k==0,k==1,k==2,k==3
    stats=dict(index=k,region=['India','Gulf','Alpine','Night'][k],gpu=d.index,seed=seed,buildings=0,trees=0)
    def rgb(a):return T.tensor(a,device=d,dtype=T.float32)
    axis=(T.arange(n,device=d)+.5)/scale
    Y,X=T.meshgrid(axis,axis,indexing='ij')
    # Bicubic interpolation over a two-texel periodic collar.
    def noise(m):
        v=T.randn((1,1,m,m),device=d,generator=gen)
        if m==n:return v[0,0]
        uv=T.stack((X,Y),2)
        return F.grid_sample(F.pad(v,(2,2,2,2),'circular'),((uv*(2/side)-1)*(m/(m+4)))[None],
                             mode='bicubic',align_corners=False)[0,0]
    paper=noise(5)+.65*noise(12)+.3*noise(21)
    stains=noise(42)+.86*noise(129)+.45*noise(295)
    leaf=noise(250)+.6*noise(481)+.34*noise(861)
    grain=noise(n)
    noise1=5*stains+5*grain+4*paper+3*leaf
    pavement=[(158,143,123),(197,181,156),(151,143,123),(153,143,134)][k]
    pigment=rgb(pavement)+E(noise1)
    h=T.zeros_like(X)
    emission=T.zeros_like(pigment)
    grass=smooth(-.92 if alps else .48,1.31,paper+.48*stains+.23*leaf)
    pigment=T.lerp(pigment,rgb((111,131,77))+E(7*leaf+noise1),E(grass)*[.42,.21,.92,.46][k])
    # Every object is evaluated in a local frame at all intersecting torus images.
    def frame(x,y,w,l,a):
        x,y=x%side,y%side
        c,s=heading(a)
        rx=(abs(c)*w+abs(s)*l)*.5+.22
        ry=(abs(s)*w+abs(c)*l)*.5+.22
        def copies(p,r):
            yield p
            if p<r:yield p+side
            if p+r>side:yield p-side
        for xx in copies(x,rx):
            for yy in copies(y,ry):
                sl=(slice(max(0,int((yy-ry)*scale)),min(n,math.ceil((yy+ry)*scale))),
                    slice(max(0,int((xx-rx)*scale)),min(n,math.ceil((xx+rx)*scale))))
                dx,dy=X[sl]-xx,Y[sl]-yy
                yield sl,dx*c+dy*s,dy*c-dx*s
    def box(x,y,w,l,a,z,col,kind='',r=0,em=None):
        r=min(r,min(w,l)/2)
        base=rgb(col)
        for sl,u,v in frame(x,y,w,l,a):
            p,q=u.abs()-.5*w,v.abs()-.5*l
            dist=T.maximum(p,q)
            if r>0:dist=dist.minimum(T.full_like(dist,-r))+((p+r).relu().square()+(q+r).relu().square()).sqrt()
            alpha=sat(.5-dist*scale)
            ht=z
            tone=.53*noise1[sl]
            if kind=='road':
                tone=tone+2*grain[sl]-9*T.cos(11*v/l)-5*stains[sl]
            elif kind=='roof':
                rim=smooth(-.47,-.28,dist)
                tone=tone+rim*29-smooth(.21,.02,(dist+.51).abs())*25+4*stains[sl]
                ht=z+.52*rim
            elif kind=='tile':
                # Hipped terracotta, rolled tiles, flashed ridge.
                ridge=T.minimum(.5*l-v.abs(),.5*w-u.abs())
                ht=z+.52*ridge
                tone=tone+8*T.cos(22*u)+6*T.cos(19*v)+5*stains[sl]+16*smooth(.24,.05,T.minimum(T.minimum(u.abs(),v.abs()),(p-q).abs()))
            elif kind=='zinc':
                ht=z+.16*(.5*l-v.abs())
                tone=tone+14*T.sin(u*18.)+8*T.cos(u*5.)+3*stains[sl]
            elif kind=='solar':
                ht=z+.64*v/l
                tone=tone+22*sat(2*T.sin(u*6.18)-.92)+16*sat(2*T.cos(v*3.39)-.9)
            elif kind=='fan':
                tone=tone-54*smooth(.48,.34,(u.square()+v.square()).sqrt())
            elif kind=='grass':tone=tone+9*leaf[sl]+5*stains[sl]
            pigment[sl]=T.lerp(pigment[sl],base+E(tone),E(alpha))
            h[sl]=h[sl]+alpha*(ht-h[sl])
            if em is not None:emission[sl]+=rgb(em)*E(alpha)
    def tree(x,y,r):
        stats['trees']+=1
        col=pick([(77,104,56),(82,102,53),(101,119,53),(111,125,64),(69,94,60),(89,109,49)])
        if alps:col=pick([(72,102,55),(57,90,64),(86,117,57),(95,127,65)])
        lobes=[(U(-.53,.53),U(-.53,.53),U(.46,.78)) for _ in range(6)]
        for sl,u,v in frame(x,y,3*r,3*r,0):
            c=1.-(u*u+v*v)/(.71*r)**2
            for dx,dy,rad in lobes:
                c=c.maximum(1.-((u/r-dx).square()+(v/r-dy).square())/rad**2)
            dapple=leaf[sl]+.42*stains[sl]+.53*grain[sl]
            m=c+.19*dapple
            ht=r*(.88+1.22*sat(m).sqrt())+.23*dapple
            alpha=smooth(-.1,.29,m)*sat(2*(ht-h[sl]))
            pigment[sl]=T.lerp(pigment[sl],rgb(col)+E(12*dapple+8*c),E(alpha))
            h[sl]=T.lerp(h[sl],ht,alpha)
    def car(x,y,a):
        col=pick([(192,191,183),(205,208,205),(157,148,130),(143,64,44),(109,122,135),(43,57,70),(173,172,166)])
        box(x,y,4.15,1.81,a,1.2,col,r=.32)
        box(x,y,2.73,1.72,a,1.45,(55,68,74),r=.23)
        box(x,y,1.63,1.53,a,1.58,col,r=.17)
        if night:
            for j in [-1,1]:
                box(*shift(x,y,a,1.9,.53*j),.31,.3,a,1.3,(215,210,178),em=(352,352,297))
    def lamp(x,y,a,rad,c):
        # Elliptical area falloff, anchored in the wall plane.
        for sl,u,v in frame(x,y,4*rad,4*rad,a):
            glow=T.exp(-2.7*((v-.23*rad).square()+1.29*u.square())/rad**2)
            glow*=.29+.71*smooth(-rad*.32,rad*.22,v)
            emission[sl]+=rgb(c)*E(glow)
    def building(x,y,w,l,a,tint,low):
        stats['buildings']+=1
        if R()<.43:w,l,a=l,w,a+math.pi/2
        if R()<.52:a+=math.pi
        def part(u,v,dx,dy,z,col,kind='',r=0,em=None):
            box(*shift(x,y,a,u,v),dx,dy,a,z,col,kind,r,em)
        height=pick([3.2,4.7,6.2]) if low else pick([6.1,7.6,9.4,12.4,15.1])
        if alps:height=pick([3.8,5.7,7.1,8.3])
        if gulf:height=pick([4.1,6.5,7.9,9.6])
        gable=alps and R()<.92 or gulf and R()<.13
        if gable:
            col=pick([(162,78,51),(171,89,61),(152,77,63),(133,72,55),(170,92,67),(172,99,69),(115,108,98),(119,112,106)])
            part(0,0,w,l,height,col,'tile')
            if R()<.65:
                part(w*.18,l*.27,w*.31,l*.45,height+.78,col,'tile')
            if R()<.23:part(-w*.2,-l*.21,.26*w,.32*l,height+min(w,l)*.15,(63,75,87),'solar')
            part(w*U(-.3,.25),l*U(-.18,.26),.72,.88,height+min(w,l)*.18+1,(194,171,147))
            return
        metal=india and low and R()<.56
        col=pick([(136,151,148),(163,169,164),(92,138,163),(83,138,149),(169,112,79),(102,117,121)]) if metal else tint
        part(0,0,w,l,height,col,'zinc' if metal else 'roof')
        if not metal:
            if R()<.74:
                part(-.23*w,-.18*l,U(.24,.46)*w,U(.28,.56)*l,height+U(1,3.3),pick([tint,(204,196,178),(160,151,137)]),'roof')
            if R()<.35:
                part(.21*w,.19*l,.27*w,.35*l,height+.86,(58,82,106),'solar')
            elif R()<.37:
                part(.22*w,.18*l,.33*w,.46*l,height+U(1,2.1),pick([tint,(190,173,156),(173,162,151)]),'zinc')
            if R()<.75:
                for i in range(1+(w>10)):
                    part(.21*w-i*1.31,-.26*l,1.15,1.05,height+.84,(202,201,188),'fan')
            if R()<(.74 if india else .26):
                part(-.27*w,.28*l,1.56,1.56,height+1.62,pick([(71,76,77),(74,85,99),(196,187,164)]),r=.76)
        if night and R()<.64:
            s=pick([-1,1])
            light=pick([(255,151,70),(255,164,88),(255,209,144),(92,196,224),(245,198,133)])
            for j in range(int(w//2.3)):
                if R()<.78:part(1.37+j*2.3-w/2,s*(l*.5-.19),1.36,.36,height+.2,col,em=light)
            lamp(*shift(x,y,a,0,s*(l*.5+.35)),a+(math.pi if s<0 else 0),U(3,7),[e*.45 for e in light])
    # Jittered sites tessellate a torus. Adjacent cells share one street, with
    # each frontage aligned to a dominant street instead of a city-wide grid.
    nx,ny=[(4,3),(3,3),(4,3),(3,4)][k]
    sites=np.array([((x+.5+U(-.34,.34))*side/nx,(y+.5+U(-.34,.34))*side/ny)
                    for y in range(ny) for x in range(nx)])
    copies=[sites]+[sites+side*np.array((x,y)) for x in [-1,0,1] for y in [-1,0,1] if x or y]
    vt=Voronoi(np.concatenate(copies))
    roads=[]
    for (i,j),ends in zip(vt.ridge_points,vt.ridge_vertices):
        if min(i,j)>=len(sites) or -1 in ends:continue
        if i>=len(sites) and j>i%len(sites):continue
        if j>=len(sites) and i>j%len(sites):continue
        p,q=vt.vertices[ends]
        x,y=(p+q)/2
        w=math.dist(p,q)
        a=math.atan2(*(q-p)[::-1])
        l=U(3.2,4.6) if w<42 else U(5.7,7.2)
        if gulf:l+=1.84
        roads.append((x,y,w,l,a))
    stats['blocks']=len(sites)
    stats['road_segments']=len(roads)
    for x,y,w,l,a in roads:
        box(x,y,w+l+1.72,l+1.72,a,.12,(182,175,158),'',l/2+.86)
    for x,y,w,l,a in roads:
        box(x,y,w+l,l,a,.02,(97,96,93),'road',l/2)
    for x,y,w,l,a in roads:
        if l>=6:
            for u in np.arange(5,w-4,5):
                box(*shift(x,y,a,u-w/2,0),1.9,.14,a,.03,(196,190,169))
        for u in np.arange(8,w-6,U(10,16)):
            if R()<.44:car(*shift(x,y,a,u-w/2,l*.21),a)
            if night and R()<.54:
                sign=pick([-1,1])
                lamp(*shift(x,y,a,u-w/2,sign*l*.42),a+(math.pi if sign>0 else 0),U(4,7),pick([(112,77,41),(63,118,129),(139,92,45)]))
    trees=[]
    for idx,site in enumerate(sites):
        poly=vt.vertices[vt.regions[vt.point_region[idx]]]-site
        edges=np.roll(poly,-1,axis=0)-poly
        big=edges[np.argmax(np.linalg.norm(edges,axis=1))]
        a=math.atan2(big[1],big[0])
        if R()<.18:a+=math.pi*.5
        c,s=heading(a)
        poly=poly@np.array([[c,-s],[s,c]])
        # Parallel half planes trim the complete width of each parcel, even
        # when an acute bend cuts along a block corner.
        bounds=[]
        for p,q in zip(poly,np.roll(poly,-1,axis=0)):
            ux,uy=q-p
            normal=np.array([uy,-ux])/math.hypot(ux,uy)
            if normal@p<0:normal=-normal
            bounds.append((*normal,normal@p))
        def run(y0,y1,setback):
            lo,hi=-side,side
            for sx,sy,c0 in bounds:
                limit=c0-setback-max(sy*y0,sy*y1)
                if sx<-.000001:lo=max(lo,limit/sx)
                elif sx>.000001:hi=min(hi,limit/sx)
                elif limit<0:return 1,-1
            return lo,hi
        inset=[4,5.25,5,4.5][k]
        low=R()<.42
        fund=U(-15,17)
        y=poly[:,1].min()+inset
        north=poly[:,1].max()-inset
        typical=[7.6 if low else 10.8,15.8,11.4,11.1][k]
        while north-y>4.1:
            height=min(north-y,U(.77,1.16)*typical)
            lo,hi=run(y,y+height,inset)
            if hi-lo<4.6:
                y+=2.7
                continue
            length=hi-lo
            count=max(1,int(length/(typical*U(.74,1.38))+.5))
            widths=np.array([U(.75,1.25) for _ in range(count)])
            widths=widths*length/widths.sum()
            for width in widths:
                cx,cy=shift(*site,a,lo+width*.5,y+height*.5)
                lo+=width
                gap=[U(.19,.92),U(1.5,3.7),U(.9,2.6),U(.55,1.44)][k]
                w,l=width-gap,height-gap*.62
                if w<3.8 or l<3.5 or R()<[.07,.10,.18,.09][k]:
                    for m in range(1+int(width//3)):
                        trees.append((*shift(cx,cy,a,U(-.34,.34)*width,U(-.32,.32)*height),U(1.5,3.7)))
                    continue
                if gulf:
                    box(cx,cy,width-.13,height+.57,a,.21,pick([(181,158,130),(170,150,129),(214,201,179)]),'roof')
                    if R()<.36:box(*shift(cx,cy,a,.41*width,0),gap*.6,.83*l,a,.21,(108,131,76),'grass')
                colors=[[(173,164,151),(188,184,172),(145,135,123),(150,143,138),(161,157,149),(194,187,170),(176,146,114)],
                        [(200,182,151),(219,199,174),(193,179,163),(174,151,126),(224,219,208),(203,185,156)],
                        [(167,153,141),(182,170,153),(153,147,133)],
                        [(160,165,157),(139,146,151),(178,182,181),(153,147,133)]][k]
                tint=[v+fund for v in pick(colors)]
                building(cx,cy,w,l,a,tint,low)
            y+=height+[U(.28,1.61),U(2.11,4.1),U(.9,3.7),U(.91,2.76)][k]
        # Fill triangular setbacks and gardens with uneven canopies.
        for p,q in zip(poly,np.roll(poly,-1,axis=0)):
            sign=R()
            for i in range(int(math.dist(p,q)/U(3,7))):
                if R()>[.23,.30,.55,.3][k]+.44*(sign-.42):continue
                b=p+(q-p)*R()
                b*=max(.06,1.-U(4.1,9.6)/max(1.,np.linalg.norm(b)))
                trees.append((*shift(*site,a,*b),U(1.61,3.33)))
    for obj in trees:tree(*obj)
    # Horizon occlusion, finite-penumbra sun visibility and canopy relief.
    # Every neighbour lookup wraps, including those used by the night glow.
    occlusion=T.zeros_like(h)
    for i in range(8):
        c,s=heading(i*math.pi/4)
        horizon=T.zeros_like(h)
        for r in [.4,1.1,2.4,4.7,8.3]:
            hh=h.roll((round(s*r*scale),round(c*r*scale)),(0,1))
            horizon=horizon.maximum(sat((hh-h)/(r+.34)))
        occlusion+=horizon/8
    shadow=T.zeros_like(h)
    for step in range(1,149):
        r=step*.19
        hh=h.roll((round(.58*r*scale),round(.815*r*scale)),(0,1))
        shadow=shadow.maximum(smooth(-.04,.07+.068*r,hh-h-.81*r))
    shadow=.46*shadow+.54*blur(shadow,max(1,round(scale*.26)))
    pen=blur(h,max(1,round(.19*scale)))
    q=max(1,round(scale*.22))
    relief=T.tanh(2.3*(pen-pen.roll((q,q),(0,1))))
    visible=(1-.35*occlusion+.26*relief)
    if night:
        image=pigment*rgb((.289,.358,.431))*E(visible-.18*shadow)
        emission*=E(1.-.58*sat((h-1.3)/5.7))
        image+=emission+.67*blur(emission,max(2,round(scale*.55)))+.28*blur(emission,max(3,round(scale*1.69)))
    else:
        image=pigment*E(visible)*(1-E(shadow)*rgb((.465,.446,.39)))+rgb((7,11,17))*E(shadow)
        image=image*1.055+2.
    tile=F.avg_pool2d(sat(image/255).permute(2,0,1).square(),2).sqrt().permute(1,2,0)
    assert bool(T.isfinite(tile).all())
    stats['mean_rgb']=[round(x,2) for x in (tile.mean((0,1))*255).tolist()]
    meta['cells'].append(stats)
    print(stats,flush=True)
    return (tile*255+.5).byte().cpu().numpy()

tiles=[bake(k) for k in range(4)]
def atlas(t):
    return Image.fromarray(np.vstack([np.hstack(t[:2]),np.hstack(t[2:])]))
def down(t):
    n=t.shape[0]//2
    return np.asarray(Image.fromarray(np.pad(t,((8,8),(8,8),(0,0)),'wrap')).resize((n+8,n+8),Image.Resampling.LANCZOS))[4:-4,4:-4]
img=atlas(tiles)
small=atlas([down(t) for t in tiles])
for name,plate in [('district28.webp',img),('district28-1.webp',small)]:
    plate.save(out/name,quality=86,method=6)
    raw=(out/name).read_bytes()
    meta['files'][name]=dict(sha256=hashlib.sha256(raw).hexdigest(),bytes=len(raw),dimensions=plate.size)
meta['elapsed_s']=round(time.monotonic()-start,2)
meta['peak_mib']=[int(T.cuda.max_memory_allocated(i)/1048576) for i in range(len(gpu))]
(out/'render28.json').write_text(json.dumps(meta,indent=2))
small.save(out/'Preview28.jpg',quality=94)
with zipfile.ZipFile(out/'FinalArc-Kaggle28.zip','w') as z:
    for name in list(meta['files'])+['render28.json','Preview28.jpg']:z.write(out/name,name)
print('V28 ready',meta['elapsed_s'],meta['files'],flush=True)
display(FileLink('FinalArc-Kaggle28.zip'))
display(small)
