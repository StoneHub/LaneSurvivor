export const C = {
  bg: '#070314', ink: '#12041f', white: '#ffffff',
  cyan: '#19e3ff', blue: '#1fa2ff', red: '#ff2b4e', pink: '#ff2e93', orange: '#ff5a36',
  purple: '#a04bff', green: '#3dff8f', gold: '#ffd23f',
};

// Each wave recolours the world. Enemies and gates keep their colours, so the
// meaning of red, blue and pink never changes.
export const THEMES = [
  { sky: '#2b0f5c', glow: '#b13bff', line: '#6a3bff', road: '#170b38' },
  { sky: '#0b2a63', glow: '#2fb4ff', line: '#2f7dff', road: '#0a1538' },
  { sky: '#5a0f45', glow: '#ff4fa8', line: '#d13bff', road: '#260a30' },
  { sky: '#07473f', glow: '#2fffc0', line: '#19b8a6', road: '#06232b' },
  { sky: '#5c2208', glow: '#ff9a3b', line: '#ff6a3b', road: '#2a0f1c' },
];
export const themeFor = (wave) => THEMES[(Math.max(1, wave) - 1) % THEMES.length];
