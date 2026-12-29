// Makes the sounds. The browser creates them, so there are no sound files.

let audio = null;
let speaker = null;

// Browsers only allow sound after a tap, so call this from every tap.
function wakeAudio() {
  if (!audio) {
    // Lets iPhones that support it play even when the silent switch is on.
    if (navigator.audioSession) navigator.audioSession.type = "playback";

    audio = new (window.AudioContext || window.webkitAudioContext)();
    // The compressor keeps lots of notes at once from sounding crackly.
    speaker = audio.createDynamicsCompressor();
    speaker.connect(audio.destination);
  }
  return audio.state === "running" ? Promise.resolve() : audio.resume();
}

// Plays one note at an exact time. "output" is where the sound is sent.
function playNote(pitch, time, output) {
  const volume = audio.createGain();
  volume.gain.setValueAtTime(0.0001, time);
  volume.gain.exponentialRampToValueAtTime(0.3, time + 0.01);
  volume.gain.exponentialRampToValueAtTime(0.0001, time + 0.6);
  volume.connect(output);

  const tone = audio.createOscillator();
  tone.type = "triangle";
  tone.frequency.value = pitch;
  tone.connect(volume);
  tone.start(time);
  tone.stop(time + 0.65);
}
