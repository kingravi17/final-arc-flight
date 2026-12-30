"""Collect stand peaks from WRI / Meta CHMv2. See LEH50.md for attribution.
python lehCanopy54.py <private-cache>, then node lehSites50.mjs <private-cache> --canopy.
The cache contains the intermediate 4 m canopy raster, never game code.
"""
from pathlib import Path
import json
import sys
from PIL import Image
import numpy as np
from scipy.ndimage import maximum_filter, uniform_filter
import groves46 as canopy


def collect(cache):
    cache.mkdir(parents=True, exist_ok=True)
    centre = (34.12194346076542, 77.48412776892917)
    canopy.sites = lambda: {'IXLvalley': centre}
    canopy.cache = canopy.ROOT = cache
    canopy.SIZE = 8192
    canopy.N = 2048
    record = canopy.produce('IXLvalley')
    if record['sourceTiles'] != ['1231033100']:
        raise ValueError('Unexpected canopy tile')
    h = np.asarray(Image.open(cache / record['asset']))[:, :, 0] / 6
    # Reject isolated pixels. Use tied-peak jitter only for selecting local
    # maxima, never for changing the reported height or the cell centre.
    mass = uniform_filter((h >= 2.5).astype(float), size=3)
    rank = h + np.random.default_rng(54133).uniform(0, .05, h.shape)
    j, i = np.where((mass > .28) & (h >= 4.5) & (rank == maximum_filter(rank, size=3)))
    e = (i + .5 - 1024) * 4 * np.cos(np.deg2rad(34.13130187988281)) / np.cos(np.deg2rad(centre[0]))
    n = (1024 - j - .5) * 4
    cs, sn = .33017934886775885, .9439182155151276
    x, z = np.rint(e * cs - n * sn - 315), np.rint(e * sn + n * cs - 4560)
    peaks = [[int(u), int(v), round(t * 10), round(q * 9)]
             for u, v, t, q in zip(x, z, h[j, i], mass[j, i])
             if -7540 <= v < -665 and -2990 < u < 1650 and t <= 28]
    if len(peaks) < 1000:
        raise ValueError('Check source coverage')
    (cache / 'peaks54.json').write_text(json.dumps(peaks), encoding='utf-8')
    print(record, len(peaks), 'canopy peaks')


if __name__ == '__main__':
    collect(Path(sys.argv[1]).resolve())
