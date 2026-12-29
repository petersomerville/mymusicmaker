// The chart, the buttons and the line that sweeps across.

const chart = document.getElementById("chart");
const line = document.getElementById("line");
const playButton = document.getElementById("play");
const clearButton = document.getElementById("clear");

// squares[row][column] is the button on the page. It is "on" when pressed.
const squares = [];

let playing = false;
let startTime = 0;     // when the line set off
let nextStep = 0;      // the next column to send to the speaker (keeps counting up)
let shownStep = -1;    // the last column that lit up
let songVolume = null; // lets Stop silence the whole song at once
let timer = null;

function isOn(square) {
  return square.getAttribute("aria-pressed") === "true";
}

function setOn(square, on) {
  square.setAttribute("aria-pressed", String(on));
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
      setOn(square, false);
      square.addEventListener("click", () => tapSquare(square, note));
      chart.append(square);
      squares[row][column] = square;
    }
  });
}

async function tapSquare(square, note) {
  const on = !isOn(square);
  setOn(square, on);
  await wakeAudio();
  // Let people hear the note they picked, unless the song is already playing.
  if (on && !playing) playNote(note.pitch, audio.currentTime, speaker);
}

// Timers in a browser are a little wobbly, so we look slightly ahead and
// give the speaker the exact time for each note. That keeps the beat steady.
function scheduleNotes() {
  while (startTime + nextStep * SECONDS_PER_COLUMN < audio.currentTime + 0.12) {
    const time = startTime + nextStep * SECONDS_PER_COLUMN;
    const column = nextStep % COLUMNS;
    NOTES.forEach((note, row) => {
      if (isOn(squares[row][column])) playNote(note.pitch, time, songVolume);
    });
    nextStep++;
  }
}

function moveLine() {
  if (!playing) return;
  const steps = Math.max(0, (audio.currentTime - startTime) / SECONDS_PER_COLUMN);
  line.style.left = `${((steps % COLUMNS) / COLUMNS) * 100}%`;

  const step = Math.floor(steps);
  if (step !== shownStep) {
    shownStep = step;
    squares.forEach((row) => {
      row.forEach((square, column) => {
        square.classList.toggle("hit", column === step % COLUMNS && isOn(square));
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
  nextStep = 0;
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
  squares.flat().forEach((square) => setOn(square, false));
});

// Stop when someone switches apps or tabs.
document.addEventListener("visibilitychange", () => {
  if (document.hidden && playing) stop();
});

buildChart();
