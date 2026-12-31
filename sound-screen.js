// Picking a sound: the row on the main screen, and the screen with all of them.

const soundRow = document.getElementById("sounds");
const soundBox = document.getElementById("sound-box");
const soundCards = document.getElementById("sound-cards");

// The sounds on the main screen, and the order you last used them in.
const HANDY = 3;
let handySounds = SOUNDS.slice(0, HANDY);
let lastUsed = [...handySounds];

// Makes a sound the one for your next note, without playing it.
function useSound(choice) {
  if (!handySounds.includes(choice)) {
    // Take the place of the sound you haven't used for the longest time.
    const oldest = lastUsed.findLast((sound) => handySounds.includes(sound));
    handySounds[handySounds.indexOf(oldest)] = choice;
  }
  lastUsed = [choice, ...lastUsed.filter((sound) => sound !== choice)];
  instrument = choice.sound;
  drawSounds();
}

// When a song opens, keep the sounds it uses handy.
function useSongSounds(choice, soundsInSong) {
  handySounds = [...new Set([choice, ...soundsInSong, ...SOUNDS])].slice(0, HANDY);
  // Keep them in the same order as the full list.
  handySounds.sort((a, b) => SOUNDS.indexOf(a) - SOUNDS.indexOf(b));
  lastUsed = [...handySounds];
  useSound(choice);
}

// Stops using a sound that was deleted.
function forgetSound(choice) {
  SOUNDS.splice(SOUNDS.indexOf(choice), 1);
  lastUsed = lastUsed.filter((sound) => sound !== choice);
  if (handySounds.includes(choice)) {
    const spare = SOUNDS.find((sound) => !handySounds.includes(sound));
    handySounds[handySounds.indexOf(choice)] = spare;
    lastUsed = [...lastUsed.filter((sound) => sound !== spare), spare];
  }
  if (instrument === choice.sound) useSound(SOUNDS[0]);
  drawSounds();
}

async function pickSound(choice) {
  useSound(choice);
  await wakeAudio();
  await soundReady(choice.sound);
  // Play one note so people can hear what they picked.
  if (!playing || soundBox.open) {
    playNote(NOTES[3].pitch, audio.currentTime, choice.recorded ? 1 : 0.5, speaker, choice.sound);
  }
}

const handyButtons = handySounds.map((_, spot) => {
  const button = document.createElement("button");
  button.type = "button";
  button.addEventListener("click", () => pickSound(handySounds[spot]));
  soundRow.append(button);
  return button;
});

const moreButton = document.createElement("button");
moreButton.type = "button";
moreButton.id = "sound-more";
moreButton.textContent = "More";
moreButton.setAttribute("aria-label", "More sounds");
moreButton.addEventListener("click", () => {
  soundMessage.textContent = "";
  soundBox.showModal();
});
soundRow.append(moreButton);

const cards = SOUNDS.map((choice) => {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "sound-card";
  const icon = document.createElement("i");
  icon.textContent = choice.icon;
  icon.setAttribute("aria-hidden", "true");
  const name = document.createElement("span");
  name.textContent = choice.name;
  card.append(icon, name);
  card.addEventListener("click", () => pickSound(choice));
  soundCards.append(card);
  return card;
});

function drawSounds() {
  handyButtons.forEach((button, spot) => {
    button.textContent = handySounds[spot].name;
    button.classList.toggle("recorded", Boolean(handySounds[spot].recorded));
    button.setAttribute("aria-pressed", String(handySounds[spot].sound === instrument));
  });
  cards.forEach((card, index) => {
    card.setAttribute("aria-pressed", String(SOUNDS[index].sound === instrument));
  });
  drawRecordings();
}

document.getElementById("sound-close").addEventListener("click", () => soundBox.close());
