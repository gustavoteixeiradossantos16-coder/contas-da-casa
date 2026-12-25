// Estrutura comum: barra lateral (computador), abas (celular), cabeçalho e avisos.
import { icon, logo } from '../icons.js';
import { esc, ymLabel, ymOf, isIOS, isStandalone } from '../utils.js';
import { store } from '../store.js';
import { syncState } from '../sync.js';
import { ui } from '../state.js';

const TABS = [
  ['contas', 'receipt', 'Contas'],
  ['graficos', 'chart', 'Gráficos'],
  ['ajustes', 'sliders', 'Ajustes'],
];

export function syncButton() {
  if (store.demo || !store.prefs.householdCode) return '';
  let ico = 'cloud', label = 'Sincronizar', cls = '';
  if (syncState.running) { ico = 'refresh'; label = 'Sincronizando'; cls = 'spinning'; }
  else if (syncState.error) { ico = 'cloudOff'; label = syncState.error; cls = 'is-error'; }
  else if (syncState.last) { ico = 'cloudCheck'; label = 'Sincronizado'; cls = 'is-ok'; }
  return `<button class="icon-btn sync-btn ${cls}" id="syncbtn" data-act="sync" title="${esc(label)}" aria-label="${esc(label)}">${icon(ico)}</button>`;
}

export function syncStatusText() {
  if (store.demo) return 'Modo demonstração';
  if (!store.prefs.householdCode) return 'Não sincronizado';
  if (syncState.running) return 'Sincronizando…';
  if (syncState.error) return syncState.error;
  if (syncState.last) return `Sincronizado às ${new Date(syncState.last).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  return 'Aguardando sincronização';
}

export function sidebar() {
  return `<aside class="sidebar">
    <div class="brand">${logo(36)}<div><b>Contas da Casa</b><span>Gestão de contas a dois</span></div></div>
    <nav class="side-nav" aria-label="Principal">
      ${TABS.map(([k, ico, label]) => `<button class="side-link ${ui.tab === k ? 'active' : ''}" data-act="tab" data-v="${k}"
        ${ui.tab === k ? 'aria-current="page"' : ''}>${icon(ico)}<span>${label}</span></button>`).join('')}
    </nav>
    <div class="side-foot">
      ${store.prefs.myName ? `<div class="me"><span class="avatar">${esc(store.prefs.myName.slice(0, 1).toUpperCase())}</span>
        <div><b>${esc(store.prefs.myName)}</b><span class="${syncState.error && !store.demo ? 'text-danger' : ''}">${esc(syncStatusText())}</span></div></div>` : ''}
    </div>
  </aside>`;
}

export function tabbar() {
  return `<nav class="tabbar" aria-label="Principal">
    ${TABS.map(([k, ico, label]) => `<button class="${ui.tab === k ? 'active' : ''}" data-act="tab" data-v="${k}"
      ${ui.tab === k ? 'aria-current="page"' : ''}><span class="tab-ico">${icon(ico, 22)}</span>${label}</button>`).join('')}
  </nav>`;
}

export function pageHead(title, subtitle = '', actions = '') {
  return `<header class="page-head">
    <div class="page-titles"><h1>${esc(title)}</h1>${subtitle ? `<p>${subtitle}</p>` : ''}</div>
    <div class="page-actions">${actions}${syncButton()}</div>
  </header>`;
}

export function demoBanner() {
  if (!store.demo) return '';
  return `<div class="demo-banner">${icon('sparkles', 18)}
    <span><b>Modo demonstração</b> — dados fictícios, nada é enviado para o servidor.</span>
    <button class="btn btn-sm btn-light" data-act="exit-demo">Sair</button></div>`;
}

export function installBanner() {
  if (!isIOS() || isStandalone() || store.demo) return '';
  return `<div class="callout">${icon('smartphone', 20)}
    <div><b>Instale no iPhone</b> — no Safari, toque em <b>Compartilhar</b> e depois em <b>Adicionar à Tela de Início</b>.
    Abrindo pelo ícone, as notificações funcionam.</div></div>`;
}

export function monthSelector() {
  const isNow = ui.month === ymOf();
  return `<div class="month-picker">
    <button class="icon-btn" data-act="month" data-n="-1" aria-label="Mês anterior">${icon('chevronLeft')}</button>
    <button class="month-label" data-act="month-now" ${isNow ? 'disabled' : ''} title="${isNow ? '' : 'Voltar para o mês atual'}">
      ${icon('calendar', 16)}<span>${ymLabel(ui.month)}</span></button>
    <button class="icon-btn" data-act="month" data-n="1" aria-label="Próximo mês">${icon('chevronRight')}</button>
  </div>`;
}
