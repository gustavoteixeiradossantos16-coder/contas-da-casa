// Tela "Contas": resumo do mês e lista agrupada por situação.
import { icon } from '../icons.js';
import { esc, money, pad2, dueText } from '../utils.js';
import { categoryOf } from '../config.js';
import { entriesFor, summarize, installmentLabel } from '../model.js';
import { store } from '../store.js';
import { ui } from '../state.js';
import { pageHead, demoBanner, installBanner, monthSelector } from './shell.js';

function summaryCard(s) {
  const pct = s.count ? Math.round((s.paidCount / s.count) * 100) : 0;
  return `<section class="summary" aria-label="Resumo do mês">
    <div class="summary-top">
      <span class="summary-label">Falta pagar${ui.owner ? ` · ${esc(ui.owner)}` : ''}</span>
      <span class="summary-pct">${pct}% pago</span>
    </div>
    <div class="summary-value">${money(s.openValue)}</div>
    <div class="progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
    <div class="summary-count">${s.paidCount} de ${s.count} contas pagas</div>
    <dl class="summary-grid">
      <div><dt>Pago</dt><dd>${money(s.paidValue)}</dd></div>
      <div><dt>Total do mês</dt><dd>${money(s.total)}</dd></div>
    </dl>
    ${s.overdue || s.soon ? `<div class="summary-badges">
      ${s.overdue ? `<span class="chip-solid danger">${icon('alert', 14)} ${s.overdue} vencida${s.overdue > 1 ? 's' : ''}</span>` : ''}
      ${s.soon ? `<span class="chip-solid warn">${icon('clock', 14)} ${s.soon} vence${s.soon > 1 ? 'm' : ''} em breve</span>` : ''}
    </div>` : ''}
  </section>`;
}

function statusPill(e, daysBefore, detail = '') {
  if (e.paid) return `<span class="pill ok">${icon('check', 12)} Paga${detail}</span>`;
  if (e.days < 0) return `<span class="pill danger">${dueText(e.days)}</span>`;
  if (e.days <= daysBefore) return `<span class="pill warn">${dueText(e.days)}</span>`;
  return `<span class="pill">${dueText(e.days)}</span>`;
}

function billRow(e, daysBefore) {
  const cat = categoryOf(e.bill.category);
  const inst = installmentLabel(e.bill, e.ym);
  let paidBy = '', paidShort = '';
  if (e.payment) {
    const d = new Date(e.payment.paidAt);
    const when = `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`;
    const who = e.payment.paidBy ? ` por ${esc(e.payment.paidBy)}` : '';
    paidBy = `<span class="meta-paid"> · paga${who} em ${when}</span>`;
    paidShort = `${who} · ${when}`;
  }
  return `<li class="bill-row ${e.paid ? 'is-paid' : ''} ${!e.paid && e.days < 0 ? 'is-late' : ''}">
    <button class="bill-open" data-act="edit" data-id="${esc(e.bill.id)}" aria-label="Editar ${esc(e.bill.name)}">
      <span class="cat-avatar" style="--c:${cat.color}">${icon(cat.icon, 20)}</span>
      <span class="bill-main">
        <span class="bill-name"><span class="bill-title">${esc(e.bill.name)}</span>${inst ? `<span class="inst">${inst}</span>` : ''}</span>
        <span class="bill-meta">Dia ${pad2(e.day)} · ${esc(e.bill.owner)}${paidBy}</span>
        ${statusPill(e, daysBefore, paidShort)}
      </span>
      <span class="bill-side">
        <span class="bill-amount">${e.amount > 0 ? money(e.amount) : 'A definir'}</span>
        ${statusPill(e, daysBefore)}
      </span>
    </button>
    <button class="check-btn ${e.paid ? 'on' : ''}" data-act="toggle" data-id="${esc(e.bill.id)}"
      aria-pressed="${e.paid}" aria-label="${e.paid ? 'Desmarcar pagamento' : 'Marcar como paga'}">${icon('check', 18)}</button>
  </li>`;
}

function group(title, list, daysBefore, tone = '') {
  if (!list.length) return '';
  const total = list.reduce((s, e) => s + e.amount, 0);
  return `<section class="bill-group">
    <h2 class="group-title ${tone}"><span>${title}</span><span>${list.length} · ${money(total)}</span></h2>
    <ul class="bill-list">${list.map((e) => billRow(e, daysBefore)).join('')}</ul>
  </section>`;
}

export function billsView() {
  const all = entriesFor(store.data, ui.month);
  const owners = [...new Set(all.map((e) => e.bill.owner))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  if (ui.owner && !owners.includes(ui.owner)) ui.owner = null;
  const list = ui.owner ? all.filter((e) => e.bill.owner === ui.owner) : all;
  const db = store.prefs.daysBefore;
  const s = summarize(list, db);

  const empty = `<div class="empty-state">
    <span class="empty-ico">${icon('receipt', 28)}</span>
    <h3>Nenhuma conta neste mês</h3>
    <p>Cadastre aluguel, luz, cartões e o que mais vencer todo mês. O app avisa antes do vencimento.</p>
    <button class="btn btn-primary" data-act="new">${icon('plus', 18)} Cadastrar conta</button>
  </div>`;

  return `${demoBanner()}
  ${pageHead('Contas', '', `<div class="only-desktop">${monthSelector()}</div>
    <button class="btn btn-primary only-desktop" data-act="new">${icon('plus', 18)} Nova conta</button>`)}
  <main class="page">
    ${installBanner()}
    <div class="only-mobile">${monthSelector()}</div>
    <div class="bills-layout">
      <div class="bills-aside">${summaryCard(s)}</div>
      <div class="bills-main">
        ${owners.length > 1 ? `<div class="segmented-chips" role="group" aria-label="Filtrar por pessoa">
          <button class="fchip ${!ui.owner ? 'on' : ''}" data-act="owner" data-v="">Todos</button>
          ${owners.map((o) => `<button class="fchip ${ui.owner === o ? 'on' : ''}" data-act="owner" data-v="${esc(o)}">${esc(o)}</button>`).join('')}
        </div>` : ''}
        ${list.length ? group('Vencidas', list.filter((e) => !e.paid && e.days < 0), db, 'danger') +
          group('A pagar', list.filter((e) => !e.paid && e.days >= 0), db) +
          group('Pagas', list.filter((e) => e.paid), db, 'ok') : empty}
      </div>
    </div>
  </main>
  <button class="fab only-mobile" data-act="new" aria-label="Nova conta">${icon('plus', 26)}</button>`;
}
