// Ícones SVG de traço (24×24), desenhados para o app. Uso: icon('plus').
const P = (d) => `<path d="${d}"/>`;
const C = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`;
const R = (x, y, w, h, rx) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`;

const ICONS = {
  // Navegação e ações
  receipt: P('M6 2.5h12a1 1 0 0 1 1 1V21l-2.5-1.5L14 21l-2-1.5L10 21l-2.5-1.5L5 21V3.5a1 1 0 0 1 1-1z') + P('M9 7.5h6M9 11.5h6M9 15.5h3.5'),
  chart: P('M21 12.5A9 9 0 1 1 11.5 3v9.5z') + P('M15 3.4a9 9 0 0 1 5.6 5.6H15z'),
  sliders: P('M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1') + C(15, 6, 2) + C(9, 12, 2) + C(17, 18, 2),
  plus: P('M12 5v14M5 12h14'),
  check: P('M5 12.5l4.5 4.5L19 7.5'),
  chevronLeft: P('M15 6l-6 6 6 6'),
  chevronRight: P('M9 6l6 6-6 6'),
  arrowLeft: P('M19 12H5M11 6l-6 6 6 6'),
  x: P('M6 6l12 12M18 6L6 18'),
  trash: P('M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3'),
  copy: R(9, 9, 11, 11, 2) + P('M5 15V6a2 2 0 0 1 2-2h8'),
  share: P('M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7'),
  bell: P('M6 9a6 6 0 1 1 12 0c0 6.5 2.5 8 2.5 8h-17S6 15.5 6 9z') + P('M10 20.5a2 2 0 0 0 4 0'),
  cloud: P('M7 18.5a4.5 4.5 0 1 1 .9-8.9A6 6 0 0 1 19.2 11 3.8 3.8 0 0 1 18.5 18.5z'),
  cloudCheck: P('M7 18.5a4.5 4.5 0 1 1 .9-8.9A6 6 0 0 1 19.2 11 3.8 3.8 0 0 1 18.5 18.5z') + P('M9.5 14l2 2 3.5-3.5'),
  cloudOff: P('M7 18.5a4.5 4.5 0 1 1 .9-8.9A6 6 0 0 1 19.2 11 3.8 3.8 0 0 1 18.5 18.5z') + P('M3 3l18 18'),
  refresh: P('M20 12a8 8 0 1 1-2.4-5.7L20 8.5M20 3.5v5h-5'),
  alert: P('M12 3.5l9.5 17h-19z') + P('M12 10v4.5M12 17.5v.01'),
  users: C(9, 8, 3.5) + P('M2.5 20.5a6.5 6.5 0 0 1 13 0') + P('M16 4.6a3.5 3.5 0 0 1 0 6.8M21.5 20.5a6.5 6.5 0 0 0-3.5-5.8'),
  download: P('M12 3v12M7 10l5 5 5-5M5 21h14'),
  sparkles: P('M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z') + P('M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z'),
  logout: P('M15 3.5h3.5a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H15M10 16.5L5.5 12 10 7.5M5.5 12H16'),
  calendar: R(3.5, 5, 17, 15.5, 2.5) + P('M3.5 10h17M8 3v4M16 3v4'),
  calendarCheck: R(3.5, 5, 17, 15.5, 2.5) + P('M3.5 10h17M8 3v4M16 3v4M9 15l2 2 4-4'),
  smartphone: R(6.5, 2.5, 11, 19, 2.5) + P('M11 18h2'),
  link: P('M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1'),
  shieldCheck: P('M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z') + P('M9 12l2 2 4-4'),
  info: C(12, 12, 9) + P('M12 11v5.5M12 7.5v.01'),
  clock: C(12, 12, 9) + P('M12 7v5l3 2'),
  // Categorias
  home: P('M3.5 11L12 3.5l8.5 7.5M5.5 9.5V20h13V9.5M10 20v-5.5h4V20'),
  zap: P('M13 2.5L4.5 14H11l-1 7.5L19.5 10H13z'),
  droplet: P('M12 3s6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10 12 3 12 3z'),
  flame: P('M12 21.5a6.5 6.5 0 0 0 6.5-6.5c0-3.8-2.7-5.8-3.8-9.5-1.9 1.6-3 3.6-3 5.6-.9-.8-1.8-2-1.9-3.8C7 9.8 5.5 12.3 5.5 15a6.5 6.5 0 0 0 6.5 6.5z'),
  wifi: P('M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.8 16a5 5 0 0 1 6.4 0') + C(12, 19.3, 0.6),
  phone: R(6.5, 2.5, 11, 19, 2.5) + P('M11 18h2'),
  card: R(2.5, 5, 19, 14, 2.5) + P('M2.5 10h19M6.5 15h4'),
  cart: P('M3 3.5h2.2l2.3 11.5h10.8l2.2-8H6.4') + C(9.5, 19.5, 1.3) + C(17, 19.5, 1.3),
  heart: P('M12 20s-7.5-4.4-7.5-10.4A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.6C19.5 15.6 12 20 12 20z'),
  book: P('M3.5 4.5H9a3 3 0 0 1 3 3V20a2.5 2.5 0 0 0-2.5-2.5h-6zM20.5 4.5H15a3 3 0 0 0-3 3V20a2.5 2.5 0 0 1 2.5-2.5h6z'),
  car: P('M4 16.5V12l2-5.5h12L20 12v4.5zM4 12h16') + C(7.5, 14.3, 0.8) + C(16.5, 14.3, 0.8) + P('M6 16.5v2M18 16.5v2'),
  shield: P('M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z'),
  play: R(3, 5, 18, 14, 2.5) + P('M10 9.2l5 2.8-5 2.8z'),
  bank: P('M3 9.5L12 4l9 5.5M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20.5h18'),
  smile: C(12, 12, 9) + P('M8.5 14.5a4.5 4.5 0 0 0 7 0') + C(9, 9.8, 0.6) + C(15, 9.8, 0.6),
  tag: P('M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.8 8.8-8.5 8.5z') + C(8, 8, 1.4),
};

export function icon(name, size = 20, extra = '') {
  return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${ICONS[name] || ''}</svg>`;
}

/** Logotipo (mesmo desenho do ícone do app). */
export const logo = (size = 36) => `<svg width="${size}" height="${size}" viewBox="0 0 108 108" aria-hidden="true">
  <rect width="108" height="108" rx="26" fill="url(#lg)"/>
  <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2E9E62"/><stop offset="1" stop-color="#14532D"/></linearGradient></defs>
  <g transform="translate(54 54) scale(1.35) translate(-54 -54)">
    <path fill="#fff" d="M36,38h36a6,6 0,0 1,6 6v28a6,6 0,0 1,-6 6h-36a6,6 0,0 1,-6 -6v-28a6,6 0,0 1,6 -6z"/>
    <path fill="#C8E6C9" d="M36,38h36a6,6 0,0 1,6 6v4h-48v-4a6,6 0,0 1,6 -6z"/>
    <path fill="#fff" d="M40,32h5v10h-5zM63,32h5v10h-5z"/>
    <path fill="none" stroke="#1F7A4D" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" d="M44,62l7,7l14,-14"/>
  </g></svg>`;
