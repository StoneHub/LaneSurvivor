const svg = (body) => `<svg viewBox="0 0 48 48" fill="currentColor" aria-hidden="true">${body}</svg>`;
const line = 'fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"';

export const ICONS = {
  flame: svg('<path d="M25 3c2 9 13 13 13 26a14 14 0 0 1-28 0c0-7 4-10 6-15 2 3 3 5 5 6 3-5 4-10 4-17z"/><path d="M24 25c1 5 6 6 6 12a6 6 0 0 1-12 0c0-5 4-7 6-12z" fill="#12041f" opacity=".55"/>'),
  bolt: svg('<path d="M28 2 9 27h12l-4 19 22-27H26z"/>'),
  squad: svg('<circle cx="24" cy="14" r="8"/><path d="M11 40c0-20 26-20 26 0z"/><circle cx="8" cy="20" r="5"/><circle cx="40" cy="20" r="5"/><path d="M1 38c0-10 5-13 9-11-3 4-4 7-4 11zM47 38c0-10-5-13-9-11 3 4 4 7 4 11z"/>'),
  magnet: svg('<path d="M6 24a18 18 0 0 1 36 0v16H31V24a7 7 0 0 0-14 0v16H6z"/><path d="M6 32h11v8H6zM31 32h11v8H31z" fill="#fff"/>'),
  gate: svg(`<path d="M4 8h7v34H4zM37 8h7v34h-7z"/><path d="M11 13h26v22H11z" opacity=".35"/><path d="M24 17v14M17 24h14" ${line}/>`),
  crit: svg(`<circle cx="24" cy="24" r="15" ${line}/><path d="M24 2v12M24 34v12M2 24h12M34 24h12" ${line}/><circle cx="24" cy="24" r="4"/>`),
  pierce: svg(`<path d="M4 44 34 14" ${line}/><path d="m44 4-4 18L26 8z"/><circle cx="16" cy="20" r="6" opacity=".6"/><circle cx="29" cy="33" r="6" opacity=".6"/>`),
  boom: svg('<path d="m24 1 5 12 12-6-5 12 11 5-11 6 5 11-12-5-5 11-5-11-12 5 5-11L1 24l11-5L7 7l12 6z"/><circle cx="24" cy="24" r="7" fill="#12041f" opacity=".6"/>'),
  twin: svg('<path d="M10 18c0-8 5-14 7-16 2 2 7 8 7 16v18H10zM26 24c0-8 5-14 7-16 2 2 7 8 7 16v18H26z"/><path d="M12 39h10v7H12z" opacity=".6"/>'),
  medic: svg('<path d="M18 4h12v14h14v12H30v14H18V30H4V18h14z"/>'),
  shield: svg('<path d="M24 2 43 9v14c0 12-9 19-19 23C14 42 5 35 5 23V9z"/><path d="M24 9v29c-7-3-12-8-12-16v-9z" fill="#12041f" opacity=".4"/>'),
  drone: svg(`<rect x="12" y="20" width="24" height="15" rx="7"/><path d="M4 13h14M30 13h14M11 13v10M37 13v10" ${line}/><circle cx="24" cy="28" r="4" fill="#12041f"/>`),
  combo: svg(`<path d="M8 12 22 26M22 12 8 26" ${line}/><path d="M29 14c2-6 13-5 12 2-1 5-11 8-12 13h13" ${line}/><path d="M6 40h36" ${line} opacity=".6"/>`),
  blaster: svg('<path d="M3 15h36v5h6v6h-6v5H24l-3 11H10l3-11H3z"/>'),
  spread: svg(`<path d="M24 44V10M20 42 7 16M28 42l13-26" ${line}/><path d="m24 2 6 10H18zM3 8l11 4-9 7zM45 8l-2 11-9-7z"/>`),
  laser: svg('<path d="M18 2h12v44H18z"/><path d="M6 8h6v32H6zM36 8h6v32h-6z" opacity=".5"/>'),
  rocket: svg('<path d="M42 4C28 4 18 13 13 23l-8 2 7 5c0 1 5 6 6 6l5 7 2-8c10-5 18-16 17-31z"/><circle cx="30" cy="17" r="5" fill="#12041f"/><path d="M11 34c-4 2-6 6-6 10 4 0 8-2 10-6z" opacity=".6"/>'),
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 1.8 3 6.7 7.2.8-5.4 4.9 1.5 7.2L12 17.7l-6.3 3.7 1.5-7.2-5.4-4.9 7.2-.8z" stroke-linejoin="round"/></svg>',
  pause: svg('<rect x="10" y="6" width="10" height="36" rx="3"/><rect x="28" y="6" width="10" height="36" rx="3"/>'),
  sound: svg(`<path d="M4 17h9L25 6v36L13 31H4z"/><path d="M32 16c4 5 4 11 0 16M38 10c8 8 8 20 0 28" ${line}/>`),
  muted: svg(`<path d="M4 17h9L25 6v36L13 31H4z"/><path d="m32 18 12 12M44 18 32 30" ${line}/>`),
};
