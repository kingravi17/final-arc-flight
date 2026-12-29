# final-arc-material-v45-20261229
"""Periodic GPU light transport and micro-surface bake for Final Arc.
All source fields are original functions. No data files, downloads, or keys.
Two 2048² sRGB atlases, 1024² reduced versions, and a hardware/version receipt.
"""
from pathlib import Path
from math import tau
import hashlib, json, time
from PIL import Image
import torch as t

def render(root, n=2048, gpu=True):
    start=time.monotonic()
    dev='cuda:0' if gpu else 'cpu'
    if gpu and not t.cuda.is_available(): raise RuntimeError('Accelerator required')
    if not gpu:t.set_num_threads(3)
    t.manual_seed(453217)
    root=Path(root)
    root.mkdir(exist_ok=True,parents=True)
    uv=(t.arange(n,device=dev)+.5)/n
    y,x=t.meshgrid(uv,uv,indexing='ij')
    def grey(a):return a.clamp(0,1)
    def blend(a,b,p):return a+(b-a)*p
    def smooth(a,b,p):
        r=grey((p-a)/(b-a))
        return r*r*(3-2*r)
    def field(w,h=None,u=x,v=y):
        h=h or w
        a=t.randn((h,w),device=dev)
        X,Y=u*w,v*h
        i,j=X.floor().long(),Y.floor().long()
        dx,dy=smooth(0,1,X-i),smooth(0,1,Y-j)
        I,J=(i+1)%w,(j+1)%h
        i,j=i%w,j%h
        return blend(blend(a[j,i],a[j,I],dx),blend(a[J,i],a[J,I],dx),dy)
    def fBm(k,octaves=5,fall=.62):
        return sum(field(k*(2**i))*fall**i for i in range(octaves))
    def cells(w,h,u=x,v=y):
        return t.rand((h,w),device=dev)[(v*h).floor().long()%h,(u*w).floor().long()%w]
    def distance(v):return ((v+.5)%1-.5).abs()
    def line(v,s):return smooth(s+.8/n,s-.8/n,v.abs())
    def rgb(a,b,c):return t.stack((a,b,c),dim=2)
    def tint(value,col1,col2):
        return rgb(*[blend(a,b,value) for a,b in zip(col1,col2)])
    def expose(color,level):return color*level[...,None]
    # Height in texels. Ambient occlusion from periodic horizon differences,
    # plus the directionally integrated micro-normal. No global sun baked in.
    def light(color,h,amount=1):
        h=h*(n/2048)
        dx=(h.roll(1,1)-h.roll(-1,1))*.5
        dy=(h.roll(1,0)-h.roll(-1,0))*.5
        nz=(1+dx*dx+dy*dy).rsqrt()
        horizon=t.zeros_like(h)
        for step in (1,3,9,21):
            for s in (-1,1):
                a=(h.roll(s*step,1)-h)/step
                b=(h.roll(s*step,0)-h)/step
                horizon+=a.clamp(0,1)+b.clamp(0,1)
        factor=1+amount*(.21*(dx+dy)*nz+.14*(nz-1)-.042*horizon)
        return expose(color,factor.clamp(.44,1.27))
    def grass(dry):
        canopy=fBm(7)
        moisture=fBm(3)+.32*canopy
        dirt=smooth(-.8,-1.8,moisture+field(61)*.48)
        grain=field(950)
        shade=grey(.49+.19*canopy+.13*moisture+.11*fBm(63,4))
        a,b=((103,85,52),(185,158,91)) if dry else ((49,73,37),(123,148,68))
        soil=tint(grey(.37+.2*fBm(16)),(93,70,44),(154,103,62))
        layer=blend(tint(shade,a,b),soil,dirt[...,None])
        h=1.2*canopy+.32*grain
        # Fine bent tapered blades, individually rooted in jittered cells.
        for i in range(9):
            w,q=131+13*i,95+5*i
            u=x+field(17)*.003
            v=y+field(27)*.002
            f,g=(u*w)%1,(v*q)%1
            jitter=cells(w,q,u,v)
            bend=(.4*field(11)+.7*(jitter-.5)).clamp(-.85,.85)
            blade=distance(f-.62*(jitter-.5)-bend*(g-.5)*(g+.45))
            height=smooth(.04,.18,g)*smooth(.99,.55,g)
            width=.032+.134*height
            mask=smooth(width,width*.13,blade)*height*(1-.82*dirt)
            scale=(.62+.62*cells(w,q,u,v)+.35*(1-g))
            straw=grey(.75*shade+.58*(jitter-.33))
            stem=expose(tint(straw,a,(209,187,119) if dry else (146,167,84)),scale)
            layer=blend(layer,stem,mask[...,None])
            h+=mask*(1.6+i*.14)
        return light(expose(layer,1+.078*grain),h,.82)
    def earth():
        base=fBm(4)+.32*fBm(81,4)
        grain=field(970)
        clay=tint(grey(.48+.19*base),(112,69,43),(187,137,94))
        silt=fBm(52,4)
        h=.93*base+.43*silt+.37*grain
        for k in (75,166,349):
            u=x+field(41)*.00073
            v=y+field(36)*.00063
            s=cells(k,k,u,v)
            d=t.sqrt(((u*k)%1-.5)**2+((v*k)%1-.5)**2*(.39+1.9*s))
            pebble=grey(1-(d/(.05+.3*s))**2)*smooth(.7,.9,s)
            clay=blend(clay,tint(cells(k,k,u,v),(86,75,62),(184,169,125)),pebble[...,None])
            h+=pebble*(2.2+120/k)
        return light(expose(clay,1+.1*silt+.078*grain),h,.74)
    def fields():
        # Varied plots with embankments, irrigation and harvest bands. No
        # surveyed shoreline or road positions are encoded by this microdetail.
        u=x+field(3)*.016+field(41)*.00038
        v=y+field(5)*.009+field(26)*.00056
        w=6
        v=v+.15*cells(w,1,u,y)
        typ=cells(w,7,u,v)
        row=t.where(typ<.39,u,v)
        seed=cells(w,7,u,v)
        edge=t.minimum(distance(w*u)/w,distance(7*v)/7)
        bank=smooth(.005,.001,edge+field(125)*.0009)
        weeds=smooth(.0018,.0001,edge)
        growth=grey(.61*typ+.39*seed+.11*fBm(11))
        crop=tint(growth,(98,71,44),(94,127,57))
        crop=blend(crop,tint(typ,(184,148,75),(148,122,74)),smooth(.47,.81,seed)[...,None])
        grain=field(848)
        harvest=t.sin(tau*(129*row+2*seed))
        tracks=smooth(.065,.015,distance(row*25+typ))
        hedge=tint(grey(.55+.3*fBm(55,4)),(51,64,31),(123,118,63))
        top=blend(crop,hedge,bank[...,None])
        top=expose(top,1+.055*harvest-.09*tracks+.071*grain+.116*fBm(51,4))
        return light(top,2*bank+weeds*.7+grain*.32+.67*harvest,.69)
    def building(office):
        u,v=x*6,y*4
        a,b=u%1,v%1
        edx,edy=distance(u),distance(v)
        grime=.017*fBm(26)+.027*field(200,15)+.01*field(883)
        room=cells(6,4)
        sheen=cells(6,4)
        tilt=field(4,6)*.04+room*.11
        cloud=smooth(.05,.8,fBm(4,4))*smooth(.60,.14,y+tilt)
        # Soft sky and projecting spandrel shadows with a second vertical
        # reflection component. Glazing specular varies further in the game.
        sky=grey(.41+.31*t.cos(tau*(y+tilt))+.26*sheen+.17*cloud+.035*fBm(10))
        glass=tint(sky,(32,54,62),(118,161,180))
        sill=.1 if office else .033
        opening=smooth(sill,sill+.013,edy)*smooth(sill*.89,sill*.89+.012,edx)
        jamb=t.maximum(line(edx,sill*.89+.017),line(edy,sill+.012))
        reveal=grey((.31-b)/.28)*opening
        pane=1-line(a-.5,.009)*(.42 if office else .11)
        if office:
            blinds=smooth(.43,.75,room)*smooth(.34+room*.43,.33+room*.43,b)
            slats=.91+.09*t.sin(tau*(b*22+sheen))
            glass=blend(glass,expose(tint(sheen,(123,120,113),(186,178,147)),slats),(.72*blinds)[...,None])
            glass=expose(glass,pane*(1-.42*reveal))
            panel=tint(grey(.49+.35*room+grime),(122,120,116),(201,193,177))
        else:
            glass=expose(glass,pane*(1-.19*reveal))
            panel=tint(sheen,(96,107,109),(157,166,162))
        trim=tint(grey(.53+.25*field(12,5)),(42,49,51),(132,136,133))
        panel=blend(panel,trim,t.maximum(line(edx-sill*.89,.016),line(edy-sill,.014))[...,None])
        panel=blend(panel,glass,opening[...,None])
        shadow=1-.20*line(edx,.007)-.18*line(edy,.006)
        h=4*jamb+1.6*(line(edy-.023,.007)+line(edx-.023,.009))
        return light(expose(panel,shadow+grime),h,.82)
    def concrete():
        salt=fBm(19)+.13*fBm(134)
        spall=smooth(.98,1.43,fBm(157,3)+.41*salt)
        rain=field(185,4)*.014+field(28,3)*.027
        grain=field(979)
        u,v=x*3,y*2
        joints=t.maximum(line(distance(u),.006),line(distance(v),.004))
        holes=((distance(x*6+.5)/.043)**2+(distance(y*6+.5)/.043)**2)
        holes=grey(1-holes)
        slab=tint(grey(.36+.26*cells(3,2)+.11*salt),(130,130,128),(199,192,178))
        h=.25*grain-2.35*joints-.68*spall-3.0*holes
        return light(expose(slab,1+rain+.046*grain-.083*spall-.32*joints-.19*holes),h,.8)
    def roof():
        u,v=x*16,y*3
        seam=line(distance(u),.044)
        lap=line(distance(v),.012)
        bolt=grey(1-(distance(u-.08)/.046)**2-(distance(y*12)/.041)**2)
        panels=cells(16,3)
        film=field(343,11)*.024+field(51,4)*.021+.018*fBm(12)
        rust=smooth(.93,1.66,field(73,17)+.31*field(21,2))*grey(lap+bolt+.33*seam)
        albedo=tint(grey(.39+.34*panels+film),(116,122,122),(186,187,183))
        albedo=blend(albedo,tint(panels,(117,83,53),(136,107,84)),rust[...,None])
        return light(expose(albedo,1+film+.024*field(902)-.13*lap-.35*bolt),3.3*seam-2.1*lap+2*bolt+.36*panels)
    report={'version':'45.1','device':str(dev),'gpu':bool(gpu),'source_size':n,
            'device_name':t.cuda.get_device_name() if gpu else 'CPU','files':{}}
    for name,bakers in [('ground45',[lambda:grass(True),lambda:grass(False),earth,fields]),
                        ('facades45',[lambda:building(False),concrete,lambda:building(True),roof])]:
        images=[Image.new('RGB',(2*w,2*w)) for w in [1024,512]]
        for k,bake in enumerate(bakers):
            data=bake().clamp(0,255)
            assert t.isfinite(data).all()
            data=Image.fromarray(data.round().byte().cpu().numpy())
            for im in images:
                side=im.width//2
                im.paste(data.resize((side,side),Image.Resampling.LANCZOS),(side*(k%2),side*(k//2)))
        for i,im in enumerate(images):
            file=root/(name+('-1' if i else '')+'.webp')
            im.save(file,quality=(88 if not i else 81),method=5)
            report['files'][file.name]=hashlib.sha256(file.read_bytes()).hexdigest()
    report['elapsed']=round(time.monotonic()-start,2)
    (root/'receipt45.json').write_text(json.dumps(report,indent=2))
    return report

if __name__=='__main__':
    render('/kaggle/working')

