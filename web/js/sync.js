// Sincronização com o Supabase (mesmo protocolo do app Android).
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { store } from './store.js';
import { pendingRecords, confirmPushed, mergeRemote } from './model.js';

export const syncState = { running: false, last: 0, error: null };
let onStatus = () => {};
export const setOnSyncStatus = (fn) => { onStatus = fn; };

export async function rpc(fn, body) {
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
  } catch { throw new Error('Sem conexão com a internet.'); }
  const text = await res.text();
  if (!res.ok) {
    let msg = text;
    try { msg = JSON.parse(text).message || text; } catch { /* texto puro */ }
    if (msg.includes('casa_nao_encontrada')) throw new Error('Código da casa não encontrado. Confira se digitou certo.');
    if (msg.includes('codigo_curto')) throw new Error('Código inválido.');
    throw new Error(`Erro no servidor (${res.status}).`);
  }
  return text ? JSON.parse(text) : null;
}

// Código da casa: 12 caracteres sem letras ambíguas (0/O, 1/I) ≈ 60 bits de entropia.
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export function newCode() {
  const raw = [...crypto.getRandomValues(new Uint8Array(12))].map((x) => ALPHABET[x % 32]).join('');
  return raw.match(/.{4}/g).join('-');
}
export const normalizeCode = (c) =>
  (String(c).toUpperCase().replace(/[^A-Z0-9]/g, '').match(/.{1,4}/g) || []).join('-');

let inFlight = null;
export function syncNow() {
  if (!store.prefs.householdCode || store.demo) return Promise.resolve(false);
  if (inFlight) return inFlight;
  inFlight = (async () => {
    syncState.running = true; onStatus();
    try {
      const pending = pendingRecords(store.data, store.dirty);
      const resp = await rpc('sync', {
        p_code: store.prefs.householdCode,
        p_since: store.cursor,
        p_records: pending.map((r) => ({ kind: r.kind, data: r.data })),
      });
      confirmPushed(store.data, store.dirty, pending);
      store.data = mergeRemote(store.data, store.dirty, resp.records || []);
      store.cursor = resp.cursor ?? store.cursor;
      store.save();
      Object.assign(syncState, { last: Date.now(), error: null });
      return true;
    } catch (e) {
      syncState.error = e.message || 'Erro ao sincronizar.';
      return false;
    } finally {
      syncState.running = false; inFlight = null; onStatus();
    }
  })();
  return inFlight;
}

let timer = null;
export function syncSoon() {
  if (!store.prefs.householdCode || store.demo) return;
  clearTimeout(timer);
  timer = setTimeout(syncNow, 1500);
}

async function joined(code) {
  store.cursor = 0;
  store.data.bills.forEach((b) => store.dirty.add(`bill:${b.id}`));
  store.data.payments.forEach((p) => store.dirty.add(`payment:${p.id}`));
  store.save();
  store.prefs.householdCode = code;
  store.savePrefs();
  await syncNow();
}

export async function createHousehold() {
  const code = newCode();
  await rpc('create_household', { p_code: code });
  await joined(code);
  return code;
}

export async function joinHousehold(input) {
  const code = normalizeCode(input);
  if (code.replace(/-/g, '').length !== 12) throw new Error('O código tem 12 letras/números.');
  // Confere se a casa existe sem enviar nem baixar nada.
  await rpc('sync', { p_code: code, p_since: Number.MAX_SAFE_INTEGER, p_records: [] });
  await joined(code);
}

export function leaveHousehold() {
  store.prefs.householdCode = null;
  store.cursor = 0;
  store.save(); store.savePrefs();
  Object.assign(syncState, { last: 0, error: null });
}
