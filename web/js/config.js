// Configuração pública do app. A chave abaixo é a "publishable key" do Supabase:
// ela é feita para ficar no cliente; o acesso aos dados é protegido pelas funções RPC.
export const SUPABASE_URL = 'https://xsmiqetqhzpvikhwbwyl.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_QboNr0cD9qE8xE2_ooUQYg_8koE2OCF';
export const VAPID_PUBLIC = 'BAUTMCl7_8DdLWDEiWDjtTs4AybfXPBQ03EVUqIbFY6GJQCRpyIoWbrEzRtGBPw5EpZptbYe4GLAxaerzfTk3H8';
export const APP_VERSION = '3.0';

/** Categorias com ícone e cor (usadas na lista e nos gráficos). */
export const CATEGORIES = [
  { name: 'Moradia', icon: 'home', color: '#2F855A' },
  { name: 'Energia', icon: 'zap', color: '#D69E2E' },
  { name: 'Água', icon: 'droplet', color: '#3182CE' },
  { name: 'Gás', icon: 'flame', color: '#DD6B20' },
  { name: 'Internet', icon: 'wifi', color: '#5A67D8' },
  { name: 'Telefone', icon: 'phone', color: '#319795' },
  { name: 'Cartão de crédito', icon: 'card', color: '#805AD5' },
  { name: 'Mercado', icon: 'cart', color: '#38A169' },
  { name: 'Saúde', icon: 'heart', color: '#E53E3E' },
  { name: 'Educação', icon: 'book', color: '#2B6CB0' },
  { name: 'Transporte', icon: 'car', color: '#4A5568' },
  { name: 'Seguro', icon: 'shield', color: '#2C7A7B' },
  { name: 'Assinaturas', icon: 'play', color: '#B83280' },
  { name: 'Empréstimo', icon: 'bank', color: '#975A16' },
  { name: 'Lazer', icon: 'smile', color: '#C05621' },
  { name: 'Outros', icon: 'tag', color: '#718096' },
];
export const categoryOf = (name) => CATEGORIES.find((c) => c.name === name) || CATEGORIES[CATEGORIES.length - 1];

export const DEFAULT_PREFS = {
  myName: '', people: [], householdCode: null, onboarded: false,
  notifyHour: 9, daysBefore: 2, notifyOnDueDay: true, notifyOverdue: true, notifyPartnerPayments: true,
  pushEndpoint: null,
};
