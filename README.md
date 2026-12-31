# MyMusicMaker

Make your own music on a phone or a laptop. Tap squares on the chart to add notes, press Play, and a line sweeps across and plays them in a loop. Higher rows play higher notes.

Songs start with 8 squares. Press + to add more parts, up to 128 squares, and swipe or tap a part number to move between them. Copy adds a copy of the part you are working on to the end of the song.

Tap Songs to name your tune, save it, and open it again later. Songs are saved only on the phone or computer you made them on.

Pick a sound before you add a note, and tap More to see them all: synth, piano, guitar, violin, trumpet, bass and marimba. Each note keeps its own instrument, so you can mix them in one song.

In the same place you can record your own sounds with the microphone, name them, and use them like any other instrument. Recordings stay on your phone or computer and are never uploaded.

Pick Short, Medium or Long before you tap to choose how long a note lasts. Pick a drum beat to play along with your tune, or pick Mine to make your own. The Speed slider goes from slow (turtle) to fast (rabbit).

Designed and built by an uncle and niece team.

## How it's made

Plain HTML, CSS and JavaScript, with no build step. Open `index.html` in a browser to play.

- `settings.js`: the notes, colors, speed, number of parts, instruments, note lengths and drum beats. **Start here to change the app.**
- `sounds.js`: makes the instruments and drums
- `recordings/`: five notes from a real violin
- `app.js`: the chart, the buttons and the moving line
- `sound-screen.js`: picking a sound, and the screen with all of them
- `recorder.js`: records your own sounds and keeps the list of them
- `storage.js`: saves things on your phone or computer
- `beat.js`: the beat maker
- `songs.js`: saves songs and opens them again
- `index.html` and `style.css`: the page and how it looks
- `manifest.json` and the `icon` files: the icon when you add the app to your home screen

## Ideas for later

1. Share a song with a link

## Credits

The violin recordings are from [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) by Versilian Studios, recorded by Sam Gossner and Simon Dalzell. They are free for anyone to use ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)). We trimmed and tuned them.
