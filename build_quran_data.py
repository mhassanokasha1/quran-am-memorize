#!/usr/bin/env python3
"""Build the Quran text, tafsir and font files for the Noor Hifz app.

Sources (all public):
  * King Fahd Complex Uthmanic Hafs v3.0 text, as distributed by text.quran.ws
    (provenance recorded in that file: package UthmanicHafs-v-3.0.zip from
    qurancomplex.gov.sa).
  * King Fahd Complex Hafs v3.0 web font (woff) from qurancomplex.gov.sa.
  * At-Tafsir Al-Muyassar (issued by the King Fahd Complex) from quranenc.com.

Every download is pinned by SHA-256: if a publisher changes a file the build
fails instead of silently shipping different text.
"""
import hashlib
import json
import re
import sys
import urllib.request
from pathlib import Path

TEXT_URL = 'https://text.quran.ws/files/mushaf/hafs.json'
TEXT_SHA = 'ceae055b6c9a46be1a5caaab0b2c365e5d4f78de771bd4718cb3f506b8d7a419'
FONT_URL = 'https://qurancomplex.gov.sa/fonts/hafs-3.0.woff'
FONT_SHA = '0ad10c288ee500cf25b4d6542966f2b36807272c6cf836c65218d32818585775'
TAFSIR_URL = 'https://quranenc.com/api/v1/translation/sura/arabic_moyassar/{surah}'
TAFSIR_SHA = '86d58d0b25e269069f2901659531b0def7a2870ea34d388cfaae408c93e35e92'

ROOT = Path(__file__).resolve().parent.parent


def get(url, timeout=90):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (noor-hifz build)'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def sha(b):
    return hashlib.sha256(b).hexdigest()


def main():
    out = ROOT
    raw = get(TEXT_URL)
    if sha(raw) != TEXT_SHA:
        sys.exit('text file changed upstream: %s' % sha(raw))
    T = json.loads(raw.decode('utf-8'))
    words = T['words']
    starts = T['ayah_starts'] + [len(words)]
    mark_types = T['mark_types']
    marks = {}
    for wi, mi in T['marks']:
        marks.setdefault(wi, []).append(mark_types[mi])

    def ayah_text(ai):
        parts = []
        for wi in range(starts[ai], starts[ai + 1]):
            w = words[wi]
            ms = marks.get(wi, [])
            pre = [m['sign'] for m in ms if m['side'] == 'before']
            post = [m['sign'] for m in ms if m['side'] == 'after']
            parts.append(''.join(pre) + (' ' if pre else '') + w + ''.join(post))
        return ' '.join(parts)

    meta = []
    for su in T['surahs']:
        meta.append({
            'n': su['number'],
            'name': re.sub('[\u064b-\u0652]', '', su['name_ar']),
            'ayahs': su['ayah_count'],
            'makki': su['revelation'] == 'makki',
        })
    assert len(meta) == 114 and sum(m['ayahs'] for m in meta) == 6236

    app = (ROOT / 'index.html').read_text()
    inline = json.loads(re.search(r'<script id="quran-data" type="application/json">(.*?)</script>', app, re.S).group(1))
    appnames = {d['n']: d['name'] for d in inline}
    fixes = {82: 'الإنفطار', 84: 'الإنشقاق'}
    for m in meta:
        m['name'] = appnames.get(m['n']) or fixes.get(m['n']) or m['name']

    basm = ayah_text(0)
    idx = 0
    texts = {}
    for m in meta:
        texts[m['n']] = [ayah_text(idx + i) for i in range(m['ayahs'])]
        idx += m['ayahs']
    assert idx == 6236

    for m in meta:
        n = m['n']
        if n >= 78:          # Juz Amma ships inline in index.html
            continue
        payload = {'n': n, 'name': m['name'], 'b': '' if n in (1, 9) else basm, 'a': texts[n]}
        (out / ('q-%03d.json' % n)).write_text(json.dumps(payload, ensure_ascii=False, separators=(',', ':')))

    taf_files = []
    for m in meta:
        n = m['n']
        d = json.loads(get(TAFSIR_URL.format(surah=n)).decode('utf-8'))['result']
        arr = [x['translation'] for x in d]
        if len(arr) != m['ayahs']:
            sys.exit('tafsir ayah count mismatch for surah %d: %d' % (n, len(arr)))
        p = out / ('t-%03d.json' % n)
        p.write_text(json.dumps(arr, ensure_ascii=False, separators=(',', ':')))
        taf_files.append(p)

    h = hashlib.sha256()
    for p in sorted(taf_files):
        h.update(p.read_bytes())
    if h.hexdigest() != TAFSIR_SHA:
        sys.exit('tafsir text changed upstream: %s' % h.hexdigest())

    manifest = {
        'version': 1,
        'default': 'muyassar',
        'providers': [{
            'id': 'muyassar',
            'name': 'التفسير الميسر',
            'publisher': 'مجمع الملك فهد لطباعة المصحف الشريف بالمدينة',
            'source_url': 'https://quranenc.com/api/v1/translation/sura/arabic_moyassar/{surah}',
            'edition_page': 'https://quranenc.com/ar/browse/arabic_moyassar',
            'fetched_at': '2026-12-17',
            'ayahs': 6236,
            'files': 114,
            'sha256': h.hexdigest(),
            'path': 't-{surah3}.json',
        }],
    }
    (out / 'tafsir.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=1))

    font = get(FONT_URL)
    if sha(font) != FONT_SHA:
        sys.exit('font changed upstream: %s' % sha(font))
    (out / 'kfgqpc-hafs-3.0.woff').write_bytes(font)

    print('wrote %d surah files, %d tafsir files, font %d bytes, tafsir sha %s'
          % (len([m for m in meta if m['n'] < 78]), len(taf_files), len(font), h.hexdigest()))


if __name__ == '__main__':
    main()
