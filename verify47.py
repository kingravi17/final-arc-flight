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
        receipt = root / 'render47.json'
    elif (folder / 'render47.json').is_file():
        receipt = folder / 'render47.json'
    else:
        receipt = folder / 'receipt47.json'
    data = json.loads(receipt.read_text())
    product = receipt.name == 'render47.json'
    if product:
        check(data['version'] == '47.1' and data['engine'] == 'CYCLES' and
              data['blender'].startswith('4.5.'), 'Unknown render provenance')
        check(data['geometry_sha256'] == sha(root / 'cycles47.py'), 'Cycles source changed')
        check(len(data['objects']) == 4 and sum(data['objects'].values()) > 42000,
              'Missing or incomplete meshes')
        print(data['objects'], sum(data['objects'].values()), 'faces')
        check(set(data['images']) == {'close47.webp', 'close47-1.webp'}, 'Unexpected game files')
        files = {p: info['sha256'] for p, info in data['images'].items()}
        source = data['source']
    else:
        source = data
        files = data['files']
    check(set(source['files']) == {'fields47.webp', 'relief47.webp'}, 'Unexpected material files')
    if not preview:
        check(source['source_size'] == 2048 and source['version'] == '47.1' and
              source.get('kernel_version') == 1, 'Invalid Kaggle material version')
        check(source['source_sha256'] == sha(root / 'surface47.py'), 'Material source changed')
        if source.get('execution') == 'Kaggle CPU':
            code = (root/'surface47.py').read_text(encoding='utf-8')
            payload = code.replace("bake('/kaggle/working')", "bake('/kaggle/working',n=2048,gpu=False)")
            check(source['gpu'] is False and source['device'] == 'cpu' and
                  source['device_name'] == 'CPU' and payload != code and
                  hashlib.sha256(payload.encode('utf-8')).hexdigest() == source['payload_sha256'],
                  'Invalid CPU fallback payload')
        else:
            check(source['device'] == 'cuda:0' and source['gpu'] is True and
                  source['device_name'] == 'Tesla T4', 'Invalid GPU receipt')
    for n, digest in files.items():
        f = folder / n
        check(sha(f) == digest, n+' digest mismatch')
        with Image.open(f) as im:
            edge = 2048 if n == 'close47.webp' else 1024 if n == 'close47-1.webp' else source['source_size'] * 2
            check(im.format == 'WEBP' and not im.is_animated and im.size == (edge, edge), n+' invalid WebP')
            if product:
                check(data['images'][n]['bytes'] == f.stat().st_size and
                      data['images'][n]['size'] == edge, n+' size mismatch')
                if n == 'close47-1.webp':
                    check(f.stat().st_size <= 300000, 'Mobile atlas exceeds 300 kB')
            k = edge // 2
            quadrants = []
            for i in range(4):
                x, y = i % 2 * k, i // 2 * k
                stat = ImageStat.Stat(im.crop((x, y, x + k, y + k)))
                check(max(stat.stddev) > 2, n+' blank quadrant')
                quadrants.append([int(c) for c in stat.mean])
                if i == 3 and product:
                    region = im.crop((x, y, x + k, y + k)).convert('RGB')
                    raw = region.tobytes()
                    channels = zip(raw[::3], raw[1::3], raw[2::3])
                    visible = green = 0
                    for r, g, b in channels:
                        if max(r, g, b) > 20:
                            visible += 1
                            green += int(g > r and g > b)
                    ratio = visible / (k * k)
                    check(.28 < ratio < .78, n+' crown coverage out of range')
                    check(green > .80 * visible, n+' weak foliage')
                    for corner in [(6, 6), (k - 7, 6), (6, k - 7), (k - 7, k - 7)]:
                        check(max(region.getpixel(corner)) < 16, n+' non-black background')
                    print('Crown coverage at sRGB 20/255', round(ratio, 4))
            check(len(set(tuple(c) for c in quadrants)) == 4, n+' duplicate quadrants')
            print(n, f.stat().st_size, edge, quadrants)
    print('Verified', source['device_name'], source['elapsed'])


if __name__ == '__main__':
    verify(Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else root,
           published=len(sys.argv) == 1, preview='--preview' in sys.argv[2:])
