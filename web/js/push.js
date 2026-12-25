// Notificações Web Push (iPhone com o app na Tela de Início, iOS 16.4+, e navegadores compatíveis).
import { SUPABASE_URL, SUPABASE_KEY, VAPID_PUBLIC } from './config.js';
import { store } from './store.js';
import { rpc } from './sync.js';
import { isIOS, isStandalone } from './utils.js';

export const pushSupported = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const pushActive = () =>
  !!store.prefs.pushEndpoint && pushSupported() && Notification.permission === 'granted';

function b64ToBytes(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export async function enablePush() {
  if (store.demo) throw new Error('Notificações ficam desativadas no modo demonstração.');
  if (!store.prefs.householdCode) throw new Error('Primeiro conecte o app com o código da casa.');
  if (!pushSupported()) {
    throw new Error(isIOS() && !isStandalone()
      ? 'No iPhone, as notificações só funcionam com o app instalado na Tela de Início.'
      : 'Este navegador não aceita notificações.');
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notificações não permitidas. Libere nos ajustes do aparelho.');
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ||
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID_PUBLIC) }));
  store.prefs.pushEndpoint = sub.endpoint;
  store.savePrefs();
  await registerPush(sub);
}

/** Envia (ou atualiza) a inscrição e as preferências de aviso para o servidor. */
export async function registerPush(sub) {
  if (!store.prefs.householdCode || !pushSupported() || store.demo) return;
  if (!sub) sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  if (!sub) { store.prefs.pushEndpoint = null; store.savePrefs(); return; }
  const p = store.prefs;
  await rpc('register_push', {
    p_code: p.householdCode, p_subscription: sub.toJSON(), p_name: p.myName,
    p_hour: p.notifyHour, p_days: p.daysBefore, p_due_day: p.notifyOnDueDay,
    p_overdue: p.notifyOverdue, p_partner: p.notifyPartnerPayments,
    p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo',
  });
}

let timer = null;
export function pushPrefsChanged() {
  store.savePrefs();
  if (!store.prefs.pushEndpoint) return;
  clearTimeout(timer);
  timer = setTimeout(() => registerPush().catch(() => {}), 800);
}

export async function testPush() {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/lembretes`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ test_endpoint: store.prefs.pushEndpoint }),
  });
  const j = await res.json().catch(() => ({}));
  if (j.result !== 'ok') throw new Error('Não consegui enviar. Toque em "Ativar notificações" de novo.');
}

export async function disablePush() {
  try {
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (sub) {
      await rpc('unregister_push', { p_endpoint: sub.endpoint }).catch(() => {});
      await sub.unsubscribe();
    }
  } catch { /* sem service worker */ }
  store.prefs.pushEndpoint = null;
  store.savePrefs();
}
