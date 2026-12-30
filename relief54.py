"""Build the Leh local height grid from the public GLO-30 point raster."""
import argparse
from hashlib import sha256
from pathlib import Path
import json
import math
from urllib.request import urlopen

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

ROOT = Path(__file__).resolve().parent
NAME = 'Copernicus_DSM_COG_10_N34_00_E077_00_DEM'
SOURCE = f'https://copernicus-dem-30m.s3.amazonaws.com/{NAME}/{NAME}.tif'
CHECK = 'adce4383a4adaad99145ee54810ae7f6b5feca05cb183435867dcb23e45147aa'
CREDIT = ('produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus '
          'Defence and Space GmbH 2014-2018 provided under COPERNICUS by the '
          'European Union and ESA; all rights reserved.')


def generate(folder):
    folder.mkdir(parents=True, exist_ok=True)
    tile = folder / (NAME + '.tif')
    if not tile.exists():
        with urlopen(SOURCE, timeout=80) as response:
            payload = response.read()
        if sha256(payload).hexdigest() != CHECK:
            raise ValueError('Public source changed. Inspect georeferencing first.')
        tile.write_bytes(payload)
    if sha256(tile.read_bytes()).hexdigest() != CHECK:
        raise ValueError('Unexpected terrain source')
    with Image.open(tile) as img:
        # WorldDEM samples geographic points. The first point is exactly
        # (35 N, 77 E), not the centre of a cell displaced a half pixel.
        if (img.size != (3600, 3600) or img.mode != 'F' or
                img.tag_v2[33922][3:5] != (77., 35.) or
                tuple(img.tag_v2[34735][8:12]) != (1025, 0, 1, 2) or
                not np.allclose(img.tag_v2[33550][:2], [1 / 3600] * 2)):
            raise ValueError('Unexpected georeferencing')
        raster = np.asarray(img)
    src = json.loads((ROOT / 'public/twin44-IXL.json').read_text(encoding='utf-8'))
    lat, lon, angle = src['source']['origin']
    # Same frame as the Sentinel composite, before the runway is registered.
    axis = np.arange(-240, 241, dtype=np.float64) * 32
    x, z = np.meshgrid(axis, axis)
    ca, sa = math.cos(angle), math.sin(angle)
    east, north = x * ca + z * sa, z * ca - x * sa
    i = (35 - lat - north / 111319.4908) * 3600
    j = (lon - 77 + east / (111319.4908 * math.cos(math.radians(lat)))) * 3600
    if min(i.min(), j.min()) < 0 or max(i.max(), j.max()) > 3599:
        raise ValueError('Coverage mismatch')
    field = map_coordinates(raster, [i, j], order=1)
    if not np.all(np.isfinite(field) & (field > 2900) & (field < 6500)):
        raise ValueError('Implausible elevation in Leh tile')
    # Store unsigned decimetres above the vertical datum. Rounding to
    # decimetres limits stepping on shallow slopes, not survey uncertainty.
    raw = np.rint(10 * field).astype('<u2').tobytes()
    receipt = dict(source=SOURCE, sourceSha256=CHECK, sourceLicense=
                   'https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM',
                   credit=CREDIT, origin=[lat, lon, angle], size=481,
                   stepMetres=32, sample='uint16le decimetres, positive X first then positive Z',
                   minimumMetres=round(float(field.min()), 1),
                   maximumMetres=round(float(field.max()), 1),
                   bytes=len(raw), sha256=sha256(raw).hexdigest())
    (ROOT / 'public/relief54-IXL.bin').write_bytes(raw)
    (ROOT / 'relief54.json').write_text(json.dumps(receipt, indent=2, ensure_ascii=False) + '\n',
                                        encoding='utf-8', newline='\n')
    print(receipt)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('scratch', type=Path, help='Local folder for cached GLO-30 tiles')
    generate(parser.parse_args().scratch)
