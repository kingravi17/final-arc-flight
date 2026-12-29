"""Validate original GPU outputs, Cycles results, or the checked-in WebP pair.
Run without arguments to verify this repository's release files.
"""
from pathlib import Path
from PIL import Image, ImageStat
import hashlib
import json
import sys

root = Path(__file__).resolve().parent


def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def check(condition, reason):
    if not condition:
        raise ValueError(reason)


def verify(folder, published=False, preview=False):
    if published:
        folder = root / 'public'
        receipt = root / 'render46.json'
    elif (folder / 'render46.json').is_file():
        receipt = folder / 'render46.json'
    else:
        receipt = folder / 'receipt46.json'
    data = json.loads(receipt.read_text())
    product = receipt.name == 'render46.json'
    if product:
        check(data['version'] == '46.1' and data['engine'] == 'CYCLES' and
              data['blender'].startswith('4.5.'), 'Unknown render provenance')
        check(data['geometry_sha256'] == sha(root / 'cycles46.py'), 'Cycles source changed')
        check(len(data['objects']) == 4 and sum(data['objects'].values()) > 50000,
              'Missing or incomplete meshes')
        print(data['objects'], sum(data['objects'].values()), 'faces')
        check(set(data['images']) == {'photo46.webp', 'photo46-1.webp'}, 'Unexpected game files')
        files = {p: info['sha256'] for p, info in data['images'].items()}
        source = data['source']
    else:
        source = data
        files = data['files']
    check(set(source['files']) == {'fields46.webp', 'relief46.webp'}, 'Unexpected material files')
    if not preview:
        check(source['device'] == 'cuda:0' and source['gpu'] and
              source['source_size'] == 2048 and source['version'] == '46.1', 'Invalid GPU receipt')
        check(source['source_sha256'] == sha(root / 'surface46.py'), 'GPU source changed')
    for n, digest in files.items():
        f = folder / n
        check(sha(f) == digest, n+' digest mismatch')
        with Image.open(f) as im:
            edge = 2048 if n == 'photo46.webp' else 1024 if n == 'photo46-1.webp' else source['source_size'] * 2
            check(im.format == 'WEBP' and not im.is_animated and im.size == (edge, edge), n+' invalid WebP')
            if product:
                check(data['images'][n]['bytes'] == f.stat().st_size and
                      data['images'][n]['size'] == edge, n+' size mismatch')
                if n == 'photo46-1.webp':
                    check(f.stat().st_size <= 300000, 'Mobile atlas exceeds 300 kB')
            k = edge // 2
            quadrants = []
            for i in range(4):
                x, y = i % 2 * k, i // 2 * k
                stat = ImageStat.Stat(im.crop((x, y, x + k, y + k)))
                check(max(stat.stddev) > 2, n+' blank quadrant')
                quadrants.append([int(c) for c in stat.mean])
            check(len(set(tuple(c) for c in quadrants)) == 4, n+' duplicate quadrants')
            print(n, f.stat().st_size, edge, quadrants)
    print('Verified', source['device_name'], source['elapsed'])


if __name__ == '__main__':
    verify(Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else root,
           published=len(sys.argv) == 1, preview='--preview' in sys.argv[2:])
