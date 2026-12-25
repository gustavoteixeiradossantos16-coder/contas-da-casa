// Estado da interface (o que está aberto na tela). Não é salvo.
import { ymOf } from './utils.js';

export const ui = {
  tab: 'contas',            // contas | graficos | ajustes
  month: ymOf(),
  owner: null,              // filtro por pessoa
  edit: null,               // formulário de conta aberto
  pay: null,                // { billId, ym, amount }
  confirm: null,            // { title, text, ok, action }
  onboard: { step: 0, name: '', partner: '', code: null },
  setup: { joining: false, code: '', loading: false, error: null },
  range: 6,
  pushMsg: null,
  pushBusy: false,
};

let renderer = () => {};
export const setRenderer = (fn) => { renderer = fn; };
export const render = () => renderer();
