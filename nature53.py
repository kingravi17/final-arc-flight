"""Ship calibrated crown, meadow and masonry surfaces from a single, pinned material session.

python -B nature53.py --bake FRESH_JOB --stage PRIVATE_STAGE
python -B nature53.py --inputs FRESH_JOB --stage PRIVATE_STAGE
python -B nature53.py
"""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image


ROOT = Path(__file__).resolve().parent
SOURCES = {'naturepaint53.webp', 'naturedata53.webp', 'naturelit53.webp'}
LABELS = ('deciduous', 'conifers', 'meadow', 'masonry')
LUMA = (.067, .049, .125, .252)
TIERS = ((4096, 'nature53-4.webp', 3790000),
         (2048, 'nature53.webp', 970000),
         (1024, 'nature53-1.webp', 245000))


def require(ok, msg):
    if not ok:
        raise ValueError(msg)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def code_digest():
    source = (ROOT/'surface53.py').read_text(encoding='utf8')
    return hashlib.sha256(source.encode('utf8')).hexdigest()


def provenance(source, preview):
    require(source['version']=='53.1' and source['source_size']==2048, 'Wrong job version or size')
    require(source['source_sha256']==code_digest(), 'Generator changed')
    require(source['gpu'] is not preview, 'Unexpected source device')
    require(set(source['files'])==SOURCES, 'Incomplete render')
    require(len(set(source['files'].values()))==len(SOURCES), 'Duplicate sources')
    for value in source['files'].values():
        require(len(value)==64 and not set(value).difference('0123456789abcdef'), 'Bad source hash')
    if preview:
        require(source['device']=='cpu' and source['device_name']=='CPU', 'Expected a local preview')
    else:
        require(source['device']=='cuda:0' and source['device_name']!='CPU', 'Expected a fresh CUDA session')
        require(source['kernel_version']>0, 'Unknown Kaggle kernel')
    kind='CPU' if preview or source.get('local_cycles') else 'CUDA'
    require(source['cycles']==f'4.5.6 Cycles {kind} / 4352 / 665856 quads / 6 samples', 'Unexpected Blender settings')


def checked_job(inputs, preview):
    source=json.loads((inputs/'receipt53.json').read_text(encoding='utf8'))
    provenance(source, preview)
    for name in sorted(SOURCES):
        path=inputs/name
        require(path.is_file() and not path.is_symlink(), 'Missing source')
        require(2000<path.stat().st_size<20000000 and digest(path)==source['files'][name], name)
        with Image.open(path) as im:
            require(im.size==(4096,4096) and im.format=='WEBP' and im.mode=='RGB' and not im.is_animated, name)
    return source


def panel(path, index):
    x, y = (index%2)*2048, (index//2)*2048
    with Image.open(path) as image:
        return np.asarray(image.crop((x, y, x+2048, y+2048)), 'f')


def linear_luma(px):
    srgb=np.arange(256,dtype='f')/255
    lookup=np.where(srgb<.04045,srgb/12.92,((srgb+.055)/1.055)**2.4)
    return lookup[px] @ np.array([.2126,.7152,.0722],'f')


def balance(pixels, target):
    # Match measured albedo across different light rigs. A channel LUT in
    # linear light avoids shifts in hue when the exposure changes.
    indices=np.clip(pixels,0,255).round().astype('uint8')
    mean=float(linear_luma(indices).mean())
    require(.2<target/mean<6, 'Unexpected exposure')
    ramp=np.arange(256,dtype='f')/255
    original=np.where(ramp<.04045,ramp/12.92,((ramp+.055)/1.055)**2.4)
    # Preserve the lightest highlights on sunlit leaves. Calibrate
    # from channel histograms so the shoulder also counts toward exposure.
    hist=sum(weight*np.bincount(indices[:,:,i].ravel(),minlength=256)
             for i,weight in enumerate((.2126,.7152,.0722)))/(indices.shape[0]*indices.shape[1])
    exposure=target/mean
    for _ in range(5):
        value=original*exposure
        excess=np.maximum(value-.74,0)
        linear=np.minimum(value,.74)+.245*excess/(excess+.245)
        exposure*=target/float(hist@linear)
    screen=np.where(linear<.0031308,linear*12.92,1.055*(linear**(1/2.4))-.055)
    return np.clip(screen*255,0,255).round().astype('uint8')[indices]


def build_panel(inputs, i):
    paint=panel(inputs/'naturepaint53.webp',i)
    render=panel(inputs/'naturelit53.webp',i)
    maps=panel(inputs/'naturedata53.webp',i)
    # Keep the roughness and leaf recesses readable after minification.
    # Light and reflections on the final geometry are still computed at runtime.
    height=maps[:,:,0]/255
    rough=maps[:,:,1]/255
    trough=np.maximum(0, height.mean()-height)
    tint=.62*render+.38*paint
    tint *= np.clip(1+.115*(rough.mean()-rough)-.21*trough,.74,1.10)[...,None]
    # The unwrapped source has adjoining materials. Reconstruct the very
    # narrow camera and chroma boundary with the nearest samples on each
    # side of the periodic field. Do not filter across unrelated quadrants.
    for axis in (tint, tint.transpose(1,0,2)):
        left, right=axis[-4].copy(), axis[3].copy()
        for side in range(3):
            w=(side+1)/7.
            axis[side-3]=left*(1-w)+right*w
            axis[2-side]=right*(1-w)+left*w
    return Image.fromarray(balance(tint,LUMA[i]))


def prepare(inputs, stage, preview):
    require(stage and stage.resolve()!=inputs.resolve(), 'Use separate staging')
    require(stage.resolve()!=ROOT and not stage.resolve().is_relative_to(ROOT/'public'), 'Keep staging private')
    source=checked_job(inputs,preview)
    stage.mkdir(parents=True,exist_ok=True)
    frames=[Image.new('RGB',(size,size)) for size,_,_ in TIERS]
    for index in range(4):
        material=build_panel(inputs,index)
        for frame in frames:
            width=frame.width//2
            if width==2048:
                tile=material
            else:
                padded=np.pad(np.asarray(material),((16,16),(16,16),(0,0)),mode='wrap')
                tile=Image.fromarray(padded).resize((width,width),Image.Resampling.LANCZOS,
                                                   box=(16,16,2064,2064))
            # Each tier has its own interpolation footprint. Match opposite
            # row and column samples after filtering, before WebP packing.
            pixels=np.array(tile)
            for axis in (pixels,pixels.transpose(1,0,2)):
                for n,w in enumerate((.5,.42,.31,.16,.06)):
                    left=axis[n].astype('f')
                    right=axis[-1-n].astype('f')
                    axis[n]=np.rint(left*(1-w)+right*w)
                    axis[-1-n]=np.rint(right*(1-w)+left*w)
            frame.paste(Image.fromarray(pixels),((index%2)*width,(index//2)*width))
        print('Prepared',LABELS[index],flush=True)
    report={'version':'53.1','preview':preview,'source':source,'panels':LABELS,
            'packer_sha256':digest(Path(__file__)),'outputs':[]}
    for frame,(size,name,budget) in zip(frames,TIERS):
        path=stage/name
        for quality in (93,90,87,84,78,72,68,64,60,55):
            frame.save(path,quality=quality,method=4)
            if path.stat().st_size<=budget:
                break
        require(path.stat().st_size<=budget, 'Exceeded budget for '+name)
        report['outputs'].append({'file':name,'size':size,'bytes':path.stat().st_size,
                                  'quality':quality,'sha256':digest(path)})
    (stage/'render53.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf8')


def verify(stage, inputs, preview):
    report=json.loads(((stage or ROOT)/'render53.json').read_text(encoding='utf8'))
    require(report['version']=='53.1' and report['preview'] is preview,'Wrong render job')
    require(report['packer_sha256']==digest(Path(__file__)), 'Packer code changed')
    source=report['source']
    provenance(source,preview)
    if inputs:
        require(source==checked_job(inputs,preview), 'Source receipt mismatch')
    require(len(report['outputs'])==3 and tuple(report['panels'])==LABELS, 'Wrong output layout')
    print(source['device_name'],source['cycles'])
    down={}
    for (size,name,budget),record in zip(TIERS,report['outputs']):
        path=(stage or ROOT/'public')/name
        require(record['size']==size and record['file']==name, 'Wrong tier')
        require(record['bytes']==path.stat().st_size<=budget and digest(path)==record['sha256'], name)
        print(name,record['bytes'],'bytes')
        with Image.open(path) as frame:
            require(frame.size==(size,size) and frame.format=='WEBP' and frame.mode=='RGB', name)
            width=size//2
            for i,material in enumerate(LABELS):
                x, y=(i%2)*width,(i//2)*width
                px=np.asarray(frame.crop((x,y,x+width,y+width)))
                mean=px.mean(axis=(0,1))
                Y=linear_luma(px)
                gray=px.mean(axis=2,dtype='f')
                # Quantized 8-bit boundaries below one code value can have
                # arbitrarily large ratios along smooth masonry.
                # Compare to at least one representable code step.
                wrap=[np.mean(abs(a[0]-a[-1]))/max(1.,np.mean(abs(np.diff(a,axis=0)))) for a in (gray,gray.T)]
                print(material,'RGB',mean.round(2),'linear Y',round(float(Y.mean()),6),
                      'std',round(float(gray.std()),3),'wrap',np.round(wrap,2))
                require(abs(float(Y.mean())-LUMA[i])<.024, 'Wrong brightness '+material)
                require(gray.std()>2.1 and (gray>=253).mean()<.008 and (gray<=2).mean()<.02,'Clipping or flat panel '+material)
                require(max(wrap)<1.8,'Visible seam '+material)
                if size<4096:
                    similarity=np.corrcoef(down[material].ravel(),gray.ravel())[0,1]
                    require(similarity>.76,'Wrong panel content '+material)
                down[material]=gray.reshape(width//2,2,width//2,2).mean(axis=(1,3))
    print('All three nature sheets passed provenance, brightness, seams, tier matching and size checks.')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    options=parser.add_mutually_exclusive_group()
    options.add_argument('--bake',type=Path)
    options.add_argument('--inputs',type=Path)
    parser.add_argument('--stage',type=Path)
    parser.add_argument('--preview',action='store_true')
    args=parser.parse_args()
    if args.bake:
        prepare(args.bake,args.stage,args.preview)
    verify(args.stage,args.bake or args.inputs,args.preview)
