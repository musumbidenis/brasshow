# Brass Play-Along

Open a PDF part for trumpet/cornet, slide trombone, valve trombone or tuba. The app reads the notes, adds fingerings and plays the music while the valves or slide move.

It runs entirely in the browser. There is no build step and no server, and scores stay on the user's device.

## Live site

https://brasshow.pages.dev (Cloudflare Pages). Every push to `main` goes live by itself.

To run it on a computer: `python3 -m http.server`, then open `http://localhost:8000`.

## Markings

Read from the PDF or MusicXML, shown on screen and followed in playback: dynamics, hairpins, cresc./dim., accents, marcato, staccato, tenuto, slurs, fermatas, breath marks, rit./accel./a tempo, metronome changes, repeats, endings, D.C., D.S., Fine and Coda.

## Fingering systems

| System | Open | F | Use for |
|---|---|---|---|
| Printed C = open (default for valves) | C, G | 1 | Parts written for B♭ instruments |
| Concert pitch | B♭, F | open | Parts written in concert pitch |

## Files

| File | Job |
|---|---|
| `index.html` | Page layout and styles |
| `app.js` | Opening files, checking notes, playback, saving the PDF |
| `reader.js` | Reads notes from a PDF's drawing commands |
| `symbols.js` | Music symbol shapes for reading and drawing |
| `music.js` | Fingerings, repeats, MusicXML |
| `engrave.js` | Draws the notation |
| `instruments.js` | Instrument drawings and movement |
| `audio.js` | Sounds and timing |
| `samples/` | Recorded brass notes |

## Limits

- Scanned or photographed scores cannot be read. Use MusicXML.
- Tested with MuseScore and LilyPond PDFs, not with Sibelius or Finale exports.

## Credits

- Brass recordings: [tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments), trimmed and levelled
- Music symbols: Bravura and other SMuFL fonts (SIL Open Font License), and Emmentaler from LilyPond
- Libraries loaded from cdnjs: PDF.js and pdf-lib
