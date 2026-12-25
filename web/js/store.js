// Estado persistente: contas, pagamentos, fila de sincronização e preferências.
// No modo demonstração tudo fica em chaves separadas, sem tocar nos dados reais.
import { DEFAULT_PREFS } from './config.js';
import { clock } from './utils.js';
import { paymentId } from './model.js';
import { buildDemoData, DEMO_PREFS } from './demo.js';

const isDemo = () => localStorage.getItem('cc.mode') === 'demo';
const k = (name) => (isDemo() ? `cc.demo.${name}` : `cc.${name}`);

export const store = {
  /** @type {import('./model.js').Data} */
  data: { bills: [], payments: [] },
  dirty: new Set(),
  cursor: 0,
  prefs: { ...DEFAULT_PREFS },
  get demo() { return isDemo(); },

  load() {
    this.data = { bills: [], payments: [] };
    this.dirty = new Set(); this.cursor = 0;
    try {
      const d = JSON.parse(localStorage.getItem(k('data')) || '{}');
      this.data = { bills: d.bills || [], payments: d.payments || [] };
      this.dirty = new Set(d.dirty || []);
      this.cursor = d.cursor || 0;
    } catch { /* começa vazio */ }
    try { this.prefs = { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(k('prefs')) || '{}') }; }
    catch { this.prefs = { ...DEFAULT_PREFS }; }
  },
  save() {
    localStorage.setItem(k('data'), JSON.stringify({ ...this.data, dirty: [...this.dirty], cursor: this.cursor }));
  },
  savePrefs() { localStorage.setItem(k('prefs'), JSON.stringify(this.prefs)); },

  enterDemo() {
    localStorage.setItem('cc.mode', 'demo');
    localStorage.setItem(k('data'), JSON.stringify({ ...buildDemoData(), dirty: [], cursor: 0 }));
    localStorage.setItem(k('prefs'), JSON.stringify({ ...DEFAULT_PREFS, ...DEMO_PREFS }));
    this.load();
  },
  exitDemo() {
    localStorage.removeItem('cc.demo.data');
    localStorage.removeItem('cc.demo.prefs');
    localStorage.removeItem('cc.mode');
    this.load();
  },
};

// ---------------- Alterações (cada uma entra na fila de sincronização) ----------------
let onChange = () => {};
export const setOnChange = (fn) => { onChange = fn; };
const changed = () => { store.save(); onChange(); };

export function upsertBill(bill) {
  bill.updatedAt = clock();
  store.data.bills = store.data.bills.filter((b) => b.id !== bill.id).concat(bill);
  store.dirty.add(`bill:${bill.id}`);
  changed();
}

export function deleteBill(id) {
  const t = clock();
  store.data.bills = store.data.bills.map((b) => (b.id === id ? { ...b, deleted: true, updatedAt: t } : b));
  store.data.payments = store.data.payments.map((p) => {
    if (p.billId !== id || p.deleted) return p;
    store.dirty.add(`payment:${p.id}`);
    return { ...p, deleted: true, updatedAt: t };
  });
  store.dirty.add(`bill:${id}`);
  changed();
}

export function markPaid(billId, ym, amount) {
  const t = clock();
  const id = paymentId(billId, ym);
  const p = { id, billId, month: ym, amount, paidAt: t, paidBy: store.prefs.myName, updatedAt: t, deleted: false };
  store.data.payments = store.data.payments.filter((x) => x.id !== id).concat(p);
  store.dirty.add(`payment:${id}`);
  changed();
}

export function unmarkPaid(billId, ym) {
  const id = paymentId(billId, ym);
  store.data.payments = store.data.payments.map((p) => (p.id === id ? { ...p, deleted: true, updatedAt: clock() } : p));
  store.dirty.add(`payment:${id}`);
  changed();
}

export function exportJson() {
  return JSON.stringify({
    app: 'Contas da Casa', version: 2, exportedAt: new Date().toISOString(),
    bills: store.data.bills.filter((b) => !b.deleted),
    payments: store.data.payments.filter((p) => !p.deleted),
  }, null, 2);
}
