"""Draws two players on one staff with touching notes, and notes squeezed together: python3 make.py <folder with @vexflow-fonts>
Every line of music is made up. Each page is kept as a PDF and as a photo-like picture."""
import sys, os, io, base64
from playwright.sync_api import sync_playwright
from PIL import Image, ImageFilter
H = os.path.dirname(os.path.abspath(__file__)); S = 6.0; W = 600
f64 = lambda n: base64.b64encode(open(f'{sys.argv[1]}/@vexflow-fonts/{n}/{n}.otf', 'rb').read()).decode()
def page(tight=False):
    o = []
    def g(u, x, y): o.append(f'<text x="{x:.2f}" y="{y:.2f}" class="m">&#{u};</text>')
    def ln(a, b, c, d, w): o.append(f'<path d="M{a:.2f} {b:.2f}L{c:.2f} {d:.2f}" stroke="#000" stroke-width="{w}"/>')
    def beam(x0, x1, y): o.append(f'<path d="M{x0:.2f} {y:.2f}H{x1:.2f}V{y+3:.2f}H{x0:.2f}Z"/>')
    HW = 1.18 * S
    for row in range(6):
        top = 60 + row * 85; Y = lambda p: top + (8 - p) * S / 2; x = 40
        g(0xE050, x + 3, Y(2)); g(0xE260, x + 22, Y(4)); x += 34
        if row == 0: g(0xE084, x, Y(6)); g(0xE084, x, Y(2)); x += 14
        x += 8
        for bar in range(3):
            k = (row + bar) % 3
            if k == 0:      # two players, a third apart: crotchet, crotchet, four quavers under two beams
                for p in (7 - row % 2, 6 - row % 2):
                    g(0xE0A4, x, Y(p)); g(0xE0A4, x, Y(p - 2)); ln(x + HW - .4, Y(p), x + HW - .4, Y(p + 7), .7); ln(x + .4, Y(p - 2), x + .4, Y(p - 9), .7); x += 26
                P = [5, 4, 3, 4]; X = [x + 19 * i for i in range(4)]; u, d = Y(11.5), Y(-5)
                for a, p in zip(X, P):
                    g(0xE0A4, a, Y(p)); g(0xE0A4, a, Y(p - 2)); ln(a + HW - .4, Y(p), a + HW - .4, u, .7); ln(a + .4, Y(p - 2), a + .4, d, .7)
                beam(X[0] + HW - .75, X[3] + HW, u); beam(X[0], X[3] + .75, d - 3); x = X[3] + 22
            elif k == 1:    # 16 8 16 with the first two touching, then quavers
                X = [x, x + HW + .3, x + 24, x + 42, x + 58, x + 74, x + 90, x + 106, x + 124]; P = [3, 3, 3, 3, 3, 3, 2, 3, 2]; y = Y(10)
                for a, p in zip(X, P): g(0xE0A4, a, Y(p)); ln(a + HW - .4, Y(p), a + HW - .4, y, .7)
                e = lambda i: X[i] + HW - .4
                beam(e(0) - .35, e(2) + .35, y); beam(e(0) - .35, e(0) + 4.2, y + 4.5); beam(e(2) - 4.2, e(2) + .35, y + 4.5)
                beam(e(3) - .35, e(4) + .35, y); beam(e(5) - .35, e(8) + .35, y); x = X[8] + (HW - 1.7 if tight else 20)
            else:
                for p in (2, 4, 6, 3):
                    g(0xE0A4, x, Y(p)); up = p < 4; sx = x + HW - .4 if up else x + .4; ln(sx, Y(p), sx, Y(p + 7 if up else p - 7), .7); x += 27
            x += 3; ln(x, Y(8), x, Y(0), .9); x += 11
        for i in range(5): ln(40, Y(2 * i), x - 11, Y(2 * i), .7)
    return ''.join(o)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    for n, tight in (('leland', 0), ('finalemaestro', 0), ('leland', 1), ('finalemaestro', 1)):
        pg = b.new_page(viewport=dict(width=W, height=600), device_scale_factor=2.2)
        pg.set_content(f'<style>@page{{size:{W}px 600px;margin:0}}body{{margin:0;background:#fff}}@font-face{{font-family:M;src:url(data:font/otf;base64,{f64(n)})}}.m{{font:{4*S}px M}}</style><svg width="{W}" height="598">{page(tight)}</svg>')
        pg.evaluate('document.fonts.ready'); pg.wait_for_timeout(200)
        n += '_tight' if tight else ''
        if not tight: pg.pdf(path=f'{H}/{n}.pdf', width=f'{W}px', height='600px')
        im = Image.open(io.BytesIO(pg.screenshot())).convert('L').filter(ImageFilter.GaussianBlur(.9)); im.save(f'{H}/{n}.jpg', quality=45)
    b.close()
