// Makes the sounds. The browser creates them, so there are no sound files.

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

  piano(pitch, time, seconds, output) {
    playRecording("piano", drawPiano, pitch, 0.42, time, seconds, 0.25, output);
  },

  // Guitars are lower than pianos, so this plays 8 notes (an octave) down.
  guitar(pitch, time, seconds, output) {
    playRecording("guitar", drawGuitar, pitch / 2, 0.5, time, seconds, 0.3, output);
  },

  // A bow makes a buzzy sound that swells up, then wobbles a little (vibrato).
  violin(pitch, time, seconds, output) {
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
  },
};

// Piano and guitar notes are worked out once with math, then kept and reused.
const recordings = {};
function playRecording(name, draw, pitch, loudness, time, seconds, fade, output) {
  const key = `${name} ${pitch}`;
  if (!recordings[key]) {
    const rate = audio.sampleRate;
    const wave = draw(pitch, rate, Math.ceil(rate * 2.5));
    // Make every note equally loud.
    const loudest = wave.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
    recordings[key] = audio.createBuffer(1, wave.length, rate);
    recordings[key].copyToChannel(wave.map((value) => value / loudest), 0);
  }
  const volume = audio.createGain();
  volume.gain.setValueAtTime(loudness, time);
  volume.gain.setValueAtTime(loudness, time + seconds);
  volume.gain.linearRampToValueAtTime(0, time + seconds + fade);
  volume.connect(output);

  const player = audio.createBufferSource();
  player.buffer = recordings[key];
  player.connect(volume);
  player.start(time);
  player.stop(time + seconds + fade);
}

// A piano note is many pure tones stacked up. The higher ones fade sooner.
function drawPiano(pitch, rate, size) {
  const wave = new Float32Array(size);
  const loudness = [1, 0.5, 0.28, 0.16, 0.1, 0.06, 0.03];
  loudness.forEach((loud, index) => {
    const number = index + 1;
    // Real piano strings are stiff, which makes the higher tones a bit sharp.
    const tone = pitch * number * Math.sqrt(1 + 0.0004 * number * number);
    for (let i = 0; i < size; i++) {
      const t = i / rate;
      const attack = Math.min(1, t / 0.004);
      const fade = 0.6 * Math.exp(-t * 6 * number ** 0.7) + 0.4 * Math.exp(-t * 1.3 * number);
      wave[i] += loud * attack * fade * Math.sin(2 * Math.PI * tone * t);
    }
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
