// Keeps things on this phone or computer, so they're still here next time.

// Small things, like songs, go in localStorage. The browser may be out of room
// or have saving turned off, so check for that.
function readSaved(key, ifMissing) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? ifMissing;
  } catch {
    return ifMissing;
  }
}

function writeSaved(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// Recorded sounds are much bigger, so they go in a database in the browser.
function useAudioStore(mode, action) {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open("mymusicmaker", 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore("audio");
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const database = opening.result;
      const work = database.transaction("audio", mode);
      const request = action(work.objectStore("audio"));
      work.oncomplete = () => {
        database.close();
        resolve(request.result);
      };
      work.onerror = work.onabort = () => {
        database.close();
        reject(work.error);
      };
    };
  });
}

const saveAudio = (id, wave) => useAudioStore("readwrite", (store) => store.put(wave, id));
const readAudio = (id) => useAudioStore("readonly", (store) => store.get(id));
const deleteAudio = (id) => useAudioStore("readwrite", (store) => store.delete(id));
