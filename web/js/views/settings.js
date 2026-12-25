// Telas "Ajustes" e boas-vindas.
import { icon, logo } from '../icons.js';
import { esc, pad2, isIOS } from '../utils.js';
import { APP_VERSION } from '../config.js';
import { store } from '../store.js';
import { pushActive } from '../push.js';
import { ui } from '../state.js';
import { pageHead, demoBanner, installBanner, syncStatusText } from './shell.js';
import { syncState } from '../sync.js';

const REPO_URL = 'https://github.com/gustavoteixeiradossantos16-coder/contas-da-casa';

/** Criar casa / entrar com código (usado nos Ajustes e nas boas-vindas). */
export function householdSetup(allowSkip) {
  const s = ui.setup;
  const dis = s.loading ? 'disabled' : '';
  return `<p class="muted">Um aparelho cria o código da casa; o outro entra com esse código.
      Depois disso, os dois veem as mesmas contas.</p>
    ${!s.joining ? `<div class="stack-8">
      <button class="btn btn-primary btn-block" data-act="setup-create" ${dis}>${icon('plus', 18)} Criar código da casa</button>
      <button class="btn btn-secondary btn-block" data-act="setup-join" ${dis}>${icon('link', 18)} Já tenho um código</button>
    </div>` : `<label class="field"><span class="label">Código da casa</span>
        <input id="joincode" class="code-input" value="${esc(s.code)}" placeholder="XXXX-XXXX-XXXX" autocapitalize="characters" autocomplete="off" spellcheck="false"></label>
      <div class="btn-row"><button class="btn btn-primary" data-act="setup-enter" ${dis}>Entrar</button>
        <button class="btn btn-ghost" data-act="setup-back" ${dis}>Voltar</button></div>`}
    ${allowSkip ? `<button class="btn btn-ghost btn-block mt-8" data-act="setup-skip" ${dis}>Agora não</button>` : ''}
    ${s.loading ? `<p class="muted small"><span class="spinning-inline">${icon('refresh', 14)}</span> Conectando…</p>` : ''}
    ${s.error ? `<p class="form-error">${icon('alert', 16)} ${esc(s.error)}</p>` : ''}`;
}

const switchRow = (key, label, hint = '') => `<label class="switch-row"><span><b>${label}</b>${hint ? `<small>${hint}</small>` : ''}</span>
  <input type="checkbox" role="switch" data-pref="${key}" ${store.prefs[key] ? 'checked' : ''}><span class="switch" aria-hidden="true"></span></label>`;

const stepper = (act, label, value) => `<div class="stepper-row"><span>${label}</span><div class="stepper">
  <button class="icon-btn" data-act="${act}" data-n="-1" aria-label="Diminuir">−</button><span>${value}</span>
  <button class="icon-btn" data-act="${act}" data-n="1" aria-label="Aumentar">+</button></div></div>`;

export function settingsView() {
  const p = store.prefs;
  const code = p.householdCode;
  const on = pushActive();
  const syncCard = store.demo
    ? `<p class="muted">No modo demonstração a sincronização fica desligada. Saia da demonstração para usar o app com seus dados.</p>
       <button class="btn btn-secondary" data-act="exit-demo">${icon('logout', 18)} Sair da demonstração</button>`
    : code ? `<span class="label">Código da casa</span>
        <div class="household-code">${esc(code)}</div>
        <div class="btn-row"><button class="btn btn-secondary btn-sm" data-act="copy-code">${icon('copy', 16)} Copiar</button>
          <button class="btn btn-secondary btn-sm" data-act="share-code">${icon('share', 16)} Enviar convite</button></div>
        <div class="status-line ${syncState.error ? 'text-danger' : ''}">${icon(syncState.error ? 'cloudOff' : 'cloudCheck', 16)} ${esc(syncStatusText())}</div>
        <div class="btn-row"><button class="btn btn-primary btn-sm" data-act="sync">${icon('refresh', 16)} Sincronizar agora</button>
          <button class="btn btn-ghost btn-sm danger" data-act="leave">Desconectar</button></div>`
      : householdSetup(false);

  return `${demoBanner()}
  ${pageHead('Ajustes')}
  <main class="page">
    ${installBanner()}
    <div class="cards-grid settings">
      <section class="card"><h2 class="card-title">${icon('users', 18)} Sincronização</h2>${syncCard}</section>

      <section class="card"><h2 class="card-title">${icon('bell', 18)} Notificações</h2>
        ${on ? `<div class="status-line text-ok">${icon('check', 16)} Ativadas neste aparelho</div>`
          : `<p class="muted">Receba um aviso antes de cada vencimento${isIOS() ? ' (iPhone com iOS 16.4+ e app na Tela de Início)' : ''}.</p>
             <button class="btn btn-primary" data-act="push-on" ${ui.pushBusy || store.demo ? 'disabled' : ''}>${icon('bell', 18)} Ativar notificações</button>`}
        ${ui.pushMsg ? `<p class="${ui.pushMsg.err ? 'form-error' : 'muted'}">${esc(ui.pushMsg.text)}</p>` : ''}
        <div class="divider"></div>
        ${stepper('days', 'Avisar antes', `${p.daysBefore} dia${p.daysBefore > 1 ? 's' : ''}`)}
        ${stepper('hour', 'Horário do aviso', `${pad2(p.notifyHour)}:00`)}
        <div class="divider"></div>
        ${switchRow('notifyOnDueDay', 'No dia do vencimento')}
        ${switchRow('notifyOverdue', 'Quando atrasar')}
        ${switchRow('notifyPartnerPayments', 'Quando a outra pessoa pagar')}
        ${on ? `<div class="btn-row mt-12"><button class="btn btn-secondary btn-sm" data-act="push-test">Enviar teste</button>
          <button class="btn btn-ghost btn-sm danger" data-act="push-off">Desativar</button></div>` : ''}
      </section>

      <section class="card"><h2 class="card-title">${icon('users', 18)} Pessoas</h2>
        <label class="field"><span class="label">Seu nome</span>
          <input data-pref-text="myName" value="${esc(p.myName)}" autocapitalize="words" maxlength="30">
          <span class="help">Aparece em “paga por…”</span></label>
        <span class="label">Outras pessoas da casa</span>
        <div class="chips">${p.people.map((x) => `<button class="fchip removable" data-act="rm-person" data-v="${esc(x)}" aria-label="Remover ${esc(x)}">${esc(x)} ${icon('x', 14)}</button>`).join('') || '<span class="muted small">Nenhuma</span>'}</div>
        <div class="input-btn mt-8"><input id="newperson" placeholder="Adicionar pessoa" autocapitalize="words" maxlength="30">
          <button class="btn btn-secondary" data-act="add-person">${icon('plus', 18)}</button></div>
      </section>

      <section class="card"><h2 class="card-title">${icon('download', 18)} Backup</h2>
        <p class="muted">Exporta todas as contas e pagamentos em um arquivo JSON.</p>
        <button class="btn btn-secondary" data-act="export">${icon('download', 18)} Exportar dados</button>
      </section>

      <section class="card about"><div class="about-head">${logo(44)}<div><b>Contas da Casa</b><span>Versão ${APP_VERSION} · app web (PWA)</span></div></div>
        <p class="muted small">Também disponível para Android. Dados sincronizados com Supabase; notificações via Web Push.</p>
        <a class="btn btn-ghost btn-sm" href="${REPO_URL}" target="_blank" rel="noopener">${icon('link', 16)} Código no GitHub</a>
      </section>
    </div>
  </main>`;
}

const FEATURES = [
  ['receipt', 'Resumo do mês', 'Quanto falta pagar, o que já foi pago e o que está atrasado.'],
  ['bell', 'Lembretes', 'Aviso antes do vencimento perguntando se a conta já foi paga.'],
  ['users', 'A dois', 'Sincroniza entre os celulares do casal, Android e iPhone.'],
  ['chart', 'Gráficos', 'Gastos por categoria, por pessoa e evolução mês a mês.'],
];

export function onboardingView() {
  const o = ui.onboard;
  let card;
  if (o.step === 0) {
    card = `<h2>Vamos começar</h2>
      <label class="field"><span class="label">Seu nome</span><input id="ob-name" value="${esc(o.name)}" autocapitalize="words" maxlength="30" autocomplete="given-name"></label>
      <label class="field"><span class="label">Quem divide as contas com você <em>(opcional)</em></span>
        <input id="ob-partner" value="${esc(o.partner)}" autocapitalize="words" maxlength="30"></label>
      <button class="btn btn-primary btn-block" data-act="ob-next">Continuar</button>
      <div class="or"><span>ou</span></div>
      <button class="btn btn-secondary btn-block" data-act="demo">${icon('sparkles', 18)} Ver demonstração com dados de exemplo</button>`;
  } else if (o.step === 1) {
    card = `<button class="link-back" data-act="ob-back">${icon('arrowLeft', 16)} Voltar</button>
      <h2>Sincronizar com outro celular</h2>${householdSetup(true)}`;
  } else {
    card = `<h2>Tudo pronto</h2><p class="muted">Este é o código da sua casa. No outro celular, escolha “Já tenho um código”.</p>
      <div class="household-code">${esc(o.code)}</div>
      <div class="btn-row mb-16"><button class="btn btn-secondary btn-sm" data-act="copy-code">${icon('copy', 16)} Copiar</button>
        <button class="btn btn-secondary btn-sm" data-act="share-code">${icon('share', 16)} Enviar convite</button></div>
      <button class="btn btn-primary btn-block" data-act="ob-finish">Começar a usar</button>`;
  }
  return `<div class="onboarding">
    <section class="ob-hero">
      <div class="brand light">${logo(44)}<div><b>Contas da Casa</b><span>Gestão de contas a dois</span></div></div>
      <h1>As contas da casa, organizadas e sem atraso.</h1>
      <p class="ob-lead">Cadastre as contas fixas, acompanhe o que já foi pago e receba lembretes antes de vencer — no celular de vocês dois.</p>
      <ul class="ob-features">${FEATURES.map(([ic, t, d]) => `<li><span class="ob-ico">${icon(ic, 20)}</span><div><b>${t}</b><span>${d}</span></div></li>`).join('')}</ul>
    </section>
    <section class="ob-panel">${installBanner()}<div class="card ob-card">${card}</div>
      <p class="ob-foot">Android (APK) e iPhone (app web) · seus dados ficam no seu aparelho e no servidor da casa</p></section>
  </div>`;
}
