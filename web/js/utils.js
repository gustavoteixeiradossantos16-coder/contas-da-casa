// Formatação, datas e pequenos utilitários (sem dependência do DOM, exceto toast).

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const money = (v) => brl.format(v || 0);
export const pad2 = (n) => String(n).padStart(2, '0');

/** Aceita "1.234,56", "150,90", "150.90" e "150". Retorna null se inválido. */
export function parseMoney(text) {
  let t = String(text ?? '').trim().replace('R$', '').replace(/\s/g, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const v = Number(t);
  return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : null;
}
export const moneyInput = (v) => (v ? v.toFixed(2).replace('.', ',') : '');

// ---- Meses no formato "AAAA-MM" ----
export const ymIdx = (ym) => { const [y, m] = ym.split('-').map(Number); return y * 12 + (m - 1); };
export const idxYm = (i) => `${Math.floor(i / 12)}-${pad2((i % 12) + 1)}`;
export const ymAdd = (ym, n) => idxYm(ymIdx(ym) + n);
export const ymOf = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
export const daysIn = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const monthName = (ym, style) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('pt-BR', { month: style }).replace('.', '');
};
export const ymLabel = (ym) => `${cap(monthName(ym, 'long'))} de ${ym.slice(0, 4)}`;
export const ymShort = (ym) => `${cap(monthName(ym, 'short'))}/${ym.slice(0, 4)}`;
export const ymAbbr = (ym) => cap(monthName(ym, 'short').slice(0, 3));

/** Diferença em dias entre o dia `day` do mês `ym` e hoje (negativo = já passou). */
export function daysUntil(ym, day, today = new Date()) {
  const [y, m] = ym.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, day) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
}

export function dueText(d) {
  if (d < -1) return `Venceu há ${-d} dias`;
  if (d === -1) return 'Venceu ontem';
  if (d === 0) return 'Vence hoje';
  if (d === 1) return 'Vence amanhã';
  return `Vence em ${d} dias`;
}

export const uuid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = crypto.getRandomValues(new Uint8Array(1))[0] & 15;
    return (c === 'x' ? r : (r & 3) | 8).toString(16);
  }));

/** Relógio que nunca repete nem anda para trás (duas mudanças no mesmo milissegundo). */
let lastT = 0;
export const clock = () => (lastT = Math.max(Date.now(), lastT + 1));

export function toast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.h);
  toast.h = setTimeout(() => t.classList.remove('show'), 2600);
}

export const isIOS = () => typeof navigator !== 'undefined' &&
  (/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
export const isStandalone = () => typeof window !== 'undefined' &&
  (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true);
