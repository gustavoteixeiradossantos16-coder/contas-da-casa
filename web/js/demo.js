// Dados fictícios para o modo demonstração (visitantes do portfólio).
// Gerados em relação à data de hoje, para o app sempre parecer "em uso".
import { ymAdd, ymOf, daysIn } from './utils.js';
import { occurs, dueDayIn, paymentId } from './model.js';

// Gerador pseudoaleatório com semente: os mesmos números a cada carregamento.
function rng(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
}

const PEOPLE = ['Ana', 'Lucas'];

/** [nome, valor base, dia, dono, categoria, variação %, parcelas, início relativo ao mês atual] */
const BILLS = [
  ['Aluguel', 1850, 5, 'Casa', 'Moradia', 0, null, -8],
  ['Condomínio', 420, 10, 'Casa', 'Moradia', 0.02, null, -8],
  ['Energia', 238.9, 12, 'Casa', 'Energia', 0.22, null, -8],
  ['Água e esgoto', 96.4, 15, 'Casa', 'Água', 0.15, null, -8],
  ['Gás encanado', 64.2, 18, 'Casa', 'Gás', 0.25, null, -8],
  ['Internet fibra', 119.9, 20, 'Casa', 'Internet', 0, null, -8],
  ['Cartão Roxo', 1432.18, 8, 'Ana', 'Cartão de crédito', 0.3, null, -8],
  ['Cartão Laranja', 876.55, 25, 'Lucas', 'Cartão de crédito', 0.3, null, -8],
  ['Plano de saúde', 690, 10, 'Casa', 'Saúde', 0, null, -8],
  ['Streaming', 55.9, 17, 'Ana', 'Assinaturas', 0, null, -8],
  ['Celular', 59.99, 22, 'Lucas', 'Telefone', 0, null, -8],
  ['Curso de inglês', 289, 7, 'Ana', 'Educação', 0, 12, -4],
  ['Seguro do carro', 214.3, 28, 'Lucas', 'Seguro', 0, 10, -6],
  ['Notebook (parcelas)', 412.5, 14, 'Lucas', 'Outros', 0, 6, -2],
];

export const DEMO_PREFS = { myName: 'Ana', people: ['Lucas'], householdCode: null, onboarded: true, demo: true };

export function buildDemoData(today = new Date()) {
  const cur = ymOf(today);
  const rand = rng(20261225);
  const t0 = today.getTime();
  const bills = BILLS.map(([name, amount, dueDay, owner, category, , installments, startRel], i) => ({
    id: `demo-${i + 1}`, name, amount, dueDay, owner, category,
    startMonth: ymAdd(cur, startRel), installments,
    notes: category === 'Energia' ? '83620000001-2 23890015004-8 21234567890-1 12345678901-2' : '',
    createdAt: t0, updatedAt: t0, deleted: false,
  }));

  const payments = [];
  for (let back = 7; back >= 0; back--) {
    const ym = ymAdd(cur, -back);
    BILLS.forEach(([, base, , , , vary], i) => {
      const bill = bills[i];
      if (!occurs(bill, ym)) return;
      const day = dueDayIn(bill, ym);
      const seasonal = 1 + vary * (rand() - 0.4);
      const amount = Math.round(base * seasonal * 100) / 100;
      // Mês atual: pagas as que já venceram (menos uma, para mostrar uma conta atrasada).
      const isPaid = back > 0 || (day < today.getDate() && bill.name !== 'Água e esgoto');
      if (!isPaid) return;
      const paidDay = Math.max(1, Math.min(day - Math.floor(rand() * 3), daysIn(ym)));
      const [y, m] = ym.split('-').map(Number);
      const paidAt = new Date(y, m - 1, paidDay, 10, 0).getTime();
      payments.push({
        id: paymentId(bill.id, ym), billId: bill.id, month: ym, amount,
        paidAt, paidBy: PEOPLE[Math.floor(rand() * 2)], updatedAt: paidAt, deleted: false,
      });
    });
  }
  return { bills, payments };
}
