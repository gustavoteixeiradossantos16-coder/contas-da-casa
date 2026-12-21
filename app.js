'use strict';
/* Contas da Casa — versão web (iPhone). Usa o mesmo servidor e o mesmo formato de dados do app Android. */

const SUPABASE_URL = 'https://xsmiqetqhzpvikhwbwyl.supabase.co';
const SUPABASE_KEY = 'sb_publishable_QboNr0cD9qE8xE2_ooUQYg_8koE2OCF';
const VAPID_PUBLIC = 'BAUTMCl7_8DdLWDEiWDjtTs4AybfXPBQ03EVUqIbFY6GJQCRpyIoWbrEzRtGBPw5EpZptbYe4GLAxaerzfTk3H8';
const VERSION = '2.0-web';

const CATEGORIES = ['Moradia', 'Energia', 'Água', 'Gás', 'Internet', 'Telefone', 'Cartão de crédito', 'Mercado',
  'Saúde', 'Educação', 'Transporte', 'Seguro', 'Assinaturas', 'Empréstimo', 'Lazer', 'Outros'];
const PALETTE = ['#2E7D32', '#1565C0', '#EF6C00', '#6A1B9A', '#C62828', '#00838F', '#F9A825', '#4E342E',
  '#AD1457', '#558B2F', '#283593', '#757575'];

// ---------------- Utilidades ----------------
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const money = (v) => brl.format(v || 0);
const pad2 = (n) => String(n).padStart(2, '0');

function parseMoney(text) {
  let t = String(text || '').trim().replace('R$', '').replace(/\s/g, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const v = Number(t);
  return Number.isFinite(v) && v >= 0 ? v : null;
}
const moneyInput = (v) => (v ? v.toFixed(2).replace('.', ',') : '');

// Meses no formato "AAAA-MM"
const ymIdx = (ym) => { const [y, m] = ym.split('-').map(Number); return y * 12 + (m - 1); };
const idxYm = (i) => `${Math.floor(i / 12)}-${pad2((i % 12) + 1)}`;
const ymAdd = (ym, n) => idxYm(ymIdx(ym) + n);
const ymNow = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`; };
const daysIn = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
function ymLabel(ym) {
  const [y, m] = ym.split('-').map(Number);
  const name = new Date(y, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long' });
  return name.charAt(0).toUpperCase() + name.slice(1) + ' de ' + y;
}
function ymShort(ym) {
  const [y, m] = ym.split('-').map(Number);
  const name = new Date(y, m - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  return name.charAt(0).toUpperCase() + name.slice(1) + '/' + y;
}
const monthAbbr = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '').slice(0, 3); };

let lastT = 0;
const now = () => (lastT = Math.max(Date.now(), lastT + 1));
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
  const r = (crypto.getRandomValues(new Uint8Array(1))[0] & 15); return (c === 'x' ? r : (r & 3) | 8).toString(16);
}));

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2500);
}

const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// ---------------- Armazenamento local ----------------
const DEFAULT_PREFS = { myName: '', people: [], householdCode: null, onboarded: false, notifyHour: 9, daysBefore: 2,
  notifyOnDueDay: true, notifyOverdue: true, notifyPartnerPayments: true, pushEndpoint: null };

const store = {
  bills: [], payments: [], dirty: new Set(), cursor: 0, prefs: { ...DEFAULT_PREFS },
  load() {
    try {
      const d = JSON.parse(localStorage.getItem('cc.data') || '{}');
      this.bills = d.bills || []; this.payments = d.payments || [];
      this.dirty = new Set(d.dirty || []); this.cursor = d.cursor || 0;
    } catch (_) { /* começa vazio */ }
    try { this.prefs = { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem('cc.prefs') || '{}') }; } catch (_) { }
  },
  save() {
    localStorage.setItem('cc.data', JSON.stringify({ bills: this.bills, payments: this.payments, dirty: [...this.dirty], cursor: this.cursor }));
  },
  savePrefs() { localStorage.setItem('cc.prefs', JSON.stringify(this.prefs)); },
};

// ---------------- Regras das contas ----------------
function occurs(b, ym) {
  if (b.deleted) return false;
  const s = ymIdx(b.startMonth), i = ymIdx(ym);
  if (i < s) return false;
  return b.installments == null || i - s < b.installments;
}
const instLabel = (b, ym) => (b.installments > 1 ? `${ymIdx(ym) - ymIdx(b.startMonth) + 1}/${b.installments}` : null);
const dueDay = (b, ym) => Math.min(b.dueDay, daysIn(ym));
function daysLeft(ym, day) {
  const [y, m] = ym.split('-').map(Number);
  const t = new Date();
  return Math.round((Date.UTC(y, m - 1, day) - Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())) / 86400000);
}
const paymentOf = (billId, ym) => store.payments.find((p) => p.billId === billId && p.month === ym && !p.deleted) || null;

function entriesFor(ym) {
  return store.bills.filter((b) => occurs(b, ym)).map((b) => {
    const p = paymentOf(b.id, ym); const day = dueDay(b, ym);
    return { bill: b, ym, day, payment: p, paid: !!p, amount: p ? p.amount : b.amount, days: daysLeft(ym, day) };
  }).sort((a, b) => (a.paid - b.paid) || (a.day - b.day) || a.bill.name.localeCompare(b.bill.name));
}
function owners() {
  const set = ['Casa', store.prefs.myName, ...store.prefs.people, ...store.bills.filter((b) => !b.deleted).map((b) => b.owner)]
    .map((x) => (x || '').trim()).filter(Boolean);
  return [...new Set(set)];
}
function dueText(d) {
  if (d < -1) return `Venceu há ${-d} dias`;
  if (d === -1) return 'Venceu ontem';
  if (d === 0) return 'Vence hoje';
  if (d === 1) return 'Vence amanhã';
  return `Vence em ${d} dias`;
}

// ---------------- Alterações (marcam para sincronizar) ----------------
function changed() { store.save(); render(); syncSoon(); }

function upsertBill(b) {
  b.updatedAt = now();
  store.bills = store.bills.filter((x) => x.id !== b.id).concat(b);
  store.dirty.add('bill:' + b.id); changed();
}
function deleteBill(id) {
  const t = now();
  store.bills = store.bills.map((b) => (b.id === id ? { ...b, deleted: true, updatedAt: t } : b));
  store.payments = store.payments.map((p) => {
    if (p.billId === id && !p.deleted) { store.dirty.add('payment:' + p.id); return { ...p, deleted: true, updatedAt: t }; }
    return p;
  });
  store.dirty.add('bill:' + id); changed();
}
function markPaid(billId, ym, amount) {
  const t = now(); const id = `${billId}|${ym}`;
  const p = { id, billId, month: ym, amount, paidAt: t, paidBy: store.prefs.myName, updatedAt: t, deleted: false };
  store.payments = store.payments.filter((x) => x.id !== id).concat(p);
  store.dirty.add('payment:' + id); changed();
}
function unmarkPaid(billId, ym) {
  const id = `${billId}|${ym}`;
  store.payments = store.payments.map((p) => (p.id === id ? { ...p, deleted: true, updatedAt: now() } : p));
  store.dirty.add('payment:' + id); changed();
}

// ---------------- Sincronização ----------------
const sync = { running: false, last: 0, error: null };

async function rpc(fn, body) {
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (_) { throw new Error('Sem conexão com a internet.'); }
  const text = await res.text();
  if (!res.ok) {
    let msg = text; try { msg = JSON.parse(text).message || text; } catch (_) { }
    if (msg.includes('casa_nao_encontrada')) throw new Error('Código da casa não encontrado. Confira se digitou certo.');
    if (msg.includes('codigo_curto')) throw new Error('Código inválido.');
    throw new Error(`Erro no servidor (${res.status}).`);
  }
  return text ? JSON.parse(text) : null;
}

const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
function newCode() {
  const r = crypto.getRandomValues(new Uint8Array(12));
  const raw = [...r].map((x) => ALPHABET[x % 32]).join('');
  return raw.match(/.{4}/g).join('-');
}
const normalizeCode = (c) => (String(c).toUpperCase().replace(/[^A-Z0-9]/g, '').match(/.{1,4}/g) || []).join('-');

let syncing = null;
async function syncNow() {
  const code = store.prefs.householdCode;
  if (!code) return false;
  if (syncing) return syncing;
  syncing = (async () => {
    sync.running = true; renderSyncIcon();
    try {
      const pending = [...store.dirty].map((key) => {
        const [kind, ...rest] = key.split(':'); const id = rest.join(':');
        const rec = kind === 'bill' ? store.bills.find((b) => b.id === id) : store.payments.find((p) => p.id === id);
        return rec ? { kind, id, updatedAt: rec.updatedAt, data: rec } : null;
      }).filter(Boolean);
      const resp = await rpc('sync', { p_code: code, p_since: store.cursor, p_records: pending.map((r) => ({ kind: r.kind, data: r.data })) });
      // confirmados: tira da fila o que não mudou de novo enquanto enviava
      for (const r of pending) {
        const cur = r.kind === 'bill' ? store.bills.find((b) => b.id === r.id) : store.payments.find((p) => p.id === r.id);
        if (!cur || cur.updatedAt === r.updatedAt) store.dirty.delete(`${r.kind}:${r.id}`);
      }
      // junta o que veio do servidor (vence o mais recente)
      const bills = new Map(store.bills.map((b) => [b.id, b]));
      const pays = new Map(store.payments.map((p) => [p.id, p]));
      for (const { kind, data } of resp.records || []) {
        const map = kind === 'bill' ? bills : pays;
        const local = map.get(data.id);
        if (!local || data.updatedAt > local.updatedAt) { map.set(data.id, data); store.dirty.delete(`${kind}:${data.id}`); }
      }
      store.bills = [...bills.values()]; store.payments = [...pays.values()];
      store.cursor = resp.cursor ?? store.cursor;
      store.save();
      sync.last = Date.now(); sync.error = null;
      return true;
    } catch (e) {
      sync.error = e.message || 'Erro ao sincronizar.';
      return false;
    } finally {
      sync.running = false; syncing = null; render();
    }
  })();
  return syncing;
}
let syncTimer = null;
function syncSoon() {
  if (!store.prefs.householdCode) return;
  clearTimeout(syncTimer); syncTimer = setTimeout(syncNow, 1500);
}

async function createHousehold() {
  const code = newCode();
  await rpc('create_household', { p_code: code });
  await joined(code);
  return code;
}
async function joinHousehold(input) {
  const code = normalizeCode(input);
  if (code.replace(/-/g, '').length !== 12) throw new Error('O código tem 12 letras/números.');
  await rpc('sync', { p_code: code, p_since: Number.MAX_SAFE_INTEGER, p_records: [] });
  await joined(code);
}
async function joined(code) {
  store.cursor = 0;
  store.bills.forEach((b) => store.dirty.add('bill:' + b.id));
  store.payments.forEach((p) => store.dirty.add('payment:' + p.id));
  store.save();
  store.prefs.householdCode = code; store.savePrefs();
  await syncNow();
  if (store.prefs.pushEndpoint) registerPush().catch(() => { });
}

// ---------------- Notificações (Web Push) ----------------
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function b64ToBytes(b64) {
  const p = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

async function enablePush() {
  if (!store.prefs.householdCode) throw new Error('Primeiro conecte o app com o código da casa (logo acima).');
  if (!pushSupported()) {
    throw new Error(isIOS && !isStandalone()
      ? 'No iPhone, as notificações só funcionam com o app instalado na Tela de Início (veja as instruções no topo).'
      : 'Este navegador não aceita notificações.');
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notificações não permitidas. Libere em Ajustes do iPhone > Notificações > Contas.');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID_PUBLIC) });
  store.prefs.pushEndpoint = sub.endpoint; store.savePrefs();
  await registerPush(sub);
}

async function registerPush(sub) {
  if (!store.prefs.householdCode || !pushSupported()) return;
  if (!sub) { const reg = await navigator.serviceWorker.ready; sub = await reg.pushManager.getSubscription(); }
  if (!sub) { store.prefs.pushEndpoint = null; store.savePrefs(); return; }
  const p = store.prefs;
  await rpc('register_push', {
    p_code: p.householdCode, p_subscription: sub.toJSON(), p_name: p.myName, p_hour: p.notifyHour, p_days: p.daysBefore,
    p_due_day: p.notifyOnDueDay, p_overdue: p.notifyOverdue, p_partner: p.notifyPartnerPayments,
    p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo',
  });
}
let pushTimer = null;
function pushSettingsChanged() {
  store.savePrefs();
  if (store.prefs.pushEndpoint) { clearTimeout(pushTimer); pushTimer = setTimeout(() => registerPush().catch(() => { }), 800); }
}
async function testPush() {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/lembretes`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ test_endpoint: store.prefs.pushEndpoint }),
  });
  const j = await res.json().catch(() => ({}));
  if (j.result !== 'ok') throw new Error('Não consegui enviar. Toque em "Ativar notificações" de novo.');
}
async function disablePush() {
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) { await rpc('unregister_push', { p_endpoint: sub.endpoint }).catch(() => { }); await sub.unsubscribe(); }
  } catch (_) { }
  store.prefs.pushEndpoint = null; store.savePrefs();
}

// ---------------- Estado da tela ----------------
const ui = {
  tab: 'contas', month: ymNow(), owner: null,
  edit: null,      // formulário de conta aberto
  pay: null,       // { billId, ym, amount }
  confirm: null,   // { title, text, ok, action }
  onboard: { step: 0, name: '', partner: '', code: null },
  setup: { joining: false, code: '', loading: false, error: null },
  newPerson: '', range: 6, pushMsg: null, pushBusy: false,
};

// ---------------- Telas ----------------
function syncIconHtml() {
  if (!store.prefs.householdCode) return '';
  let ico = '☁️';
  if (sync.running) ico = '<span class="spin">↻</span>';
  else if (sync.error) ico = '⚠️';
  else if (sync.last) ico = '✅';
  return `<button class="icon-btn" id="syncicon" data-act="sync" aria-label="Sincronizar">${ico}</button>`;
}
function renderSyncIcon() { const el = $('#syncicon'); if (el) el.outerHTML = syncIconHtml(); }

const topbar = (title, left = '', right = '') =>
  `<header class="topbar">${left}<h1>${esc(title)}</h1>${right}${syncIconHtml()}</header>`;

function installBanner() {
  if (!isIOS || isStandalone()) return '';
  return `<div class="install">📲 <b>Instale o app no iPhone:</b> no Safari, toque em <b>Compartilhar</b> (o quadrado com a setinha ↑)
    e depois em <b>“Adicionar à Tela de Início”</b>. Abra pelo ícone novo, assim as notificações funcionam.</div>`;
}

function monthSelector() {
  return `<div class="month">
    <button class="icon-btn" data-act="month" data-n="-1" aria-label="Mês anterior">‹</button>
    <div class="label"><b>${ymLabel(ui.month)}</b>
      ${ui.month !== ymNow() ? '<button class="link" data-act="month-now">Voltar para o mês atual</button>' : ''}</div>
    <button class="icon-btn" data-act="month" data-n="1" aria-label="Próximo mês">›</button>
  </div>`;
}

function viewContas() {
  const all = entriesFor(ui.month);
  const ownersHere = [...new Set(all.map((e) => e.bill.owner))].sort();
  if (ui.owner && !ownersHere.includes(ui.owner)) ui.owner = null;
  const list = ui.owner ? all.filter((e) => e.bill.owner === ui.owner) : all;
  const paid = list.filter((e) => e.paid), open = list.filter((e) => !e.paid);
  const sum = (l) => l.reduce((s, e) => s + e.amount, 0);
  const db = store.prefs.daysBefore;
  const overdue = open.filter((e) => e.days < 0).length;
  const soon = open.filter((e) => e.days >= 0 && e.days <= db).length;
  const frac = list.length ? (paid.length / list.length) * 100 : 0;

  const rows = list.map((e) => {
    let st, color, bg;
    if (e.paid) [st, color, bg] = ['Paga', 'var(--green)', 'var(--green-light)'];
    else if (e.days < 0) [st, color, bg] = [dueText(e.days), 'var(--red)', 'var(--red-light)'];
    else if (e.days <= db) [st, color, bg] = [dueText(e.days), 'var(--orange)', 'var(--orange-light)'];
    else [st, color, bg] = [dueText(e.days), 'var(--gray)', '#EEF2EE'];
    const inst = instLabel(e.bill, e.ym);
    const paidBy = e.payment ? (() => {
      const d = new Date(e.payment.paidAt);
      return `<div class="paidby">Paga${e.payment.paidBy ? ' por ' + esc(e.payment.paidBy) : ''} em ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}</div>`;
    })() : '';
    return `<div class="bill ${e.paid ? 'paid' : ''} ${!e.paid && e.days < 0 ? 'late' : ''}" data-act="edit" data-id="${esc(e.bill.id)}">
      <button class="check ${e.paid ? 'on' : ''}" data-act="toggle" data-id="${esc(e.bill.id)}" aria-label="${e.paid ? 'Desmarcar' : 'Marcar como paga'}">${e.paid ? '✓' : ''}</button>
      <div class="info">
        <div class="name">${esc(e.bill.name)}${inst ? ` (${inst})` : ''}</div>
        <div class="sub">Dia ${pad2(e.day)}/${ui.month.slice(5)} · ${esc(e.bill.owner)} · ${esc(e.bill.category)}</div>
        ${paidBy}
      </div>
      <div class="right">
        <div class="amount">${e.amount > 0 ? money(e.amount) : 'A definir'}</div>
        <span class="status" style="color:${color};background:${bg}">${st}</span>
      </div>
    </div>`;
  }).join('');

  return `${topbar('Contas da Casa')}
  <main class="stack">
    ${installBanner()}
    ${monthSelector()}
    <div class="summary">
      <div class="muted">Falta pagar${ui.owner ? ' · ' + esc(ui.owner) : ''}</div>
      <div class="big">${money(sum(open))}</div>
      <div class="progress"><div style="width:${frac}%"></div></div>
      <div style="margin-top:8px;font-weight:600">${paid.length} de ${list.length} contas pagas</div>
      <div class="row"><div><small>Pago</small><span>${money(sum(paid))}</span></div>
        <div><small>Total do mês</small><span>${money(sum(list))}</span></div></div>
      ${overdue || soon ? `<div class="badges">
        ${overdue ? `<span class="badge" style="background:var(--red)">${overdue} vencida${overdue > 1 ? 's' : ''}</span>` : ''}
        ${soon ? `<span class="badge" style="background:var(--orange)">${soon} vence${soon > 1 ? 'm' : ''} em breve</span>` : ''}
      </div>` : ''}
    </div>
    ${ownersHere.length > 1 ? `<div class="chips">
      <button class="chip ${!ui.owner ? 'on' : ''}" data-act="owner" data-v="">Todos</button>
      ${ownersHere.map((o) => `<button class="chip ${ui.owner === o ? 'on' : ''}" data-act="owner" data-v="${esc(o)}">${esc(o)}</button>`).join('')}
    </div>` : ''}
    ${list.length ? rows : '<div class="empty">Nenhuma conta neste mês.<br>Toque em “+ Nova conta” para cadastrar.</div>'}
  </main>
  <button class="fab" data-act="new">＋ Nova conta</button>`;
}

function viewEdit() {
  const f = ui.edit;
  const ownersList = owners();
  const amountOk = f.amount.trim() === '' || parseMoney(f.amount) !== null;
  const dayV = Number(f.day); const dayOk = Number.isInteger(dayV) && dayV >= 1 && dayV <= 31;
  const instV = Number(f.inst); const instOk = Number.isInteger(instV) && instV >= 2 && instV <= 360;
  return `<div class="screen" id="editscreen">
    ${topbar(f.id ? 'Editar conta' : 'Nova conta',
      '<button class="icon-btn" data-act="close-edit" aria-label="Voltar">←</button>',
      f.id ? '<button class="icon-btn" data-act="delete" aria-label="Excluir">🗑️</button>' : '')}
    <main>
      <label class="field ${f.tried && !f.name.trim() ? 'err' : ''}"><span>Nome da conta (ex: Luz, Nubank, Aluguel)</span>
        <input data-f="name" value="${esc(f.name)}" autocapitalize="sentences" maxlength="60"></label>
      <div class="row2" style="margin-top:12px">
        <label class="field ${!amountOk ? 'err' : ''}"><span>Valor (R$)</span>
          <input data-f="amount" value="${esc(f.amount)}" inputmode="decimal" placeholder="0,00">
          <small>Vazio se o valor varia</small></label>
        <label class="field ${f.tried && !dayOk ? 'err' : ''}"><span>Dia do vencimento</span>
          <input data-f="day" value="${esc(f.day)}" inputmode="numeric" maxlength="2" placeholder="1 a 31"></label>
      </div>

      <div class="section-title">De quem é a conta?</div>
      <div class="chips">${ownersList.map((o) => `<button class="chip ${!f.customOwner.trim() && f.owner === o ? 'on' : ''}" data-act="f-owner" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>
      <label class="field" style="margin-top:8px"><span>Ou digite outro nome</span>
        <input data-f="customOwner" value="${esc(f.customOwner)}" autocapitalize="words" maxlength="30"></label>

      <div class="section-title">Categoria</div>
      <div class="chips">${CATEGORIES.map((c) => `<button class="chip ${f.category === c ? 'on' : ''}" data-act="f-cat" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>

      <div class="section-title">Repetição</div>
      <div class="seg">${[['monthly', 'Todo mês'], ['inst', 'Parcelada'], ['once', 'Uma vez']].map(([k, l]) =>
        `<button class="${f.repeat === k ? 'on' : ''}" data-act="f-repeat" data-v="${k}">${l}</button>`).join('')}</div>
      ${f.repeat === 'inst' ? `<label class="field ${f.tried && !instOk ? 'err' : ''}" style="margin-top:12px"><span>Número de parcelas</span>
        <input data-f="inst" value="${esc(f.inst)}" inputmode="numeric" maxlength="3"></label>` : ''}
      <div class="stepper" style="margin-top:12px">
        <span class="lbl">${f.repeat === 'monthly' ? 'A partir de:' : f.repeat === 'inst' ? '1ª parcela em:' : 'Mês:'}</span>
        <button data-act="f-start" data-n="-1">‹</button><span class="val">${ymShort(f.start)}</span><button data-act="f-start" data-n="1">›</button>
      </div>

      <div class="section-title">Código de barras, PIX ou observação (opcional)</div>
      <label class="field"><textarea data-f="notes" rows="3" placeholder="Cole aqui o código para pagar depois">${esc(f.notes)}</textarea></label>
      ${f.notes.trim() ? '<button class="link" data-act="copy-notes">📋 Copiar código</button>' : ''}

      <p class="hint">🔔 Aviso ${store.prefs.daysBefore} dia${store.prefs.daysBefore > 1 ? 's' : ''} antes do vencimento perguntando se já foi paga (dá para mudar em Ajustes).</p>
      ${f.tried && !(f.name.trim() && amountOk && dayOk && (f.repeat !== 'inst' || instOk)) ? '<p class="error">Preencha o nome e o dia do vencimento corretamente.</p>' : ''}
      <button class="btn" data-act="save" style="margin-top:12px">Salvar</button>
    </main>
  </div>`;
}

function openEdit(id) {
  const b = id ? store.bills.find((x) => x.id === id) : null;
  ui.edit = b ? {
    id: b.id, name: b.name, amount: moneyInput(b.amount), day: String(b.dueDay), owner: b.owner, customOwner: '',
    category: b.category, repeat: b.installments == null ? 'monthly' : b.installments === 1 ? 'once' : 'inst',
    inst: b.installments > 1 ? String(b.installments) : '', start: b.startMonth, notes: b.notes || '', createdAt: b.createdAt, tried: false,
  } : {
    id: null, name: '', amount: '', day: '', owner: owners()[0], customOwner: '', category: CATEGORIES[0],
    repeat: 'monthly', inst: '', start: ui.month, notes: '', createdAt: null, tried: false,
  };
  render();
}

function saveEdit() {
  const f = ui.edit; f.tried = true;
  const amount = f.amount.trim() === '' ? 0 : parseMoney(f.amount);
  const day = Number(f.day); const inst = Number(f.inst);
  const ok = f.name.trim() && amount !== null && Number.isInteger(day) && day >= 1 && day <= 31 &&
    (f.repeat !== 'inst' || (Number.isInteger(inst) && inst >= 2 && inst <= 360));
  if (!ok) { render(); return; }
  const t = now();
  upsertBill({
    id: f.id || uuid(), name: f.name.trim(), amount, dueDay: day, owner: f.customOwner.trim() || f.owner,
    category: f.category, startMonth: f.start, installments: f.repeat === 'monthly' ? null : f.repeat === 'once' ? 1 : inst,
    notes: f.notes.trim(), createdAt: f.createdAt || t, updatedAt: t, deleted: false,
  });
  ui.edit = null; render();
  toast('Conta salva');
}

function viewPay() {
  const p = ui.pay; const b = store.bills.find((x) => x.id === p.billId);
  if (!b) { ui.pay = null; return ''; }
  const day = dueDay(b, p.ym);
  return `<div class="modal-bg" data-act="close-pay"><div class="modal" data-stop>
    <h3>Marcar como paga</h3>
    <div>${esc(b.name)} — vencimento ${pad2(day)}/${p.ym.slice(5)}</div>
    ${b.notes ? `<div class="hint" style="margin-top:8px;word-break:break-all">${esc(b.notes)}</div>
      <button class="link" data-act="copy-bill-notes" data-id="${esc(b.id)}">📋 Copiar código</button>` : ''}
    <label class="field" style="margin-top:12px"><span>Valor pago (R$)</span>
      <input id="payamount" value="${esc(p.amount)}" inputmode="decimal"></label>
    <div class="btns" style="margin-top:16px;justify-content:flex-end">
      <button class="btn outline small" data-act="close-pay">Cancelar</button>
      <button class="btn small" data-act="confirm-pay">Confirmar</button>
    </div>
  </div></div>`;
}

function viewConfirm() {
  const c = ui.confirm;
  return `<div class="modal-bg" data-act="close-confirm"><div class="modal" data-stop>
    <h3>${esc(c.title)}</h3><p class="hint" style="font-size:15px">${esc(c.text)}</p>
    <div class="btns" style="justify-content:flex-end">
      <button class="btn outline small" data-act="close-confirm">Cancelar</button>
      <button class="btn danger small" data-act="confirm-ok">${esc(c.ok)}</button>
    </div></div></div>`;
}

// ---------- Gráficos ----------
function donutSvg(slices) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  const r = 70, c = 2 * Math.PI * r, gap = slices.length > 1 ? 2 : 0;
  let off = 0;
  const arcs = slices.map((s) => {
    const len = (s.value / total) * c;
    const el = `<circle r="${r}" cx="100" cy="100" fill="none" stroke="${s.color}" stroke-width="32"
      stroke-dasharray="${Math.max(len - gap, 0.5)} ${c}" stroke-dashoffset="${-off}" transform="rotate(-90 100 100)"/>`;
    off += len; return el;
  }).join('');
  return `<svg viewBox="0 0 200 200" width="200" height="200">${arcs}
    <text x="100" y="94" text-anchor="middle" font-size="13" fill="#616161">Total</text>
    <text x="100" y="114" text-anchor="middle" font-size="15" font-weight="700">${esc(money(total))}</text></svg>`;
}

function monthlySvg(count) {
  const months = Array.from({ length: count }, (_, i) => ymAdd(ui.month, i - count + 1));
  const vals = months.map((m) => { const e = entriesFor(m); return [e.filter((x) => x.paid).reduce((s, x) => s + x.amount, 0), e.reduce((s, x) => s + x.amount, 0)]; });
  const max = Math.max(1, ...vals.map((v) => v[1]));
  const W = 320, H = 150, slot = W / count, bw = slot * 0.6;
  let g = '';
  for (let i = 0; i <= 3; i++) g += `<line x1="0" x2="${W}" y1="${(H * i) / 4}" y2="${(H * i) / 4}" stroke="#E0E0E0"/>`;
  const bars = vals.map(([p, t], i) => {
    const x = slot * i + (slot - bw) / 2, ht = (t / max) * H, hp = (p / max) * H, rr = bw / 4;
    return (ht > 0 ? `<rect x="${x}" y="${H - ht}" width="${bw}" height="${ht}" rx="${rr}" fill="#A5D6A7"/>` : '') +
      (hp > 0 ? `<rect x="${x}" y="${H - hp}" width="${bw}" height="${hp}" rx="${rr}" fill="#2E7D32"/>` : '');
  }).join('');
  const labels = months.map((m, i) => `<text x="${slot * i + slot / 2}" y="${H + 16}" text-anchor="middle" font-size="${count > 6 ? 9 : 11}"
    fill="${m === ui.month ? '#2E7D32' : '#616161'}" font-weight="${m === ui.month ? 700 : 400}">${monthAbbr(m)}</text>`).join('');
  const totals = vals.map((v) => v[1]).filter((v) => v > 0);
  return `<svg viewBox="0 0 ${W} ${H + 22}" width="100%">${g}${bars}${labels}</svg>
    <div class="dots"><span><i style="background:#2E7D32"></i>Pago</span><span><i style="background:#A5D6A7"></i>Não pago</span></div>
    ${totals.length ? `<p class="hint">Média: ${money(totals.reduce((a, b) => a + b, 0) / totals.length)} por mês · Maior: ${money(Math.max(...totals))}</p>` : ''}`;
}

function viewGraficos() {
  const entries = entriesFor(ui.month);
  const total = entries.reduce((s, e) => s + e.amount, 0);
  const prev = entriesFor(ymAdd(ui.month, -1)).reduce((s, e) => s + e.amount, 0);
  const diff = prev > 0 ? ((total - prev) / prev) * 100 : null;
  const empty = '<p class="empty" style="padding:16px 0">Sem valores neste mês.</p>';

  const cats = {};
  entries.forEach((e) => { cats[e.bill.category] = (cats[e.bill.category] || 0) + e.amount; });
  const slices = Object.entries(cats).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
    .map(([label, value], i) => ({ label, value, color: PALETTE[i % PALETTE.length] }));
  const sliceTotal = slices.reduce((s, x) => s + x.value, 0);

  const byOwner = {};
  entries.forEach((e) => { const o = byOwner[e.bill.owner] || (byOwner[e.bill.owner] = [0, 0]); o[e.paid ? 0 : 1] += e.amount; });
  const ownerRows = Object.entries(byOwner).sort((a, b) => (b[1][0] + b[1][1]) - (a[1][0] + a[1][1]));
  const maxOwner = Math.max(0.01, ...ownerRows.map(([, v]) => v[0] + v[1]));

  const top = entries.filter((e) => e.amount > 0).sort((a, b) => b.amount - a.amount).slice(0, 5);

  return `${topbar('Gráficos')}
  <main class="stack">
    ${monthSelector()}
    <div class="card" style="display:flex;align-items:flex-end">
      <div style="flex:1"><div class="hint">Total do mês</div><div style="font-size:24px;font-weight:800">${money(total)}</div></div>
      ${diff !== null ? `<div style="text-align:right"><div class="hint">vs. mês anterior</div>
        <div style="font-size:20px;font-weight:800;color:${diff > 0 ? 'var(--red)' : 'var(--green)'}">${diff >= 0 ? '▲' : '▼'} ${Math.abs(diff).toFixed(0)}%</div></div>` : ''}
    </div>
    <div class="card"><h2>Gastos por categoria</h2>
      ${slices.length ? `<div style="text-align:center">${donutSvg(slices)}</div>
        ${slices.map((s) => `<div class="legend-row"><span class="dot" style="background:${s.color}"></span>
          <span class="nm">${esc(s.label)}</span><span class="pc">${((s.value / sliceTotal) * 100).toFixed(0)}%</span>
          <span class="vl">${money(s.value)}</span></div>`).join('')}` : empty}
    </div>
    <div class="card"><h2>Por pessoa</h2>
      ${ownerRows.some(([, v]) => v[0] + v[1] > 0) ? ownerRows.map(([o, [p, f]]) => `
        <div style="display:flex;font-weight:600"><span style="flex:1">${esc(o)}</span><span>${money(p + f)}</span></div>
        <div class="hbar"><div style="width:${(p / maxOwner) * 100}%;background:var(--green)"></div><div style="width:${(f / maxOwner) * 100}%;background:var(--orange)"></div></div>
        <div class="hint" style="margin-bottom:12px">Pago ${money(p)} · Falta ${money(f)}</div>`).join('') +
        '<div class="dots"><span><i style="background:var(--green)"></i>Pago</span><span><i style="background:var(--orange)"></i>Falta pagar</span></div>' : empty}
    </div>
    <div class="card"><h2>Evolução mensal</h2>
      <div class="seg" style="margin-bottom:16px">${[6, 12].map((n) => `<button class="${ui.range === n ? 'on' : ''}" data-act="range" data-v="${n}">${n} meses</button>`).join('')}</div>
      ${monthlySvg(ui.range)}
    </div>
    <div class="card"><h2>Maiores contas do mês</h2>
      ${top.length ? top.map((e, i) => `<div class="legend-row"><span class="pc" style="width:20px">${i + 1}.</span>
        <span class="nm">${esc(e.bill.name)}</span><span class="vl">${money(e.amount)}</span></div>`).join('') : empty}
    </div>
  </main>`;
}

// ---------- Ajustes ----------
function setupHtml(allowSkip) {
  const s = ui.setup;
  return `<p class="hint" style="font-size:14px">Para vocês dois verem as mesmas contas: um celular cria o código da casa e o outro entra com esse código.
    <b>Se o código já foi criado no outro celular, escolha “Já tenho um código”.</b></p>
    ${!s.joining ? `
      <button class="btn outline" data-act="setup-join" ${s.loading ? 'disabled' : ''}>Já tenho um código</button>
      <button class="btn" data-act="setup-create" style="margin-top:8px" ${s.loading ? 'disabled' : ''}>Criar código da casa</button>` : `
      <label class="field"><span>Código da casa</span>
        <input id="joincode" value="${esc(s.code)}" placeholder="XXXX-XXXX-XXXX" autocapitalize="characters" autocomplete="off"
          style="font-family:ui-monospace,Menlo,monospace;font-size:20px;letter-spacing:1px"></label>
      <div class="btns" style="margin-top:8px">
        <button class="btn small" data-act="setup-enter" ${s.loading ? 'disabled' : ''}>Entrar</button>
        <button class="btn outline small" data-act="setup-back" ${s.loading ? 'disabled' : ''}>Voltar</button>
      </div>`}
    ${allowSkip ? `<button class="link" data-act="setup-skip" style="display:block;margin:12px auto 0" ${s.loading ? 'disabled' : ''}>Agora não (dá para fazer depois em Ajustes)</button>` : ''}
    ${s.loading ? '<p class="hint"><span class="spin">↻</span> Conectando…</p>' : ''}
    ${s.error ? `<p class="error">${esc(s.error)}</p>` : ''}`;
}

function inviteText(code) {
  return `Vamos usar o Contas da Casa juntos! Use o código da casa: ${code}`;
}

function viewAjustes() {
  const p = store.prefs; const code = p.householdCode;
  const pushOn = !!p.pushEndpoint && pushSupported() && Notification.permission === 'granted';
  const time = sync.last ? new Date(sync.last).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : null;
  return `${topbar('Ajustes')}
  <main class="stack">
    ${installBanner()}
    <div class="card"><h2>Sincronização entre celulares</h2>
      ${code ? `
        <div class="hint">Código da casa</div><div class="code">${esc(code)}</div>
        <div class="btns" style="margin-top:8px">
          <button class="btn outline small" data-act="copy-code">📋 Copiar</button>
          <button class="btn outline small" data-act="share-code">📤 Enviar</button>
        </div>
        <p class="hint" style="${sync.error ? 'color:var(--red)' : ''}">${sync.running ? 'Sincronizando…' : sync.error ? '⚠️ ' + esc(sync.error) : time ? '✅ Sincronizado às ' + time : 'Aguardando sincronização'}</p>
        <div class="btns"><button class="btn small" data-act="sync">Sincronizar agora</button>
          <button class="link" style="color:var(--red)" data-act="leave">Desconectar</button></div>
        <p class="hint">Os celulares com este código veem as mesmas contas. Sincroniza ao abrir o app, a cada alteração e a cada minuto com o app aberto.</p>`
      : setupHtml(false)}
    </div>

    <div class="card"><h2>Notificações</h2>
      ${pushOn ? '<p class="hint" style="color:var(--green);font-weight:600">✅ Notificações ativadas neste aparelho</p>'
      : `<p class="hint">Ative para receber o aviso antes do vencimento${isIOS ? ' (precisa do app instalado na Tela de Início e iOS 16.4 ou mais novo)' : ''}.</p>
         <button class="btn" data-act="push-on" ${ui.pushBusy ? 'disabled' : ''}>🔔 Ativar notificações</button>`}
      ${ui.pushMsg ? `<p class="${ui.pushMsg.err ? 'error' : 'hint'}">${esc(ui.pushMsg.text)}</p>` : ''}
      <hr>
      <div class="stepper"><span class="lbl">Avisar quantos dias antes</span>
        <button data-act="days" data-n="-1">−</button><span class="val">${p.daysBefore} dia${p.daysBefore > 1 ? 's' : ''}</span><button data-act="days" data-n="1">＋</button></div>
      <div class="stepper" style="margin-top:6px"><span class="lbl">Horário do aviso</span>
        <button data-act="hour" data-n="-1">−</button><span class="val">${pad2(p.notifyHour)}:00</span><button data-act="hour" data-n="1">＋</button></div>
      <hr>
      <label class="switch"><span>Avisar no dia do vencimento</span><input type="checkbox" data-pref="notifyOnDueDay" ${p.notifyOnDueDay ? 'checked' : ''}></label>
      <label class="switch"><span>Avisar quando atrasar</span><input type="checkbox" data-pref="notifyOverdue" ${p.notifyOverdue ? 'checked' : ''}></label>
      <label class="switch"><span>Avisar quando a outra pessoa pagar</span><input type="checkbox" data-pref="notifyPartnerPayments" ${p.notifyPartnerPayments ? 'checked' : ''}></label>
      ${pushOn ? `<div class="btns" style="margin-top:8px"><button class="btn outline small" data-act="push-test">Testar notificação</button>
        <button class="link" style="color:var(--red)" data-act="push-off">Desativar</button></div>` : ''}
      <p class="hint">No iPhone não há botão “Já paguei” na notificação: toque nela e o app abre pronto para marcar a conta como paga.</p>
    </div>

    <div class="card"><h2>Pessoas</h2>
      <label class="field"><span>Seu nome (aparece em “Paga por…”)</span>
        <input data-pref-text="myName" value="${esc(p.myName)}" autocapitalize="words" maxlength="30"></label>
      <div class="hint" style="margin:12px 0 6px">Outras pessoas da casa (toque para remover)</div>
      <div class="chips">${p.people.map((x) => `<button class="chip" data-act="rm-person" data-v="${esc(x)}">${esc(x)} ✕</button>`).join('') || '<span class="hint">Nenhuma</span>'}</div>
      <div class="row2" style="margin-top:8px;align-items:flex-end">
        <label class="field"><span>Adicionar pessoa</span><input id="newperson" autocapitalize="words" maxlength="30"></label>
        <button class="btn small" style="flex:none" data-act="add-person">Adicionar</button>
      </div>
    </div>

    <div class="card"><h2>Backup</h2>
      <p class="hint">Gera um arquivo com todas as contas e pagamentos.</p>
      <button class="btn outline small" data-act="export">Exportar dados</button>
    </div>
    <p class="hint" style="text-align:center">Contas da Casa · versão ${VERSION}</p>
  </main>`;
}

function viewOnboarding() {
  const o = ui.onboard;
  let body;
  if (o.step === 0) {
    body = `<h2>Como você se chama?</h2>
      <label class="field"><span>Seu nome</span><input id="ob-name" value="${esc(o.name)}" autocapitalize="words" maxlength="30"></label>
      <label class="field" style="margin-top:10px"><span>Nome do marido/esposa (opcional)</span><input id="ob-partner" value="${esc(o.partner)}" autocapitalize="words" maxlength="30"></label>
      <p class="hint">Os nomes servem para separar de quem é cada conta e mostrar quem pagou.</p>
      <button class="btn" data-act="ob-next">Continuar</button>`;
  } else if (o.step === 1) {
    body = `<h2>Sincronizar com o outro celular</h2>${setupHtml(true)}`;
  } else {
    body = `<h2>Pronto! 🎉</h2><p>Este é o código da sua casa. No outro celular, escolha “Já tenho um código”.</p>
      <div class="code">${esc(o.code)}</div>
      <div class="btns" style="margin:12px 0 16px"><button class="btn outline small" data-act="copy-code">📋 Copiar</button>
        <button class="btn outline small" data-act="share-code">📤 Enviar</button></div>
      <button class="btn" data-act="ob-finish">Começar</button>`;
  }
  return `<div class="onboard"><h1>Contas da Casa</h1>
    <p class="lead">Organize as contas da casa, veja o que já foi pago e receba avisos antes de vencer.</p>
    ${installBanner() ? installBanner() + '<div style="height:12px"></div>' : ''}
    <div class="card">${body}</div></div>`;
}

function tabbar() {
  const t = (k, ico, l) => `<button class="${ui.tab === k ? 'on' : ''}" data-act="tab" data-v="${k}"><span class="ico">${ico}</span>${l}</button>`;
  return `<nav class="tabbar">${t('contas', '🧾', 'Contas')}${t('graficos', '📊', 'Gráficos')}${t('ajustes', '⚙️', 'Ajustes')}</nav>`;
}

// ---------------- Renderização ----------------
function render() {
  const app = $('#app');
  const editScroll = $('#editscreen')?.scrollTop;
  const active = document.activeElement;
  const focusKey = active && (active.dataset?.f || active.id || active.dataset?.prefText);
  const caret = active && 'selectionStart' in active ? active.selectionStart : null;

  let html;
  if (!store.prefs.onboarded) html = viewOnboarding();
  else {
    html = ui.tab === 'contas' ? viewContas() : ui.tab === 'graficos' ? viewGraficos() : viewAjustes();
    html += tabbar();
    if (ui.edit) html += viewEdit();
  }
  if (ui.pay) html += viewPay();
  if (ui.confirm) html += viewConfirm();
  app.innerHTML = html;

  if (editScroll != null && $('#editscreen')) $('#editscreen').scrollTop = editScroll;
  if (focusKey) {
    const el = app.querySelector(`[data-f="${focusKey}"], #${CSS.escape(focusKey)}, [data-pref-text="${focusKey}"]`);
    if (el) { el.focus(); if (caret != null && el.setSelectionRange) try { el.setSelectionRange(caret, caret); } catch (_) { } }
  }
}

// ---------------- Eventos ----------------
async function copy(text, what = 'Código') {
  try { await navigator.clipboard.writeText(text); toast(`${what} copiado`); }
  catch (_) { prompt('Copie o texto:', text); }
}
async function share(text) {
  if (navigator.share) { try { await navigator.share({ text }); } catch (_) { } } else copy(text, 'Texto');
}

async function runSetup(fn) {
  ui.setup.loading = true; ui.setup.error = null; render();
  try { const r = await fn(); ui.setup = { joining: false, code: '', loading: false, error: null }; return r; }
  catch (e) { ui.setup.loading = false; ui.setup.error = e.message; render(); throw e; }
}

const actions = {
  tab: (el) => { ui.tab = el.dataset.v; window.scrollTo(0, 0); render(); },
  month: (el) => { ui.month = ymAdd(ui.month, Number(el.dataset.n)); render(); },
  'month-now': () => { ui.month = ymNow(); render(); },
  owner: (el) => { ui.owner = el.dataset.v || null; render(); },
  sync: () => { syncNow(); toast(sync.error || 'Sincronizando…'); },
  new: () => openEdit(null),
  edit: (el) => openEdit(el.dataset.id),
  toggle: (el) => {
    const id = el.dataset.id; const p = paymentOf(id, ui.month);
    if (p) { unmarkPaid(id, ui.month); toast('Desmarcada'); }
    else { const b = store.bills.find((x) => x.id === id); ui.pay = { billId: id, ym: ui.month, amount: moneyInput(b.amount) }; render(); $('#payamount')?.focus(); }
  },
  'close-pay': () => { ui.pay = null; render(); },
  'confirm-pay': () => {
    const txt = $('#payamount').value; const v = txt.trim() === '' ? 0 : parseMoney(txt);
    if (v === null) { toast('Valor inválido'); return; }
    const { billId, ym } = ui.pay; ui.pay = null; markPaid(billId, ym, v); toast('Marcada como paga ✅');
  },
  'copy-bill-notes': (el) => copy(store.bills.find((b) => b.id === el.dataset.id)?.notes || ''),
  'close-edit': () => { ui.edit = null; render(); },
  save: () => saveEdit(),
  delete: () => {
    ui.confirm = { title: 'Excluir conta?', text: `“${ui.edit.name}” e todo o histórico de pagamentos dela serão apagados.`, ok: 'Excluir',
      action: () => { deleteBill(ui.edit.id); ui.edit = null; toast('Conta excluída'); } };
    render();
  },
  'close-confirm': () => { ui.confirm = null; render(); },
  'confirm-ok': () => { const a = ui.confirm.action; ui.confirm = null; a(); render(); },
  'f-owner': (el) => { ui.edit.owner = el.dataset.v; ui.edit.customOwner = ''; render(); },
  'f-cat': (el) => { ui.edit.category = el.dataset.v; render(); },
  'f-repeat': (el) => { ui.edit.repeat = el.dataset.v; render(); },
  'f-start': (el) => { ui.edit.start = ymAdd(ui.edit.start, Number(el.dataset.n)); render(); },
  'copy-notes': () => copy(ui.edit.notes),
  range: (el) => { ui.range = Number(el.dataset.v); render(); },
  'copy-code': () => copy(store.prefs.householdCode || ui.onboard.code),
  'share-code': () => share(inviteText(store.prefs.householdCode || ui.onboard.code)),
  leave: () => {
    ui.confirm = { title: 'Desconectar este aparelho?', text: 'As contas continuam salvas aqui, mas param de sincronizar. Dá para entrar de novo com o código.', ok: 'Desconectar',
      action: async () => { await disablePush(); store.prefs.householdCode = null; store.cursor = 0; store.save(); store.savePrefs(); sync.last = 0; sync.error = null; render(); } };
    render();
  },
  'setup-join': () => { ui.setup.joining = true; ui.setup.error = null; render(); $('#joincode')?.focus(); },
  'setup-back': () => { ui.setup.joining = false; ui.setup.error = null; render(); },
  'setup-create': async () => {
    try {
      const code = await runSetup(createHousehold);
      if (!store.prefs.onboarded) { ui.onboard.code = code; ui.onboard.step = 2; }
      render();
    } catch (_) { }
  },
  'setup-enter': async () => {
    ui.setup.code = $('#joincode').value;
    try {
      await runSetup(() => joinHousehold(ui.setup.code));
      if (!store.prefs.onboarded) { store.prefs.onboarded = true; store.savePrefs(); }
      toast('Conectado! As contas foram sincronizadas.'); render();
    } catch (_) { }
  },
  'setup-skip': () => { store.prefs.onboarded = true; store.savePrefs(); render(); },
  'ob-next': () => {
    const n = $('#ob-name').value.trim(); const p = $('#ob-partner').value.trim();
    if (!n) { toast('Digite seu nome'); return; }
    store.prefs.myName = n;
    store.prefs.people = [...new Set([...store.prefs.people, p].filter((x) => x && x !== n))];
    store.savePrefs(); ui.onboard.step = 1; render();
  },
  'ob-finish': () => { store.prefs.onboarded = true; store.savePrefs(); render(); },
  'push-on': async () => {
    ui.pushBusy = true; ui.pushMsg = null; render();
    try { await enablePush(); ui.pushMsg = { text: 'Pronto! Você vai receber os avisos neste aparelho.' }; }
    catch (e) { ui.pushMsg = { text: e.message || 'Não foi possível ativar.', err: true }; }
    ui.pushBusy = false; render();
  },
  'push-test': async () => {
    try { await testPush(); toast('Notificação enviada'); } catch (e) { ui.pushMsg = { text: e.message, err: true }; render(); }
  },
  'push-off': async () => { await disablePush(); ui.pushMsg = { text: 'Notificações desativadas.' }; render(); },
  days: (el) => { store.prefs.daysBefore = Math.min(7, Math.max(1, store.prefs.daysBefore + Number(el.dataset.n))); pushSettingsChanged(); render(); },
  hour: (el) => { store.prefs.notifyHour = Math.min(22, Math.max(6, store.prefs.notifyHour + Number(el.dataset.n))); pushSettingsChanged(); render(); },
  'rm-person': (el) => { store.prefs.people = store.prefs.people.filter((x) => x !== el.dataset.v); store.savePrefs(); render(); },
  'add-person': () => {
    const n = $('#newperson').value.trim();
    if (n && !store.prefs.people.includes(n)) { store.prefs.people.push(n); store.savePrefs(); }
    render();
  },
  export: () => {
    const data = JSON.stringify({ app: 'Contas da Casa', version: 2, bills: store.bills.filter((b) => !b.deleted), payments: store.payments.filter((p) => !p.deleted) }, null, 2);
    const file = new File([data], `contas-da-casa-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file] }).catch(() => { });
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); }
  },
};

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  // clique dentro do modal não fecha o modal
  if (el.classList.contains('modal-bg') && ev.target.closest('[data-stop]')) return;
  ev.preventDefault();
  const fn = actions[el.dataset.act];
  if (fn) fn(el);
});
document.addEventListener('input', (ev) => {
  const t = ev.target;
  if (t.dataset.f && ui.edit) {
    let v = t.value;
    if (t.dataset.f === 'day' || t.dataset.f === 'inst') { v = v.replace(/\D/g, ''); if (v !== t.value) t.value = v; }
    ui.edit[t.dataset.f] = v;
  } else if (t.dataset.prefText) {
    store.prefs[t.dataset.prefText] = t.value.slice(0, 30); pushSettingsChanged();
  } else if (t.id === 'joincode') {
    ui.setup.code = t.value;
  } else if (t.id === 'ob-name') ui.onboard.name = t.value;
  else if (t.id === 'ob-partner') ui.onboard.partner = t.value;
});
document.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.dataset.pref) { store.prefs[t.dataset.pref] = t.checked; pushSettingsChanged(); }
});

// Abrir pelo toque na notificação: ?pagar=idDaConta|AAAA-MM
function handleDeepLink(url) {
  const u = new URL(url, location.href);
  const v = u.searchParams.get('pagar');
  if (!v) return;
  history.replaceState(null, '', location.pathname);
  const [billId, ym] = [v.slice(0, v.lastIndexOf('|')), v.slice(v.lastIndexOf('|') + 1)];
  const b = store.bills.find((x) => x.id === billId);
  if (!b || !store.prefs.onboarded) return;
  ui.tab = 'contas'; ui.month = ym; ui.edit = null;
  if (!paymentOf(billId, ym)) ui.pay = { billId, ym, amount: moneyInput(b.amount) };
  render();
}

// ---------------- Início ----------------
store.load();
render();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => { });
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.type === 'open') syncNow().then(() => handleDeepLink(e.data.url)); });
}
syncNow().then(() => handleDeepLink(location.href));
handleDeepLink(location.href);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { syncNow(); render(); } });
setInterval(() => { if (document.visibilityState === 'visible') syncNow(); }, 60000);
if (store.prefs.pushEndpoint) registerPush().catch(() => { });
