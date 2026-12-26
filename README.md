# Brass Play-Along

Open a PDF part for trumpet/cornet, slide trombone, valve trombone or tuba. The app reads the notes, adds fingerings and plays the music while the valves or slide move.

It runs entirely in the browser. There is no build step and no server, and scores stay on the user's device.

## Put it online with GitHub Pages

1. Settings > Pages
2. Source: Deploy from a branch
3. Branch: `main`, folder `/ (root)`, then Save

The address will be `https://musumbidenis.github.io/brasshow/`.

To run it on a computer: `python3 -m http.server`, then open `http://localhost:8000`.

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
- D.C., D.S. and Coda jumps are not followed.
- Tested with MuseScore and LilyPond PDFs, not with Sibelius or Finale exports.

## Credits

- Brass recordings: [tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments), trimmed and levelled
- Music symbols: Bravura and other SMuFL fonts (SIL Open Font License), and Emmentaler from LilyPond
- Libraries loaded from cdnjs: PDF.js and pdf-lib
