"""Uses the app from the first screen on, as a player on a phone would.   python3 walk.py <app folder>
Runs under the site's own security rules and fails on any page error or any request to another site."""
import subprocess, asyncio, sys, os, functools, threading, http.server, json, wave, struct, math, tempfile, difflib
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
        async def fresh(w=390, h=780, args=(), mic=False, init="localStorage.setItem('bpa-asked',1)"):
            b = await p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required', *args])
            c = await b.new_context(viewport=dict(width=w, height=h), service_workers='block', accept_downloads=True)
            if init:
                await c.add_init_script(init)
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
        b0, pg0 = b, pg

        # a newcomer: the question is asked once, and the example is in the clef of the answer
        b, pg = await fresh(init='')
        await pg.click('[data-open=demo]')
        ok('asks what you play', await pg.is_visible('#instDlg') and await pg.inner_text('#inH') == 'What do you play?')
        await pg.click('#inL [data-i=trumpet]')
        ok('the example fits a cornet', await until(pg, "view==='play'&&set.inst==='trumpet'&&song.bars[0].clef==='G'", 5))
        await pg.click('#go')
        ok('the count-in is seen', await until(pg, "!$('cnt').hidden&&$('cnt').textContent==='2'", 5))
        ok('and goes when the music starts', await until(pg, "$('cnt').hidden&&playing&&tick>0", 8))
        await pg.click('#barNo')
        await pg.fill('#goN', '99')
        await pg.keyboard.press('Enter')
        ok('a bar that is not there is not accepted', await pg.is_visible('#goDlg'))
        await pg.fill('#goN', '12')
        await pg.keyboard.press('Enter')
        ok('goes to bar 12', await ev(pg, "!$('goDlg').open&&barAt(tick)===11"))
        await pg.click('#full1')
        ok('full screen for one part: only the music', not await pg.is_visible('header') and not await pg.is_visible('#stage') and await pg.is_visible('#fullX'))
        await pg.click('#fullX')
        await pg.click('#toHome')
        await pg.click('[data-open=demo]')
        ok('does not ask twice', not await pg.is_visible('#instDlg'))
        await b.close()

        # before the app is ready there is no dead player on the screen
        b, pg = await fresh()
        raw = open(app + '/index.html').read()
        ok('the page opens on My music', '<section id="play" role="tabpanel" hidden>' in raw and 'id="opening"' in raw and await pg.is_hidden('#opening'))
        await b.close()

        # the screen stays on while a song is read
        b, pg = await fresh(init="localStorage.setItem('bpa-asked',1);window.WL=[];navigator.wakeLock.request=async()=>{WL.push(1);return{release:async()=>WL.push(0)}}")
        ok('the screen may rest on My music', await ev(pg, '!WL.length'))
        await pg.click('[data-open=demo]')
        ok('the screen stays on while reading', await until(pg, "WL.join()==='1'", 4))
        await pg.click('#toHome')
        ok('and may rest again after', await until(pg, "WL.join()==='1,0'", 4))
        await b.close()

        # a device with no room left
        b, pg = await fresh(init="localStorage.setItem('bpa-asked',1);IDBObjectStore.prototype.put=function(){throw new DOMException('full','QuotaExceededError')}")
        await pg.set_input_files('#file', H + '/data/shorter/march.pdf')
        ok('says that the song is not saved', await until(pg, "!$('toast').hidden&&/could not be saved/.test($('toast').textContent)", 30))
        await pg.click('#toHome')
        ok('keeps it in the list, marked', await until(pg, "document.querySelectorAll('#lib small.warn').length===1&&!$('card').hidden", 5))
        ok('a copy can be saved', (await saved(pg, '#card .main')).endswith('.txt'))
        await pg.click('#lib [data-open]:not([data-open=demo])')
        ok('and it still opens', await until(pg, "view==='play'&&rec.id!=='demo'", 5))
        await b.close()
        b, pg = b0, pg0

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
        ok('more settings holds only the view', await pg.is_visible('#mp2') and await pg.inner_text('#mhT') == 'More settings' and await pg.locator('#mixDlg [role=tab], #trGo, #mixTabs').count() == 0)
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
        await pg.click('#menuBtn')
        await pg.click('#print2')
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
        await c.add_init_script("localStorage.setItem('bpa-asked',1)")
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
        # every instrument sounds over the whole range of notes, long and short
        n = await ev(pg, "(async()=>{const bad=[];for(const s of new Set(Object.values(INST).map(i=>i.smp).filter(s=>s&&s!=='perc'&&s!=='kettle'))){try{await Sound.load(s)}catch(e){continue}for(let m=20;m<128;m+=3)for(const d of[.05,1,6])try{Sound.play(s,m,Sound.now()+.05,d)}catch(e){bad.push([s,m,d,e.message])}}return bad})()")
        ok('no note is too high or too long to sound', n == [], n[:3])
        # the same fault seen many times, each time with another number, is one report
        n = await ev(pg, "(async()=>{const f=console.error,mk=i=>{const e=new RangeError('made up for a test: '+(-i/7));e.stack='x\\nat y';return e};for(let i=1;i<7;i++)dispatchEvent(new ErrorEvent('error',{error:mk(i),cancelable:true}));await new Promise(r=>setTimeout(r,3000));return (await Reports.all()).filter(r=>r.kind==='error').map(r=>r.n)})()")
        ok('one fault makes one report', n == [6], n)
        # a pile of one fault, kept by an older version, becomes one report; other faults stay apart, and sent ones are left alone
        await ev(pg, "(async()=>{await Reports.clear();const d=await new Promise(y=>{const r=indexedDB.open('brass-reports',1);r.onsuccess=()=>y(r.result)}),s=d.transaction('items','readwrite').objectStore('items');const mk=(i,m,sent)=>s.put({id:'r-old-pile-'+i,n:1,app:'old',device:'x',kind:'error',ref:'error/'+m,sig:'error: '+m,detail:{message:m,at:['a','at b']},when:1000+i,sent});for(let i=0;i<30;i++)mk(i,'made up, time -0.'+(100+i),0);mk(40,'another fault',0);mk(41,'made up, time -0.9',5);await new Promise(r=>setTimeout(r,400))})()")
        await pg.reload(); await pg.wait_for_timeout(1500)
        n = await ev(pg, "(async()=>(await Reports.all()).map(r=>r.n+(r.sent?'s':'')).sort().join())()")
        ok('an old pile of one fault is put together', n == '1,1s,30', n)
        # slurs whose ends are on other lines
        ok('a slur across a whole line can be drawn', await ev(pg, "(()=>{const s=JSON.parse(JSON.stringify(Music.demo()));Music.finger(s,{inst:'trumpet',src:'auto',oct:'auto',read:'auto'});s.bars[3].notes[0].si=2;s.bars[5].notes[0].se=3;s.bars[6].notes[0].ss=2;return s.bars.map((_,i)=>Engrave.line(s,[i],400,8,{})).every(l=>l.ops.length)})()"))
        await b.close()

        # the strokes of a tremolo are shown, sounded again and again, and kept in the MusicXML file
        b, pg = await fresh()
        await pg.set_input_files('#file', H + '/data/signs/trem_finalemaestro_plain.pdf')
        ok('a page with tremolo strokes opens', await until(pg, "view==='play'&&rec.id!=='demo'", 20))
        ok('its strokes are read', await ev(pg, "song.bars.flatMap(b=>b.notes.map(n=>n.trem||0)).join('')") == '3332203')
        ok('and drawn', await ev(pg, "(()=>{const f=s=>Engrave.line(s,[0,1,2],900,8,{}).ops.filter(o=>o[0]==='p').length,c=JSON.parse(JSON.stringify(song));c.bars.forEach(b=>b.notes.forEach(n=>delete n.trem));return f(song)-f(c)})()") == 16)
        ok('and kept in the MusicXML file', await ev(pg, "(toXml(rec).match(/<tremolo type=\"single\">\\d/g)||[]).map(x=>x.slice(-1)).join('')") == '333223' and await ev(pg, "(await Music.readXml(new TextEncoder().encode(toXml(rec)).buffer)).bars.flatMap(b=>b.notes.map(n=>n.trem||0)).join('')") == '3332203')
        await ev(pg, "(window.struck=0,(f=>{Sound.play=function(){window.struck++;return f.apply(this,arguments)}})(Sound.play))")
        await pg.click('#go')
        ok('and sounded again and again', await until(pg, 'playing&&tick>24*3', 14) and await ev(pg, 'window.struck') > 16, await ev(pg, 'window.struck'))
        await pg.click('#go')
        n = await ev(pg, "(()=>{let n=0;const f=Sound.hit;Sound.hit=()=>n++;const t={b:2,k:['sn'],h:[[4,0]]},T={W:x=>x,T:x=>x,level:()=>0},p={k:0,T,t:{set:{inst:'kit'}}},go=x=>{n=0;voice(p,'perc',{t:0,n:x,head:x},48,Sound.now(),.5/24);return n};const r=[go(t),go({...t,trem:3})];Sound.hit=f;return r})()")
        ok('a drum roll is a roll', n == [1, 16], n)
        await b.close()

        # a score cut into cards opens without being taken for a picture
        b, pg = await fresh()
        await pg.set_input_files('#file', H + '/data/cards/ms_rnd1_cards.pdf')
        ok('a score cut into cards opens', await until(pg, "view==='play'&&rec.id!=='demo'", 30) and await ev(pg, 'song.bars.length') == 32, await ev(pg, 'song.bars.length'))
        await pg.wait_for_timeout(3500)
        ok('and sends no report about it', await ev(pg, "(async()=>(await Reports.all()).length)()") == 0, await ev(pg, "(async()=>(await Reports.all()).map(r=>r.sig))()"))
        await b.close()

        # a full score whose staves are not joined at the left, scanned a little askew
        b, pg = await fresh()
        await pg.set_input_files('#file', H + '/data/scanned_score.pdf')
        await until(pg, "view==='play'||document.getElementById('rvDlg').open", 90)
        ok('a scanned full score is one song with its four parts', await ev(pg, "view==='play'&&rec.tracks.length===4&&rec.tracks.every(t=>t.song.bars.length===40)"), await ev(pg, "[view,rec.tracks.length,song.bars.length].join()"))
        # and a booklet can always be opened as one song
        await b.close(); b, pg = await fresh()
        await pg.set_input_files('#file', H + '/data/scanned_book.pdf')
        await pg.wait_for_selector('#rvDlg[open]', timeout=90000)
        ok('the button for one song is at the top', await ev(pg, "document.getElementById('rvOne').getBoundingClientRect().bottom<innerHeight*.6"))
        await pg.click('#rvOne')
        ok('a booklet opens as one song on request', await until(pg, "view==='play'&&rec.tracks.reduce((n,t)=>n+t.song.bars.length,0)===96&&!document.querySelector('dialog[open]')", 60))
        await b.close()

        # a score made shorter
        r = subprocess.run(['node', H + '/write/shorten.js', '3', app], capture_output=True, text=True)
        ok('shorter scores play the same in hundreds of made-up pieces', r.returncode == 0, (r.stdout + r.stderr)[-400:])
        b, pg = await fresh()
        await pg.set_input_files('#file', H + '/data/shorter/trio.pdf')
        ok('a trio opens', await until(pg, "view==='play'&&rec.tracks.length===3&&song.bars.length===32"))
        await pg.evaluate("window.SND0=Shorten.sound(rec.tracks.map(t=>t.song));window.B0=JSON.stringify(rec.tracks.map(t=>t.song.bars.map(b=>b.notes.map(n=>[n.m,n.b,n.dyn]))));window.PARTN=()=>rec.tracks.map(t=>t.song.bars.length).join()")
        await pg.click('#menuBtn')
        await pg.click('#shBtn')
        ok('the preview offers all three signs', await ev(pg, "document.querySelectorAll('#shL input').length") == 3 and await ev(pg, "/All 223 notes/.test(document.getElementById('shN').textContent)"))
        n1 = await ev(pg, "document.querySelectorAll('#shM svg').length")
        await pg.click('#shL label:first-child')
        n2 = await ev(pg, "document.querySelectorAll('#shM svg').length")
        await pg.click('#shO')
        n3 = await ev(pg, "document.querySelectorAll('#shM svg').length")
        ok('a repeat can be turned off, and the original seen', n1 < n2 < n3, [n1, n2, n3])
        await pg.click('#shL label:first-child')
        ok('nothing changes before it is kept', await ev(pg, 'PARTN()') == '32,32,32')
        await pg.click('#shOk')
        ok('the shorter score is kept for every part', await ev(pg, 'PARTN()') == '21,21,21')
        ok('it still plays the same', await ev(pg, "Shorten.alike(SND0,Shorten.sound(rec.tracks.map(t=>t.song)))"))
        ok('bar numbers stay those of the original', await ev(pg, "song.bars.map(b=>b.no).join()") == '1,2,3,4,5,6,7,8,17,18,19,20,24,25,26,27,28,29,30,31,32')
        await pg.evaluate("tick=TL.bars.find(b=>song.bars[b.i].no===27).t+30;paint(true)")
        ok('the line moves along a same-bar sign', await ev(pg, "(()=>{const e=TL.ev[evAt(tick)],c=document.querySelectorAll('#lines .cur')[lay.at[e.i]];return +c.getAttribute('x')>0||/translate/.test(c.outerHTML)})()"))
        ok('the sign stands in place of the notes', await ev(pg, "[25,26,27].map(n=>Engrave.isSame(shown,shown.bars.findIndex(b=>b.no===n+1))).join()") == 'true,true,true')
        await pg.click('#toast')
        ok('undo brings the long score back', await ev(pg, 'PARTN()') == '32,32,32' and await ev(pg, "document.getElementById('toast').hidden"))
        await pg.click('#menuBtn')
        await pg.click('#shBtn')
        await pg.click('#shOk')
        await pg.wait_for_timeout(700)
        await pg.reload()
        await until(pg, "document.querySelector('[data-open]')")
        await pg.click('[data-open]')
        await pg.wait_for_timeout(500)
        ok('the shorter score is saved', await until(pg, "(async()=>{const r=rec&&rec.tracks.length===3?rec:null;return !!r&&r.tracks.every(t=>t.song.bars.length===21&&t.song.long.bars.length===32)})()", 15))
        await pg.evaluate("window.PARTN=()=>rec.tracks.map(t=>t.song.bars.length).join();show('write')")
        ok('the editor shows the notes under a sign', await ev(pg, "wL.rows.some(r=>r.D.at['14:1']&&!r.D.at['14:1'].r)"))
        await pg.evaluate("wSnap(false);song.bars[13].notes[0].s='G';song.bars[15].notes[0].s='A';Music.derive(song);wDone(false);show('play')")
        ok('a changed bar is written out again', await ev(pg, "Engrave.isSame(shown,15)") is False)
        await pg.click('#menuBtn')
        ok('the menu now leads back', await ev(pg, "document.getElementById('shBtn').textContent") == 'Show the original')
        await pg.click('#shBtn')
        ok('the original is back, with the changes made since', await ev(pg, "PARTN()+' '+[24,25,26,27].map(i=>song.bars[i].notes[0].s).join('')") == '32,32,32 GFAF')
        ok('the other parts are as they were', await ev(pg, "!rec.tracks.some(t=>t.song.long||t.song.bars.some(b=>b.same||b.rs||b.re||b.volta))"))
        ok('no sideways scroll', await ev(pg, 'document.documentElement.scrollWidth<=innerWidth'))
        await b.close()

        # the look of things: dark, words under the icons, one way out of a box
        b, pg = await fresh()
        await pg.set_input_files('#file', H + '/data/shorter/trio.pdf')
        await until(pg, "view==='play'&&rec.tracks.length===3")
        ok('the bar number shows on a phone', await ev(pg, "document.getElementById('barNo').offsetWidth>20&&/^Bar 1of 32$/.test(document.getElementById('barNo').textContent)"))
        await pg.click('#menuBtn')
        ok('the menu has three groups', await ev(pg, "[...document.querySelectorAll('#menuDlg h3')].filter(h=>h.offsetHeight).length") == 3)
        await pg.click('#menuDlg .dx')
        ok('X closes a box', await ev(pg, "!document.querySelector('dialog[open]')"))
        await pg.click('#menuBtn')
        await pg.click('#checkBtn')
        ok('a page at another pitch is explained', 'the printed F is your G' in await pg.inner_text('#sumT'))
        await pg.click('#toPlay')
        await pg.click('#mixBtn')
        await pg.click('#mixDlg .go1')
        await pg.click('#mixDlg [data-o=dark]')
        DK = "[getComputedStyle(document.querySelector('header')).backgroundColor,getComputedStyle(document.getElementById('sheet')).backgroundColor].join()"
        ok('dark around the music, the music on white', await ev(pg, DK) == 'rgb(31, 28, 26),rgb(255, 255, 255)', await ev(pg, DK))
        await pg.wait_for_timeout(500)
        await pg.reload()
        await until(pg, "document.querySelector('[data-open]')")
        ok('the dark look is kept', await ev(pg, 'document.documentElement.dataset.theme') == 'dark')
        await pg.fill('#hq', 'trio')
        ok('what is typed in Find a song can be read', await ev(pg, "getComputedStyle(document.getElementById('hq')).color") == 'rgb(243, 241, 239)')
        await b.close()

        # the last polish: buttons in reach, messages out of the way, the line unbroken
        b, pg = await fresh()
        await pg.set_input_files('#file', H + '/data/books/long.pdf')
        await pg.wait_for_selector('#rvDlg[open]', timeout=60000)
        ok('the save button of a long booklet is in reach at once', await ev(pg, "document.getElementById('rvGo').getBoundingClientRect().bottom<=innerHeight&&document.getElementById('rvDlg').scrollHeight>3000"))
        await pg.evaluate("document.getElementById('rvDlg').close()")
        await pg.set_input_files('#file', H + '/data/shorter/trio.pdf')
        await until(pg, "view==='play'&&rec.tracks.length===3")
        await pg.evaluate("document.getElementById('toast').hidden=true")
        await pg.click('#loop')
        await pg.wait_for_timeout(300)
        ok('the loop message leaves the loop controls free', await ev(pg, "document.getElementById('toast').hidden||document.getElementById('toast').getBoundingClientRect().bottom<=document.getElementById('loopRow').getBoundingClientRect().top"))
        await pg.click('#loop')
        ok('and goes when the loop is turned off', await ev(pg, "document.getElementById('toast').hidden"))
        await pg.click('#seg [data-v=band]')
        await pg.wait_for_timeout(400)
        ok('the line runs through a part that rests', await ev(pg, "[...document.querySelectorAll('.fs>i')].map(i=>i.style.maskImage).find(Boolean).split('rgba(0, 0, 0, 0)').length") == 5)
        await pg.evaluate("rec.tracks.push(...[1,2,3].map(i=>Object.assign({},rec.tracks[1],{name:'Part '+i,song:JSON.parse(JSON.stringify(rec.tracks[1].song))})));refresh(true)")
        ok('nothing is squashed above a big band', await ev(pg, "[...document.querySelectorAll('#near button')].filter(b=>b.offsetWidth).every(b=>b.scrollWidth<=b.clientWidth+1)"))
        await pg.click('#menuBtn')
        await pg.click('#audio')
        ok('a box starts at its heading', await ev(pg, "document.activeElement.tagName") == 'H2')
        await b.close()

        # writing music
        rules = [subprocess.run(['node', H + '/write/rules.js', str(n), app], capture_output=True, text=True) for n in (1, 2, 3)]
        ok('the rules for writing hold in thousands of made-up edits', all(r.returncode == 0 for r in rules), ' '.join(r.stdout[-300:] + r.stderr[-300:] for r in rules if r.returncode))
        b, pg = await fresh()
        NOTES = "song.bars.map(b=>b.notes.map(n=>(n.r?'r':n.s+n.o+(n.a>0?'#':n.a<0?'b':''))+'/'+(n.full?'F':n.b+(n.dots?'.':'')+(n.t?'t':''))+(n.tie?'~':'')).join(' '))"
        async def bar(i):
            return (await ev(pg, NOTES))[i]
        async def use(id):
            # a tool, wherever it stands: its tab is opened when it is not in sight
            t = pg.locator(f'#write [data-w="{id}"]:visible')
            if not await t.count():
                k = await ev(pg, f"toolOf('{id}').tab||'basic'")
                await pg.click('#wt-' + k)
            await t.first.click()
        async def key(*M):
            for m in M:
                await pg.click(f'#wKeys [data-n="{m}"]')
        async def tap(i, j, pos=None):
            y = 'g.y??(D.top+D.bot)/2' if pos is None else f'D.bot-{pos}*wL.s/2'
            x = await ev(pg, f"(()=>{{const k=wL.rows.findIndex(r=>r.ix.includes({i})),D=wL.rows[k].D,g=D.at['{i}:{j}'],e=document.querySelectorAll('#wLines .wl')[k],b=(e.scrollIntoView({{block:'nearest'}}),e.firstChild.getBoundingClientRect()),q=b.width/D.w;return [b.left+g.cx*q,b.top+({y})*q]}})()")
            await pg.mouse.click(*x)
            await pg.wait_for_timeout(90)
        await pg.click('#openBtn')
        await pg.click('#newBtn')
        await pg.fill('#nwTitle', 'My tune')
        await pg.select_option('#nwInst', 'trumpet')
        await pg.select_option('#nwKey', '2')
        await pg.click('#nwForm .main')
        await key(66, 67, 69, 71)
        await tap(1, 0, 2)
        await tap(1, 1, 4)
        ok('the piano and the staff both write', await bar(0) == 'F4#/4 G4/4 A4/4 B4/4' and await bar(1) == 'G4/4 B4/4 r/2', [await bar(0), await bar(1)])
        ok('fingerings come with the notes', await ev(pg, "song.bars[0].notes.map(n=>n.fg).join()") == '2,0,12,2')
        await tap(0, 1)
        await use('a1')
        ok('a sharp for the chosen note', await bar(0) == 'F4#/4 G4#/4 A4/4 B4/4')
        q, s = await pg.locator('#wDrag').bounding_box(), await ev(pg, 'wL.s')
        await pg.mouse.move(q['x'] + 22, q['y'] + 22)
        await pg.mouse.down()
        await pg.mouse.move(q['x'] + 22, q['y'] + 22 - s, steps=4)
        await pg.mouse.up()
        ok('a note can be pulled up', await bar(0) == 'F4#/4 B4/4 A4/4 B4/4', await bar(0))
        await pg.wait_for_timeout(120)
        await use('b2')
        ok('a longer note says what it covers', await bar(0) == 'F4#/4 B4/2 B4/4' and 'Undo' in await pg.inner_text('#toast'))
        await pg.click('#wUndo')
        ok('Undo', await bar(0) == 'F4#/4 B4/4 A4/4 B4/4')
        await pg.click('#wRedo')
        ok('Redo', await bar(0) == 'F4#/4 B4/2 B4/4')
        await tap(1, 2)
        ok('a tap on a rest only chooses it', await bar(1) == 'G4/4 B4/4 r/2' and await ev(pg, 'W.typing&&W.i===1&&W.j===2'), await bar(1))
        await tap(1, 2, 5)
        await use('tie')
        ok('a tied note over the bar line', await bar(1) == 'G4/4 B4/4 C5#/2~' and await bar(2) == 'C5#/2 r/2', [await bar(1), await bar(2)])
        await tap(0, 0)
        await use('bars')
        await pg.keyboard.down('Shift')
        await tap(1, 0)
        await pg.keyboard.up('Shift')
        await use('copy')
        await tap(3, 0)
        await use('paste')
        await use('oup')
        ok('bars are copied, and moved up an octave', await bar(3) == 'F5#/4 B5/2 B5/4', await bar(3))
        n = await ev(pg, 'song.bars.length')
        await use('add')
        ok('a bar is added', await ev(pg, 'song.bars.length') == n + 1)
        await tap(0, 0)
        sound = "song.bars.flatMap(b=>b.notes).filter(n=>!n.r&&!n.held).map(n=>n.m).join()"
        a = await ev(pg, sound)
        for k, v in (('time', '3/4'), ('key', '-1')):
            await use('m-' + k)
            await pg.click(f'#wPop [data-v="{v}"]')
            await pg.wait_for_timeout(120)
        await tap(0, 0)
        was = await ev(pg, 'song.bars[0].notes[0].m')
        await use('enh')
        ok('the same note gets its other name', await ev(pg, "song.bars[0].notes[0].s+song.bars[0].notes[0].a") == 'G-1' and was == await ev(pg, 'song.bars[0].notes[0].m'))
        await use('enh')
        await pg.click('#wFindB' if await pg.locator('#wFindB').is_visible() else '#wFind2')
        await pg.fill('#wq', 'accent')
        await pg.keyboard.press('Enter')
        ok('a tool is found by its name, and shows what is on', await until(pg, "document.querySelector('#wNow [data-w=art-acc],#wPane [data-w=art-acc][aria-pressed=true]')||litNow(target())['art-acc']", 3))
        ok('a new time and key lose no note', a == await ev(pg, sound) and await ev(pg, "song.bars.every(b=>b.time.join()==='3,4'&&Math.abs(Music.barSum(b)-72)<.01&&b.key===-1)&&song.bars[0].notes[0].art==='acc'"))
        await pg.click('#wGo')
        ok('it plays from the writing place', await until(pg, "playing&&tick>20&&document.querySelectorAll('.wn').length===1", 12))
        await pg.click('#wGo')
        for inst, keys in (('trombone', (46, 50, 53)), ('kit', ('bd', 'sn', 'hh'))):
            await pg.click('#wMore')
            await pg.click('#wpAdd')
            await pg.select_option('#waInst', inst)
            await pg.click('#waForm .main')
            await pg.wait_for_timeout(200)
            await key(*keys)
        ok('more instruments, in their own key and clef', await ev(pg, "rec.tracks.map(t=>t.song.bars[0].clef+t.song.bars[0].key+':'+t.song.bars[0].notes.filter(n=>!n.r).length).join()") == 'G-1:2,F-3:3,P0:3', await ev(pg, "rec.tracks.map(t=>t.song.bars[0].clef+t.song.bars[0].key+':'+t.song.bars[0].notes.filter(n=>!n.r).length).join()"))
        await pg.click('#wBackBtn')
        await pg.wait_for_timeout(400)
        ok('the empty bars at the end go away', await ev(pg, "view==='play'&&rec.tracks.every(t=>t.song.bars.length===rec.tracks[0].song.bars.length)&&!rec.tracks.every(t=>Compose.empty(t.song.bars[t.song.bars.length-1]))"))
        heard = "rec.tracks.map(t=>t.song.bars.map(b=>b.notes.map(n=>n.r?'r'+Music.noteLen(b,n):(n.snd||n.k)+'/'+Music.len(n)+(n.tie?'~':'')+(n.art||'')).join(' ')).join('|')).join('||')"
        a = await ev(pg, heard)
        await pg.click('#menuBtn')
        f = await saved(pg, '#xmlBtn')
        await pg.click('#toHome')
        await pg.wait_for_timeout(500)
        ok('the new piece is in My music', 'My tune' in await pg.inner_text('#lib'))
        await pg.set_input_files('#file', f)
        await until(pg, "view==='play'")
        ok('the MusicXML file says the same music', a == await ev(pg, heard), f)
        # changing the music while it plays, as in Soundslice
        for w, h in ((1366, 768), (390, 780), (740, 360)):
            await b.close()
            b, pg = await fresh(w, h)
            await pg.set_input_files('#file', H + '/data/shorter/trio.pdf')
            await until(pg, "view==='play'&&rec.tracks.length===3")
            await pg.evaluate("V.count='off';window.SL=[];{const o=Sound.play;Sound.play=function(s,m,t,d,x){SL.push([(x||{}).ch,t,m]);return o.apply(this,arguments)}};0")
            await pg.click('#go')
            await until(pg, 'playing&&tick>60', 12)
            await pg.click('#edit1')
            ok(f'editing opens without stopping the music at {w} by {h}', await ev(pg, "view==='write'&&playing"))
            fits = await ev(pg, "[...document.querySelectorAll('#write button')].filter(e=>e.offsetParent&&!e.closest('#wCat,#wPane,#wKeys,#wScroll')&&(e.getBoundingClientRect().right>innerWidth+1||e.getBoundingClientRect().left<0)).map(e=>e.id||e.textContent).join()")
            ok(f'the editor fits at {w} by {h}', not fits and await ev(pg, "document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight&&document.getElementById('wScroll').clientHeight>=130"), str(fits))
            await ev(pg, 'goTo(4,0)')
            await pg.click('#wLoop')
            await until(pg, 'playing&&barAt(tick)===4', 6)
            was = await ev(pg, 'song.bars[4].notes[0].m')
            await pg.wait_for_timeout(600)
            await ev(pg, 'SL.length=0')
            await use('up')
            ok(f'a change does not stop the music at {w} by {h}', await ev(pg, 'playing') and await ev(pg, 'song.bars[4].notes[0].m') != was)
            ok(f'and is heard the next time round at {w} by {h}', await until(pg, 'SL.some(x=>x[0]===rec.cur&&x[2]===song.bars[4].notes[0].snd)', 8))
            gaps = await ev(pg, '(()=>{const T=SL.filter(x=>x[0]===rec.cur).map(x=>x[1]).sort((a,b)=>a-b);return T.slice(1).map((t,i)=>t-T[i])})()')
            ok(f'without a gap or a note twice at {w} by {h}', all(.25 < g < .9 for g in gaps), str(gaps))
            await use('bars')
            q = await pg.locator('#wZ').bounding_box()
            x = await ev(pg, "(()=>{const k=wL.rows.findIndex(r=>r.ix.includes(4)),D=wL.rows[k].D,R=document.querySelectorAll('#wLines .wl')[k].firstChild.getBoundingClientRect();return R.left+D.at['4:1'].cx*R.width/D.w})()")
            await pg.mouse.move(q['x'] + 22, q['y'] + 20)
            await pg.mouse.down()
            await pg.mouse.move(x, q['y'] + 20, steps=5)
            await pg.mouse.up()
            ok(f'the end of a choice can be dragged to a note at {w} by {h}', await ev(pg, 'whereText()') == '2 notes chosen', await ev(pg, 'whereText()'))
            n = await ev(pg, "song.bars[4].notes.map(n=>n.m).join()")
            await use('oup')
            m = await ev(pg, "song.bars[4].notes.map(n=>n.m).join()")
            ok(f'only the chosen notes change at {w} by {h}', m == ','.join(str(int(v) + (12 if i < 2 else 0)) for i, v in enumerate(n.split(','))), n + ' > ' + m)
            await pg.click('#wUndo')
            await pg.click('#wBackBtn')
            ok(f'Done goes back, still playing at {w} by {h}', await until(pg, "view==='play'&&playing&&loop.on", 4))
            await pg.click('#go')
        # slide trombone: positions or fingerings
        await b.close()
        b, pg = await fresh(init="localStorage.setItem('bpa-asked',1);localStorage.setItem('bpa-inst','trombone')")
        await pg.click('[data-open=demo]')
        FG = "song.bars[2].notes.filter(n=>!n.r).map(n=>n.fg).join()"
        a = await ev(pg, FG)
        await pg.click('#mixBtn')
        await pg.click('#slRow label:nth-child(2)')
        ok('the slide trombone can show fingerings', a == '4,1,3,1' and await ev(pg, FG) == '12,0,1,0' and await ev(pg, "set.inst==='trombone'&&document.querySelectorAll('#horn .slide,#horn .ruler').length===2"), await ev(pg, FG))
        for names in (['0', '2', '1', '1-2', '2-3', '1-3', '1-2-3'], ['1', '2', '3', '4', '5', '6', '7']):
            far = []
            for q in range(1, 8):
                await ev(pg, f"horn.set('{q}|x')")
                await pg.wait_for_timeout(260)
                far.append(await ev(pg, "(()=>{const b=e=>{const r=e.getBoundingClientRect();return r.left+r.width/2},p=document.querySelectorAll('#horn .pos.on');return p.length===1?[p[0].querySelector('text').textContent,Math.abs(b(document.querySelector('#horn .ptr'))-b(p[0].querySelector('rect')))]:['none',99]})()"))
            ok('the slide stands at each place on its ruler: ' + names[2], [x[0] for x in far] == names and all(x[1] < 2 for x in far), str(far))
            await pg.click(f"#slRow label:nth-child({1 if names[0] == '0' else 2})")
        await pg.reload()
        await until(pg, "document.querySelector('[data-open]')")
        await pg.click('[data-open=demo]')
        ok('and the choice is kept', await until(pg, FG + "==='12,0,1,0'", 5))
        await b.close()
        b, pg = await fresh()
        # changing a score that was opened, and going back
        await pg.set_input_files('#file', H + '/data/ms_rnd1.pdf')
        await until(pg, "view==='play'&&title.textContent==='Random 1'")
        a = await ev(pg, NOTES)
        await pg.click('#menuBtn')
        await pg.click('#editBtn')
        await tap(0, 0)
        await use('up')
        ok('an opened score can be changed', a != await ev(pg, NOTES))
        await pg.go_back()
        await pg.wait_for_timeout(400)
        ok('Back leads out of the editor', await ev(pg, "view==='play'"))
        await pg.click('#menuBtn')
        await pg.click('#editBtn')
        await pg.click('#wMore')
        await pg.click('#wpOld')
        await pg.click('#wpOld')
        await pg.wait_for_timeout(200)
        ok('and the original comes back', a == await ev(pg, NOTES))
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
            await ev(pg, "document.querySelector('[data-v=my]').click()")
            await close(pg)
            top = await ev(pg, "['seg','full1'].map(i=>document.getElementById(i).getBoundingClientRect()).map(q=>[q.top,q.bottom])")
            ok(f'the tabs stand beside Full screen at {w} by {h}', min(top[0][1], top[1][1]) - max(top[0][0], top[1][0]) > 20)
            if w >= 900:
                await ev(pg, "rec.tracks[1].name='Trumpet in B',rec.cur=1,use(rec,'play'),document.querySelector('[data-v=band]').click()")
                hs = await ev(pg, "[...document.querySelectorAll('header button')].filter(e=>e.offsetParent&&/^(partsBtn|tiles|full1|printBtn|menuBtn)$/.test(e.id)).map(e=>{const r=e.getBoundingClientRect();return r.top+'-'+r.bottom})")
                ok('the buttons of the band stand in one even row', len(hs) == 5 and len(set(hs)) == 1, str(hs))
                ok('Trumpet in B has its flat', await ev(pg, "$('myN').textContent") == 'Trumpet in B♭')
                ok('the valves stand under their instrument', await ev(pg, "V.tiles||$('tiles').click(),[...document.querySelectorAll('#band .tile')].every(t=>{const a=t.getBoundingClientRect(),k=t.querySelector('.keys')?.getBoundingClientRect();return !k||Math.abs(a.left+a.width/2-k.left-k.width/2)<4})"))
            ok(f'the top stays low at {w} by {h}', await ev(pg, "document.querySelector('header').offsetHeight<=106"))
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
# the way from one version to the next
import subprocess
if subprocess.run([sys.executable, H + '/update.py', os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '../brasshow')]).returncode: bad.append('moving to a new version')
print('OK' if not bad else 'FAILED: ' + '; '.join(bad))
sys.exit(1 if bad else 0)
