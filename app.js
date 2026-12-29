// The chart, the buttons and the line that sweeps across.

const chart = document.getElementById("chart");
const line = document.getElementById("line");
const playButton = document.getElementById("play");
const clearButton = document.getElementById("clear");

// squares[row][column] is the button on the page.
const squares = [];

// song[row][column] is how many squares long the note starting there is.
// 0 means no note starts there.
const song = NOTES.map(() => Array(COLUMNS).fill(0));

let noteLength = LENGTHS[0].squares;
let beat = BEATS[0];

// The drums can play twice in every column, so the song counts in half columns.
const TICKS = 2;
const SECONDS_PER_TICK = SECONDS_PER_COLUMN / TICKS;

let playing = false;
let startTime = 0;     // when the line set off
let nextTick = 0;      // the next half column to send to the speaker (keeps counting up)
let shownStep = -1;    // the last column that lit up
let songVolume = null; // lets Stop silence the whole song at once
let timer = null;

// Finds the column where the note covering this square starts, or -1 if empty.
function findNote(row, column) {
  for (let start = column; start >= 0; start--) {
    if (song[row][start] > 0) return start + song[row][start] > column ? start : -1;
  }
  return -1;
}

// Makes one row of squares match the song.
function drawRow(row) {
  squares[row].forEach((square, column) => {
    const start = findNote(row, column);
    const on = start >= 0;
    square.setAttribute("aria-pressed", String(on));
    square.classList.toggle("joins-left", on && column > start);
    square.classList.toggle("joins-right", on && column < start + song[row][start] - 1);
  });
}

function buildChart() {
  chart.style.setProperty("--columns", COLUMNS);
  chart.style.setProperty("--rows", NOTES.length);

  NOTES.forEach((note, row) => {
    squares[row] = [];
    for (let column = 0; column < COLUMNS; column++) {
      const square = document.createElement("button");
      square.type = "button";
      square.className = "square";
      square.style.setProperty("--color", note.color);
      square.setAttribute("aria-label", `${note.name}, column ${column + 1}`);
      square.addEventListener("click", () => tapSquare(row, column));
      chart.append(square);
      squares[row][column] = square;
    }
    drawRow(row);
  });
}

// Adds a row of choices where one is always picked.
function buildPicker(id, choices, onPick) {
  const picker = document.getElementById(id);
  const buttons = choices.map((choice, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = choice.name;
    button.setAttribute("aria-pressed", String(index === 0));
    button.addEventListener("click", () => {
      buttons.forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
      onPick(choice);
    });
    picker.append(button);
    return button;
  });
}

async function tapSquare(row, column) {
  const start = findNote(row, column);
  let length = 0;
  if (start >= 0) {
    song[row][start] = 0; // tapping any part of a note removes it
  } else {
    // Make the note shorter if it would hit another note or the end.
    length = 1;
    while (length < noteLength && column + length < COLUMNS && !song[row][column + length]) {
      length++;
    }
    song[row][column] = length;
  }
  drawRow(row);

  await wakeAudio();
  // Let people hear the note they picked, unless the song is already playing.
  if (length && !playing) {
    playNote(NOTES[row].pitch, audio.currentTime, length * SECONDS_PER_COLUMN, speaker);
  }
}

// Timers in a browser are a little wobbly, so we look slightly ahead and
// give the speaker the exact time for each note. That keeps the beat steady.
function scheduleNotes() {
  while (startTime + nextTick * SECONDS_PER_TICK < audio.currentTime + 0.12) {
    const time = startTime + nextTick * SECONDS_PER_TICK;

    if (nextTick % TICKS === 0) {
      const column = (nextTick / TICKS) % COLUMNS;
      NOTES.forEach((note, row) => {
        const length = song[row][column];
        if (length) playNote(note.pitch, time, length * SECONDS_PER_COLUMN, songVolume);
      });
    }

    for (const [drum, pattern] of Object.entries(beat.drums)) {
      if (pattern[nextTick % pattern.length] === "x") DRUMS[drum](time, songVolume);
    }
    nextTick++;
  }
}

function moveLine() {
  if (!playing) return;
  const steps = Math.max(0, (audio.currentTime - startTime) / SECONDS_PER_COLUMN);
  line.style.left = `${((steps % COLUMNS) / COLUMNS) * 100}%`;

  const step = Math.floor(steps);
  if (step !== shownStep) {
    shownStep = step;
    // Light up every square of the notes the line is touching.
    squares.forEach((rowSquares, row) => {
      const touching = findNote(row, step % COLUMNS);
      rowSquares.forEach((square, column) => {
        square.classList.toggle("hit", touching >= 0 && findNote(row, column) === touching);
      });
    });
  }
  requestAnimationFrame(moveLine);
}

async function play() {
  playing = true;
  playButton.textContent = "Stop";
  playButton.classList.add("playing");
  await wakeAudio();
  // Stop may have been tapped, or Play tapped again, while sound was waking up.
  if (!playing || timer) return;

  songVolume = audio.createGain();
  songVolume.connect(speaker);
  startTime = audio.currentTime + 0.05;
  nextTick = 0;
  shownStep = -1;
  line.hidden = false;
  scheduleNotes();
  timer = setInterval(scheduleNotes, 25);
  moveLine();
}

function stop() {
  playing = false;
  playButton.textContent = "Play";
  playButton.classList.remove("playing");
  clearInterval(timer);
  timer = null;
  line.hidden = true;
  squares.flat().forEach((square) => square.classList.remove("hit"));
  if (songVolume) {
    songVolume.gain.setTargetAtTime(0, audio.currentTime, 0.02);
    songVolume = null;
  }
}

playButton.addEventListener("click", () => (playing ? stop() : play()));

clearButton.addEventListener("click", () => {
  stop();
  song.forEach((notes, row) => {
    notes.fill(0);
    drawRow(row);
  });
});

// Stop when someone switches apps or tabs.
document.addEventListener("visibilitychange", () => {
  if (document.hidden && playing) stop();
});

buildChart();
buildPicker("lengths", LENGTHS, (length) => {
  noteLength = length.squares;
});
buildPicker("beats", BEATS, (choice) => {
  beat = choice;
  // Start playing right away so people can hear the beat they picked.
  if (choice !== BEATS[0] && !playing) play();
});
