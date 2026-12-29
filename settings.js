// Start here to change the app!

// How many squares go across each part of the song.
const PART_COLUMNS = 8;

// The most parts a song can have. 4 parts of 8 makes 32 squares.
const MAX_PARTS = 4;

// How long the line spends on each column, in seconds. Smaller is faster.
const SECONDS_PER_COLUMN = 0.25;

// How long a note can last, counted in squares.
const LENGTHS = [
  { name: "Short", squares: 1 },
  { name: "Medium", squares: 2 },
  { name: "Long", squares: 4 },
];

// The instruments you can pick. "sound" matches a name in sounds.js, and
// "icon" is the little picture shown on the notes.
const SOUNDS = [
  { name: "Synth", sound: "synth", icon: "⚡" },
  { name: "Piano", sound: "piano", icon: "🎹" },
  { name: "Guitar", sound: "guitar", icon: "🎸" },
  { name: "Violin", sound: "violin", icon: "🎻" },
];

// One row for each note, from the top of the chart to the bottom.
// "pitch" is how fast the sound vibrates each second. Bigger is higher.
const NOTES = [
  { name: "High C", pitch: 523.25, color: "#ff4d8d" },
  { name: "B",      pitch: 493.88, color: "#ff6b4a" },
  { name: "A",      pitch: 440.0,  color: "#ffa62b" },
  { name: "G",      pitch: 392.0,  color: "#ffe14d" },
  { name: "F",      pitch: 349.23, color: "#6bf178" },
  { name: "E",      pitch: 329.63, color: "#2ce6d0" },
  { name: "D",      pitch: 293.66, color: "#4da6ff" },
  { name: "Low C",  pitch: 261.63, color: "#b07cff" },
];

// Drum beats. Each "x" is a hit and each "." is a rest.
// There are 16 spots, so every column on the chart gets two of them.
const BEATS = [
  { name: "None", drums: {} },
  {
    name: "Pop",
    drums: {
      kick:  "x.......x.x.....",
      snare: "....x.......x...",
      hat:   "x.x.x.x.x.x.x.x.",
    },
  },
  {
    name: "Hip-hop",
    drums: {
      kick: "x..x......x..x..",
      clap: "....x.......x...",
      hat:  "x.xxx.x.x.x.x.xx",
    },
  },
  {
    name: "Dance",
    drums: {
      kick:    "x...x...x...x...",
      clap:    "....x.......x...",
      hat:     "x..xx..xx..xx..x",
      openHat: "..x...x...x...x.",
    },
  },
];
