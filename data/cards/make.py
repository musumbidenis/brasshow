"""Cuts test scores into cards: each line of music is the whole page drawn again through a window of its own, as card and booklet makers do.
python3 make.py bands.json   (bands.json: {"file":[[page,y0,y1],...]}, from eval/evalcards.js --bands)"""
import sys, os, json, pymupdf
H = os.path.dirname(os.path.abspath(__file__)); D = os.path.dirname(H)
for f, L in json.load(open(sys.argv[1])).items():
    src = pymupdf.open(f'{D}/{f}.pdf'); out = pymupdf.open(); W, T = 420, 595; y = T
    for p, a, b in L:
        R = src[p].rect; k = (W - 20) / R.width; h = (b - a) * k
        if y + h > T - 15:
            pg = out.new_page(width=W, height=T); pg.draw_circle((W - 27, 26), 12, fill=(0, 0, 0)); y = 50
            pg.draw_line((8, T / 2), (W - 8, T / 2), color=(.6, .6, .6), dashes='[6 4] 0', width=.7)
        pg.show_pdf_page(pymupdf.Rect(10, y, W - 10, y + h), src, p, clip=pymupdf.Rect(0, a, R.width, b)); y += h + 4
    out.save(f'{H}/{f}_cards.pdf', garbage=4, deflate=True); print(f, len(L), 'lines', len(out), 'pages')
