// The beat maker, where you build your own drum beat.

const beatBox = document.getElementById("beat-box");
const beatChart = document.getElementById("beat-chart");

// drumSquares[row][column] is the button on the page.
const drumSquares = DRUM_ROWS.map(({ name, drum, color }) => {
  const label = document.createElement("span");
  label.textContent = name;
  beatChart.append(label);

  return Array.from({ length: PART_COLUMNS }, (_, column) => {
    const square = document.createElement("button");
    square.type = "button";
    square.className = "drum-square";
    square.style.setProperty("--color", color);
    square.setAttribute("aria-label", `${name}, square ${column + 1}`);
    square.addEventListener("click", () => tapDrum(drum, column));
    beatChart.append(square);
    return square;
  });
});

function hasDrum(drum, column) {
  return myBeat.drums[drum]?.[column * TICKS] === "x";
}

function drawMyBeat() {
  DRUM_ROWS.forEach(({ drum }, row) => {
    drumSquares[row].forEach((square, column) => {
      square.setAttribute("aria-pressed", String(hasDrum(drum, column)));
    });
  });
}

// Writes the beat the same way as the ones in settings.js: "x" for a hit and
// "." for a rest, with two spots for every column.
async function tapDrum(drum, column) {
  const on = !hasDrum(drum, column);
  const spots = [...(myBeat.drums[drum] || ".".repeat(PART_COLUMNS * TICKS))];
  spots[column * TICKS] = on ? "x" : ".";
  myBeat.drums[drum] = spots.join("");
  drawMyBeat();

  await wakeAudio();
  if (on && !playing) DRUMS[drum](audio.currentTime, speaker);
}

// Swaps in a saved beat. Skips anything that doesn't make sense.
function loadMyBeat(drums) {
  myBeat.drums = {};
  DRUM_ROWS.forEach(({ drum }) => {
    const pattern = drums?.[drum];
    if (typeof pattern === "string" && /^[x.]+$/.test(pattern)
      && pattern.length === PART_COLUMNS * TICKS) myBeat.drums[drum] = pattern;
  });
  drawMyBeat();
}

function isMyBeatEmpty() {
  return !Object.values(myBeat.drums).some((pattern) => pattern.includes("x"));
}

// Shows where the song is. -1 means nowhere.
function markBeatColumn(playingColumn) {
  drumSquares.forEach((row) => row.forEach((square, column) => {
    square.classList.toggle("now-playing", column === playingColumn);
  }));
}

function openBeatBox() {
  drawMyBeat();
  beatBox.showModal();
}

document.getElementById("beat-close").addEventListener("click", () => beatBox.close());

document.getElementById("beat-clear").addEventListener("click", () => loadMyBeat({}));
