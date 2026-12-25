// Tela "Gráficos": indicadores, categorias, pessoas, evolução e maiores contas.
import { icon } from '../icons.js';
import { esc, money, ymAdd, ymAbbr } from '../utils.js';
import { categoryOf } from '../config.js';
import { entriesFor } from '../model.js';
import { store } from '../store.js';
import { ui } from '../state.js';
import { pageHead, demoBanner, monthSelector } from './shell.js';

const sumOf = (l) => l.reduce((s, e) => s + e.amount, 0);
const emptyChart = '<p class="chart-empty">Sem valores neste mês.</p>';

function donut(slices) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  const r = 70, c = 2 * Math.PI * r, gap = slices.length > 1 ? 2.5 : 0;
  let off = 0;
  const arcs = slices.map((s) => {
    const len = (s.value / total) * c;
    const el = `<circle r="${r}" cx="100" cy="100" fill="none" stroke="${s.color}" stroke-width="26"
      stroke-dasharray="${Math.max(len - gap, 0.5).toFixed(2)} ${c.toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}"
      transform="rotate(-90 100 100)"><title>${esc(s.label)}: ${esc(money(s.value))}</title></circle>`;
    off += len;
    return el;
  }).join('');
  return `<svg class="donut" viewBox="0 0 200 200" role="img" aria-label="Gastos por categoria">${arcs}
    <text x="100" y="94" text-anchor="middle" class="donut-label">Total</text>
    <text x="100" y="116" text-anchor="middle" class="donut-value">${esc(money(total))}</text></svg>`;
}

function monthlyBars(count) {
  const months = Array.from({ length: count }, (_, i) => ymAdd(ui.month, i - count + 1));
  const vals = months.map((m) => {
    const e = entriesFor(store.data, m);
    return { m, paid: sumOf(e.filter((x) => x.paid)), total: sumOf(e) };
  });
  const max = Math.max(1, ...vals.map((v) => v.total));
  const W = 360, H = 160, slot = W / count, bw = Math.min(28, slot * 0.58);
  let grid = '';
  for (let i = 0; i <= 4; i++) grid += `<line x1="0" x2="${W}" y1="${(H * i) / 4}" y2="${(H * i) / 4}" class="grid-line"/>`;
  const bars = vals.map((v, i) => {
    const x = slot * i + (slot - bw) / 2, ht = (v.total / max) * H, hp = (v.paid / max) * H, rr = Math.min(6, bw / 3);
    const tip = `<title>${ymAbbr(v.m)}: total ${money(v.total)}, pago ${money(v.paid)}</title>`;
    return `<g>${tip}${ht > 0 ? `<rect x="${x}" y="${H - ht}" width="${bw}" height="${ht}" rx="${rr}" class="bar-total"/>` : ''}
      ${hp > 0 ? `<rect x="${x}" y="${H - hp}" width="${bw}" height="${hp}" rx="${rr}" class="bar-paid"/>` : ''}</g>`;
  }).join('');
  const labels = vals.map((v, i) => `<text x="${slot * i + slot / 2}" y="${H + 18}" text-anchor="middle"
    class="axis-label ${v.m === ui.month ? 'current' : ''}">${ymAbbr(v.m)}</text>`).join('');
  const totals = vals.map((v) => v.total).filter((v) => v > 0);
  return `<svg class="bars" viewBox="0 0 ${W} ${H + 26}" role="img" aria-label="Evolução mensal">${grid}${bars}${labels}</svg>
    <div class="legend-inline"><span><i class="sw paid"></i>Pago</span><span><i class="sw total"></i>Não pago</span></div>
    ${totals.length ? `<p class="muted small">Média ${money(totals.reduce((a, b) => a + b, 0) / totals.length)} por mês · maior ${money(Math.max(...totals))}</p>` : ''}`;
}

export function chartsView() {
  const entries = entriesFor(store.data, ui.month);
  const total = sumOf(entries);
  const prev = sumOf(entriesFor(store.data, ymAdd(ui.month, -1)));
  const diff = prev > 0 ? ((total - prev) / prev) * 100 : null;
  const paidPct = entries.length ? Math.round((entries.filter((e) => e.paid).length / entries.length) * 100) : 0;
  const last6 = Array.from({ length: 6 }, (_, i) => sumOf(entriesFor(store.data, ymAdd(ui.month, -i)))).filter((v) => v > 0);
  const avg = last6.length ? last6.reduce((a, b) => a + b, 0) / last6.length : 0;

  const byCat = {};
  entries.forEach((e) => { byCat[e.bill.category] = (byCat[e.bill.category] || 0) + e.amount; });
  const slices = Object.entries(byCat).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
    .map(([label, value]) => ({ label, value, color: categoryOf(label).color, icon: categoryOf(label).icon }));
  const sliceTotal = slices.reduce((s, x) => s + x.value, 0);

  const byOwner = {};
  entries.forEach((e) => { const o = (byOwner[e.bill.owner] ||= { paid: 0, open: 0 }); o[e.paid ? 'paid' : 'open'] += e.amount; });
  const owners = Object.entries(byOwner).sort((a, b) => (b[1].paid + b[1].open) - (a[1].paid + a[1].open));
  const maxOwner = Math.max(0.01, ...owners.map(([, v]) => v.paid + v.open));

  const top = entries.filter((e) => e.amount > 0).sort((a, b) => b.amount - a.amount).slice(0, 5);

  return `${demoBanner()}
  ${pageHead('Gráficos', '', `<div class="only-desktop">${monthSelector()}</div>`)}
  <main class="page">
    <div class="only-mobile">${monthSelector()}</div>
    <div class="kpis">
      <div class="kpi"><span class="kpi-label">Total do mês</span><span class="kpi-value">${money(total)}</span></div>
      <div class="kpi"><span class="kpi-label">vs. mês anterior</span>
        <span class="kpi-value ${diff == null ? '' : diff > 0 ? 'text-danger' : 'text-ok'}">${diff == null ? '—' : `${diff >= 0 ? '▲' : '▼'} ${Math.abs(diff).toFixed(0)}%`}</span></div>
      <div class="kpi"><span class="kpi-label">Média (6 meses)</span><span class="kpi-value">${money(avg)}</span></div>
      <div class="kpi"><span class="kpi-label">Contas pagas</span><span class="kpi-value">${paidPct}%</span></div>
    </div>
    <div class="cards-grid">
      <section class="card">
        <h2 class="card-title">Gastos por categoria</h2>
        ${slices.length ? `<div class="donut-wrap">${donut(slices)}</div>
          <ul class="legend">${slices.map((s) => `<li><span class="sw-dot" style="--c:${s.color}"></span>
            <span class="legend-name">${esc(s.label)}</span><span class="legend-pct">${((s.value / sliceTotal) * 100).toFixed(0)}%</span>
            <span class="legend-val">${money(s.value)}</span></li>`).join('')}</ul>` : emptyChart}
      </section>
      <section class="card">
        <h2 class="card-title">Evolução mensal</h2>
        <div class="segmented segmented-sm mb-16">${[6, 12].map((n) => `<button class="${ui.range === n ? 'on' : ''}" data-act="range" data-v="${n}">${n} meses</button>`).join('')}</div>
        ${monthlyBars(ui.range)}
      </section>
      <section class="card">
        <h2 class="card-title">Por pessoa</h2>
        ${owners.some(([, v]) => v.paid + v.open > 0) ? owners.map(([o, v]) => `<div class="person">
          <div class="person-head"><span>${esc(o)}</span><b>${money(v.paid + v.open)}</b></div>
          <div class="hbar"><span class="paid" style="width:${(v.paid / maxOwner) * 100}%"></span><span class="open" style="width:${(v.open / maxOwner) * 100}%"></span></div>
          <div class="muted small">Pago ${money(v.paid)} · falta ${money(v.open)}</div></div>`).join('') +
          '<div class="legend-inline"><span><i class="sw paid"></i>Pago</span><span><i class="sw open"></i>Falta pagar</span></div>' : emptyChart}
      </section>
      <section class="card">
        <h2 class="card-title">Maiores contas do mês</h2>
        ${top.length ? `<ol class="ranking">${top.map((e) => { const c = categoryOf(e.bill.category); return `<li>
          <span class="cat-avatar sm" style="--c:${c.color}">${icon(c.icon, 16)}</span>
          <span class="legend-name">${esc(e.bill.name)}</span><span class="legend-val">${money(e.amount)}</span></li>`; }).join('')}</ol>` : emptyChart}
      </section>
    </div>
  </main>`;
}
