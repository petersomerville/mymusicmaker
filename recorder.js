// Recording your own sounds with the microphone, and keeping a list of them.

const RECORDINGS_KEY = "mymusicmaker.recordings"; // the list of names and pictures
const WAVE_RATE = 44100; // how many numbers make one second of sound

const recordBox = document.getElementById("record-box");
const recordTitle = document.getElementById("record-title");
const recordStart = document.getElementById("record-start");
const recordButton = document.getElementById("record-button");
const recordBar = document.getElementById("record-bar");
const recordMessage = document.getElementById("record-message");
const recordForm = document.getElementById("record-form");
const recordName = document.getElementById("record-name");
const recordPictures = document.getElementById("record-pictures");
const recordWhole = document.getElementById("record-whole");
const recordAgain = document.getElementById("record-again");
const recordDelete = document.getElementById("record-delete");
const recordSave = document.getElementById("record-save");
const recordingList = document.getElementById("recording-list");
const soundMessage = document.getElementById("sound-message");

const waves = {};       // the sound of each recording, ready to play
let microphone = null;  // what's listening right now, if anything
let visit = 0;          // goes up each time we stop, so late answers get ignored
let take = null;        // the new sound you're naming: { wave, pitch }
let editing = null;     // the saved sound you're changing, if you are
let picture = RECORDING_PICTURES[0];

// ---- Your list of recordings ----

function readRecordings() {
  const list = readSaved(RECORDINGS_KEY, []);
  return Array.isArray(list) ? list.filter((mine) => mine && mine.sound && mine.name && mine.pitch > 0) : [];
}

// Turns the numbers of a sound into something the browser can play.
function makeBuffer(wave) {
  const buffer = new AudioBuffer({ length: wave.length, numberOfChannels: 1, sampleRate: WAVE_RATE });
  buffer.copyToChannel(wave, 0);
  return buffer;
}

// Makes a recording work just like the other instruments.
function addToSounds(mine) {
  const choice = { ...mine, recorded: true };
  SOUNDS.push(choice);
  LOADERS[mine.sound] = async () => {
    if (waves[mine.sound]) return;
    const small = await readAudio(mine.sound);
    if (!small) throw new Error("This recording is missing");
    waves[mine.sound] = makeBuffer(Float32Array.from(small, (value) => value / 32767));
  };
  INSTRUMENTS[mine.sound] = (pitch, time, seconds, output) => {
    const buffer = waves[mine.sound];
    if (buffer) playWave(buffer, pitch / choice.pitch, time, choice.whole ? Infinity : seconds, output);
    else INSTRUMENTS.synth(pitch, time, seconds, output);
  };
  return choice;
}

// Playing a recording faster makes it higher, and slower makes it lower.
function playWave(buffer, rate, time, seconds, output) {
  const volume = audio.createGain();
  volume.connect(output);
  const player = audio.createBufferSource();
  player.buffer = buffer;
  player.playbackRate.value = rate;
  player.connect(volume);
  player.start(time);
  if (seconds < buffer.duration / rate) {
    volume.gain.setValueAtTime(1, time);
    volume.gain.setValueAtTime(1, time + seconds);
    volume.gain.linearRampToValueAtTime(0, time + seconds + 0.08);
    player.stop(time + seconds + 0.08);
  }
  return player;
}

function drawRecordings() {
  const mine = SOUNDS.filter((choice) => choice.recorded);
  recordingList.replaceChildren(...mine.map((choice) => {
    const item = document.createElement("li");
    const pick = document.createElement("button");
    pick.type = "button";
    pick.className = "recording-pick";
    pick.textContent = `${choice.icon} ${choice.name}`;
    pick.setAttribute("aria-pressed", String(choice.sound === instrument));
    pick.addEventListener("click", () => pickSound(choice));

    const edit = document.createElement("button");
    edit.type = "button";
    edit.textContent = "Edit";
    edit.setAttribute("aria-label", `Edit ${choice.name}`);
    edit.addEventListener("click", () => openRecordBox(choice));
    item.append(pick, edit);
    return item;
  }));
}

// ---- Cleaning up a new recording ----

// How loud a sound is, checked 200 times a second.
function measureLoudness(wave) {
  const size = Math.round(WAVE_RATE / 200);
  return Array.from({ length: Math.floor(wave.length / size) }, (_, spot) => {
    let total = 0;
    for (let i = spot * size; i < (spot + 1) * size; i++) total += wave[i] * wave[i];
    return Math.sqrt(total / size);
  });
}

// Cuts off the quiet bits at both ends and makes every recording about as
// loud as the other instruments. Gives back null if there's nothing to hear.
function tidyWave(wave) {
  const loudness = measureLoudness(wave);
  const loudest = loudness.reduce((most, value) => Math.max(most, value), 0);
  if (loudest < 0.004) return null;

  const size = Math.round(WAVE_RATE / 200);
  const first = loudness.findIndex((value) => value > loudest * 0.1);
  const last = loudness.findLastIndex((value) => value > loudest * 0.05);
  const tidy = wave.slice(Math.max(0, first - 1) * size, Math.min(loudness.length, last + 8) * size);

  const parts = measureLoudness(tidy).filter((value) => value > loudest * 0.2);
  const usual = Math.sqrt(parts.reduce((sum, value) => sum + value * value, 0) / parts.length);
  const peak = tidy.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  const louder = Math.min(0.14 / usual, 0.85 / peak);
  const fadeIn = WAVE_RATE * 0.003;
  const fadeOut = WAVE_RATE * 0.03;
  return tidy.map((value, i) => value * louder
    * Math.min(1, i / fadeIn) * Math.min(1, (tidy.length - 1 - i) / fadeOut));
}

// Works out which note you sang. A note is a shape that repeats, so slide the
// sound along itself and see how far it goes before it matches again.
function findPitch(wave) {
  const rate = WAVE_RATE / 2;
  const half = Float32Array.from({ length: Math.floor(wave.length / 2) }, (_, i) => (wave[2 * i] + wave[2 * i + 1]) / 2);
  const size = 1024;
  const shortest = Math.floor(rate / 1100);
  const longest = Math.ceil(rate / 70);
  const found = [];
  let checked = 0;

  for (let start = 0; start + size + longest + 1 < half.length; start += size) {
    let energy = 0;
    for (let i = start; i < start + size; i++) energy += half[i] * half[i];
    if (Math.sqrt(energy / size) < 0.03) continue; // too quiet to tell
    checked++;

    const match = new Float32Array(longest + 2);
    for (let shift = shortest - 1; shift <= longest + 1; shift++) {
      let same = 0;
      let total = 0;
      for (let i = start; i < start + size; i++) {
        same += half[i] * half[i + shift];
        total += half[i] * half[i] + half[i + shift] * half[i + shift];
      }
      match[shift] = (2 * same) / total;
    }
    // Take the first good match. Later ones are just the shape repeating again.
    const peaks = [];
    for (let shift = shortest; shift <= longest; shift++) {
      if (match[shift] > match[shift - 1] && match[shift] >= match[shift + 1]) peaks.push(shift);
    }
    const best = Math.max(0, ...peaks.map((shift) => match[shift]));
    if (best < 0.8) continue; // more of a noise than a note
    const shift = peaks.find((spot) => match[spot] > best * 0.93);
    // The true top is usually between two spots.
    const [before, top, after] = [match[shift - 1], match[shift], match[shift + 1]];
    found.push(rate / (shift + (before - after) / (2 * (before - 2 * top + after))));
  }

  if (!found.length || found.length < checked * 0.3) return { pitch: null, steady: false };
  found.sort((a, b) => a - b);
  const pitch = found[Math.floor(found.length / 2)];
  const close = found.filter((other) => Math.abs(Math.log2(other / pitch)) < 1 / 12);
  return { pitch, steady: close.length > checked * 0.7 };
}

// Moves a pitch up or down by whole octaves until it's on the chart. It's
// still the same note, and the sound won't have to change speed too much.
function moveToChart(pitch) {
  if (!pitch) return NOTES[3].pitch; // claps and barks sound normal on this row
  const low = NOTES.at(-1).pitch;
  return pitch * 2 ** Math.ceil(Math.log2(low / pitch) - 0.01);
}

// ---- The microphone ----

// Stops listening and lets go of the microphone.
function closeMicrophone() {
  visit++;
  if (microphone) {
    clearTimeout(microphone.timer);
    microphone.stream.getTracks().forEach((track) => track.stop());
    microphone = null;
    // Back to playing out loud, even when an iPhone is on silent.
    if (navigator.audioSession) navigator.audioSession.type = "playback";
  }
  recordButton.disabled = false;
  recordButton.textContent = "Record";
  recordButton.classList.remove("recording");
  recordBar.classList.remove("recording");
}

async function startRecording() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    recordMessage.textContent = "This browser can't record. Try opening the app in Safari or Chrome.";
    return;
  }
  closeMicrophone();
  const thisVisit = visit;
  recordButton.disabled = true;
  recordMessage.textContent = "If your browser asks to use the microphone, say yes.";

  // Recording changes how a phone handles sound, so start fresh afterward.
  stop();
  resetAudio();
  if (navigator.audioSession) navigator.audioSession.type = "play-and-record";

  let stream;
  try {
    // These settings are made for phone calls and would spoil music.
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  } catch (error) {
    if (thisVisit !== visit) return;
    closeMicrophone();
    if (navigator.audioSession) navigator.audioSession.type = "playback";
    recordMessage.textContent = error.name === "NotAllowedError"
      ? "The microphone is turned off for this app. Ask a grown-up to allow it in the browser's settings."
      : "I couldn't find a microphone.";
    return;
  }
  // The box was closed while the browser was asking.
  if (thisVisit !== visit) {
    stream.getTracks().forEach((track) => track.stop());
    if (!microphone && navigator.audioSession) navigator.audioSession.type = "playback";
    return;
  }

  const recorder = new MediaRecorder(stream);
  const pieces = [];
  microphone = { stream, recorder, timer: null, tapped: false };
  recorder.addEventListener("dataavailable", (event) => pieces.push(event.data));
  recorder.addEventListener("start", () => {
    if (thisVisit !== visit) return;
    recordButton.disabled = false;
    recordButton.textContent = "Stop";
    recordButton.classList.add("recording");
    recordBar.classList.add("recording");
    recordMessage.textContent = "Recording! Make your sound.";
    microphone.timer = setTimeout(finishRecording, RECORDING_SECONDS * 1000);
  });
  recorder.addEventListener("stop", () => {
    if (thisVisit !== visit) return;
    const { tapped } = microphone;
    closeMicrophone();
    useTake(new Blob(pieces, { type: recorder.mimeType }), tapped);
  });
  recorder.start();
}

function finishRecording() {
  if (microphone?.recorder.state !== "recording") return;
  clearTimeout(microphone.timer);
  recordButton.disabled = true;
  microphone.recorder.stop();
}

async function useTake(blob, tapped) {
  const thisVisit = visit;
  recordMessage.textContent = "Getting your sound ready...";
  let wave = null;
  try {
    const reader = new OfflineAudioContext(1, 1, WAVE_RATE);
    const sound = await reader.decodeAudioData(await blob.arrayBuffer());
    // Leave out the thud of your finger tapping Stop.
    const extra = tapped ? WAVE_RATE * 0.12 : 0;
    wave = tidyWave(sound.getChannelData(0).slice(0, Math.max(0, sound.length - extra)));
  } catch {
    // Falls through to the message below.
  }
  if (thisVisit !== visit) return;
  if (!wave) {
    recordMessage.textContent = "I couldn't hear anything. Get closer and try again.";
    return;
  }
  const { pitch, steady } = findPitch(wave);
  take = { wave, pitch: moveToChart(pitch) };
  recordWhole.checked = !steady; // one long note can stop with the square
  recordName.value = "";
  choosePicture(RECORDING_PICTURES[0]);
  recordMessage.textContent = "Got it! Listen, then give it a name.";
  showRecordStep("name");
}

// ---- The recording box ----

function showRecordStep(step) {
  recordStart.hidden = step !== "record";
  recordForm.hidden = step !== "name";
  recordAgain.hidden = Boolean(editing);
  recordDelete.hidden = !editing;
  recordTitle.textContent = editing ? "Change a sound" : "Record a sound";
}

function openRecordBox(choice = null) {
  stopAsking();
  editing = choice;
  take = null;
  recordMessage.textContent = "";
  soundMessage.textContent = "";
  if (choice) {
    recordName.value = choice.name;
    recordWhole.checked = choice.whole;
    choosePicture(choice.icon);
  }
  showRecordStep(choice ? "name" : "record");
  recordBox.showModal();
}

const pictureButtons = RECORDING_PICTURES.map((icon) => {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = icon;
  button.addEventListener("click", () => choosePicture(icon));
  recordPictures.append(button);
  return button;
});

function choosePicture(icon) {
  picture = icon;
  pictureButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.textContent === icon));
  });
}

let listening = null; // the sound the Listen button is playing
function stopListening() {
  if (listening) listening.stop();
  listening = null;
}

document.getElementById("record-listen").addEventListener("click", async () => {
  const thisVisit = visit;
  await wakeAudio();
  if (editing) await soundReady(editing.sound);
  if (thisVisit !== visit || !recordBox.open) return;
  const buffer = editing ? waves[editing.sound] : take && makeBuffer(take.wave);
  if (!buffer) {
    recordMessage.textContent = "Sorry, this recording is missing.";
    return;
  }
  stopListening();
  listening = playWave(buffer, 1, audio.currentTime, Infinity, speaker);
});

recordButton.addEventListener("click", () => {
  if (microphone) {
    microphone.tapped = true;
    finishRecording();
  } else {
    startRecording();
  }
});

recordAgain.addEventListener("click", () => {
  stopListening();
  take = null;
  showRecordStep("record");
  startRecording();
});

document.getElementById("record-new").addEventListener("click", () => openRecordBox());
document.getElementById("record-close").addEventListener("click", () => recordBox.close());
recordBox.addEventListener("close", () => {
  closeMicrophone();
  stopListening();
  stopAsking();
  take = null;
});

// Never keep listening when someone leaves the app.
document.addEventListener("visibilitychange", () => {
  if (document.hidden && microphone) {
    closeMicrophone();
    recordMessage.textContent = "Recording stopped.";
  }
});

recordForm.addEventListener("submit", async (event) => {
  event.preventDefault(); // stay on this page
  if (recordSave.disabled) return;
  const count = SOUNDS.filter((choice) => choice.recorded).length;
  const name = recordName.value.trim() || editing?.name || `My sound ${count + 1}`;
  const details = { name, icon: picture, whole: recordWhole.checked };

  if (editing) {
    const list = readRecordings().map((mine) => (mine.sound === editing.sound ? { ...mine, ...details } : mine));
    if (!writeSaved(RECORDINGS_KEY, list)) {
      recordMessage.textContent = "Sorry, this browser wouldn't save the change.";
      return;
    }
    Object.assign(editing, details);
    NOTES.forEach((_, row) => drawRow(row)); // the picture may be new
    soundMessage.textContent = `Changed "${name}".`;
  } else {
    const { wave, pitch } = take;
    const mine = { sound: `my-${Date.now().toString(36)}`, pitch, ...details };
    recordSave.disabled = true; // so a double tap doesn't save it twice
    try {
      // Whole numbers take up half the room.
      await saveAudio(mine.sound, Int16Array.from(wave, (value) => Math.round(value * 32767)));
      if (!writeSaved(RECORDINGS_KEY, [...readRecordings(), mine])) throw new Error("No room");
    } catch {
      deleteAudio(mine.sound).catch(() => {});
      recordMessage.textContent = "Sorry, this browser wouldn't save your sound.";
      return;
    } finally {
      recordSave.disabled = false;
    }
    // Ask the browser not to clear out your sounds when it wants more room.
    navigator.storage?.persist?.().catch(() => {});
    waves[mine.sound] = makeBuffer(wave);
    useSound(addToSounds(mine));
    soundMessage.textContent = `Saved "${name}"! Your next notes will use it.`;
  }
  drawSounds();
  saveDraft();
  recordBox.close();
  recordingList.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest" });
});

recordDelete.addEventListener("click", () => {
  const { sound, name } = editing;
  const songs = readSongs().filter((saved) => saved.notes.some((note) => note[3] === sound));
  const names = songs.map((saved) => `"${saved.name}"`).join(", ");
  const warning = songs.length ? ` It's used in ${names}. Those notes will play as Synth.` : "";
  if (!askFirst(recordDelete, "Really?", `Delete "${name}" forever?${warning}`, recordMessage)) return;

  if (!writeSaved(RECORDINGS_KEY, readRecordings().filter((mine) => mine.sound !== sound))) {
    recordMessage.textContent = "Sorry, this browser wouldn't delete it.";
    return;
  }
  deleteAudio(sound).catch(() => {});
  // Notes on the chart that used it become Synth notes.
  noteSounds.forEach((row) => row.forEach((used, column) => {
    if (used === sound) row[column] = SOUNDS[0].sound;
  }));
  forgetSound(editing);
  delete INSTRUMENTS[sound];
  delete LOADERS[sound];
  delete waves[sound];
  NOTES.forEach((_, row) => drawRow(row));
  saveDraft();
  soundMessage.textContent = `Deleted "${name}".`;
  recordBox.close();
});

recordBar.style.setProperty("--seconds", `${RECORDING_SECONDS}s`);
document.getElementById("record-seconds").textContent = RECORDING_SECONDS;
readRecordings().forEach((mine) => {
  addToSounds(mine);
  soundReady(mine.sound); // load it early
});
drawSounds();
