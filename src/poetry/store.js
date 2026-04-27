const STORAGE_KEY = "garden_poems";

export function loadPoems() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

export function savePoems(poems) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(poems));
}

export function appendPoem(poem) {
  const poems = loadPoems();
  poems.push(poem);
  savePoems(poems);
}
