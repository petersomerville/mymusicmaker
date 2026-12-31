// Saves songs on this phone or computer, and opens them again.

const SONGS_KEY = "mymusicmaker.songs"; // the list of saved songs
const DRAFT_KEY = "mymusicmaker.draft"; // the tune on the chart right now

const songBox = document.getElementById("song-box");
const songName = document.getElementById("song-name");
const songMessage = document.getElementById("song-message");
const songList = document.getElementById("song-list");
const saveButton = document.getElementById("song-save");

let openName = ""; // the name of the saved song on the chart, if there is one

// The browser may be out of room or have saving turned off, so check for that.
function readSaved(key, ifMissing) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? ifMissing;
  } catch {
    return ifMissing;
  }
}

function writeSaved(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function readSongs() {
  const songs = readSaved(SONGS_KEY, []);
  return Array.isArray(songs) ? songs.filter((saved) => saved && saved.name && Array.isArray(saved.notes)) : [];
}

// Turns the chart into something we can save. Each note is
// [note name, column, how many squares long, instrument].
function packSong(name) {
  const notes = [];
  song.forEach((lengths, row) => {
    lengths.forEach((length, column) => {
      if (length && column < columns) {
        notes.push([NOTES[row].name, column, length, noteSounds[row][column]]);
      }
    });
  });
  return { name, parts, sound: instrument, beat: beat.name, speed, myBeat: { ...myBeat.drums }, notes };
}

function findSound(name) {
  return SOUNDS.find((choice) => choice.sound === name) || SOUNDS[0];
}

// Puts a saved song back on the chart. Skips anything that doesn't fit.
function unpackSong(saved) {
  stop();
  song.forEach((lengths) => lengths.fill(0));
  for (const [noteName, column, length, noteSound] of Array.isArray(saved.notes) ? saved.notes : []) {
    const row = NOTES.findIndex((note) => note.name === noteName);
    if (row >= 0 && column >= 0 && column < MAX_COLUMNS && length > 0) {
      song[row][column] = Math.min(length, LONGEST);
      // Older songs had one instrument for every note, saved in "sound".
      noteSounds[row][column] = findSound(noteSound || saved.sound).sound;
    }
  }

  const soundsInSong = packSong("").notes.map((note) => findSound(note[3]));
  useSongSounds(findSound(saved.sound), soundsInSong);
  loadMyBeat(saved.myBeat);
  beat = ALL_BEATS.find((choice) => choice.name === saved.beat) || BEATS[0];
  showBeat(beat);
  changeSpeed(saved.speed); // older songs don't have a speed, so they play at the normal one

  changeParts(Math.min(MAX_PARTS, Math.max(1, Math.floor(saved.parts) || 1)));
  chartWindow.scrollLeft = 0;
  chosenPart = 0;
  gliding = false;
  markVisibleParts();
  openName = saved.name || "";
}

// Everything you can hear in a song, for checking if two songs are the same.
function describeSong(saved) {
  const notes = saved.notes.map(([note, column, length, sound]) => [note, column, length, sound || saved.sound]);
  const drums = DRUM_ROWS.map(({ drum }) => {
    const pattern = saved.beat === myBeat.name && saved.myBeat?.[drum];
    return pattern && pattern.includes("x") ? pattern : "";
  });
  return JSON.stringify([saved.parts, saved.beat, saved.speed || SPEED.normal, drums, notes]);
}

// True if there are notes, or a beat you made, that would be lost.
function hasUnsavedNotes() {
  const now = packSong(openName);
  if (!now.notes.length && (beat !== myBeat || isMyBeatEmpty())) return false;
  const saved = readSongs().find((other) => other.name === openName);
  return !saved || describeSong(saved) !== describeSong(now);
}

// For taps that can't be undone: the first tap asks, the second tap does it.
let asking = null; // the button that is asking right now
function stopAsking() {
  if (asking) asking.button.textContent = asking.text;
  asking = null;
}

function askFirst(button, question, message) {
  if (asking && asking.button === button) {
    stopAsking();
    return true;
  }
  stopAsking();
  asking = { button, text: button.textContent };
  button.textContent = question;
  songMessage.textContent = message;
  return false;
}

function drawSongList() {
  const songs = readSongs();
  songList.replaceChildren(...songs.map((saved) => {
    const item = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = saved.name;

    const open = document.createElement("button");
    open.type = "button";
    open.className = "song-open";
    open.textContent = "Open";
    open.setAttribute("aria-description", saved.name);
    open.addEventListener("click", () => {
      if (hasUnsavedNotes() && !askFirst(open, "Open anyway", "The tune on your chart isn't saved yet.")) return;
      unpackSong(saved);
      songBox.close();
    });

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "song-delete";
    remove.textContent = "Delete";
    remove.setAttribute("aria-description", saved.name);
    remove.addEventListener("click", () => {
      if (!askFirst(remove, "Really?", `Delete "${saved.name}" forever?`)) return;
      const kept = readSongs().filter((other) => other.name !== saved.name);
      if (writeSaved(SONGS_KEY, kept)) songMessage.textContent = `Deleted "${saved.name}".`;
      drawSongList();
    });

    item.append(name, open, remove);
    return item;
  }));
}

document.getElementById("songs").addEventListener("click", () => {
  stopAsking();
  songName.value = openName;
  songMessage.textContent = readSongs().length ? "" : "Name your tune and save it here.";
  drawSongList();
  songBox.showModal();
});

document.getElementById("song-close").addEventListener("click", () => songBox.close());

songName.addEventListener("input", stopAsking);

document.getElementById("song-form").addEventListener("submit", (event) => {
  event.preventDefault(); // stay on this page
  const name = songName.value.trim();
  if (!name) {
    songMessage.textContent = "Give your song a name first.";
    songName.focus();
    return;
  }

  const songs = readSongs();
  const spot = songs.findIndex((saved) => saved.name === name);
  // Don't cover up a different song that has the same name.
  if (spot >= 0 && name !== openName
    && !askFirst(saveButton, "Replace", `You already have a song called "${name}".`)) return;

  const packed = packSong(name);
  if (spot >= 0) songs[spot] = packed;
  else songs.unshift(packed);

  if (!writeSaved(SONGS_KEY, songs)) {
    songMessage.textContent = "Sorry, this browser wouldn't save your song.";
    return;
  }
  openName = name;
  writeSaved(DRAFT_KEY, packSong(openName));
  songName.blur(); // puts the phone's keyboard away
  songMessage.textContent = `Saved "${name}"!`;
  drawSongList();
});

// After Clear you're starting a new song, not changing the old one.
clearButton.addEventListener("click", () => { openName = ""; });

// Remember the chart after every tap, so a refresh doesn't lose it.
["click", "change"].forEach((action) => {
  document.addEventListener(action, () => writeSaved(DRAFT_KEY, packSong(openName)));
});

const draft = readSaved(DRAFT_KEY, null);
if (draft) unpackSong(draft);
