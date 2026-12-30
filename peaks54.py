"""Sample a georeferenced GLO-30 backdrop for the Leh flight.

Rows increase forward along the raw airport frame. This backdrop does
not change the registered terrain, the contact field or the flight path.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
from urllib.request import urlopen

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent
SOURCES = {
    (34, 77): 'adce4383a4adaad99145ee54810ae7f6b5feca05cb183435867dcb23e45147aa',
    (34, 78): '8a442801480648d3475bc656426269498c7d7bcab522d72e15eeaa353e13a90c',
    (33, 77): '27b314328cba60e7cd427a7388dcc8a7dae7b46db4dfd5c5b04ab176bc1f775e',
    (33, 78): 'a5cb3e4753bbd2bbf1bab6fb3b28a8a3c1c01310e39f797d5356fa2ecaa28d7e',
}
CREDIT = ('produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus '
          'Defence and Space GmbH 2014-2018 provided under COPERNICUS by the '
          'European Union and ESA; all rights reserved.')


def sample(folder):
    folder.mkdir(parents=True, exist_ok=True)
    meta = json.loads((ROOT / 'public/twin44-IXL.json').read_text(encoding='utf-8'))
    lat, lon, angle = meta['source']['origin']
    axis_x = np.arange(-14600, 35601, 200)
    axis_z = np.arange(-14000, 43001, 200)
    x, z = np.meshgrid(axis_x, axis_z)
    ca, sa = math.cos(angle), math.sin(angle)
    north = lat + (z*ca - x*sa) / 111319.4908
    east = lon + (x*ca + z*sa) / (111319.4908 * math.cos(math.radians(lat)))
    # The northwest GLO-30 *sample* is exactly at 35 N, 77 E. Obtain
    # all four neighbours in global point coordinates so each side of a
    # tile boundary uses both adjacent tiles before linear interpolation.
    i, j = (35 - north) * 3600, (east - 77) * 3600
    if min(i.min(), j.min()) < 0 or max(i.max(), j.max()) >= 7199:
        raise ValueError('Required bilinear sample is outside the four files')
    row, col = np.floor(i).astype(int), np.floor(j).astype(int)
    offsets = np.array([0, 1])[:, None, None]
    cells = np.full((2, 2, len(axis_z), len(axis_x)), np.nan, dtype=np.float32)
    rr, cc = np.broadcast_arrays((row + offsets)[:, None], (col + offsets)[None, :])
    sources = []
    for (y0, x0), expected in SOURCES.items():
        name = f'Copernicus_DSM_COG_10_N{y0}_00_E{x0:03d}_00_DEM'
        url = f'https://copernicus-dem-30m.s3.amazonaws.com/{name}/{name}.tif'
        path = folder / (name + '.tif')
        if not path.exists():
            with urlopen(url, timeout=90) as response:
                data = response.read()
            if hashlib.sha256(data).hexdigest() != expected:
                raise ValueError(f'Unexpected download from {url}')
            path.write_bytes(data)
        if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
            raise ValueError(f'Invalid source {path}')
        r0, c0 = 3600 * (34 - y0), 3600 * (x0 - 77)
        take = (rr >= r0) & (rr < r0+3600) & (cc >= c0) & (cc < c0+3600)
        with Image.open(path) as img:
            if (img.size != (3600, 3600) or img.mode != 'F' or
                    img.tag_v2[33922][3:5] != (x0, y0+1) or
                    tuple(img.tag_v2[34735][8:12]) != (1025, 0, 1, 2) or
                    not np.allclose(img.tag_v2[33550][:2], [1 / 3600] * 2)):
                raise ValueError(f'Invalid point raster {name}')
            cells[take] = np.asarray(img)[rr[take]-r0, cc[take]-c0]
        sources.append(dict(source=url, sha256=expected, samples=int(take.sum())))
    if not np.all(np.isfinite(cells) & (cells > 2500) & (cells < 7500)):
        raise ValueError('Missing or implausible heights in the GLO-30 footprint')
    u, v = j-col, i-row
    pair = cells[:, 0] * (1-u) + cells[:, 1] * u
    heights = np.rint(pair[0] * (1-v) + pair[1] * v).astype('<u2')
    if heights.shape != (286, 252):
        raise ValueError('Unexpected shape')
    raw = heights.tobytes()
    rec = dict(sources=sources, sourceLicense=
               'https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM',
               credit=CREDIT, origin=[lat, lon, angle], stepMetres=200,
               start=[int(axis_x[0]), int(axis_z[0])],
               end=[int(axis_x[-1]), int(axis_z[-1])],
               width=len(axis_x), height=len(axis_z),
               sample='uint16le metres MSL, positive X first then positive Z',
               footprint=dict(north=float(north.max()), south=float(north.min()),
                              west=float(east.min()), east=float(east.max())),
               minimumMetres=int(heights.min()), maximumMetres=int(heights.max()),
               bytes=len(raw), sha256=hashlib.sha256(raw).hexdigest())
    (ROOT / 'public/peaks54-IXL.bin').write_bytes(raw)
    (ROOT / 'peaks54.json').write_text(json.dumps(rec, indent=2, ensure_ascii=False) + '\n',
                                       encoding='utf-8', newline='\n')
    print(heights.shape, len(raw), rec['minimumMetres'], rec['maximumMetres'], rec['sha256'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('scratch', type=Path)
    sample(parser.parse_args().scratch)
