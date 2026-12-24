import { createGame } from './app.js';
import { adoptOldSave } from './ui/storage.js';

// Canvas text needs the font loaded before the first glyph is baked.
const font = document.fonts?.load('64px "Lilita One"').catch(() => {}) ?? Promise.resolve();
const timeout = new Promise((resolve) => setTimeout(resolve, 1500));
if (adoptOldSave(location.hash)) history.replaceState(null, '', location.pathname + location.search);
Promise.race([font, timeout]).then(() => createGame(new URLSearchParams(location.search)));
