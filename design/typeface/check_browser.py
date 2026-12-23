#!/usr/bin/env python3
"""Compares Chromium, loading dist/hayzo-display.css (woff2 subsets), with HarfBuzz outlines of the TTF.
Usage: NODE_PATH=<folder that holds playwright> python check_browser.py     Exit code 1 on any difference."""
import json, subprocess, sys, tempfile
from pathlib import Path
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
HERE = Path(__file__).resolve().parent
WORDS = ['حيّز', 'لكلّ منتجٍ حيّزُه', 'المبلغ المستحق', 'كُتِبَ مُحَمَّدٌ', 'عِلْمًا شُكْرًا', 'جزيلًا هٰذا', 'لَأَنَّ أُمٌّ إِنَّ', 'مُؤَسَّسَةٌ', 'الآن الأول الإجمالي', 'پاک چای ژاله گل',
         '١٬٢٥٠٫٥٠', '۱۲۳۴۵۶', 'مرحبًا، نعم؟', '«ثلاجة»', 'hayzo', 'hayzoUI', 'AVATAR Type', '1,250.50', 'INV-2050', 'Café Über niño', 'S5 O0 B8 Il1']
PX, W, H = 64, 1000, 200
items = []
for cut, weight in (('Bold', 700), ('Black', 900)):
    p = HERE / f'dist/HayzoDisplay-{cut}.ttf'
    tt = TTFont(p); gs, order = tt.getGlyphSet(), tt.getGlyphOrder()
    font = hb.Font(hb.Face(hb.Blob.from_file_path(str(p))))
    for w in WORDS:
        b = hb.Buffer(); b.add_str(w); b.guess_segment_properties()
        if not any(c.isalpha() for c in w): b.direction = 'ltr'          # a browser runs figures left to right
        hb.shape(font, b)
        x, d = 0, ''
        for i, q in zip(b.glyph_infos, b.glyph_positions):
            pen = SVGPathPen(gs); gs[order[i.codepoint]].draw(pen)
            if pen.getCommands(): d += f'<path transform="translate({x + q.x_offset} {q.y_offset})" d="{pen.getCommands()}"/>'
            x += q.x_advance
        items.append(dict(cut=cut, weight=weight, text=w, adv=x * PX / 2048, d=d))
JS = r'''
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const { items, css, PX, W, H } = JSON.parse(fs.readFileSync(process.argv[2]));
  const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: W, height: H } });
  const shell = (body) => `<link rel=stylesheet href="file://${css}"><style>body{margin:0;background:#fff}</style>${body}`;
  const f = process.argv[2] + '.html'; let bad = 0, worstW = 0, worstP = 0;
  for (const it of items) {
    const dir = /[\u0600-\u06ff]/.test(it.text) ? 'rtl' : 'ltr';
    fs.writeFileSync(f, '<!doctype html><meta charset=utf8>' + shell(`<span id=t dir=${dir} style="position:absolute;left:20px;top:0;white-space:pre;font:${it.weight} ${PX}px/200px 'Hayzo Display'">${it.text}<b id=z style="display:inline-block;width:0;height:0"></b></span>`));
    await page.goto('file://' + f); await page.evaluate(() => document.fonts.ready);
    const m = await page.evaluate(() => ({ w: t.getBoundingClientRect().width, base: z.getBoundingClientRect().bottom, n: [...document.fonts].filter((x) => x.status === 'loaded').length }));
    const a = await page.screenshot();
    fs.writeFileSync(f, '<!doctype html><meta charset=utf8>' + shell(`<svg width=${W} height=${H} style="position:absolute;left:0;top:0"><g transform="translate(20 ${m.base}) scale(${PX / 2048} ${-PX / 2048})">${it.d}</g></svg>`));
    await page.goto('file://' + f); const c = await page.screenshot();
    const diff = await page.evaluate(async ([p, q]) => {
      const get = async (s) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const k = document.createElement('canvas'); k.width = i.width; k.height = i.height; const x = k.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height).data; };
      const A = await get(p), B = await get(q); let ink = 0, off = 0; for (let i = 0; i < A.length; i += 4) { ink += 255 - B[i]; if (Math.abs(A[i] - B[i]) > 140) off++; } return { off, ink: ink / 255 }; }, [a.toString('base64'), c.toString('base64')]);
    const dw = Math.abs(m.w - it.adv), dp = diff.off / diff.ink; worstW = Math.max(worstW, dw); worstP = Math.max(worstP, dp);
    if (dw > 0.6 || dp > 0.02 || !m.n) { bad++; console.log(`FAIL  ${it.cut} «${it.text}» width differs ${dw.toFixed(2)} px, ${(dp * 100).toFixed(1)}% of the ink`); }
  }
  console.log(`${bad ? 'FAIL' : 'PASS'}  Chromium ${b.version()} against HarfBuzz: ${items.length} strings at ${PX}px, largest width difference ${worstW.toFixed(2)} px, largest pixel difference ${(worstP * 100).toFixed(2)}% of the ink`);
  await b.close(); process.exit(bad ? 1 : 0);
})();'''
with tempfile.TemporaryDirectory() as d:
    (Path(d) / 'in.json').write_text(json.dumps(dict(items=items, css=str(HERE / 'dist/hayzo-display.css'), PX=PX, W=W, H=H)))
    (Path(d) / 'run.cjs').write_text(JS)
    sys.exit(subprocess.run(['node', f'{d}/run.cjs', f'{d}/in.json']).returncode)
