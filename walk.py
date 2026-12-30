"""Uses the app from the first screen on, as a player on a phone would.   python3 walk.py <app folder>
Runs under the site's own security rules and fails on any page error or any request to another site."""
import asyncio, sys, os, functools, threading, http.server, json, wave, struct, math, tempfile, difflib
from playwright.async_api import async_playwright

H = os.path.dirname(os.path.abspath(__file__))
app = os.path.abspath(sys.argv[1])
T = tempfile.mkdtemp()
bad = []
HD = [l.strip().split(': ', 1) for l in open(app + '/_headers').read().split('/vendor/')[0].split('\n') if l.startswith('  ')]


class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def end_headers(self):
        for k, v in HD:
            self.send_header(k, v)
        super().end_headers()


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=app))
threading.Thread(target=srv.serve_forever, daemon=True).start()
U = 'http://127.0.0.1:%d/index.html' % srv.server_port
SITE = U[: -len('index.html')]


def ok(what, x, more=''):
    print('ok  ' if x else 'BAD ', what, more)
    if not x:
        bad.append(what)


def melody(path, notes, rate=48000):
    d = []
    for m, sec in notes:
        n, f = int(rate * sec), 440 * 2 ** ((m - 69) / 12)
        for i in range(n):
            e = min(1, i / 600) * min(1, (n - i) / 2400)
            d.append(0 if not m else e * .25 * sum(a * math.sin(2 * math.pi * f * k * i / rate) for k, a in ((1, 1), (2, .6), (3, .4))))
    w = wave.open(path, 'w')
    w.setnchannels(1), w.setsampwidth(2), w.setframerate(rate)
    w.writeframes(b''.join(struct.pack('<h', int(x * 32000)) for x in d))
    w.close()


def truth(k):
    """the notes a test page was drawn from, as written, bar by bar"""
    t = json.load(open(f'{H}/data/{k}.truth.json'))
    return [m for b in t['bars'] for m in [x[0] for x in b['n']] if m]


async def main():
    async with async_playwright() as p:
        async def fresh(w=390, h=780, args=(), mic=False):
            b = await p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required', *args])
            c = await b.new_context(viewport=dict(width=w, height=h), service_workers='block', accept_downloads=True)
            pg = await c.new_page()
            if mic:
                await c.grant_permissions(['microphone'])
            pg.on('pageerror', lambda e: ok('page error: ' + str(e)[:200], False))
            pg.on('console', lambda m: ok('console: ' + m.text[:200], False) if m.type == 'error' and '404' not in m.text else None)
            pg.on('request', lambda r: None if r.url.startswith((SITE, 'blob:', 'data:')) else ok('asks another site: ' + r.url[:80], False))
            await pg.goto(U)
            await pg.wait_for_timeout(900)
            return b, pg

        def ev(pg, x):
            return pg.evaluate('async()=>(' + x + ')')

        async def until(pg, x, t=60):
            for _ in range(t * 10):
                if await ev(pg, x):
                    return True
                await pg.wait_for_timeout(100)
            return False

        async def close(pg):
            for _ in range(6):
                if not await ev(pg, "!!document.querySelector('dialog[open]')"):
                    break
                await pg.keyboard.press('Escape')
                await pg.wait_for_timeout(120)

        async def saved(pg, button):
            async with pg.expect_download() as d:
                await pg.click(button)
            d = await d.value
            f = T + '/' + d.suggested_filename
            await d.save_as(f)
            return f

        async def photo(pg, name):
            await pg.set_input_files('#file', f'{H}/lines/{name}.jpg')
            await pg.wait_for_selector('#phDlg[open]')
            await pg.wait_for_timeout(1200)
            old = await ev(pg, 'rec.id')
            await pg.click('#phGo')
            return await until(pg, f"rec.id!=='{old}'&&view==='play'&&!!rec.files[0].pics", 120)

        # the first screen
        b, pg = await fresh()
        ok('starts on My music with the example', await pg.is_visible('#hello') and await pg.locator('#lib li').count() == 1)
        await pg.click('#openBtn')
        ok('add: a photo or a file', await pg.is_visible('#drop'))
        await close(pg)

        # one song
        await pg.set_input_files('#file', H + '/data/ms_rnd1.pdf')
        ok('opens a PDF', await until(pg, "view==='play'&&title.textContent==='Random 1'"))
        await pg.wait_for_timeout(500)
        await pg.click('#go')
        await pg.wait_for_timeout(5000)
        ok('plays', await ev(pg, 'tick') > 0)
        # during a rest nothing is marked, so look when a note sounds
        ok('one fingering is marked while a note sounds', await until(pg, "playing&&tick>0&&document.querySelectorAll('.fg.on').length===1", 10))
        g = await ev(pg, "(()=>{const f=document.querySelector('.fg.on').getBoundingClientRect(),c=[...document.querySelectorAll('.cur')].find(x=>+x.getAttribute('height')>0).getBoundingClientRect();return [c.bottom,f.top,f.height]})()")
        ok('the moving line stops above the fingering', g[0] <= g[1] + g[2] * 0.3, str([round(x, 1) for x in g]))
        await pg.click('#go')
        await pg.click('#instBtn')
        await pg.click('[data-i=tuba]')
        ok('the instrument changes from the song', await ev(pg, 'set.inst') == 'tuba')
        await pg.click('#instBtn')
        await pg.click('[data-i=trumpet]')
        await pg.click('#mixBtn')
        await pg.click('#metE')
        await pg.click('#cntE')
        ok('practice switches', await ev(pg, "metro===true&&V.count==='off'"))
        await pg.click('#toMore')
        ok('more settings holds only the view', await pg.is_visible('#big') and await pg.inner_text('#mhT') == 'View' and await pg.locator('#mixDlg [role=tab], #trGo, #mixTabs').count() == 0)
        await pg.click('#mixX')
        # a loop goes round, after one count-in
        await ev(pg, "(V.count='start',set.pct=150,tempoText(),document.getElementById('loop').click(),loop.a=1,loop.b=1,tick=0)")
        await pg.click('#go')
        seen = []
        for _ in range(60):
            await pg.wait_for_timeout(100)
            seen.append(await ev(pg, 'tick'))
        await pg.click('#go')
        back = sum(1 for a, c in zip(seen, seen[1:]) if c < a - 50)
        ok('a loop goes round and stays inside', back >= 2 and max(seen) <= await ev(pg, 'range()[1]') + 1, f'{back} times')
        await ev(pg, "(document.getElementById('loop').click(),set.pct=100,tempoText(),V.count='off')")
        await pg.click('#menuBtn')
        await pg.click('#setupBtn')
        k0 = await pg.inner_text('#oKey')
        await pg.click('#ksUp')
        k1 = await pg.inner_text('#oKey')
        await pg.click('#ksDn')
        ok('the key can be changed, and put back', k0 != k1 and await pg.inner_text('#oKey') == k0, f'{k0} {k1}')
        await close(pg)
        await pg.click('#printBtn')
        await pg.click('#save')
        await pg.wait_for_timeout(800)
        ok('prints this song', open(await saved(pg, '#pdfDlg .main'), 'rb').read(5) == b'%PDF-')
        await close(pg)
        await pg.click('#menuBtn')
        await pg.click('#repBtn')
        await pg.click('#sayBtn')
        await pg.wait_for_timeout(3500)
        ok('a report has pictures', await pg.locator('#saL li').count() == 2)
        await pg.fill('#saT', 'x')
        await pg.click('#saForm .main')
        await pg.wait_for_timeout(1200)
        ok('a report is saved', await ev(pg, "Reports.all().then(L=>L.some(o=>o.kind==='said'&&o.pics.length===2))"))
        await close(pg)
        await pg.click('#menuBtn')
        await pg.click('#checkBtn')
        await pg.wait_for_timeout(1200)
        ok('check the notes', await pg.locator('#systems .eng').count() > 0)
        await pg.click('#toPlay')

        # a band
        await pg.set_input_files('#file', H + '/data/band1.pdf')
        ok('opens a full score', await until(pg, "view==='play'&&rec.tracks.length>5"))
        # the first tab is the player's own instrument, and only that one sounds
        await pg.evaluate("()=>{window.OUT={};const f=Sound.mix;Sound.mix=(i,v,...r)=>{OUT[i]=v;return f(i,v,...r)}}")
        sounding = 'Object.entries(OUT).filter(q=>q[1]!==null).map(q=>+q[0]).join()'
        await pg.click('#myTab')
        ok('the choice names every instrument, without pictures', await pg.locator('#whL [data-i]').count() == 13 and await pg.locator('#whL .hn, #myTab .hn').count() == 0)
        await pg.click('#whL [data-i="5"]')
        await pg.wait_for_timeout(300)
        ok('the tab becomes that instrument', await pg.inner_text('#myN') == await ev(pg, 'trackName(rec.tracks[5])'))
        await pg.click('#go')
        await pg.wait_for_timeout(2500)
        ok('only that instrument sounds', await ev(pg, sounding) == '5', await ev(pg, sounding))
        await pg.click('[data-v=band]')
        await pg.wait_for_timeout(400)
        ok('Band: every part sounds, and the tune goes on', await ev(pg, "playing&&Object.values(OUT).every(v=>v!==null)"))
        await pg.click('#go')
        await pg.click('#partsBtn')
        await pg.click('#allOff')
        for k in (1, 3):
            await pg.click(f'#mixL li:nth-child({k}) [data-m=on]')
        await pg.click('#mixX')
        await pg.wait_for_timeout(300)
        ok('Band: only the chosen parts sound', await ev(pg, sounding) == '0,2', await ev(pg, sounding))
        ok('and only they and the player are shown', await ev(pg, 'seen().join()') == '0,2,5')
        await pg.click('#partsBtn')
        await pg.click('#allOn')
        await pg.click('#mixX')
        await pg.wait_for_timeout(700)
        ok('Band opens on every part, without the instruments', await ev(pg, 'seen().length===rec.tracks.length') and not await pg.is_visible('#band'))
        await pg.click('#fullBtn')
        await pg.wait_for_timeout(500)
        ok('full screen: only the score, Play and the way back', not await pg.is_visible('header') and not await pg.is_visible('nav') and not await pg.is_visible('#prog') and await pg.is_visible('#go') and await pg.is_visible('#fullX') and await ev(pg, "document.getElementById('sheet').clientHeight>=innerHeight-1"))
        await pg.click('#fullX')
        await pg.wait_for_timeout(400)
        ok('and back again', await pg.is_visible('header') and not await ev(pg, 'isFull()') and await ev(pg, "view==='play'&&tab==='score'"))
        await pg.click('#nearAll')
        await pg.wait_for_timeout(500)
        ok('fewer lines on a phone: own part and two more', await ev(pg, 'seen().length===3&&seen().includes(rec.cur)'))
        await pg.click('#tiles')
        await pg.wait_for_timeout(300)
        ok('the instruments can be brought back', await pg.locator('#band .tile').count() == 3)
        await pg.go_back()
        await pg.wait_for_timeout(500)
        ok('back leads to My music', await pg.is_visible('#home') and await pg.locator('#lib li').count() == 3)

        # photographs
        # On both pages one line used to be followed a step off or in part (131 of 159 and 122 of 129 notes right).
        # The photo still has four sharps that are not seen, which costs ten notes
        for name, k, least in (('photo@Petaluma_rnd3_0', 'rnd3', 148), ('clean@FinaleMaestro_rnd4_0', 'rnd4', 129)):
            ok('reads ' + name, await photo(pg, name))
            got = await ev(pg, 'song.bars.flatMap(b=>b.notes.filter(n=>!n.r).map(n=>n.m))')
            want = truth(k)
            same = sum(x.size for x in difflib.SequenceMatcher(None, want, got, autojunk=False).get_matching_blocks())
            ok('no line is followed one step off', same >= least, f'{same} of {len(want)} notes right')
        await pg.wait_for_timeout(1500)
        name = await ev(pg, 'title.textContent')
        ok('the title comes from the page', name == 'Random 4', name)
        i = await ev(pg, 'rec.id')
        await pg.reload()
        await pg.wait_for_timeout(900)
        await pg.click(f'[data-open="{i}"]')
        await pg.wait_for_timeout(700)
        ok('a photographed song is kept', await ev(pg, 'title.textContent') == name and await ev(pg, '!!rec.files[0].pics'))
        await pg.click('#toHome')

        # a pocket booklet, and a backup that holds it
        for k in range(8):
            await pg.set_input_files('#file', f'{H}/data/songs/s{k}.musicxml')
            await until(pg, "view==='play'")
            await pg.wait_for_timeout(500)
            await pg.click('#toHome')
            await pg.wait_for_timeout(200)
        await pg.click('#homeMenu')
        await pg.click('#pkNew')
        await pg.click('#psL [data-all]')
        await pg.click('#psGo')
        await until(pg, "/^Page|Ready|could not/.test(pkN.textContent)&&pkPrev.style.opacity==='1'", 90)
        ok('a pocket booklet is made', 'could not' not in await pg.inner_text('#pkN'), await pg.inner_text('#pkN'))
        ok('the pocket booklet saves', open(await saved(pg, '#pkSave'), 'rb').read(5) == b'%PDF-')
        await close(pg)
        await pg.wait_for_timeout(500)
        ok('the booklet is in My music', await pg.locator('#lib [data-kind=pocket]').count() == 1)
        ok('a reminder to back up', await pg.is_visible('#card'))
        n = await pg.locator('#lib li').count()
        await pg.click('#homeMenu')
        f = await saved(pg, '#backBtn')
        await pg.wait_for_timeout(500)
        ok('the reminder goes after the backup', not await pg.is_visible('#card'))
        await pg.fill('#hq', 'random 1')
        ok('search', await pg.locator('#lib li').count() == 1)
        await b.close()
        b, pg = await fresh()
        await pg.set_input_files('#file', f)
        ok('the backup comes back whole', await until(pg, f"document.querySelectorAll('#lib li').length==={n}", 60) and await pg.locator('#lib [data-kind=pocket]').count() == 1)
        await pg.locator('#lib [data-more]').first.click()
        await pg.click('#itDel')
        await pg.click('#itDel')
        await pg.wait_for_timeout(500)
        ok('removes one', await pg.locator('#lib li').count() == n - 1)
        await pg.click('[data-open=demo]')
        N = await ev(pg, 'TL.ev.filter(e=>!e.cont&&!e.n.r).map(e=>e.m).slice(0,12)')
        await b.close()

        # Wait for me: the right notes move it on, wrong ones do not
        for what, seq, moves in (
            ('Wait for me follows the right notes', [(m, .4) for m in N], True),
            ('Wait for me stays on wrong notes', [(N[0] + 2, .4)] * 12, False),
        ):
            melody(T + '/m.wav', [(0, 1.5)] + seq + [(0, 20)])
            b, pg = await fresh(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-audio-capture={T}/m.wav%noloop'], mic=True)
            await pg.click('[data-open=demo]')
            await pg.click('#mixBtn')
            await pg.click('#waitE')
            await pg.click('#go')
            await pg.wait_for_timeout(9000)
            t = await ev(pg, 'tick')
            ok(what, t > 300 if moves else t == 0, f'at {t}')
            await b.close()

        # scanned pages are read while the app stays free to use
        b, pg = await fresh()
        await pg.set_input_files('#file', H + '/data/ms_rnd1.pdf')
        await until(pg, "view==='play'&&title.textContent==='Random 1'")
        await pg.wait_for_timeout(600)
        await pg.click('#toHome')
        await pg.click('#openBtn')
        await pg.set_input_files('#file', H + '/data/scanned_book.pdf')
        await until(pg, "document.getElementById('prT').textContent.startsWith('Reading page')")
        ok('reading blocks nothing', not await ev(pg, "!!document.querySelector('dialog[open]')") and await pg.is_visible('#prX'))
        await pg.click('#lib [data-kind=song]')
        await pg.click('#go')
        ok('another piece plays meanwhile', await until(pg, "playing&&tick>0&&!!PR.F", 8), await pg.inner_text('#prT'))
        await pg.click('#go')
        await pg.set_input_files('#file', H + '/data/scanned_page.pdf')
        ok('what was found waits in the strip', await until(pg, '!!PR.tap', 90) and await pg.inner_text('#prT') == '3 songs found' and await ev(pg, "view==='play'&&title.textContent==='Random 1'"))
        await pg.click('#prOk')
        await pg.wait_for_selector('#rvDlg[open]')
        await pg.click('#rvGo')
        await pg.wait_for_selector('#bkDlg[open]')
        ok('the next piece is read after it, and kept', await until(pg, '!!PR.tap', 90) and await ev(pg, "PR.id!==rec.id&&!!(await DB.get(PR.id))"), await ev(pg, "document.getElementById('prT').textContent"))
        ok('the booklet is read', await until(pg, "shownBook.songs.every(s=>s.state==='ready')", 90))
        # a booklet read again from its pictures, as after a better reader
        await ev(pg, "(async()=>{const b=shownBook,f=await BK.get('files',b.id);f.rd=1;await BK.put('files',f);bfile=null;b.songs.forEach(s=>s.rd=1);PR.done();readAnew(b)})()")
        await until(pg, "shownBook.songs.some(s=>s.state==='ready')&&shownBook.songs.some(s=>s.state==='todo')", 60)
        await pg.click('#bkL li:first-child [data-a=play]')
        ok('a song that is ready opens while the rest are read', await until(pg, "view==='play'&&rec.book===shownBook.id&&!document.querySelector('dialog[open]')", 5) and await ev(pg, "shownBook.songs.some(s=>s.state==='todo')") and await pg.is_hidden('#prDlg'))
        ok('and the rest get read', await until(pg, "shownBook.songs.every(s=>s.state==='ready')", 90))
        # stop, and staying to wait
        await pg.click('#toHome')
        await pg.set_input_files('#file', H + '/data/scanned_book.pdf')
        await until(pg, '!!PR.F')
        await pg.click('#prX')
        ok('Stop ends the reading', await until(pg, "!PR.F&&document.getElementById('prDlg').hidden", 30))
        await pg.set_input_files('#file', H + '/data/scanned_page.pdf')
        ok('it opens by itself for someone who waits', await until(pg, "view==='play'&&title.textContent==='Random 3'", 60) and await pg.is_hidden('#prDlg'))
        await b.close()

        # the music goes along to the new address
        two = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=app))
        threading.Thread(target=two.serve_forever, daemon=True).start()
        N = 'http://127.0.0.1:%d' % two.server_port
        b = await p.chromium.launch()
        c = await b.new_context(viewport=dict(width=390, height=780), service_workers='block')
        await c.add_init_script(f"window.MOVE_TEST={{from:'{SITE[:-1]}',to:'{N}'}}")
        pg = await c.new_page()
        pg.on('pageerror', lambda e: ok('page error: ' + str(e)[:200], False))
        await pg.goto(U)
        await pg.wait_for_timeout(900)
        ok('the old address tells of the new one', 'new address' in await pg.inner_text('#card') and await pg.inner_text('#card .main') == 'Open it there')
        for f in ('ms_rnd1', 'ms_rnd3'):
            await pg.set_input_files('#file', f'{H}/data/{f}.pdf')
            await until(pg, "view==='play'&&rec.id!=='demo'")
            await pg.wait_for_timeout(700)
            await pg.click('#toHome')
            await pg.wait_for_timeout(300)
        async with c.expect_page() as q:
            await pg.click('#card .main')
        q = await q.value
        q.on('pageerror', lambda e: ok('page error: ' + str(e)[:200], False))
        await q.wait_for_load_state()
        ok('songs move to the new address', await until(q, "document.querySelectorAll('#lib [data-kind=song]').length===2", 20) and q.url == N + '/' and not await q.is_visible('#card'), q.url)
        ok('and stay at the old one', await until(pg, "mem.get('moved')==='1'", 5) and await pg.locator('#lib [data-kind=song]').count() == 2)
        await q.click('#lib [data-kind=song]')
        ok('a moved song opens', await until(q, "view==='play'&&song.bars.length>5", 5))
        await b.close()

        # a file made before the app was called NoteBook
        b, pg = await fresh()
        await pg.set_input_files('#file', H + '/data/ms_rnd1.pdf')
        await until(pg, "view==='play'&&rec.id!=='demo'")
        await pg.click('#menuBtn')
        f = await saved(pg, '#shareBtn')
        t = open(f).read()
        ok('a sent song carries the new name', t.startswith('NoteBook score\nTo use this file, go to https://notebook26.pages.dev,') and f.endswith('Random 1 - NoteBook.txt'), t[:90])
        open(T + '/old.txt', 'w').write(t.replace('NoteBook score', 'Brass Play-Along score', 1))
        await pg.set_input_files('#file', T + '/old.txt')
        ok('files from before the new name still open', await until(pg, "document.getElementById('toast').textContent.includes('is ready, with its corrections')", 10))
        ok('the letters are kept with the app', await ev(pg, "(await document.fonts.load('700 16px Inter')).length>0"))
        await b.close()

        # struck instruments, and notes far above the recordings: the sound goes on, with only a few sources for each note
        b, pg = await fresh()
        await ev(pg, "(window.made=0,(A=>{const f=A.createBufferSource;A.createBufferSource=function(){window.made++;return f.call(this)}})(BaseAudioContext.prototype))")
        await pg.click('[data-open=demo]')
        await ev(pg, "(tr().set.inst='mallets',refresh(true))")
        await pg.click('#go')
        ok('the xylophone plays on', await until(pg, 'playing&&tick>24*8', 14) and await ev(pg, 'window.made') < 40, await ev(pg, 'window.made'))
        await pg.click('#go')
        await ev(pg, "(async()=>{await Sound.load('trumpet');window.made=0;Sound.play('trumpet',116,Sound.now()+.1,2)})()")
        ok('a very high note is held', 3 < await ev(pg, 'window.made') < 40, await ev(pg, 'window.made'))
        # the same fault seen many times, each time with another number, is one report
        n = await ev(pg, "(async()=>{const f=console.error,mk=i=>{const e=new RangeError('made up for a test: '+(-i/7));e.stack='x\\nat y';return e};for(let i=1;i<7;i++)dispatchEvent(new ErrorEvent('error',{error:mk(i),cancelable:true}));await new Promise(r=>setTimeout(r,3000));return (await Reports.all()).filter(r=>r.kind==='error').map(r=>r.n)})()")
        ok('one fault makes one report', n == [6], n)
        # slurs whose ends are on other lines
        ok('a slur across a whole line can be drawn', await ev(pg, "(()=>{const s=JSON.parse(JSON.stringify(Music.demo()));Music.finger(s,{inst:'trumpet',src:'auto',oct:'auto',read:'auto'});s.bars[3].notes[0].si=2;s.bars[5].notes[0].se=3;s.bars[6].notes[0].ss=2;return s.bars.map((_,i)=>Engrave.line(s,[i],400,8,{})).every(l=>l.ops.length)})()"))
        await b.close()

        for w, h in ((360, 640), (780, 360), (1280, 800)):
            b, pg = await fresh(w, h)
            await pg.set_input_files('#file', H + '/data/band1.pdf')
            await until(pg, "view==='play'&&rec.tracks.length>5")
            for t in ('my', 'band'):
                await ev(pg, f"tab==='{t}'||document.querySelector('[data-v={t}]').click()")
                await pg.wait_for_timeout(400)
                wide = await ev(pg, "[...document.querySelectorAll('header *,nav *,#bar *,#band .tile')].filter(e=>e.offsetParent&&e.getBoundingClientRect().right>innerWidth+1).map(e=>e.id||e.className).join()")
                ok(f'{t} fits at {w} by {h}', not wide and await ev(pg, 'document.documentElement.scrollWidth<=innerWidth'), str(wide))
            top = await ev(pg, "['seg','printBtn'].map(i=>document.getElementById(i).getBoundingClientRect()).map(q=>[q.top,q.bottom])")
            ok(f'the tabs stand beside Print at {w} by {h}', min(top[0][1], top[1][1]) - max(top[0][0], top[1][0]) > 20)
            await ev(pg, "show('check')")
            await pg.wait_for_timeout(400)
            hid = not await pg.is_visible('nav')
            await ev(pg, "show('play')")
            await pg.click('#toHome')
            await pg.wait_for_timeout(300)
            ok(f'tabs only beside the music at {w} by {h}', hid and not await pg.is_visible('nav'))
            await pg.click('[data-open=demo]')
            await pg.wait_for_timeout(500)
            ok(f'nothing sticks out at {w} by {h}', await ev(pg, 'document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight'))
            await b.close()


asyncio.run(main())
print('OK' if not bad else 'FAILED: ' + '; '.join(bad))
sys.exit(1 if bad else 0)
