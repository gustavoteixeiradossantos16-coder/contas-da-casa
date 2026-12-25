// Formulário de conta (nova ou edição) e diálogos.
import { icon } from '../icons.js';
import { esc, pad2, parseMoney, moneyInput, ymShort, uuid, clock, money } from '../utils.js';
import { CATEGORIES, categoryOf } from '../config.js';
import { ownersOf, dueDayIn } from '../model.js';
import { store } from '../store.js';
import { ui } from '../state.js';

const REPEAT = [['monthly', 'Todo mês'], ['inst', 'Parcelada'], ['once', 'Uma vez']];

export function openEditor(id) {
  const b = id ? store.data.bills.find((x) => x.id === id) : null;
  ui.edit = b ? {
    id: b.id, name: b.name, amount: moneyInput(b.amount), day: String(b.dueDay), owner: b.owner, customOwner: '',
    category: b.category, repeat: b.installments == null ? 'monthly' : b.installments === 1 ? 'once' : 'inst',
    inst: b.installments > 1 ? String(b.installments) : '', start: b.startMonth, notes: b.notes || '',
    createdAt: b.createdAt, tried: false,
  } : {
    id: null, name: '', amount: '', day: '', owner: ownersOf(store.data, store.prefs)[0], customOwner: '',
    category: CATEGORIES[0].name, repeat: 'monthly', inst: '', start: ui.month, notes: '', createdAt: null, tried: false,
  };
}

export function validate(f) {
  const amount = f.amount.trim() === '' ? 0 : parseMoney(f.amount);
  const day = Number(f.day), inst = Number(f.inst);
  const v = {
    name: !!f.name.trim(),
    amount: amount !== null,
    day: Number.isInteger(day) && day >= 1 && day <= 31,
    inst: f.repeat !== 'inst' || (Number.isInteger(inst) && inst >= 2 && inst <= 360),
  };
  v.ok = v.name && v.amount && v.day && v.inst;
  return { v, amount, day, inst };
}

/** Monta a conta a partir do formulário (ou null se inválido). */
export function billFromForm(f) {
  const { v, amount, day, inst } = validate(f);
  if (!v.ok) return null;
  const t = clock();
  return {
    id: f.id || uuid(), name: f.name.trim(), amount, dueDay: day, owner: f.customOwner.trim() || f.owner,
    category: f.category, startMonth: f.start,
    installments: f.repeat === 'monthly' ? null : f.repeat === 'once' ? 1 : inst,
    notes: f.notes.trim(), createdAt: f.createdAt || t, updatedAt: t, deleted: false,
  };
}

const err = (show, ok) => (show && !ok ? 'has-error' : '');

export function editorView() {
  const f = ui.edit;
  const { v } = validate(f);
  const owners = ownersOf(store.data, store.prefs);
  return `<div class="overlay" data-act="close-edit">
  <div class="sheet sheet-lg" role="dialog" aria-modal="true" aria-labelledby="edit-title" data-stop>
    <header class="sheet-head">
      <h2 id="edit-title">${f.id ? 'Editar conta' : 'Nova conta'}</h2>
      <button class="icon-btn" data-act="close-edit" aria-label="Fechar">${icon('x')}</button>
    </header>
    <div class="sheet-body" id="editbody">
      <label class="field ${err(f.tried, v.name)}"><span class="label">Nome da conta</span>
        <input data-f="name" value="${esc(f.name)}" placeholder="Ex.: Luz, Aluguel, Cartão" autocapitalize="sentences" maxlength="60"></label>
      <div class="field-row">
        <label class="field ${err(true, v.amount)}"><span class="label">Valor</span>
          <span class="input-affix"><span>R$</span><input data-f="amount" value="${esc(f.amount)}" inputmode="decimal" placeholder="0,00"></span>
          <span class="help">Deixe vazio se o valor muda todo mês</span></label>
        <label class="field ${err(f.tried || f.day, v.day)}"><span class="label">Dia do vencimento</span>
          <input data-f="day" value="${esc(f.day)}" inputmode="numeric" maxlength="2" placeholder="1 a 31"></label>
      </div>

      <fieldset class="field"><legend class="label">De quem é a conta</legend>
        <div class="chips">${owners.map((o) => `<button type="button" class="fchip ${!f.customOwner.trim() && f.owner === o ? 'on' : ''}"
          data-act="f-owner" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>
        <input class="mt-8" data-f="customOwner" value="${esc(f.customOwner)}" placeholder="Outro nome" autocapitalize="words" maxlength="30">
      </fieldset>

      <fieldset class="field"><legend class="label">Categoria</legend>
        <div class="cat-grid">${CATEGORIES.map((c) => `<button type="button" class="cat-option ${f.category === c.name ? 'on' : ''}"
          style="--c:${c.color}" data-act="f-cat" data-v="${esc(c.name)}">${icon(c.icon, 18)}<span>${esc(c.name)}</span></button>`).join('')}</div>
      </fieldset>

      <fieldset class="field"><legend class="label">Repetição</legend>
        <div class="segmented">${REPEAT.map(([k, l]) => `<button type="button" class="${f.repeat === k ? 'on' : ''}" data-act="f-repeat" data-v="${k}">${l}</button>`).join('')}</div>
        <div class="field-row mt-12">
          ${f.repeat === 'inst' ? `<label class="field ${err(f.tried || f.inst, v.inst)}"><span class="label">Parcelas</span>
            <input data-f="inst" value="${esc(f.inst)}" inputmode="numeric" maxlength="3" placeholder="Ex.: 10"></label>` : ''}
          <div class="field"><span class="label">${f.repeat === 'monthly' ? 'A partir de' : f.repeat === 'inst' ? '1ª parcela em' : 'Mês'}</span>
            <div class="stepper"><button type="button" class="icon-btn" data-act="f-start" data-n="-1" aria-label="Mês anterior">${icon('chevronLeft')}</button>
            <span>${ymShort(f.start)}</span>
            <button type="button" class="icon-btn" data-act="f-start" data-n="1" aria-label="Próximo mês">${icon('chevronRight')}</button></div>
          </div>
        </div>
      </fieldset>

      <label class="field"><span class="label">Código de barras, PIX ou observação <em>(opcional)</em></span>
        <textarea data-f="notes" rows="3" placeholder="Cole aqui para copiar na hora de pagar">${esc(f.notes)}</textarea></label>
      ${f.tried && !v.ok ? `<p class="form-error">${icon('alert', 16)} Confira o nome e o dia do vencimento.</p>` : ''}
    </div>
    <footer class="sheet-foot">
      ${f.id ? `<button class="btn btn-ghost danger" data-act="delete">${icon('trash', 18)} Excluir</button>` : '<span></span>'}
      <div class="foot-right"><button class="btn btn-ghost" data-act="close-edit">Cancelar</button>
        <button class="btn btn-primary" data-act="save">Salvar</button></div>
    </footer>
  </div></div>`;
}

export function payView() {
  const p = ui.pay;
  const b = store.data.bills.find((x) => x.id === p.billId);
  if (!b) { ui.pay = null; return ''; }
  const cat = categoryOf(b.category);
  return `<div class="overlay" data-act="close-pay">
  <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="pay-title" data-stop>
    <header class="sheet-head"><h2 id="pay-title">Marcar como paga</h2>
      <button class="icon-btn" data-act="close-pay" aria-label="Fechar">${icon('x')}</button></header>
    <div class="sheet-body">
      <div class="pay-bill"><span class="cat-avatar" style="--c:${cat.color}">${icon(cat.icon, 20)}</span>
        <div><b>${esc(b.name)}</b><span>Vencimento ${pad2(dueDayIn(b, p.ym))}/${p.ym.slice(5)} · previsto ${b.amount > 0 ? money(b.amount) : 'a definir'}</span></div></div>
      ${b.notes ? `<div class="code-box"><code>${esc(b.notes)}</code>
        <button class="btn btn-sm btn-secondary" data-act="copy-bill-notes" data-id="${esc(b.id)}">${icon('copy', 16)} Copiar</button></div>` : ''}
      <label class="field"><span class="label">Valor pago</span>
        <span class="input-affix"><span>R$</span><input id="payamount" value="${esc(p.amount)}" inputmode="decimal" placeholder="0,00"></span></label>
    </div>
    <footer class="sheet-foot"><span></span><div class="foot-right">
      <button class="btn btn-ghost" data-act="close-pay">Cancelar</button>
      <button class="btn btn-primary" data-act="confirm-pay">${icon('check', 18)} Confirmar</button></div></footer>
  </div></div>`;
}

export function confirmView() {
  const c = ui.confirm;
  return `<div class="overlay" data-act="close-confirm">
  <div class="sheet sheet-sm" role="alertdialog" aria-modal="true" aria-labelledby="cf-title" data-stop>
    <div class="sheet-body"><h2 id="cf-title" class="mb-8">${esc(c.title)}</h2><p class="muted">${esc(c.text)}</p></div>
    <footer class="sheet-foot"><span></span><div class="foot-right">
      <button class="btn btn-ghost" data-act="close-confirm">Cancelar</button>
      <button class="btn btn-danger" data-act="confirm-ok">${esc(c.ok)}</button></div></footer>
  </div></div>`;
}
