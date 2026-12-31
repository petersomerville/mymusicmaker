// The chart, the buttons and the line that sweeps across.

const chartWindow = document.getElementById("window"); // the part of the chart you can see
const chart = document.getElementById("chart");
const line = document.getElementById("line");
const playButton = document.getElementById("play");
const playButtons = [playButton, document.getElementById("beat-play")];
const speedSlider = document.getElementById("speed");
const clearButton = document.getElementById("clear");

// squares[row][column] is the button on the page.
const squares = [];

// song[row][column] is how many squares long the note starting there is.
// 0 means no note starts there. There is always room for the longest song, so
// notes in a part you remove come back if you add it again.
const MAX_COLUMNS = PART_COLUMNS * MAX_PARTS;
const song = NOTES.map(() => Array(MAX_COLUMNS).fill(0));

// noteSounds[row][column] is the instrument for the note starting there.
const noteSounds = NOTES.map(() => Array(MAX_COLUMNS).fill(SOUNDS[0].sound));

let parts = 1;
const LONGEST = Math.max(...LENGTHS.map((length) => length.squares));
let columns = PART_COLUMNS; // how many columns the song has right now
const partButtons = [];
const partNumbers = document.createElement("div"); // the strip of part numbers
let shownPart = -1;     // the number the strip last moved to
let chosenPart = 0;     // the part you last tapped
let gliding = false;    // true while the chart slides over to the chosen part
let addPartButton;
let copyPartButton;
let removePartButton;

let noteLength = LENGTHS[0].squares;
let beat = BEATS[0];
const myBeat = { name: "Mine", drums: {} }; // the beat you make yourself
const ALL_BEATS = [...BEATS, myBeat];
let instrument = SOUNDS[0].sound; // the instrument for the next note you add

// The drums can play twice in every column, so the song counts in half columns.
const TICKS = 2;

let speed = SPEED.normal;
let secondsPerColumn = 60 / speed / 2;

let playing = false;
let startTime = 0;     // when the line set off
let nextTick = 0;      // the next half column to send to the speaker (keeps counting up)
let shownStep = -1;    // the last column that lit up
let songVolume = null; // lets Stop silence the whole song at once
let timer = null;
let hitSquares = [];   // the squares that are lit up right now
let following = true;  // whether the chart moves along with the line

// Finds the column where the note covering this square starts, or -1 if empty.
function findNote(row, column) {
  for (let start = column; start >= 0 && start > column - LONGEST; start--) {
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
    square.classList.toggle("joins-right", on && column < Math.min(start + song[row][start], columns) - 1);

    // Show the instrument on the first square of the note.
    const sound = on && SOUNDS.find((choice) => choice.sound === noteSounds[row][start]);
    square.dataset.icon = on && column === start ? sound.icon : "";
    if (on) square.setAttribute("aria-description", sound.name);
    else square.removeAttribute("aria-description");
  });
}

function buildChart() {
  chart.style.setProperty("--rows", NOTES.length);

  NOTES.forEach((note, row) => {
    squares[row] = [];
    for (let column = 0; column < MAX_COLUMNS; column++) {
      const square = document.createElement("button");
      square.type = "button";
      square.className = "square";
      if (column % PART_COLUMNS === 0) square.classList.add("part-start");
      square.style.setProperty("--color", note.color);
      square.setAttribute("aria-label", `${note.name}, column ${column + 1}`);
      square.addEventListener("click", () => tapSquare(row, column));
      chart.append(square);
      squares[row][column] = square;
    }
    drawRow(row);
  });
}

// Adds the numbered part buttons, then the buttons to add or remove a part.
function buildParts() {
  const picker = document.getElementById("parts");
  partNumbers.id = "part-numbers";
  picker.append(partNumbers);
  const addButton = (place, text, label, onTap) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.setAttribute("aria-label", label);
    button.addEventListener("click", onTap);
    place.append(button);
    return button;
  };

  for (let part = 0; part < MAX_PARTS; part++) {
    partButtons.push(addButton(partNumbers, part + 1, `Go to part ${part + 1}`, () => {
      choosePart(part);
    }));
  }
  addPartButton = addButton(picker, "+", "Add a part", () => {
    changeParts(parts + 1);
    choosePart(parts - 1);
  });
  removePartButton = addButton(picker, "\u2212", "Remove the last part", () => changeParts(parts - 1));
  copyPartButton = addButton(picker, "Copy", "Copy", () => copyPart(currentPart()));
  copyPartButton.className = "copy-part";
  changeParts(1);
}

// Goes to a part, and stays there even if the song is playing.
function choosePart(part) {
  chosenPart = part;
  following = false;
  gliding = !isPartVisible(part);
  showPart(part, "smooth");
  markVisibleParts();
}

// The part you're working on: the last one you tapped, or if you can't see that
// one any more, the first one you can see.
function currentPart() {
  if (chosenPart < parts && (gliding || isPartVisible(chosenPart))) return chosenPart;
  for (let part = 0; part < parts; part++) {
    if (isPartVisible(part)) return part;
  }
  return Math.min(chosenPart, parts - 1);
}

function labelCopyButton() {
  const number = currentPart() + 1;
  copyPartButton.textContent = `Copy ${number}`;
  copyPartButton.setAttribute("aria-label", `Copy part ${number} to the end of the song`);
}

// Adds a new part at the end with the same notes as another part.
function copyPart(part) {
  if (parts === MAX_PARTS) return;
  const from = part * PART_COLUMNS;
  const to = columns;
  song.forEach((lengths, row) => {
    // A note just before the new part must stop where the new part starts.
    const before = findNote(row, to - 1);
    if (before >= 0) lengths[before] = Math.min(lengths[before], to - before);

    for (let i = 0; i < PART_COLUMNS; i++) {
      // Notes stop at the end of the copy, even if they used to go further.
      lengths[to + i] = Math.min(lengths[from + i], PART_COLUMNS - i);
      noteSounds[row][to + i] = noteSounds[row][from + i];
    }
  });
  changeParts(parts + 1);
  choosePart(parts - 1);
}

// Sets how many parts the song has, and redraws the chart to match.
function changeParts(count) {
  parts = count;
  columns = parts * PART_COLUMNS;
  chart.style.setProperty("--columns", columns);
  chartWindow.style.setProperty("--parts", parts);
  squares.forEach((rowSquares, row) => {
    rowSquares.forEach((square, column) => { square.hidden = column >= columns; });
    drawRow(row);
  });
  partButtons.forEach((button, part) => { button.hidden = part >= parts; });
  addPartButton.disabled = parts === MAX_PARTS;
  copyPartButton.disabled = parts === MAX_PARTS;
  removePartButton.disabled = parts === 1;
  markVisibleParts();
}

function isPartVisible(part) {
  const width = chart.clientWidth / parts;
  const left = part * width - chartWindow.scrollLeft;
  // Allow a little wiggle room for rounding.
  return left > -width / 4 && left + width < chartWindow.clientWidth + width / 4;
}

function showPart(part, behavior) {
  if (isPartVisible(part)) return;
  chartWindow.scrollTo({ left: (part * chart.clientWidth) / parts, behavior });
}

// Lights up the number of every part you can see.
function markVisibleParts() {
  if (isPartVisible(chosenPart)) gliding = false;
  partButtons.forEach((button, part) => {
    button.setAttribute("aria-pressed", String(part < parts && isPartVisible(part)));
  });

  labelCopyButton();

  // Slide the strip of numbers so the part you're working on is in the middle.
  const current = currentPart();
  if (current === shownPart) return;
  shownPart = current;
  const button = partButtons[current];
  partNumbers.scrollLeft = button.offsetLeft - (partNumbers.clientWidth - button.offsetWidth) / 2;
}

// Adds a row of choices where one is always picked.
// Gives back a function that shows a different choice as picked.
function buildPicker(id, choices, onPick) {
  const picker = document.getElementById(id);
  const show = (picked) => {
    buttons.forEach((button, index) => {
      button.setAttribute("aria-pressed", String(choices[index] === picked));
    });
  };
  const buttons = choices.map((choice) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = choice.name;
    button.addEventListener("click", () => {
      show(choice);
      onPick(choice);
    });
    picker.append(button);
    return button;
  });
  show(choices[0]);
  return show;
}

async function tapSquare(row, column) {
  const start = findNote(row, column);
  let length = 0;
  if (start >= 0) {
    song[row][start] = 0; // tapping any part of a note removes it
  } else {
    // Make the note shorter if it would hit another note or the end.
    length = 1;
    while (length < noteLength && column + length < columns && !song[row][column + length]) {
      length++;
    }
    song[row][column] = length;
    noteSounds[row][column] = instrument;
  }
  drawRow(row);
  chosenPart = Math.floor(column / PART_COLUMNS);
  labelCopyButton();

  await wakeAudio();
  await soundReady(noteSounds[row][column]);
  // Let people hear the note they picked, unless the song is already playing.
  if (length && !playing) {
    playNote(NOTES[row].pitch, audio.currentTime, length * secondsPerColumn, speaker, instrument);
  }
}

// Timers in a browser are a little wobbly, so we look slightly ahead and
// give the speaker the exact time for each note. That keeps the beat steady.
function scheduleNotes() {
  const secondsPerTick = secondsPerColumn / TICKS;
  while (startTime + nextTick * secondsPerTick < audio.currentTime + 0.12) {
    const time = startTime + nextTick * secondsPerTick;

    if (nextTick % TICKS === 0) {
      const column = (nextTick / TICKS) % columns;
      NOTES.forEach((note, row) => {
        const length = song[row][column];
        if (!length) return;
        const squaresLeft = Math.min(length, columns - column);
        playNote(note.pitch, time, squaresLeft * secondsPerColumn, songVolume, noteSounds[row][column]);
      });
    }

    for (const [drum, pattern] of Object.entries(beat.drums)) {
      if (pattern[nextTick % pattern.length] === "x") DRUMS[drum](time, songVolume);
    }
    nextTick++;
  }
}

function changeSpeed(newSpeed) {
  speed = Math.min(SPEED.fastest, Math.max(SPEED.slowest, Number(newSpeed) || SPEED.normal));
  const newSeconds = 60 / speed / 2;
  if (playing && audio) {
    // Keep the line in the same place, and only change how fast it moves.
    const steps = (audio.currentTime - startTime) / secondsPerColumn;
    startTime = audio.currentTime - steps * newSeconds;
  }
  secondsPerColumn = newSeconds;
  speedSlider.value = speed;
  speedSlider.setAttribute("aria-valuetext", `${speed} beats per minute`);
}

function moveLine() {
  if (!playing) return;
  const steps = Math.max(0, (audio.currentTime - startTime) / secondsPerColumn);
  // Sliding it with "transform" is less work for the phone than changing "left".
  line.style.transform = `translateX(${((steps % columns) / columns) * chart.clientWidth}px)`;

  const step = Math.floor(steps);
  if (step !== shownStep) {
    shownStep = step;
    markBeatColumn(step % PART_COLUMNS);
    const playingPart = Math.floor((step % columns) / PART_COLUMNS);
    if (following) showPart(playingPart, "instant");
    partButtons.forEach((button, part) => {
      button.classList.toggle("now-playing", part === playingPart);
    });

    // Light up every square of the notes the line is touching.
    const touching = squares.flatMap((rowSquares, row) => {
      const start = findNote(row, step % columns);
      return start < 0 ? [] : rowSquares.slice(start, start + song[row][start]);
    });
    hitSquares.filter((square) => !touching.includes(square))
      .forEach((square) => square.classList.remove("hit"));
    touching.forEach((square) => square.classList.add("hit"));
    hitSquares = touching;
  }
  requestAnimationFrame(moveLine);
}

// Makes the Play buttons say Play or Stop.
function showPlaying() {
  playButtons.forEach((button) => {
    button.textContent = playing ? "Stop" : "Play";
    button.classList.toggle("playing", playing);
  });
}

async function play() {
  playing = true;
  following = true;
  gliding = false;
  showPlaying();
  await wakeAudio();
  // Wait for the instruments that have to load.
  const used = new Set(noteSounds.flatMap((row, r) => row.filter((_, c) => song[r][c] && c < columns)));
  await Promise.all([...used].map(soundReady));
  // Stop may have been tapped, or Play tapped again, while sound was waking up.
  if (!playing || timer) return;

  // Get every note ready before the line starts moving.
  song.forEach((lengths, row) => lengths.forEach((length, column) => {
    if (length && column < columns) prepareNote(noteSounds[row][column], NOTES[row].pitch);
  }));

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
  showPlaying();
  markBeatColumn(-1);
  clearInterval(timer);
  timer = null;
  line.hidden = true;
  hitSquares.forEach((square) => square.classList.remove("hit"));
  hitSquares = [];
  partButtons.forEach((button) => button.classList.remove("now-playing"));
  if (songVolume) {
    songVolume.gain.setTargetAtTime(0, audio.currentTime, 0.02);
    songVolume = null;
  }
}

playButtons.forEach((button) => {
  button.addEventListener("click", () => (playing ? stop() : play()));
});

speedSlider.min = SPEED.slowest;
speedSlider.max = SPEED.fastest;
speedSlider.addEventListener("input", () => changeSpeed(speedSlider.value));
changeSpeed(SPEED.normal);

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

// Once someone touches the chart, stop moving it so they can work on that part.
// Pressing Play again makes it follow the line again.
["pointerdown", "wheel"].forEach((action) => {
  chartWindow.addEventListener(action, () => {
    following = false;
    gliding = false;
  }, { passive: true });
});
chartWindow.addEventListener("scroll", markVisibleParts);
window.addEventListener("resize", markVisibleParts);

buildChart();
buildParts();
buildPicker("lengths", LENGTHS, (length) => {
  noteLength = length.squares;
});
const showBeat = buildPicker("beats", ALL_BEATS, (choice) => {
  beat = choice;
  if (choice === myBeat) {
    openBeatBox();
    return;
  }
  // Start playing right away so people can hear the beat they picked.
  if (choice !== BEATS[0] && !playing) play();
});
