import { createGame } from './app.js';

// Canvas text needs the font loaded before the first glyph is baked.
const font = document.fonts?.load('64px "Lilita One"').catch(() => {}) ?? Promise.resolve();
const timeout = new Promise((resolve) => setTimeout(resolve, 1500));
Promise.race([font, timeout]).then(() => createGame(new URLSearchParams(location.search)));
