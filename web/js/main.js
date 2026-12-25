// Ponto de entrada: renderização, ações da interface e inicialização.
import { esc, toast, ymAdd, ymOf, moneyInput, parseMoney } from './utils.js';
import { store, setOnChange, upsertBill, deleteBill, markPaid, unmarkPaid, exportJson } from './store.js';
import { paymentOf } from './model.js';
import { syncNow, syncSoon, setOnSyncStatus, createHousehold, joinHousehold, leaveHousehold, syncState } from './sync.js';
import { enablePush, registerPush, pushPrefsChanged, testPush, disablePush } from './push.js';
import { ui, setRenderer, render } from './state.js';
import { sidebar, tabbar, syncButton } from './views/shell.js';
import { billsView } from './views/bills.js';
import { chartsView } from './views/charts.js';
import { settingsView, onboardingView } from './views/settings.js';
import { openEditor, editorView, payView, confirmView, billFromForm } from './views/editor.js';

const $ = (s) => document.querySelector(s);

// ---------------- Renderização ----------------
function view() {
  if (!store.prefs.onboarded) return onboardingView();
  const page = ui.tab === 'graficos' ? chartsView() : ui.tab === 'ajustes' ? settingsView() : billsView();
  return `<div class="app-shell">${sidebar()}<div class="content">${page}</div>${tabbar()}</div>`;
}

function draw() {
  const app = $('#app');
  // Preserva foco, cursor e rolagem entre renderizações.
  const active = document.activeElement;
  const focusSel = active?.dataset?.f ? `[data-f="${active.dataset.f}"]`
    : active?.dataset?.prefText ? `[data-pref-text="${active.dataset.prefText}"]`
      : active?.id && active.tagName !== 'BUTTON' ? `#${CSS.escape(active.id)}` : null;
  const caret = active && 'selectionStart' in active ? active.selectionStart : null;
  const editScroll = $('#editbody')?.scrollTop;

  let html = view();
  if (store.prefs.onboarded && ui.edit) html += editorView();
  if (ui.pay) html += payView();
  if (ui.confirm) html += confirmView();
  app.innerHTML = html;
  document.body.classList.toggle('modal-open', !!(ui.edit || ui.pay || ui.confirm));

  if (editScroll != null && $('#editbody')) $('#editbody').scrollTop = editScroll;
  if (focusSel) {
    const el = app.querySelector(focusSel);
    if (el) {
      el.focus({ preventScroll: true });
      if (caret != null && el.setSelectionRange) try { el.setSelectionRange(caret, caret); } catch { /* inputmode numérico */ }
    }
  }
}
setRenderer(draw);
setOnChange(() => { render(); syncSoon(); });
setOnSyncStatus(() => {
  // Atualiza só o botão de sincronização enquanto sincroniza; tela toda ao terminar.
  if (syncState.running) { const b = $('#syncbtn'); if (b) b.outerHTML = syncButton(); } else render();
});

// ---------------- Ações ----------------
async function copy(text, what = 'Código') {
  try { await navigator.clipboard.writeText(text); toast(`${what} copiado`); } catch { prompt('Copie o texto:', text); }
}
async function share(text) {
  if (navigator.share) { try { await navigator.share({ text }); } catch { /* cancelado */ } } else copy(text, 'Convite');
}
const inviteText = (code) => `Vamos organizar as contas da casa juntos no Contas da Casa! ${location.origin}${location.pathname} — código da casa: ${code}`;

async function runSetup(fn) {
  ui.setup.loading = true; ui.setup.error = null; render();
  try {
    const r = await fn();
    ui.setup = { joining: false, code: '', loading: false, error: null };
    return r;
  } catch (e) {
    ui.setup.loading = false; ui.setup.error = e.message; render();
    throw e;
  }
}

function startPay(billId, ym) {
  const b = store.data.bills.find((x) => x.id === billId);
  if (!b) return;
  ui.pay = { billId, ym, amount: moneyInput(b.amount) };
  render();
  setTimeout(() => $('#payamount')?.focus(), 50);
}

const actions = {
  tab: (el) => { ui.tab = el.dataset.v; render(); window.scrollTo(0, 0); },
  month: (el) => { ui.month = ymAdd(ui.month, Number(el.dataset.n)); render(); },
  'month-now': () => { ui.month = ymOf(); render(); },
  owner: (el) => { ui.owner = el.dataset.v || null; render(); },
  sync: () => { syncNow(); toast(syncState.error || 'Sincronizando…'); },

  new: () => { openEditor(null); render(); setTimeout(() => $('[data-f="name"]')?.focus(), 50); },
  edit: (el) => { openEditor(el.dataset.id); render(); },
  'close-edit': () => { ui.edit = null; render(); },
  save: () => {
    const bill = billFromForm(ui.edit);
    if (!bill) { ui.edit.tried = true; render(); return; }
    ui.edit = null;
    upsertBill(bill);
    toast('Conta salva');
  },
  delete: () => {
    const { id, name } = ui.edit;
    ui.confirm = {
      title: 'Excluir conta?', ok: 'Excluir', text: `“${name}” e o histórico de pagamentos dela serão apagados.`,
      action: () => { ui.edit = null; deleteBill(id); toast('Conta excluída'); },
    };
    render();
  },
  'f-owner': (el) => { ui.edit.owner = el.dataset.v; ui.edit.customOwner = ''; render(); },
  'f-cat': (el) => { ui.edit.category = el.dataset.v; render(); },
  'f-repeat': (el) => { ui.edit.repeat = el.dataset.v; render(); },
  'f-start': (el) => { ui.edit.start = ymAdd(ui.edit.start, Number(el.dataset.n)); render(); },

  toggle: (el) => {
    const id = el.dataset.id;
    if (paymentOf(store.data, id, ui.month)) { unmarkPaid(id, ui.month); toast('Pagamento desmarcado'); } else startPay(id, ui.month);
  },
  'close-pay': () => { ui.pay = null; render(); },
  'confirm-pay': () => {
    const txt = $('#payamount').value;
    const v = txt.trim() === '' ? 0 : parseMoney(txt);
    if (v === null) { toast('Valor inválido'); return; }
    const { billId, ym } = ui.pay;
    ui.pay = null;
    markPaid(billId, ym, v);
    toast('Conta marcada como paga');
  },
  'copy-bill-notes': (el) => copy(store.data.bills.find((b) => b.id === el.dataset.id)?.notes || ''),
  'close-confirm': () => { ui.confirm = null; render(); },
  'confirm-ok': () => { const a = ui.confirm.action; ui.confirm = null; a(); render(); },

  range: (el) => { ui.range = Number(el.dataset.v); render(); },

  'copy-code': () => copy(store.prefs.householdCode || ui.onboard.code),
  'share-code': () => share(inviteText(store.prefs.householdCode || ui.onboard.code)),
  leave: () => {
    ui.confirm = {
      title: 'Desconectar este aparelho?', ok: 'Desconectar',
      text: 'As contas continuam salvas aqui, mas param de sincronizar. Você pode entrar de novo com o código depois.',
      action: async () => { await disablePush(); leaveHousehold(); render(); },
    };
    render();
  },
  'setup-join': () => { ui.setup.joining = true; ui.setup.error = null; render(); $('#joincode')?.focus(); },
  'setup-back': () => { ui.setup.joining = false; ui.setup.error = null; render(); },
  'setup-create': async () => {
    try {
      const code = await runSetup(createHousehold);
      if (!store.prefs.onboarded) { ui.onboard.code = code; ui.onboard.step = 2; }
      render();
    } catch { /* erro já exibido */ }
  },
  'setup-enter': async () => {
    ui.setup.code = $('#joincode').value;
    try {
      await runSetup(() => joinHousehold(ui.setup.code));
      if (!store.prefs.onboarded) { store.prefs.onboarded = true; store.savePrefs(); }
      toast('Conectado! As contas foram sincronizadas.');
      render();
    } catch { /* erro já exibido */ }
  },
  'setup-skip': () => { store.prefs.onboarded = true; store.savePrefs(); render(); },

  'ob-next': () => {
    const name = $('#ob-name').value.trim(), partner = $('#ob-partner').value.trim();
    if (!name) { toast('Digite seu nome'); $('#ob-name').focus(); return; }
    store.prefs.myName = name;
    store.prefs.people = [...new Set([...store.prefs.people, partner].filter((x) => x && x !== name))];
    store.savePrefs();
    ui.onboard.step = 1; render();
  },
  'ob-back': () => { ui.onboard.step = 0; render(); },
  'ob-finish': () => { store.prefs.onboarded = true; store.savePrefs(); render(); },

  demo: () => { store.enterDemo(); Object.assign(ui, { tab: 'contas', month: ymOf(), owner: null }); render(); window.scrollTo(0, 0); },
  'exit-demo': () => { store.exitDemo(); Object.assign(ui, { tab: 'contas', month: ymOf(), owner: null, edit: null, pay: null }); ui.onboard.step = 0; render(); },

  'push-on': async () => {
    ui.pushBusy = true; ui.pushMsg = null; render();
    try { await enablePush(); ui.pushMsg = { text: 'Pronto! Você vai receber os avisos neste aparelho.' }; } catch (e) { ui.pushMsg = { text: e.message, err: true }; }
    ui.pushBusy = false; render();
  },
  'push-test': async () => {
    try { await testPush(); toast('Notificação de teste enviada'); } catch (e) { ui.pushMsg = { text: e.message, err: true }; render(); }
  },
  'push-off': async () => { await disablePush(); ui.pushMsg = { text: 'Notificações desativadas.' }; render(); },
  days: (el) => { store.prefs.daysBefore = Math.min(7, Math.max(1, store.prefs.daysBefore + Number(el.dataset.n))); pushPrefsChanged(); render(); },
  hour: (el) => { store.prefs.notifyHour = Math.min(22, Math.max(6, store.prefs.notifyHour + Number(el.dataset.n))); pushPrefsChanged(); render(); },
  'rm-person': (el) => { store.prefs.people = store.prefs.people.filter((x) => x !== el.dataset.v); store.savePrefs(); render(); },
  'add-person': () => {
    const n = $('#newperson').value.trim();
    if (n && !store.prefs.people.includes(n)) { store.prefs.people.push(n); store.savePrefs(); }
    render();
  },
  export: () => {
    const file = new File([exportJson()], `contas-da-casa-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) navigator.share({ files: [file] }).catch(() => {});
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); }
  },
};

// ---------------- Eventos ----------------
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  // Clique dentro da janela não fecha a janela (só o fundo escuro fecha).
  if (el.classList.contains('overlay') && ev.target.closest('[data-stop]')) return;
  ev.preventDefault();
  actions[el.dataset.act]?.(el);
});

document.addEventListener('input', (ev) => {
  const t = ev.target;
  if (t.dataset.f && ui.edit) {
    let v = t.value;
    if (t.dataset.f === 'day' || t.dataset.f === 'inst') { v = v.replace(/\D/g, ''); if (v !== t.value) t.value = v; }
    ui.edit[t.dataset.f] = v;
  } else if (t.dataset.prefText) {
    store.prefs[t.dataset.prefText] = t.value.slice(0, 30);
    pushPrefsChanged();
  } else if (t.id === 'joincode') ui.setup.code = t.value;
  else if (t.id === 'ob-name') ui.onboard.name = t.value;
  else if (t.id === 'ob-partner') ui.onboard.partner = t.value;
});

document.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.dataset.pref) { store.prefs[t.dataset.pref] = t.checked; pushPrefsChanged(); }
});

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') {
    if (ui.confirm) ui.confirm = null; else if (ui.pay) ui.pay = null; else if (ui.edit) ui.edit = null; else return;
    render();
  } else if (ev.key === 'Enter' && !ev.shiftKey && ev.target.tagName === 'INPUT') {
    if (ui.pay) actions['confirm-pay']();
    else if (ev.target.id === 'joincode') actions['setup-enter']();
    else if (ev.target.id === 'newperson') actions['add-person']();
    else if (ev.target.id === 'ob-name' || ev.target.id === 'ob-partner') actions['ob-next']();
  }
});

/** Toque na notificação: ?pagar=<idDaConta>|AAAA-MM abre a tela de pagamento. */
function handleDeepLink(url) {
  const v = new URL(url, location.href).searchParams.get('pagar');
  if (!v) return;
  history.replaceState(null, '', location.pathname);
  const cut = v.lastIndexOf('|');
  const billId = v.slice(0, cut), ym = v.slice(cut + 1);
  if (!store.prefs.onboarded || !store.data.bills.some((b) => b.id === billId)) return;
  Object.assign(ui, { tab: 'contas', month: ym, edit: null });
  if (!paymentOf(store.data, billId, ym)) startPay(billId, ym); else render();
}

// ---------------- Início ----------------
store.load();
render();
handleDeepLink(location.href);
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data?.type === 'open') syncNow().then(() => handleDeepLink(e.data.url));
  });
}
syncNow();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { syncNow(); render(); } });
setInterval(() => { if (document.visibilityState === 'visible') syncNow(); }, 60000);
if (store.prefs.pushEndpoint && !store.demo) registerPush().catch(() => {});
// Exposto para depuração no console.
window.__contas = { store, esc };
