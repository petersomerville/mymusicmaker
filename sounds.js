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
function playNote(pitch, time, seconds, output) {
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
};
