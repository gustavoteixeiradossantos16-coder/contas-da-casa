// Testes das regras de negócio e da sincronização (rodam com `node --test`, sem navegador).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  occurs, installmentLabel, dueDayIn, entriesFor, summarize,
  pendingRecords, confirmPushed, mergeRemote,
} from '../js/model.js';
import { parseMoney, ymAdd, daysUntil, dueText } from '../js/utils.js';
import { buildDemoData } from '../js/demo.js';

const bill = (over = {}) => ({
  id: 'b1', name: 'Luz', amount: 100, dueDay: 10, owner: 'Casa', category: 'Energia',
  startMonth: '2026-01', installments: null, createdAt: 1, updatedAt: 1, ...over,
});

test('conta mensal aparece a partir do mês inicial', () => {
  const b = bill();
  assert.equal(occurs(b, '2025-12'), false);
  assert.equal(occurs(b, '2026-01'), true);
  assert.equal(occurs(b, '2030-07'), true);
  assert.equal(occurs({ ...b, deleted: true }, '2026-03'), false);
});

test('parcelada aparece só nos N meses, com rótulo 3/10', () => {
  const b = bill({ startMonth: '2026-11', installments: 10 });
  assert.equal(occurs(b, '2026-10'), false);
  assert.equal(occurs(b, '2027-08'), true);   // 10ª parcela
  assert.equal(occurs(b, '2027-09'), false);
  assert.equal(installmentLabel(b, '2027-01'), '3/10');
  assert.equal(installmentLabel(bill(), '2026-05'), null);
});

test('conta única aparece em um mês só', () => {
  const b = bill({ startMonth: '2026-05', installments: 1 });
  assert.deepEqual(['2026-04', '2026-05', '2026-06'].map((m) => occurs(b, m)), [false, true, false]);
});

test('vencimento dia 31 vira o último dia em meses curtos', () => {
  const b = bill({ dueDay: 31 });
  assert.equal(dueDayIn(b, '2027-02'), 28);
  assert.equal(dueDayIn(b, '2028-02'), 29); // bissexto
  assert.equal(dueDayIn(b, '2026-04'), 30);
  assert.equal(dueDayIn(b, '2026-12'), 31);
});

test('lista do mês: não pagas primeiro, por vencimento; resumo bate', () => {
  const today = new Date(2026, 11, 12); // 12/12/2026
  const data = {
    bills: [bill({ id: 'a', name: 'Aluguel', amount: 1000, dueDay: 5 }), bill({ id: 'b', name: 'Internet', amount: 100, dueDay: 20 }),
      bill({ id: 'c', name: 'Água', amount: 50, dueDay: 13 })],
    payments: [{ id: 'a|2026-12', billId: 'a', month: '2026-12', amount: 990, paidAt: 1, updatedAt: 1 }],
  };
  const e = entriesFor(data, '2026-12', today);
  assert.deepEqual(e.map((x) => x.bill.id), ['c', 'b', 'a']);
  assert.equal(e[0].days, 1);
  const s = summarize(e, 2);
  assert.deepEqual(s, { total: 1140, paidValue: 990, openValue: 150, paidCount: 1, count: 3, overdue: 0, soon: 1 });
});

test('valores em reais: vírgula, ponto de milhar e inválidos', () => {
  assert.equal(parseMoney('1.234,56'), 1234.56);
  assert.equal(parseMoney('150,9'), 150.9);
  assert.equal(parseMoney('R$ 99.90'), 99.9);
  assert.equal(parseMoney('abc'), null);
  assert.equal(parseMoney('-5'), null);
  assert.equal(parseMoney(''), null);
});

test('datas: soma de meses e dias até o vencimento', () => {
  assert.equal(ymAdd('2026-12', 1), '2027-01');
  assert.equal(ymAdd('2026-01', -1), '2025-12');
  assert.equal(daysUntil('2026-12', 25, new Date(2026, 11, 23)), 2);
  assert.equal(dueText(-3), 'Venceu há 3 dias');
  assert.equal(dueText(1), 'Vence amanhã');
});

// ---------------- Sincronização ----------------
// Servidor falso com as mesmas regras da função SQL `sync` (last-write-wins + cursor).
function fakeServer() {
  const rows = new Map(); let seq = 0;
  return (since, records) => {
    for (const { kind, data } of records) {
      const key = `${kind}:${data.id}`; const ex = rows.get(key);
      if (!ex || ex.data.updatedAt < data.updatedAt) rows.set(key, { kind, data: structuredClone(data), seq: ++seq });
    }
    const out = [...rows.values()].filter((r) => r.seq > since).sort((a, b) => a.seq - b.seq);
    return { records: out.map(({ kind, data }) => ({ kind, data: structuredClone(data) })), cursor: out.at(-1)?.seq ?? since };
  };
}
function device(server) {
  return {
    data: { bills: [], payments: [] }, dirty: new Set(), cursor: 0,
    edit(kind, rec) {
      const list = kind === 'bill' ? 'bills' : 'payments';
      this.data[list] = this.data[list].filter((x) => x.id !== rec.id).concat(rec);
      this.dirty.add(`${kind}:${rec.id}`);
    },
    sync() {
      const pending = pendingRecords(this.data, this.dirty);
      const resp = server(this.cursor, pending.map((r) => ({ kind: r.kind, data: r.data })));
      confirmPushed(this.data, this.dirty, pending);
      this.data = mergeRemote(this.data, this.dirty, resp.records);
      this.cursor = resp.cursor;
    },
  };
}

test('dois aparelhos convergem para os mesmos dados', () => {
  const server = fakeServer();
  const a = device(server), b = device(server);
  a.edit('bill', bill({ id: 'luz', updatedAt: 10 }));
  a.edit('payment', { id: 'luz|2026-12', billId: 'luz', month: '2026-12', amount: 120, paidAt: 11, updatedAt: 11 });
  a.sync();
  b.edit('bill', bill({ id: 'net', name: 'Internet', updatedAt: 12 }));
  b.sync();
  assert.equal(b.data.bills.length, 2);
  b.edit('payment', { id: 'luz|2026-12', billId: 'luz', month: '2026-12', amount: 120, paidAt: 11, updatedAt: 20, deleted: true });
  b.sync(); a.sync();
  assert.equal(a.data.payments[0].deleted, true);
  const norm = (d) => ({ bills: [...d.bills].sort((x, y) => x.id.localeCompare(y.id)), payments: [...d.payments].sort((x, y) => x.id.localeCompare(y.id)) });
  assert.deepEqual(norm(a.data), norm(b.data));
  assert.equal(a.dirty.size + b.dirty.size, 0);
});

test('vence a alteração mais recente, mesmo enviada antes', () => {
  const server = fakeServer();
  const a = device(server), b = device(server);
  a.edit('bill', bill({ id: 'x', amount: 100, updatedAt: 1 })); a.sync(); b.sync();
  a.edit('bill', bill({ id: 'x', amount: 300, updatedAt: 30 }));
  b.edit('bill', bill({ id: 'x', amount: 200, updatedAt: 20 }));
  a.sync(); b.sync(); a.sync();
  assert.equal(a.data.bills[0].amount, 300);
  assert.equal(b.data.bills[0].amount, 300);
});

test('alteração feita durante o envio continua na fila', () => {
  const a = device(fakeServer());
  a.edit('bill', bill({ id: 'g', updatedAt: 1 }));
  const pending = pendingRecords(a.data, a.dirty);
  a.edit('bill', bill({ id: 'g', name: 'Gás', updatedAt: 2 }));
  confirmPushed(a.data, a.dirty, pending);
  assert.deepEqual([...a.dirty], ['bill:g']);
});

test('dados de demonstração são consistentes', () => {
  const today = new Date(2026, 11, 20);
  const d = buildDemoData(today);
  assert.ok(d.bills.length >= 10);
  const ids = new Set(d.bills.map((b) => b.id));
  assert.ok(d.payments.every((p) => ids.has(p.billId) && p.id === `${p.billId}|${p.month}`));
  const e = entriesFor(d, '2026-12', today);
  assert.ok(e.some((x) => !x.paid && x.days < 0), 'mostra ao menos uma conta atrasada');
  assert.ok(e.some((x) => !x.paid && x.days >= 0), 'mostra contas a vencer');
  assert.deepEqual(buildDemoData(today), d, 'determinístico');
});
