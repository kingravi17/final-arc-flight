"""Verify Final Arc's fresh 50.1 job and mobile, desktop and native UHD atlases."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image

repo = Path(__file__).resolve().parent
sources = ('fields50.webp','relief50.webp','basin50.webp')
layout = {'land50':['asphalt','concrete','scree','scrub'],
          'life50':['limewash','metal','canopy','waves']}
targets = [.0717,.262,.1665,.1813,.45,.108,.127]
budgets = [('land50.webp',2048,1050000), ('land50-1.webp',1024,280000),
           ('life50.webp',2048,1300000), ('life50-1.webp',1024,350000)]

uhd_budgets = [('land50-4.webp',4096,4800000), ('life50-4.webp',4096,4800000)]
# The first CPU preview predates the second native-resolution render.
# Its separate checksum is allowed only for that test run's base tier.
preview_v1 = '0e81863d7f8ccdedc16f3207b82a3157c04de2f89f1334b9a1afdc67d65a5060'


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def kernel_digest():
    # The launcher normalizes line endings before sending the kernel.
    return hashlib.sha256((repo/'surface50.py').read_text(encoding='utf8').encode('utf8')).hexdigest()


def provenance(receipt, preview):
    require(receipt['source_size']==2048 and receipt['version']=='50.1','unexpected generator')
    require(set(receipt['files'])==set(sources),'unexpected job output list')
    require(receipt['source_sha256']==kernel_digest(),'source code checksum mismatch')
    if preview:
        require(receipt['gpu'] is False and receipt['device']=='cpu','expected CPU preview')
    else:
        require(receipt['gpu'] is True and receipt['device']=='cuda:0','expected GPU receipt')
        require(receipt['kernel_version']>0 and receipt['device_name']!='CPU','GPU job version')
    require(len(set(receipt['files'].values()))==3,'duplicate source payload')
    for name in sources:
        checksum=receipt['files'][name]
        require(len(checksum)==64 and all(ch in '0123456789abcdef' for ch in checksum),'bad source checksum')


def read_source(folder, preview=False):
    receipt=json.loads((folder/'receipt50.json').read_text(encoding='utf8'))
    provenance(receipt,preview)
    for name in sources:
        path=folder/name
        require(not path.is_symlink() and path.is_file(),'not a regular material file')
        require(2_000<path.stat().st_size<20_000_000,'unexpected source size')
        require(receipt['files'][name]==digest(path),'wrong input file '+name)
        with Image.open(path) as image:
            require(image.size==(4096,4096) and image.format=='WEBP' and not image.is_animated,name)
    return receipt


def reference_wave(path, side):
    with Image.open(path) as source:
        wave=source.crop((2048,2048,4096,4096))
        # The original packed RGB channels have no color-space interpretation.
        return wave.resize((side,side),Image.Resampling.BOX)


def verify(stage=None, inputs=None, preview=False, uhd=False):
    base=stage or repo
    manifest='render50-4.json' if uhd else 'render50.json'
    report=json.loads((base/manifest).read_text(encoding='utf8'))
    sizes=uhd_budgets if uhd else budgets
    require(report['version']=='50.1' and report['preview'] is preview,'wrong render stage')
    first_preview=preview and not uhd and report['bake_sha256']==preview_v1
    if not first_preview:
        require(report['bake_sha256']==digest(repo/'cycles50.py'),'Cycles program changed')
        require(report['panel_resolution']==(2048 if uhd else 1024),'wrong native panel resolution')
    source=report['source']
    provenance(source,preview)
    if inputs:
        require(read_source(inputs,preview)==source,'Kaggle receipt mismatch')
    require(report['engine']=='CYCLES' and report['samples']==6 and report['threads']==2,'render settings')
    require(report['tiles']==layout and len(report['images'])==len(sizes),'atlas layout')
    require([s['material'] for s in report['surfaces']]==layout['land50']+layout['life50'][:3],
            'missing rendered material')
    faces=sum(obj['faces'] for obj in report['surfaces'])
    require(faces>270000 and report['surfaces'][-1]['faces']>59000,'missing geometry')
    print('Source device',source['device_name'],'Cycles',report['blender'],'faces',faces)
    if preview:
        print('CPU SOURCE PREVIEW')
    reduced={}
    for record,(name,size,limit) in zip(report['images'],sizes):
        path=(stage or repo/'public')/name
        require(record['file']==name and record['sha256']==digest(path),f'file mismatch {name}')
        require(path.stat().st_size==record['bytes']<=limit,f'byte budget {name}')
        with Image.open(path) as image:
            require(image.size==(size,size) and image.format=='WEBP' and image.mode=='RGB',name)
            pixels=np.asarray(image)
        n=size//2
        print(name,record['bytes'],'bytes')
        for i,label in enumerate(layout[name[:6]]):
            x,y=i%2*n,i//2*n
            tile=pixels[y:y+n,x:x+n].astype('f')
            gray=tile.mean(axis=2)
            r,g,b=tile.mean(axis=(0,1),dtype=np.float64)
            if label=='waves':
                require(r<55 and 111<g<145 and 111<b<145,'wave packing')
                require(np.min(tile.std(axis=(0,1))[1:])>12,'flat normals')
                if inputs:
                    wave=np.asarray(reference_wave(inputs/'basin50.webp',n),'f')
                    error=np.mean(abs(tile-wave),axis=(0,1),dtype=np.float64)
                    require(np.allclose(error,record['wave_mae'],atol=.0001),'wave measurement mismatch')
                    require(max(error)<14,'wave compression')
                print('  waves RGB',np.round([r,g,b],2),'MAE',record['wave_mae'])
            else:
                j=(0 if name.startswith('land') else 4)+i
                require([abs(b-r)<12,b>100,r>g+7 and g>b+7,abs(r-g)<31 and g>b+11,
                         b>115 and r>g,r>g*1.7 and r>b*1.9,g>r+12 and g>b+17][j],'color order '+label)
                c=tile/255
                linear=np.where(c>.04045,((c+.055)/1.055)**2.4,c/12.92)
                lum=linear @ np.array([.2126,.7152,.0722],'f')
                print(' ',label,'sRGB',np.round([r,g,b],2),'linear RGB',linear.mean(axis=(0,1),dtype='d').round(4),
                      'Y mean/sd',np.round([lum.mean(),lum.std()],6))
                require(abs(float(lum.mean())-targets[j])<.025 and lum.std()>.01,'illumination '+label)
                require(6<gray.std()<66 and (gray<=3).mean()<.05 and (gray>=252).mean()<.01,
                        'clipping '+label)
            ratios=[np.mean(abs(a[0]-a[-1]))/max(.01,np.mean(abs(np.diff(a,axis=0)))) for a in (gray,gray.T)]
            print('   wrap',np.round(ratios,2))
            require(max(ratios)<1.8,'visible seam '+label)
            if size==4096:
                # Require independent spatial samples inside 2x2 blocks.
                block=gray.reshape(n//2,2,n//2,2)
                delta=np.mean(abs(block[:,0,:,0]-block[:,1,:,1]))
                require(delta>1.4,'repeated pixels on '+label)
            elif size==2048:
                reduced[label]=gray.reshape(n//2,2,n//2,2).mean(axis=(1,3))
            else:
                require(np.corrcoef(reduced[label].ravel(),gray.ravel())[0,1]>.79,'resolution correspondence '+label)
    print('Passed source checks, topology, color order, illumination, seams, resolution continuity and budgets.')
    return source


def verify_all(stage=None, inputs=None, preview=False):
    """Require a single job across tiers. Check the same features survived each native pass."""
    first=verify(stage,inputs,preview)
    second=verify(stage,inputs,preview,uhd=True)
    require(first==second,'mixed input jobs')
    path=stage or repo/'public'
    for sheet,labels in layout.items():
        with Image.open(path/(sheet+'-4.webp')) as large, Image.open(path/(sheet+'.webp')) as base:
            for i,label in enumerate(labels):
                u,v=i%2,i//2
                def crop(image,n):
                    return image.crop((u*n,v*n,(u+1)*n,(v+1)*n)).convert('L')
                uhd=np.asarray(crop(large,2048).resize((1024,1024),Image.Resampling.BOX))
                std=np.asarray(crop(base,1024))
                corr=np.corrcoef(uhd.ravel(),std.ravel())[0,1]
                require(corr>.70,'different native content '+label)
                print('Native panel correlation',label,round(float(corr),3))
    print('All six assets share source, orientation and content.')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--stage',type=Path)
    parser.add_argument('--inputs',type=Path)
    parser.add_argument('--preview',action='store_true')
    tiers=parser.add_mutually_exclusive_group()
    tiers.add_argument('--uhd',action='store_true',help='Check the native 4K pair and its source receipt')
    tiers.add_argument('--all',action='store_true',help='Compare native panels across both renders')
    options=parser.parse_args()
    if options.all:
        verify_all(options.stage,options.inputs,options.preview)
    else:
        verify(options.stage,options.inputs,options.preview,options.uhd)
