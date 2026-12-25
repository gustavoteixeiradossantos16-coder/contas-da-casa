// Regras das contas e da sincronização. Funções puras: recebem os dados e devolvem resultados,
// o que permite testá-las sem navegador (ver tests/).
import { ymIdx, daysIn, daysUntil } from './utils.js';

/**
 * @typedef {{id:string,name:string,amount:number,dueDay:number,owner:string,category:string,
 *   startMonth:string,installments:number|null,notes?:string,createdAt:number,updatedAt:number,deleted?:boolean}} Bill
 * @typedef {{id:string,billId:string,month:string,amount:number,paidAt:number,paidBy?:string,updatedAt:number,deleted?:boolean}} Payment
 * @typedef {{bills:Bill[],payments:Payment[]}} Data
 */

/** A conta existe neste mês? (installments: null = todo mês, 1 = uma vez, N = parcelada) */
export function occurs(bill, ym) {
  if (bill.deleted) return false;
  const start = ymIdx(bill.startMonth), i = ymIdx(ym);
  if (i < start) return false;
  return bill.installments == null || i - start < bill.installments;
}

export const installmentLabel = (bill, ym) =>
  (bill.installments > 1 ? `${ymIdx(ym) - ymIdx(bill.startMonth) + 1}/${bill.installments}` : null);

/** Dia de vencimento no mês (dia 31 vira o último dia em meses mais curtos). */
export const dueDayIn = (bill, ym) => Math.min(bill.dueDay, daysIn(ym));

export const paymentId = (billId, ym) => `${billId}|${ym}`;

export const paymentOf = (data, billId, ym) =>
  data.payments.find((p) => p.billId === billId && p.month === ym && !p.deleted) || null;

/** Contas do mês com status, ordenadas: não pagas por vencimento, depois pagas. */
export function entriesFor(data, ym, today = new Date()) {
  return data.bills.filter((b) => occurs(b, ym)).map((bill) => {
    const payment = paymentOf(data, bill.id, ym);
    const day = dueDayIn(bill, ym);
    return { bill, ym, day, payment, paid: !!payment, amount: payment ? payment.amount : bill.amount, days: daysUntil(ym, day, today) };
  }).sort((a, b) => (a.paid - b.paid) || (a.day - b.day) || a.bill.name.localeCompare(b.bill.name, 'pt-BR'));
}

export function summarize(entries, daysBefore = 2) {
  const sum = (l) => l.reduce((s, e) => s + e.amount, 0);
  const paid = entries.filter((e) => e.paid);
  const open = entries.filter((e) => !e.paid);
  return {
    total: sum(entries), paidValue: sum(paid), openValue: sum(open),
    paidCount: paid.length, count: entries.length,
    overdue: open.filter((e) => e.days < 0).length,
    soon: open.filter((e) => e.days >= 0 && e.days <= daysBefore).length,
  };
}

export function ownersOf(data, prefs) {
  const names = ['Casa', prefs.myName, ...prefs.people, ...data.bills.filter((b) => !b.deleted).map((b) => b.owner)];
  return [...new Set(names.map((x) => (x || '').trim()).filter(Boolean))];
}

// ---------------- Sincronização ----------------
// Cada alteração local entra em `dirty` ("bill:<id>" / "payment:<id>").
// O servidor guarda a versão com maior `updatedAt` (last-write-wins) e devolve
// tudo que mudou depois do `cursor` do aparelho.

/** Registros que precisam subir para o servidor. */
export function pendingRecords(data, dirty) {
  return [...dirty].map((key) => {
    const sep = key.indexOf(':');
    const kind = key.slice(0, sep), id = key.slice(sep + 1);
    const rec = kind === 'bill' ? data.bills.find((b) => b.id === id) : data.payments.find((p) => p.id === id);
    return rec ? { kind, id, updatedAt: rec.updatedAt, data: rec } : null;
  }).filter(Boolean);
}

/** Depois do envio: tira da fila só o que não mudou de novo enquanto enviava. */
export function confirmPushed(data, dirty, sent) {
  for (const r of sent) {
    const cur = r.kind === 'bill' ? data.bills.find((b) => b.id === r.id) : data.payments.find((p) => p.id === r.id);
    if (!cur || cur.updatedAt === r.updatedAt) dirty.delete(`${r.kind}:${r.id}`);
  }
}

/** Junta registros vindos do servidor. Vence o mais recente. Retorna os dados novos. */
export function mergeRemote(data, dirty, records) {
  const bills = new Map(data.bills.map((b) => [b.id, b]));
  const pays = new Map(data.payments.map((p) => [p.id, p]));
  for (const { kind, data: rec } of records) {
    const map = kind === 'bill' ? bills : pays;
    const local = map.get(rec.id);
    if (!local || rec.updatedAt > local.updatedAt) {
      map.set(rec.id, rec);
      dirty.delete(`${kind}:${rec.id}`);
    }
  }
  return { bills: [...bills.values()], payments: [...pays.values()] };
}
