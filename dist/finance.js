import {everydayCategories} from './finance-guide.js';
export const STORAGE_KEY = "trilha-financeira-ledger-v1";
export const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const GROUPS = [
  { id: "income", label: "Receitas", categories: ["Salário líquido", "Vale-alimentação", "Vale-refeição", "Renda extra", "Outras receitas"] },
  { id: "essential", label: "Essenciais", categories: ["Moradia", "Condomínio", "Supermercado", "Água", "Luz", "Gás", "IPTU", "Plano de saúde", "Seguro de vida", "Investimentos", "Outras despesas essenciais"] },
  { id: "nonessential", label: "Não essenciais", categories: ["Academia e esportes", "Aplicativos e assinaturas", "Cartão de crédito", "Celular e telefonia", "Combustível", "Empréstimos", "Escola, faculdade e cursos", "Farmácia", "Financiamento de veículos", "Animais", "Imprevistos", "Transporte", "Internet residencial", "Lazer", "Streaming", "Padaria e feira", "Restaurantes e delivery", "Salão e cuidados pessoais", "Tarifas bancárias", "Outras despesas"] }
];

for(const category of everydayCategories){const group=GROUPS.find(g=>g.id===category.group);if(!group.categories.includes(category.name))group.categories.splice(-1,0,category.name);}

const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[char]));
const money = (amount) => BRL.format(Number.isFinite(amount) ? amount : 0);
const uid = () => globalThis.crypto?.randomUUID?.() || `item-${Date.now()}-${Math.random().toString(16).slice(2)}`;
const monthPrefix = (year, month) => `${year}-${String(month + 1).padStart(2, "0")}`;

export function parseMoney(value) {
  let clean = String(value ?? "").trim().replace(/R\$|\s/g, "");
  if (clean.includes(",")) clean = clean.replace(/\./g, "").replace(",", ".");
  if (!/^(?:\d+)(?:\.\d{1,2})?$/.test(clean)) return NaN;
  const amount = Number(clean);
  return Number.isFinite(amount) ? Math.round(amount * 100) / 100 : NaN;
}

export function calculateTotals(entries) {
  let income = 0, expenses = 0, essential = 0, nonessential = 0;
  for (const entry of entries) {
    const value = Math.round(Number(entry.amount) * 100);
    if (!Number.isFinite(value) || value <= 0) continue;
    if (entry.type === "income") income += value;
    else {
      expenses += value;
      if (entry.group === "essential") essential += value;
      else nonessential += value;
    }
  }
  return { income: income / 100, expenses: expenses / 100, balance: (income - expenses) / 100, essential: essential / 100, nonessential: nonessential / 100, reserve: essential * 6 / 100 };
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return year >= 2000 && year <= 2100 && date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function normalizeEntry(entry) {
  if (!entry || !validDate(String(entry.date || "")) || typeof entry.description !== "string" || !entry.description.trim() || !["income", "expense"].includes(entry.type)) return null;
  const amount = Number(entry.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 999999999.99) return null;
  const group = entry.type === "income" ? "income" : entry.group === "essential" ? "essential" : "nonessential";
  const categoryGroup = GROUPS.find((item) => item.id === group);
  return { id: String(entry.id || uid()), date: entry.date, description: entry.description.trim().slice(0, 100), amount: Math.round(amount * 100) / 100, type: entry.type, group, category: categoryGroup.categories.includes(entry.category) ? entry.category : categoryGroup.categories.at(-1) };
}

export function parseCSV(text) {
  const source = String(text).replace(/^\uFEFF/, "");
  const firstLine = source.split(/\r?\n/, 1)[0];
  const separator = firstLine.includes(";") ? ";" : ",";
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '"') {
      if (quoted && source[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (char === separator && !quoted) { row.push(cell); cell = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && source[i + 1] === "\n") i++;
      row.push(cell); if (row.some((item) => item.trim())) rows.push(row); row = []; cell = "";
    } else cell += char;
  }
  if (quoted) throw new Error("Há uma aspa sem fechamento no CSV.");
  row.push(cell); if (row.some((item) => item.trim())) rows.push(row);
  if (!rows.length) throw new Error("O arquivo CSV está vazio.");
  const headers = rows.shift().map((item) => item.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
  const required = ["data", "descricao", "categoria", "tipo", "valor"];
  if (required.some((header) => !headers.includes(header))) throw new Error("Use as colunas Data, Descrição, Categoria, Tipo e Valor. Você pode baixar um modelo no botão Exportar CSV.");
  let rejected = 0;
  const entries = rows.map((values) => {
    const get = (name) => (values[headers.indexOf(name)] || "").trim();
    let date = get("data");
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(date)) date = date.split("/").reverse().join("-");
    const typeString = get("tipo").toLowerCase();
    const type = ["receita", "income", "entrada"].includes(typeString) ? "income" : ["despesa", "expense", "saida", "saída"].includes(typeString) ? "expense" : null;
    const category = get("categoria");
    const matchedGroup = GROUPS.find((group) => group.categories.some((item) => item.toLowerCase() === category.toLowerCase()));
    const optionalGroup = get("grupo").toLowerCase();
    const group = type === "income" ? "income" : matchedGroup && matchedGroup.id !== "income" ? matchedGroup.id : ["essential", "essencial", "essenciais"].includes(optionalGroup) ? "essential" : "nonessential";
    const canonicalCategory = GROUPS.find((item) => item.id === group).categories.find((item) => item.toLowerCase() === category.toLowerCase()) || category;
    const result = normalizeEntry({ date, description: get("descricao"), category: canonicalCategory, type, amount: parseMoney(get("valor")), group });
    if (!result) rejected++;
    return result;
  }).filter(Boolean);
  return { entries, rejected };
}

export function entriesToCSV(entries) {
  const quote = (value) => `"${String(value).replace(/"/g, '""')}"`;
  const safeText = (value) => /^[=+\-@\t\r]/.test(String(value)) ? `'${value}` : value;
  const rows = [["Data", "Descrição", "Categoria", "Tipo", "Valor", "Grupo"]];
  entries.forEach((entry) => rows.push([entry.date, safeText(entry.description), entry.category, entry.type === "income" ? "Receita" : "Despesa", Number(entry.amount).toFixed(2).replace(".", ","), entry.group === "essential" ? "Essenciais" : entry.group === "income" ? "Receitas" : "Não essenciais"]));
  return "\uFEFF" + rows.map((row) => row.map(quote).join(";")).join("\r\n");
}

export function prepareCSVImport(incoming, existing = []) {
  const key = (entry) => JSON.stringify([entry.date, entry.description, entry.type, entry.amount, entry.category]);
  const seen = new Set(existing.map(key));
  const candidates = [];
  let duplicateCount = 0;
  for (const entry of incoming) {
    const fingerprint = key(entry);
    if (seen.has(fingerprint)) duplicateCount++;
    else { seen.add(fingerprint); candidates.push(entry); }
  }
  return { candidates, duplicateCount };
}

const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  income: '<path d="M7 17 17 7M7 7h10v10"/>',
  expense: '<path d="M7 7 17 17M7 17h10V7"/>',
  wallet: '<path d="M20 8V6a2 2 0 0 0-2-2H6a3 3 0 0 0 0 6h14v10H6a3 3 0 0 1-3-3V7"/><path d="M20 12h-5v4h5"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  edit: '<path d="m15 4 5 5M4 20l5-1L20 8l-5-5L4 14v6ZM13 5l5 5"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  sheet: '<path d="M14 3H5v18h14V8zM14 3v5h5M8 12h8M8 16h8M11 12v7"/>',
  leaf: '<path d="M20 4C8 2 2 8 6 16c8 4 14-2 14-12ZM5 20 16 9"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v.1"/>'
};
const svg = (name) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.wallet}</svg>`;


export {svg as financeIcon};
export {mountFinance} from './finance-view.js';
