# NoteBook

Open a PDF part for trumpet/cornet, slide trombone, valve trombone or tuba. The app reads the notes, adds fingerings and plays the music while the valves or slide move.

It runs entirely in the browser. There is no build step and no server, and scores stay on the user's device.

## Live site

https://notebook26.pages.dev (Cloudflare Pages). The older address, https://brasshow.pages.dev, runs the same app and offers to move a player's music across (`MOVE` in `js/home.js`). Every push to `main` goes live by itself. Push changes to `next` instead: GitHub then runs all the tests, and moves `main` forward only when they pass (`.github/workflows/release.yml`).

To run it on a computer: `python3 -m http.server`, then open `http://localhost:8000`.

## Markings

Read from the PDF or MusicXML, shown on screen and followed in playback: dynamics, hairpins, cresc./dim., accents, marcato, staccato, tenuto, slurs, fermatas, breath marks, tremolo strokes and rolls, rit./accel./a tempo, metronome changes, repeats, endings, D.C., D.S., Fine and Coda.

## Scores

A PDF can hold one part, a full band score, or a score followed by every player's part. The app lists the parts it finds and reads the one you choose. It handles divided parts (upper or lower notes), tuplets, grace notes, trills, 8va, clef and key changes, and multi-bar rests.

## Fingerings

Worked out from the sounding pitch, following the British band standard:

| Printed in | Instruments | Open notes |
|---|---|---|
| Treble clef | every valved instrument, B♭ or E♭ | C and G (F is 1) |
| Bass clef, concert pitch | B♭ instruments | B♭ and F |
| Bass clef, concert pitch | E♭ bass | E♭ and B♭ |

A 4th valve is used only for notes below the 3-valve range on euphonium and basses. Slide trombone uses the standard positions.

## Files

| File | Job |
|---|---|
| `index.html` | Page layout and styles |
| `js/start.js`, `js/store.js` | Starting up, saving on the device, switching between screens |
| `js/home.js` | My music, the menus, the instrument and print sheets, the backup reminder |
| `js/files.js`, `js/scanning.js`, `js/photos.js` | Opening PDFs, MusicXML, scans and photos; sending and backing up |
| `js/score.js`, `js/play.js`, `js/wait.js` | The music on screen, playing it, and Wait for me |
| `js/band.js`, `js/choir.js` | Several parts, the Settings sheet, choir voices |
| `js/check.js`, `js/problems.js` | Checking and correcting notes, problem reports |
| `js/booklets.js`, `js/pocket.js` | Song booklets, pocket booklets |
| `js/print.js`, `js/audiofile.js` | Saving as PDF and as MP3 |
| `js/offline.js` | Working without internet, new versions |
| `app.js` | Only sends phones that still hold the old page to the new one |
| `vendor/` | Outside code kept with the app: pdf.js, pdf-lib, tesseract.js and the typeface |
| `_headers` | The site's security rules |
| `reader.js` | Reads notes from a PDF's drawing commands |
| `symbols.js` | Music symbol shapes for reading and drawing |
| `music.js` | Fingerings, repeats, MusicXML |
| `engrave.js` | Draws the notation |
| `instruments.js` | Instrument drawings and movement |
| `audio.js` | Sounds and timing |
| `samples/` | Recorded brass notes |

## Limits

- Scans and photographs of printed music are read too, less surely than PDFs from a notation program: doubtful bars are marked. Handwritten music cannot be read, and words on a photographed page (title, tempo, lyrics) are not.
- Tested with MuseScore and LilyPond PDFs, not with Sibelius or Finale exports.

## Credits

- Brass recordings: [tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments), trimmed and levelled
- Music symbols: Bravura and other SMuFL fonts (SIL Open Font License), and Emmentaler from LilyPond
- Libraries loaded from cdnjs: PDF.js and pdf-lib

## Full scores and bands

- Open a full score, a score with its parts, or choose several part files together. They play as one band on one clock.
- Tap the instrument's name to choose another player's part, or press **Band** to see every staff with a moving line.
- **Booklets**: open one PDF holding many songs. The app finds where each song starts, lets you check the list, asks once for the instrument, then reads the songs one by one. Search, tag, reorder, step to the next song, send the whole booklet, or save it as one fingered PDF with a contents page. Scanned pages are named and left out.
- **Photos and scans**: `scan.js` evens out the light, straightens the page, traces every staff and lays it flat. A small detector (`scan-model.js`, 110 KB) then finds the signs, and `reader.js` turns them into notes as it does for a PDF. It all runs on the phone, in a worker. The detector was trained on LilyPond pages redrawn in seven music fonts and spoiled like real prints, scans and photographs.
- **Problem reports** (in the menu): bars that do not add up, corrections, unknown signs, files that fail and app errors are noted on the device (`reports.js`). Nothing is sent until the player taps Send. `functions/api/report.js` puts sent reports into a private D1 database (binding `REPORTS`). `node tests/reports.js cases.json` replays corrected bars as tests; keep those files out of this repository. Reports carry pictures of the app and of the printed music. The branch `checks` holds all the reading tests, the training tools and `HOWTO.md`, the guide for working through reports.
- **My music** is the first screen: every song, booklet and pocket booklet, with search. **Add music** takes a photo or a file.
- **Settings** (right of the play bar) holds the metronome, count-in, fingerings, note names and size. **More settings** holds how the music looks. The key is in the menu, under the instrument, clef and tempo.
- **Wait for me** (in Settings, on trial) listens through the microphone and moves on at the right note, in any octave. The sound never leaves the device.
- **Your instrument** is the first tab of a piece with several parts. It carries the instrument's name, plays that part alone, and a second tap opens the list of instruments to choose from.
- **Band** plays the parts together and opens on the whole score. **Parts** turns each one on or off and sets its volume; the score follows the choice. **Fewer lines**, on a phone, keeps the player's own line and two others, larger. The button beside it shows the instruments playing. **Full screen** leaves only the score, Play and the way back.
- **Edit title and names** (in the menu, or tap the title) renames the piece and every part, on screen and in saved files.
- **Save as PDF with fingerings** (in the menu) sets this part, or every part, out afresh on A4: long rests gathered, lines and pages evenly filled, each part on its own page. Where the file was a PDF, the fingerings can go onto its own pages instead.
- **Save as audio** (in the menu) makes an MP3 of this part or the whole band, or a zip with one MP3 for each part, at any speed, with or without the metronome. The MP3 encoder is lamejs (LGPL, see `lamejs-LICENSE.txt`).
- **Loop**: press and hold a bar, then drag to the last one. With a mouse, just drag.
- **Zoom**: pinch the music with two fingers.
- **Send this score to another player** (in the menu) and **Back up all my music** (in the menu of My music) make a text file that holds the songs, booklets and pocket booklets with every correction. Open it in the app like any other score.
- **Checking**: the printed line and the line that was read share one scale, and each read note stands under its printed note (`follow` in `engrave.js`). On photos and scans, notes that were hard to read carry a ring until someone has looked at them. Raise `READER` in `js/booklets.js` when the reader gets better, so that booklets offer to be read again.
- **Speed**: PDFs are taken apart in a background worker (`pdfjs()` in `js/start.js`, with a way round for browsers that refuse it), each page only once, and the signs on a page are found once for all its parts. Phones with four cores read two photographs at a time.
- **Without internet**: after one visit with a connection, the website works offline. `sw.js` lists the files it keeps, so add any new file of the app there. When `index.html` and `js/` change together, give `data-v` in the page and `PAGE` in `js/start.js` the same new value, so that a half-finished update mends itself.
- Repeats, jumps, tempo marks and pauses found in any part apply to all parts.
- Full scores written at concert pitch are recognised by comparing the key signatures of the parts.
- Percussion staves are left out.

## Choir scores

A score for voices (two staves or four, with or without piano) opens "Who plays what?". Each voice is given to one or more instruments and transposed for the player. The key stays the choir's unless it is changed there. Two voices on one staff are separated by stem direction; a shared stem gives its top note to the upper voice and its bottom note to the lower.

## Instruments

Brass, French horn, saxophones, clarinets, flute and piccolo have fingerings. Drum kit, side drum, bass drum and cymbals light up as they are struck. Timpani, glockenspiel and other instruments play with note names only. Woodwind fingerings follow the basic charts of the Woodwind Fingering Guide (wfg.woodwind.org). Drum sounds are made in the browser.

## Name, logo and letters

The app is called NoteBook. The logo is the "Beamed pair" (the "oo" is two joined quavers), drawn in `index.html`; `favicon.svg`, `icon-192.png`, `icon-512.png`, `icon-mask.png` and `icon-apple.png` are its icons. All text is set in Inter, kept in `vendor/fonts`. The Besley and Figtree files stay there for one more release, for phones that still hold the page before this one.

## Writing music

`compose.js` holds the rules for notes and bars (every bar keeps its length, a change never alters how other notes sound); it has no screen and is tested with `write/rules.js` on the `checks` branch. `js/write.js` is the editor's screen, `js/musicxml.js` the export. The first change to an opened score keeps the original in `rec.orig`; pieces written in the app have `rec.made`.

## Colours

Taken from the AIC Voi Brass Band Manager and kept as variables at the top of `index.html`: white bars, near-black text, charcoal for what is selected and behind the instrument, brass red (`#E02424`) for actions and the note being played, warm greys for the rest. Gold is only for the brass itself and its pressed valves.

## Player bar and panels

Settings holds the metronome, the count-in and how the music looks. Parts, on the Band tab, holds each instrument: on or off, volume, sound, name, and whether it shows in the score. Choices about the screen are kept on the device; key, sounds and volumes are kept with each piece.
