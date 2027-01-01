"""Draws the made-up scores of this folder: python3 make.py <folder with the npm packages @vexflow-fonts/*>
raised_*: eighth rests printed above the staff, under one beam.  trem_*: the slanting strokes of a tremolo or a roll.
Files that end in _plain hide the font's name and keep its signs at other codes, as Finale and some PDF printers do."""
import sys, os, base64, tempfile
from fontTools.ttLib import TTFont
from fontTools import subset
from playwright.sync_api import sync_playwright
H = os.path.dirname(os.path.abspath(__file__))
S = 6.0
G = dict(clef=0xE050, flat=0xE260, rq=0xE4E5, r8=0xE4E6, black=0xE0A4, half=0xE0A3, whole=0xE0A2, t1=0xE220, t2=0xE221, t3=0xE222, t4=0xE084)
def font(name, plain):
    f = TTFont(f'{sys.argv[1]}/@vexflow-fonts/{name}/{name}.otf')
    code = dict(G)
    if plain:
        code = {k: 0xF021 + i for i, k in enumerate(G)}
        for t in f['cmap'].tables:
            if t.isUnicode():
                for k in G:
                    if G[k] in t.cmap: t.cmap[code[k]] = t.cmap[G[k]]
        for n in f['name'].names: n.string = 'F1'
        if 'CFF ' in f: f['CFF '].cff.fontNames = ['F1']; f['CFF '].cff.topDictIndex[0].FullName = f['CFF '].cff.topDictIndex[0].FamilyName = 'F1'
    o = subset.Options(); o.name_IDs = ['*']; o.notdef_outline = True; o.layout_features = []   # one small font, as a PDF printer makes it
    u = subset.Subsetter(o); u.populate(unicodes=list(code.values())); u.subset(f)
    p = tempfile.mktemp('.otf'); f.save(p)
    return base64.b64encode(open(p, 'rb').read()).decode(), code
def page(code, bars):
    o = []; x = 50; top = 100; Y = lambda p: top + (8 - p) * S / 2
    def g(k, x, y): o.append(f'<text x="{x}" y="{y}" class="m">&#{code[k]};</text>')
    def line(a, b, c, d, w): o.append(f'<path d="M{a} {b}L{c} {d}" stroke="#000" stroke-width="{w}"/>')
    x0 = x; line(x, Y(8), x, Y(0), .9); g('clef', x + 4, Y(2)); x += 26
    for p in (4, 7, 3, 6): g('flat', x, Y(p)); x += 6
    x += 4; g('t4', x, Y(6)); g('t4', x, Y(2)); x += 20
    for bar in bars:
        for it in bar:
            k = it[0]
            if k == 'r': g(it[1], x, Y(it[2])); x += it[3] if len(it) > 3 else 22
            elif k == 'n':      # head, place, strokes
                _, h, p, t = it; g(h, x, Y(p)); up = p < 4; sx = x + 1.18 * S - .4 if up else x + .4
                if p > 9: line(x - 2, Y(10), x + 9, Y(10), .9)
                if h != 'whole': line(sx, Y(p), sx, Y(p + 7 if up else p - 7), .7)
                if t: g(f't{t}', sx if h != 'whole' else x + 5, Y(p + 4.2 if up else p - 4.2) if h != 'whole' else Y(p + 4))
                x += 26 if h == 'black' else 46
            elif k == 'b':      # notes under one beam, stems down, rests between them
                xs = []; low = min(q for q in it[1] if isinstance(q, int)) - 7
                for q in it[1]:
                    if isinstance(q, int):
                        g('black', x, Y(q)); line(x + .4, Y(q), x + .4, Y(low), .7); xs.append(x)
                        if q > 9: line(x - 2, Y(10), x + 9, Y(10), .9)
                    else: g('r8', x, Y(q[0]))
                    x += 19
                o.append(f'<path d="M{xs[0]} {Y(low)}H{xs[-1]+.8}V{Y(low)-.5*S}H{xs[0]}Z"/>')
                if len(it) > 2: o.append(f'<text x="{(xs[0]+xs[-1])/2+1}" y="{Y(low)+10}" font-size="9" font-style="italic" font-family="DejaVu Serif">{it[2]}</text>')
            elif k == 'over': g(it[1], x - 14, Y(it[2]))
        x += 4; line(x, Y(8), x, Y(0), .9); x += 12
    for i in range(5): line(x0, Y(2 * i), x - 12, Y(2 * i), .7)
    return ''.join(o), x + 30
RAISED = [[('r', 'r8', 4), ('b', [7, (6,), 7]), ('r', 'r8', 4), ('b', [10, (10,), 9])],            # as reported
          [('n', 'black', 5, 0), ('b', [7, (10,), 7], 3), ('n', 'black', 5, 0), ('r', 'rq', 4)],   # inside a triplet
          [('n', 'black', 5, 0), ('over', 'rq', 12), ('n', 'black', 6, 0), ('n', 'black', 5, 0), ('n', 'black', 4, 0)]]   # the bar is full: the rest is another player's
TREM = [[('n', 'black', 5, 3), ('n', 'black', 2, 3), ('n', 'half', 6, 3)], [('n', 'half', 3, 2), ('n', 'black', 6, 2), ('n', 'black', 5, 0)], [('n', 'whole', 4, 3)]]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME') or None); pg = b.new_page()
    for name, plain in (('finalemaestro', 0), ('finalemaestro', 1), ('bravura', 1), ('leland', 0), ('leland', 1)):
        d, code = font(name, plain)
        for k, bars in (('raised', RAISED), ('trem', TREM)):
            s, w = page(code, bars)
            pg.set_content(f'<style>@page{{size:{int(w)}px 260px;margin:0}}body{{margin:0}}@font-face{{font-family:M;src:url(data:font/otf;base64,{d})}}.m{{font:{4*S}px M}}</style><svg width="{int(w)}" height="250">{s}</svg>')
            pg.evaluate('document.fonts.ready'); pg.wait_for_timeout(200)
            f = f'{H}/{k}_{name}{"_plain" if plain else ""}.pdf'
            pg.pdf(path=f, width=f'{int(w)}px', height='260px', print_background=True)
    b.close()
