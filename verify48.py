"""Verify the distant district atlas or freshly baked Cycles output.
No GPU, network access or third-party code beyond Pillow is required.
"""
from pathlib import Path
import hashlib
import json
import sys

from PIL import Image, ImageStat

root = Path(__file__).resolve().parent
bundle = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else root
content = bundle if bundle != root else root / 'public'


def check(test, reason):
    if not test:
        raise ValueError(reason)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


data = json.loads((bundle / 'render48.json').read_text())
inputs, info = data['source'], data['image']
check(data['engine'] == 'CYCLES' and data['version'] == '48.1', 'Unknown renderer')
check(data['geometry_sha256'] == sha(root / 'cycles48.py'), 'Geometry source differs')
check(len(data['objects']) == 4 and sum(data['objects'].values()) > 60000, 'Incomplete districts')
check(inputs['source_sha256'] == sha(root / 'surface47.py'), 'Material code differs')
check(inputs['gpu'] is True and inputs['kernel_version'] == 1 and inputs['source_size'] == 2048
      and inputs['version'] == '47.1' and inputs['device_name'] == 'Tesla T4'
      and inputs['device'] == 'cuda:0', 'Wrong material provenance')
check(set(inputs['files']) == {'fields47.webp', 'relief47.webp'}, 'Unexpected input files')
if len(sys.argv) > 2:
    for name, expected in inputs['files'].items():
        source = Path(sys.argv[2]) / name
        check(sha(source) == expected, 'Material hash differs')
        with Image.open(source) as img:
            check(img.format == 'WEBP' and img.size == (4096, 4096), 'Wrong material size')
            img.verify()
img_path = content / 'distance48.webp'
check(info['file'] == img_path.name and info['sha256'] == sha(img_path), 'Image hash differs')
check(info['bytes'] == img_path.stat().st_size <= 290000, 'Incorrect size or mobile budget exceeded')
with Image.open(img_path) as img:
    check(img.format == 'WEBP' and img.mode == 'RGB' and not img.is_animated and
          img.size == (1024, 1024) and info['size'] == 1024, 'Unexpected WebP layout')
    quadrants = [img.crop((x, y, x + 512, y + 512)) for x, y in ((0,0),(512,0),(0,512),(512,512))]
    for tile in quadrants:
        check(min(ImageStat.Stat(tile).stddev) > 12, 'Flat quadrant')
        check(sum(tile.convert('L').histogram()[:8]) < 32, 'Unexpected black patch')
    r, g, b = ImageStat.Stat(quadrants[3]).mean
    check(g > r and g > b, 'Missing canopy')
    # Overlapping street planes at the same elevation cause dark squares at junctions.
    for i, metres, xs, ys in ((0,96,(31.101,67.61),(30.24,65.606)),
                               (1,112,(79.67,),(31.647,78.784)),
                               (2,144,(30.321,116.982),(35.436,))):
        for x in xs:
            for y in ys:
                col, row = round(x*512/metres), round(y*512/metres)
                center = quadrants[i].crop((col-3,row-3,col+4,row+4)).convert('L')
                check(ImageStat.Stat(center).mean[0] > 22, 'Dark road intersection')
    for i, bounds in ((0,(.36,.39,.64,.61)),(0,(.06,.065,.268,.24)),
                      (1,(.345,.375,.655,.625)),(2,(.29,.335,.71,.665))):
        patch = quadrants[i].crop(tuple(round(c*512) for c in bounds))
        check(min(ImageStat.Stat(patch).stddev) > 6, 'Blank roof detail')
print('Verified', info['bytes'], 'bytes and', sum(data['objects'].values()), 'faces')
print('Passed four quadrants, eight junctions and four roof crops')

