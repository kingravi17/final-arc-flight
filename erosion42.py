"""Offline hydraulic erosion of a tide wall and sedimentary rock.
Run with Python 3.11, numpy, scipy and Pillow from the repository root.
One linear data map holds height, cumulative runoff and mineral deposits.
The scene projects this onto rock faces, pier decks and retaining walls.
"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates


def noise(rng, n, rows, cols):
    coords = np.arange(n, dtype=np.float32)/n
    y, x = np.meshgrid(coords*rows, coords*cols, indexing='ij')
    base = rng.standard_normal((rows, cols), dtype=np.float32)
    return map_coordinates(base, [y,x], order=3, mode='grid-wrap')


def hydraulic(n=768):
    rng = np.random.default_rng(71502)
    height = sum(a*noise(rng,n,b,c) for a,b,c in [
        (.075,6,5),(.072,3,15),(.036,26,8),(.015,67,56),(.008,168,153)])
    hardness = (.53+noise(rng,n,23,11)*.21).clip(.08,.94)
    supply = (.11+noise(rng,n,4,29)*.1).clip(.01,.47)
    # Each row drains into the three lower neighbours. Wrapped sides keep
    # the material tileable. A few wet seasons concentrate the channels.
    wash = np.zeros_like(height)
    silt = np.zeros_like(height)
    for _ in range(7):
        flow = np.zeros(n,np.float32)
        load = np.zeros(n,np.float32)
        for y in range(n):
            flow = .965*flow + supply[y]
            lower = height[(y+1)%n]
            fall = height[y]-np.array([np.roll(lower,1),lower,np.roll(lower,-1)])
            share = np.maximum(.002, .009+fall)
            share[1] *= 1.85
            share /= share.sum(axis=0)
            grade = (fall*share).sum(axis=0).clip(0,.12)
            capacity = .018*(.018+grade)*np.sqrt(flow)
            delta = np.where(capacity>load,(capacity-load)*(.93-hardness[y]).clip(.1),.42*(capacity-load))
            height[y] -= delta
            load += delta
            wash[y] += np.log1p(flow)
            silt[y] += np.maximum(-delta,0)
            water, grit = share*flow, share*load
            flow = np.roll(water[0],-1)+water[1]+np.roll(water[2],1)
            load = np.roll(grit[0],-1)+grit[1]+np.roll(grit[2],1)
        # Slump loose material into steep cuts without smoothing solid rock.
        height += (gaussian_filter(height,1,mode='wrap')-height)*(1-hardness)*.28
    wet = gaussian_filter(wash,.68,mode='wrap')
    wet /= max(.01,np.percentile(wet,99.6))
    # Match the upstream/downstream boundaries in the runoff channels.
    for field in [wet,silt]:
        for i in range(n//14):
            a = .5*(1-i/(n//14))**2
            diff = (field[-1-i]-field[i])*a
            field[i] += diff
            field[-1-i] -= diff
    sediment = silt/max(1e-6,np.percentile(silt,99.2))
    return np.array([.52+height-.22*wet, wet, sediment],dtype=np.float32)


def bake():
    state = hydraulic()
    rng = np.random.default_rng(11519)
    n = 4096
    out = np.empty((n,n,3), dtype=np.uint8)
    # Generate fine mineral pits at final scale, independent of runoff grid.
    for y in range(0,n,128):
        xy = np.mgrid[y:y+128,:n].astype('f')*(state.shape[1]/n)
        grain = rng.standard_normal((128,n),dtype=np.float32)
        void = (np.maximum(0.,gaussian_filter(grain,1.4)-.26)*.53).clip(0,.25)
        for k,band in enumerate(state):
            signal = map_coordinates(band,xy,order=1,mode='grid-wrap')
            if k==0:
                signal += .029*grain-void
            if k==2:
                signal = signal*.68+void+.08
            out[y:y+128,:,k]=(signal*255).clip(0,255).astype('uint8')
    sheet=Image.fromarray(out)
    sheet.save(Path('public/erosion42.webp'),quality=79,method=5)
    sheet.resize((1024,1024),Image.Resampling.LANCZOS).save(
        Path('public/erosion42-lite.webp'),quality=84,method=5)


if __name__=='__main__':
    bake()
