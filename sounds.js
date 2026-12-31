// Makes the sounds. The browser creates them all with math, except the violin,
// which uses recordings of a real one, and the sounds you record yourself.

let audio = null;
let speaker = null;

// Browsers only allow sound after a tap, so call this from every tap.
function wakeAudio() {
  if (!audio) {
    // Lets iPhones that support it play even when the silent switch is on.
    if (navigator.audioSession) navigator.audioSession.type = "playback";

    audio = new (window.AudioContext || window.webkitAudioContext)();
    // Squash the loud parts and turn it down a bit, so lots of notes and
    // drums at once don't sound crackly.
    speaker = audio.createDynamicsCompressor();
    const master = audio.createGain();
    master.gain.value = 0.6;
    speaker.connect(master);
    master.connect(audio.destination);
  }
  return audio.state === "running" ? Promise.resolve() : audio.resume();
}

// Throws the sound system away. The next tap makes a new one.
function resetAudio() {
  if (audio) audio.close().catch(() => {});
  audio = null;
  speaker = null;
}

// Plays one note at an exact time and holds it for "seconds".
// "output" is where the sound is sent.
function playNote(pitch, time, seconds, output, instrument) {
  INSTRUMENTS[instrument](pitch, time, seconds, output);
}

const INSTRUMENTS = {
  // The electronic sound: one simple, smooth tone.
  synth(pitch, time, seconds, output) {
    const end = time + seconds;
    const volume = audio.createGain();
    volume.gain.setValueAtTime(0.0001, time);
    volume.gain.exponentialRampToValueAtTime(0.3, time + 0.01);
    volume.gain.exponentialRampToValueAtTime(0.18, time + 0.12);
    volume.gain.setValueAtTime(0.18, end - 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, end + 0.12);
    volume.connect(output);

    const tone = audio.createOscillator();
    tone.type = "triangle";
    tone.frequency.value = pitch;
    tone.connect(volume);
    tone.start(time);
    tone.stop(end + 0.15);
  },

  piano: playRecorded("piano"),
  guitar: playRecorded("guitar"),
  bass: playRecorded("bass"),
  marimba: playRecorded("marimba"),

  // Buzzing lips make a bright sound that opens up as the note gets going.
  trumpet(pitch, time, seconds, output) {
    const end = time + seconds;
    const volume = audio.createGain();
    volume.gain.setValueAtTime(0, time);
    volume.gain.linearRampToValueAtTime(0.2, time + 0.04);
    volume.gain.linearRampToValueAtTime(0.15, time + 0.14);
    volume.gain.setValueAtTime(0.15, end - 0.02);
    volume.gain.linearRampToValueAtTime(0, end + 0.07);
    volume.connect(output);

    // Starts dull, then lets more of the bright, buzzy part through.
    const brightness = audio.createBiquadFilter();
    brightness.type = "lowpass";
    brightness.Q.value = 1.5;
    brightness.frequency.setValueAtTime(pitch * 1.5, time);
    brightness.frequency.linearRampToValueAtTime(pitch * 7, time + 0.06);
    brightness.frequency.linearRampToValueAtTime(pitch * 5, time + 0.2);
    brightness.connect(volume);
    const bell = audio.createBiquadFilter();
    bell.type = "peaking";
    bell.frequency.value = 1300;
    bell.gain.value = 7;
    bell.connect(brightness);

    const lips = audio.createOscillator();
    lips.type = "sawtooth";
    lips.frequency.setValueAtTime(pitch * 0.97, time); // slides up into the note
    lips.frequency.linearRampToValueAtTime(pitch, time + 0.05);
    lips.connect(bell);
    lips.start(time);
    lips.stop(end + 0.1);
  },

  // A real violin, recorded one note at a time.
  violin(pitch, time, seconds, output) {
    if (!violinNotes.length) {
      mathViolin(pitch, time, seconds, output);
      return;
    }
    // Start from the closest recording, and speed it up or slow it down a
    // little to reach the note we want.
    const distance = (note) => Math.abs(Math.log2(pitch / note.pitch));
    const closest = violinNotes.reduce((best, note) => (distance(note) < distance(best) ? note : best));

    const end = time + seconds;
    const volume = audio.createGain();
    volume.gain.setValueAtTime(VIOLIN_LOUDNESS, time);
    volume.gain.setValueAtTime(VIOLIN_LOUDNESS, end);
    volume.gain.linearRampToValueAtTime(0, end + 0.15);
    volume.connect(output);

    const player = audio.createBufferSource();
    player.buffer = closest.sound;
    player.playbackRate.value = pitch / closest.pitch;
    player.connect(volume);
    player.start(time, closest.skip);
    player.stop(end + 0.15);
  },
};

// The real violin. Each file is one note, held for almost 3 seconds.
const VIOLIN_FILES = [
  { file: "recordings/violin-C4.mp3", pitch: 261.63 },
  { file: "recordings/violin-E4.mp3", pitch: 329.63 },
  { file: "recordings/violin-G4.mp3", pitch: 392.0 },
  { file: "recordings/violin-A4.mp3", pitch: 440.0 },
  { file: "recordings/violin-C5.mp3", pitch: 523.25 },
];
const VIOLIN_LOUDNESS = 1.2;
let violinNotes = []; // empty until the recordings have loaded

async function loadViolin() {
  // This kind of audio works before the first tap, so we can load early.
  const reader = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100);
  violinNotes = await Promise.all(VIOLIN_FILES.map(async ({ file, pitch }) => {
    const answer = await fetch(file);
    if (!answer.ok) throw new Error(`Could not load ${file}`);
    const sound = await reader.decodeAudioData(await answer.arrayBuffer());
    // Some browsers leave a tiny silence at the start. Skip it, so the
    // violin isn't late.
    const start = sound.getChannelData(0).findIndex((value) => Math.abs(value) > 0.01);
    return { pitch, sound, skip: Math.max(0, start) / sound.sampleRate };
  }));
}

// Some instruments have to load first. recorder.js adds your recordings here.
const LOADERS = { violin: loadViolin };
const loading = {};

// Waits for an instrument to load, but never for long.
function soundReady(instrument) {
  if (!LOADERS[instrument]) return Promise.resolve();
  if (!loading[instrument]) {
    // If it doesn't work, forget about it so the next tap tries again.
    loading[instrument] = LOADERS[instrument]().catch(() => { delete loading[instrument]; });
  }
  return Promise.race([loading[instrument], new Promise((done) => setTimeout(done, 2000))]);
}
soundReady("violin");

// The spare violin, made with math, for when the recordings can't load.
// A bow makes a buzzy sound that swells in, with a gentle wobble.
function mathViolin(pitch, time, seconds, output) {
  const end = time + seconds;
  const volume = audio.createGain();
  volume.gain.setValueAtTime(0, time);
  volume.gain.linearRampToValueAtTime(0.17, time + 0.07);
  volume.gain.setValueAtTime(0.17, end - 0.02);
  volume.gain.linearRampToValueAtTime(0, end + 0.12);
  volume.connect(output);

  // The wooden body softens the buzz and makes some pitches ring out.
  const soften = audio.createBiquadFilter();
  soften.type = "lowpass";
  soften.frequency.value = 3200;
  soften.connect(volume);
  const body = audio.createBiquadFilter();
  body.type = "peaking";
  body.frequency.value = 1000;
  body.gain.value = 5;
  body.connect(soften);

  const bow = audio.createOscillator();
  bow.type = "sawtooth";
  bow.frequency.value = pitch;
  bow.connect(body);

  const wobble = audio.createOscillator();
  wobble.frequency.value = 5.5;
  const wobbleSize = audio.createGain();
  wobbleSize.gain.setValueAtTime(0, time);
  wobbleSize.gain.setValueAtTime(0, time + 0.15);
  wobbleSize.gain.linearRampToValueAtTime(pitch * 0.007, time + 0.4);
  wobble.connect(wobbleSize);
  wobbleSize.connect(bow.frequency);

  [bow, wobble].forEach((part) => {
    part.start(time);
    part.stop(end + 0.15);
  });
}

// These notes are worked out once with math, then kept and reused.
// "octaves" is how far below the chart's note the instrument plays.
const RECORDED = {
  piano:   { draw: drawPiano,   octaves: 0, loudness: 0.42, fade: 0.25 },
  guitar:  { draw: drawGuitar,  octaves: 1, loudness: 0.5,  fade: 0.3 },
  bass:    { draw: drawBass,    octaves: 2, loudness: 0.4,  fade: 0.12 },
  marimba: { draw: drawMarimba, octaves: 0, loudness: 0.5,  fade: 0.4 },
};

const recordings = {};
function getRecording(name, pitch) {
  const key = `${name} ${pitch}`;
  if (!recordings[key]) {
    const { draw, octaves } = RECORDED[name];
    const rate = audio.sampleRate;
    const wave = draw(pitch / 2 ** octaves, rate, Math.ceil(rate * 2.5));
    // Make every note equally loud.
    const loudest = wave.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
    recordings[key] = audio.createBuffer(1, wave.length, rate);
    recordings[key].copyToChannel(wave.map((value) => value / loudest), 0);
  }
  return recordings[key];
}

// Gets a note ready ahead of time, so the song doesn't have to wait for it.
function prepareNote(name, pitch) {
  if (RECORDED[name]) getRecording(name, pitch);
}

function playRecorded(name) {
  return (pitch, time, seconds, output) => {
    const { loudness, fade } = RECORDED[name];
    const volume = audio.createGain();
    volume.gain.setValueAtTime(loudness, time);
    volume.gain.setValueAtTime(loudness, time + seconds);
    volume.gain.linearRampToValueAtTime(0, time + seconds + fade);
    volume.connect(output);

    const player = audio.createBufferSource();
    player.buffer = getRecording(name, pitch);
    player.connect(volume);
    player.start(time);
    player.stop(time + seconds + fade);
  };
}

// Adds one pure tone that starts loud and fades away.
function addTone(wave, rate, pitch, loudness, fadeSpeed) {
  // Stop once it's too quiet to hear.
  const size = Math.min(wave.length, Math.ceil((rate * 9) / fadeSpeed));
  // A shortcut: each point of a fading wave can be worked out from the two
  // before it, which is much faster than using Math.sin every time.
  const turn = (2 * Math.PI * pitch) / rate;
  const fade = Math.exp(-fadeSpeed / rate);
  const a = 2 * fade * Math.cos(turn);
  const b = fade * fade;
  let last = 0;
  let now = loudness * fade * Math.sin(turn);
  const attack = rate * 0.003; // a tiny ramp, so it doesn't start with a click
  for (let i = 1; i < size; i++) {
    wave[i] += i < attack ? now * (i / attack) : now;
    const next = a * now - b * last;
    last = now;
    now = next;
  }
}

// A thick string. The higher tones matter, because phone speakers are too
// small to play the lowest ones.
function drawBass(pitch, rate, size) {
  const wave = new Float32Array(size);
  [1, 0.8, 0.6, 0.45, 0.32, 0.22, 0.15, 0.1].forEach((loudness, index) => {
    addTone(wave, rate, pitch * (index + 1), loudness, 1.2 + index * 0.9);
  });
  return wave;
}

// A soft mallet on a wooden bar: one clear tone and two short, high "tok"s.
function drawMarimba(pitch, rate, size) {
  const wave = new Float32Array(size);
  addTone(wave, rate, pitch, 1, 5);
  addTone(wave, rate, pitch * 4, 0.35, 18);
  addTone(wave, rate, pitch * 10, 0.12, 50);
  return wave;
}

// A piano note is many pure tones stacked up. Each one fades quickly at first
// and then slowly, and the higher ones fade sooner.
function drawPiano(pitch, rate, size) {
  const wave = new Float32Array(size);
  [1, 0.5, 0.28, 0.16, 0.1, 0.06, 0.03].forEach((loudness, index) => {
    const number = index + 1;
    // Real piano strings are stiff, which makes the higher tones a bit sharp.
    const tone = pitch * number * Math.sqrt(1 + 0.0004 * number * number);
    addTone(wave, rate, tone, loudness * 0.6, 6 * number ** 0.7);
    addTone(wave, rate, tone, loudness * 0.4, 1.3 * number);
  });
  return wave;
}

// A plucked string starts as a random jumble that goes round and round,
// getting smoother each time. This trick is called Karplus-Strong.
function drawGuitar(pitch, rate, size) {
  const wave = new Float32Array(size);
  const delay = rate / pitch - 0.5;
  const whole = Math.floor(delay);
  const part = delay - whole;

  let soft = 0;
  let average = 0;
  for (let i = 0; i < whole; i++) {
    soft += 0.35 * (Math.random() * 2 - 1 - soft); // smaller number = softer pluck
    wave[i] = soft;
    average += soft / whole;
  }
  for (let i = 0; i < whole; i++) wave[i] -= average;

  const before = (i) => (i < 0 ? 0 : wave[i]);
  for (let i = whole; i < size; i++) {
    const now = before(i - whole) * (1 - part) + before(i - whole - 1) * part;
    const last = before(i - whole - 1) * (1 - part) + before(i - whole - 2) * part;
    wave[i] = 0.996 * 0.5 * (now + last);
  }
  return wave;
}

// A volume that starts loud and fades away quickly, like a drum hit.
function fadeOut(loudness, time, seconds, output) {
  const volume = audio.createGain();
  volume.gain.setValueAtTime(loudness, time);
  volume.gain.exponentialRampToValueAtTime(0.0001, time + seconds);
  volume.connect(output);
  return volume;
}

// A burst of "shhh". Drums like snares and cymbals are mostly made of this.
let hiss = null;
function playHiss(filterType, pitch, loudness, time, seconds, output) {
  if (!hiss) {
    hiss = audio.createBuffer(1, audio.sampleRate / 2, audio.sampleRate);
    const data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const noise = audio.createBufferSource();
  noise.buffer = hiss;
  const filter = audio.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = pitch;
  noise.connect(filter);
  filter.connect(fadeOut(loudness, time, seconds, output));
  noise.start(time);
  noise.stop(time + seconds);
}

// A tone that drops from one pitch to another.
function playThump(from, to, loudness, time, seconds, output) {
  const tone = audio.createOscillator();
  tone.frequency.setValueAtTime(from, time);
  tone.frequency.exponentialRampToValueAtTime(to, time + seconds / 2);
  tone.connect(fadeOut(loudness, time, seconds, output));
  tone.start(time);
  tone.stop(time + seconds);
}

const DRUMS = {
  kick(time, output) {
    playThump(160, 50, 0.8, time, 0.3, output);
  },
  snare(time, output) {
    playHiss("highpass", 1200, 0.35, time, 0.18, output);
    playThump(220, 150, 0.3, time, 0.12, output);
  },
  clap(time, output) {
    // A clap is really a few tiny claps very close together.
    playHiss("bandpass", 1500, 0.5, time, 0.03, output);
    playHiss("bandpass", 1500, 0.5, time + 0.015, 0.03, output);
    playHiss("bandpass", 1500, 0.7, time + 0.03, 0.18, output);
  },
  hat(time, output) {
    playHiss("highpass", 7000, 0.15, time, 0.05, output);
  },
  // Like the hat, but it rings longer: "tsss" instead of "ts".
  openHat(time, output) {
    playHiss("highpass", 6500, 0.2, time, 0.2, output);
  },
};
