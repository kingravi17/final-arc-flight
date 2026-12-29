"""Verify Final Arc 49 texture lineage, colour, polarity, seam and byte budgets."""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np
from PIL import Image


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


repo = Path(__file__).resolve().parent
parser = argparse.ArgumentParser()
parser.add_argument('--stage', type=Path, help='Check staged receipt and atlas files together')
parser.add_argument('--inputs', type=Path, help='Additionally check the private Kaggle kernel outputs')
args = parser.parse_args()
receipt = json.loads(((args.stage or repo)/'render49.json').read_text())
source = receipt['source']
require(receipt['version'] == '49.1' and receipt['bake_sha256'] == digest(repo/'bake49.py'), 'bake script changed')
require(source == json.loads((repo/'render48.json').read_text())['source'], 'unverified source receipt')
require(source['gpu'] and source['device_name'] == 'Tesla T4' and
        source['source_sha256'] == digest(repo/'surface47.py'), 'GPU source mismatch')
if args.inputs:
    require(json.loads((args.inputs/'receipt47.json').read_text()) == source, 'Kaggle receipt mismatch')
    for f in ('fields47.webp', 'relief47.webp'):
        require(digest(args.inputs/f) == source['files'][f], f'Kaggle input changed: {f}')
require(receipt['engine'] == 'CYCLES' and receipt['samples'] == 5 and receipt['threads'] == 2, 'Cycles settings')
labels = ['asphalt', 'concrete', 'scree', 'scrub']
require([s['material'] for s in receipt['surfaces']] == labels, 'wrong order')
require(sum(s['faces'] for s in receipt['surfaces']) == 113300, 'incomplete geometry')
limits = [('land49.webp', 2048, 1050000), ('land49-1.webp', 1024, 280000)]
require(len(receipt['images']) == 2, 'two atlas sizes required')
reference = []
for image, (name, size, limit) in zip(receipt['images'], limits):
    path = (args.stage or repo/'public')/name
    require(name == image['file'] and digest(path) == image['sha256'], f'file mismatch: {name}')
    require(path.stat().st_size == image['bytes'] <= limit, f'byte budget: {name}')
    with Image.open(path) as im:
        require(im.size == (size, size) and im.format == 'WEBP' and im.mode == 'RGB', f'format: {name}')
        pixels = np.asarray(im, np.float32)
    print(name, image['bytes'], 'bytes')
    n = size//2
    for i, label in enumerate(labels):
        x, y = i%2*n, i//2*n
        tile = pixels[y:y+n, x:x+n]
        gray = tile.mean(axis=2)
        rgb = tile.mean(axis=(0,1), dtype=np.float64)
        r, g, b = rgb
        require([55 < r < 95 and abs(b-r) < 10, 125 < g < 186 and b > 100,
                 r > g+8 and g > b+8, abs(r-g) < 24 and g > b+18][i], f'polarity: {label}')
        # A repeat boundary should have luminance changes comparable to ordinary adjacent pixels.
        ratios = [np.mean(np.abs(a[0]-a[-1])) / max(.01, np.mean(np.abs(np.diff(a, axis=0))))
                  for a in (gray, gray.T)]
        channel = tile/255.
        linear = np.where(channel > .04045, ((channel+.055)/1.055)**2.4, channel/12.92)
        luma = np.sum(linear * np.array([.2126, .7152, .0722], np.float32), axis=2)
        require(luma.std() > .012, f'insufficient linear contrast: {label}')
        print(' ', label, 'mean RGB', rgb.round(1), 'contrast', round(float(gray.std()), 2),
              'seam ratios', np.round(ratios, 2), 'linear Y mean/sd', np.round([luma.mean(), luma.std()], 6))
        require(max(ratios) < 1.7, f'wrap seam: {label}')
        require(7 < gray.std() < 52 and (gray <= 3).mean() < .01 and (gray >= 252).mean() < .01,
                f'clipping or lost detail: {label}')
        if size == 2048:
            reference.append(gray.reshape(n//2, 2, n//2, 2).mean(axis=(1,3)))
        else:
            require(np.corrcoef(reference[i].ravel(), gray.ravel())[0,1] > .83, f'wrong mip: {label}')
print('Verified source lineage, Cycles settings, file sizes, quadrant order, repeat boundaries and mip continuity.')

