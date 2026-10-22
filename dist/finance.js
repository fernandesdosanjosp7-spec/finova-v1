import {mountBudget} from './budget.js';
const STORAGE_KEY = "trilha-financeira-ledger-v1";
const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const GROUPS = [
  { id: "income", label: "Receitas", categories: ["Salário líquido", "Vale-alimentação", "Vale-refeição", "Renda extra", "Outras receitas"] },
  { id: "essential", label: "Essenciais", categories: ["Moradia", "Condomínio", "Supermercado", "Água", "Luz", "Gás", "IPTU", "Plano de saúde", "Seguro de vida", "Investimentos", "Outras despesas essenciais"] },
  { id: "nonessential", label: "Não essenciais", categories: ["Academia e esportes", "Aplicativos e assinaturas", "Cartão de crédito", "Celular e telefonia", "Combustível", "Empréstimos", "Escola, faculdade e cursos", "Farmácia", "Financiamento de veículos", "Animais", "Imprevistos", "Transporte", "Internet residencial", "Lazer", "Streaming", "Padaria e feira", "Restaurantes e delivery", "Salão e cuidados pessoais", "Tarifas bancárias", "Outras despesas"] }
];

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

function normalizeEntry(entry) {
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

export function mountFinance(container, { toast } = {}) {
  const now = new Date();
  let entries = [];
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (Array.isArray(saved)) entries = saved.map(normalizeEntry).filter(Boolean);
  } catch { /* An unavailable browser store still allows an in-memory session. */ }
  const state = { month: now.getMonth(), year: now.getFullYear(), filter: "all", search: "", demo: false, demoEntries: [], entries };
  let destroyed = false;
  const notice = (message) => {
    if (toast) toast(message);
    else {
      const live = container.querySelector(".finance-live");
      if (live) { live.textContent = message; live.classList.add("finance-live-visible"); setTimeout(() => live.classList.remove("finance-live-visible"), 4500); }
    }
  };
  const active = () => state.demo ? state.demoEntries : state.entries;
  const selectedEntries = () => active().filter((entry) => entry.date.startsWith(monthPrefix(state.year, state.month)));
  const persist = () => {
    if (state.demo) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.entries)); }
    catch { notice("Não foi possível salvar neste navegador. Exporte um CSV para guardar seus lançamentos."); }
  };
  const setEntries = (next) => { if (state.demo) state.demoEntries = next; else state.entries = next; persist(); };

  container.innerHTML = `
    <div class="finance-shell">
      <div class="finance-page-heading">
        <div><p class="finance-eyebrow">SUA GRANA NA VIDA REAL</p><h1>Sua grana no controle<span>.</span></h1><p>Saiba o que entra, o que sai e o que sobra. Sem complicação.</p></div>
        <div class="finance-month-picker" aria-label="Período dos lançamentos"><button type="button" data-finance-action="previous-month" aria-label="Mês anterior">${svg("chevron")}</button><label><span class="finance-sr-only">Mês</span><select data-finance-month>${MONTHS.map((month, index) => `<option value="${index}"${index === state.month ? " selected" : ""}>${month}</option>`).join("")}</select></label><label><span class="finance-sr-only">Ano</span><select data-finance-year>${[2025, 2026, 2027, 2028].map((year) => `<option${year === state.year ? " selected" : ""}>${year}</option>`).join("")}</select></label><button type="button" data-finance-action="next-month" aria-label="Próximo mês">${svg("chevron")}</button></div>
      </div>
      <div data-finance-demo-banner></div>
      <div class="finance-cards" data-finance-cards></div>
      <div class="finance-plan-link"><span>Seu dinheiro pode ter um plano.</span><button class="finance-text-button" data-finance-action="plan">Quanto guardar e quanto deixar para emergências? ${svg("chevron")}</button></div>
      <div class="finance-workspace">
        <section class="finance-ledger" aria-labelledby="finance-ledger-title">
          <div class="finance-section-top"><div><p class="finance-eyebrow">TUDO NO SEU RADAR</p><h2 id="finance-ledger-title">Seus lançamentos</h2></div><button type="button" class="finance-primary" data-finance-action="add">${svg("plus")} Novo lançamento</button></div>
          <div class="finance-table-controls"><div class="finance-filters" role="group" aria-label="Filtrar tipo de lançamento"><button type="button" data-finance-filter="all" aria-pressed="true">Todos</button><button type="button" data-finance-filter="income" aria-pressed="false">Receitas</button><button type="button" data-finance-filter="expense" aria-pressed="false">Despesas</button></div><label class="finance-search">${svg("search")}<span class="finance-sr-only">Buscar lançamentos</span><input data-finance-search type="search" placeholder="Buscar lançamento" maxlength="100"></label></div>
          <div data-finance-table></div>
          <div class="finance-table-bottom"><span data-finance-count></span><div><button type="button" class="finance-text-button" data-finance-action="import">${svg("upload")} Importar CSV</button><button type="button" class="finance-text-button" data-finance-action="export">${svg("download")} Exportar CSV</button></div></div>
          <input type="file" data-finance-file accept=".csv,text/csv" hidden>
        </section>
        <aside class="finance-sidebar"><section class="finance-breakdown" aria-labelledby="finance-breakdown-title"><div class="finance-section-title"><span class="finance-small-icon">${svg("wallet")}</span><h2 id="finance-breakdown-title">Para onde vai?</h2></div><p class="finance-sidebar-subtitle">Uma visão das despesas do mês.</p><div data-finance-breakdown></div></section>
        <section class="finance-reserve"><span class="finance-reserve-icon">${svg("leaf")}</span><p class="finance-eyebrow">PENSE NO SEU EU DO FUTURO</p><h3>Um plano para<br>os imprevistos.</h3><p>O modelo da sua planilha usa 6 meses de despesas essenciais como referência.</p><div data-finance-reserve></div><span class="finance-reserve-note">Referência do modelo, calculada sobre este mês.</span></section></aside>
      </div>
      <div data-finance-budget></div>
      <div class="finance-source-note">${svg("sheet")}<p>Baseada na sua <strong>Planilha de Organização Financeira 2026</strong>, com categorias de receitas, despesas essenciais e não essenciais. Seus lançamentos ficam salvos neste navegador.</p><button type="button" class="finance-text-button" data-finance-action="demo">Experimentar exemplo ${svg("chevron")}</button></div>
      <div class="finance-live" role="status" aria-live="polite"></div>
      <dialog class="finance-dialog" data-finance-dialog></dialog>
    </div>`;

  const dialog = container.querySelector("[data-finance-dialog]");
  const openDialog = (content) => {
    dialog.innerHTML = content;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    requestAnimationFrame(() => dialog.querySelector("input, button")?.focus());
  };
  const closeDialog = () => { if (typeof dialog.close === "function") dialog.close(); else dialog.removeAttribute("open"); };
  const update = () => {
    if (destroyed) return;
    const monthEntries = selectedEntries();
    const totals = calculateTotals(monthEntries);
    const isEmpty = !monthEntries.length;
    container.querySelector("[data-finance-demo-banner]").innerHTML = state.demo ? `<div class="finance-demo-banner">${svg("info")}<span><strong>Modo de demonstração.</strong> Estes valores são fictícios e não alteram seus dados.</span><button type="button" data-finance-action="leave-demo">Voltar aos meus dados ${svg("close")}</button></div>` : "";
    container.querySelector("[data-finance-cards]").innerHTML = [
      { label: "Receitas do mês", amount: totals.income, hint: `${monthEntries.filter((entry) => entry.type === "income").length} entrada(s) no período`, name: "income", className: "income" },
      { label: "Despesas do mês", amount: totals.expenses, hint: `${monthEntries.filter((entry) => entry.type === "expense").length} saída(s) no período`, name: "expense", className: "expense" },
      { label: "Saldo do mês", amount: totals.balance, hint: isEmpty ? "Um novo mês de possibilidades" : totals.balance >= 0 ? "Receitas menos despesas" : "As despesas superam suas receitas", name: "wallet", className: `balance${totals.balance < 0 ? " finance-card-negative" : ""}` }
    ].map((card) => `<article class="finance-stat finance-stat-${card.className}"><div class="finance-stat-heading"><span>${card.label}</span><span class="finance-stat-icon">${svg(card.name)}</span></div><strong>${money(card.amount)}</strong><span class="finance-stat-hint">${card.hint}</span></article>`).join("");
    const filtered = monthEntries.filter((entry) => (state.filter === "all" || entry.type === state.filter) && `${entry.description} ${entry.category}`.toLocaleLowerCase("pt-BR").includes(state.search.toLocaleLowerCase("pt-BR"))).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    const tableNode = container.querySelector("[data-finance-table]");
    if (!filtered.length) {
      tableNode.innerHTML = `<div class="finance-empty"><div class="finance-empty-illustration">${svg(isEmpty ? "sheet" : "search")}<span>+</span></div><h3>${isEmpty ? "Seu mês começa por aqui" : "Nenhum lançamento encontrado"}</h3><p>${isEmpty ? "Registre sua primeira receita ou despesa.<br>Cada lançamento deixa seu plano mais claro." : "Experimente outra busca ou altere o filtro."}</p>${isEmpty ? '<button type="button" class="finance-empty-link" data-finance-action="add">Adicionar primeiro lançamento <span>↗</span></button>' : '<button type="button" class="finance-empty-link" data-finance-action="clear-filter">Limpar filtros</button>'}</div>`;
    } else {
      tableNode.innerHTML = `<div class="finance-table-scroll"><table class="finance-table"><caption class="finance-sr-only">Lançamentos de ${MONTHS[state.month]} de ${state.year}</caption><thead><tr><th scope="col">Descrição</th><th scope="col">Categoria</th><th scope="col">Data</th><th scope="col" class="finance-value-cell">Valor</th><th scope="col"><span class="finance-sr-only">Ações</span></th></tr></thead><tbody>${filtered.map((entry) => `<tr><td><div class="finance-description"><span class="finance-row-icon finance-row-${entry.type}">${svg(entry.type)}</span><div><strong>${escapeHTML(entry.description)}</strong><span>${entry.type === "income" ? "Receita" : entry.group === "essential" ? "Despesa essencial" : "Despesa não essencial"}</span></div></div></td><td><span class="finance-category">${escapeHTML(entry.category)}</span></td><td class="finance-date-cell">${entry.date.slice(8)}/${entry.date.slice(5, 7)}</td><td class="finance-value-cell finance-value-${entry.type}">${entry.type === "income" ? "+" : "−"} ${money(entry.amount)}</td><td><div class="finance-row-actions"><button type="button" data-finance-edit="${escapeHTML(entry.id)}" aria-label="Editar ${escapeHTML(entry.description)}" title="Editar lançamento">${svg("edit")}</button><button type="button" data-finance-delete="${escapeHTML(entry.id)}" aria-label="Excluir ${escapeHTML(entry.description)}" title="Excluir lançamento">${svg("trash")}</button></div></td></tr>`).join("")}</tbody></table></div>`;
    }
    container.querySelector("[data-finance-count]").textContent = `${filtered.length} ${filtered.length === 1 ? "lançamento" : "lançamentos"} em ${MONTHS[state.month].toLowerCase()}`;
    const essentialPercent = totals.expenses ? Math.round(totals.essential / totals.expenses * 100) : 0;
    container.querySelector("[data-finance-breakdown]").innerHTML = `<div class="finance-composition-bar" role="img" aria-label="${essentialPercent}% de despesas essenciais e ${totals.expenses ? 100 - essentialPercent : 0}% de despesas não essenciais"><span style="width:${totals.expenses ? essentialPercent : 0}%"></span><i style="width:${totals.expenses ? 100 - essentialPercent : 0}%"></i></div><div class="finance-breakdown-line"><span><i class="finance-dot finance-dot-essential"></i>Essenciais</span><strong>${money(totals.essential)}</strong></div><div class="finance-breakdown-line"><span><i class="finance-dot finance-dot-nonessential"></i>Não essenciais</span><strong>${money(totals.nonessential)}</strong></div><div class="finance-breakdown-total"><span>Total de despesas</span><strong>${money(totals.expenses)}</strong></div>${totals.expenses ? `<p class="finance-breakdown-caption">${essentialPercent}% das saídas estão nas categorias essenciais.</p>` : '<p class="finance-breakdown-caption">Registre suas despesas para visualizar a distribuição.</p>'}`;
    container.querySelector("[data-finance-reserve]").innerHTML = `<strong class="finance-reserve-value">${money(totals.reserve)}</strong>`;
    container.querySelector("[data-finance-month]").value = String(state.month);
    const yearSelect = container.querySelector("[data-finance-year]");
    if (!Array.from(yearSelect.options).some((option) => option.value === String(state.year))) yearSelect.add(new Option(String(state.year), String(state.year)));
    yearSelect.value = String(state.year);
    container.querySelectorAll("[data-finance-filter]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.financeFilter === state.filter)));
  };

  function showEntryForm(id) {
    const existing = id ? active().find((entry) => entry.id === id) : null;
    const entry = existing || { date: `${monthPrefix(state.year, state.month)}-${String(now.getFullYear() === state.year && now.getMonth() === state.month ? now.getDate() : 1).padStart(2, "0")}`, type: "expense", group: "essential", category: "Moradia", description: "", amount: "" };
    openDialog(`<form class="finance-form" data-finance-form><div class="finance-dialog-heading"><div><p class="finance-eyebrow">SEU PLANO EM MOVIMENTO</p><h2>${existing ? "Editar lançamento" : "Novo lançamento"}</h2></div><button type="button" class="finance-close" data-finance-action="close-dialog" aria-label="Fechar">${svg("close")}</button></div><div class="finance-type-selector" role="group" aria-label="Tipo de lançamento"><button type="button" data-finance-form-type="expense" aria-pressed="${entry.type === "expense"}">${svg("expense")} Despesa</button><button type="button" data-finance-form-type="income" aria-pressed="${entry.type === "income"}">${svg("income")} Receita</button></div><input type="hidden" name="type" value="${entry.type}"><label>Descrição<input name="description" type="text" maxlength="100" placeholder="Ex.: Compra do supermercado" value="${escapeHTML(entry.description)}" required autocomplete="off"></label><div class="finance-form-grid"><label>Valor (R$)<input name="amount" type="text" inputmode="decimal" placeholder="0,00" value="${entry.amount === "" ? "" : Number(entry.amount).toFixed(2).replace(".", ",")}" required maxlength="16" autocomplete="off"></label><label>Data<input name="date" type="date" value="${escapeHTML(entry.date)}" min="2000-01-01" max="2100-12-31" required></label></div><label>Categoria<select name="category" required></select></label><p class="finance-form-note">${svg("info")} As categorias seguem o modelo da sua planilha.</p><p class="finance-form-error" data-finance-form-error role="alert"></p><div class="finance-dialog-footer"><button type="button" class="finance-secondary" data-finance-action="close-dialog">Cancelar</button><button type="submit" class="finance-primary">${existing ? "Salvar alterações" : "Adicionar lançamento"} ${svg("chevron")}</button></div></form>`);
    const form = dialog.querySelector("form");
    const select = form.elements.namedItem("category");
    const updateCategories = (type, selected) => {
      select.innerHTML = GROUPS.filter((group) => type === "income" ? group.id === "income" : group.id !== "income").map((group) => `<optgroup label="${group.label}">${group.categories.map((category) => `<option value="${escapeHTML(category)}" data-group="${group.id}"${selected === category ? " selected" : ""}>${escapeHTML(category)}</option>`).join("")}</optgroup>`).join("");
    };
    updateCategories(entry.type, entry.category);
    form.querySelectorAll("[data-finance-form-type]").forEach((button) => button.addEventListener("click", () => {
      const type = button.dataset.financeFormType;
      form.elements.namedItem("type").value = type;
      form.querySelectorAll("[data-finance-form-type]").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
      updateCategories(type);
    }));
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const values = new FormData(form);
      const amount = parseMoney(values.get("amount"));
      const error = form.querySelector("[data-finance-form-error]");
      if (!Number.isFinite(amount) || amount <= 0 || amount > 999999999.99) { error.textContent = "Informe um valor maior que zero, com até duas casas decimais."; form.elements.namedItem("amount").focus(); return; }
      if (!String(values.get("description") || "").trim()) { error.textContent = "Adicione uma descrição para identificar o lançamento."; form.elements.namedItem("description").focus(); return; }
      const next = normalizeEntry({ id: existing?.id || uid(), type: values.get("type"), description: values.get("description"), date: values.get("date"), amount, category: values.get("category"), group: select.selectedOptions[0].dataset.group });
      if (!next) { error.textContent = "Confira a descrição e informe uma data válida."; return; }
      setEntries(existing ? active().map((item) => item.id === existing.id ? next : item) : [...active(), next]);
      const [year, month] = next.date.split("-").map(Number); state.year = year; state.month = month - 1;
      closeDialog(); update(); notice(existing ? "Lançamento atualizado." : "Lançamento adicionado. Mais clareza para o seu mês!");
    });
  }

  function deleteEntry(id) {
    const entry = active().find((item) => item.id === id);
    if (!entry) return;
    openDialog(`<div class="finance-confirm"><div class="finance-confirm-icon">${svg("trash")}</div><h2>Excluir lançamento?</h2><p><strong>${escapeHTML(entry.description)}</strong><br>${money(entry.amount)} · ${entry.date.split("-").reverse().join("/")}</p><p>O valor será removido dos totais do mês.</p><div class="finance-dialog-footer"><button type="button" class="finance-secondary" data-finance-action="close-dialog">Manter lançamento</button><button type="button" class="finance-danger" data-finance-confirm-delete="${escapeHTML(id)}">Excluir lançamento</button></div></div>`);
  }

  function startDemo() {
    const prefix = monthPrefix(state.year, state.month);
    state.demoEntries = [
      { description: "Salário do mês", amount: 4200, category: "Salário líquido", group: "income", type: "income", day: "05" },
      { description: "Projeto de fim de semana", amount: 650, category: "Renda extra", group: "income", type: "income", day: "12" },
      { description: "Aluguel", amount: 1200, category: "Moradia", group: "essential", type: "expense", day: "06" },
      { description: "Compras da semana", amount: 380, category: "Supermercado", group: "essential", type: "expense", day: "10" },
      { description: "Conta de energia", amount: 145, category: "Luz", group: "essential", type: "expense", day: "11" },
      { description: "Cinema com amigos", amount: 75, category: "Lazer", group: "nonessential", type: "expense", day: "15" },
      { description: "Internet de casa", amount: 99.9, category: "Internet residencial", group: "nonessential", type: "expense", day: "16" }
    ].map((item) => normalizeEntry({ ...item, id: uid(), date: `${prefix}-${item.day}` }));
    state.demo = true; state.filter = "all"; state.search = ""; container.querySelector("[data-finance-search]").value = ""; update(); notice("Exemplo fictício ativado. Seus lançamentos continuam guardados.");
  }

  function exportCSV() {
    const blob = new Blob([entriesToCSV(selectedEntries())], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob); const link = document.createElement("a");
    link.href = url; link.download = `meu-plano-${state.demo ? "exemplo-" : ""}${monthPrefix(state.year, state.month)}.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    notice(selectedEntries().length ? "CSV do mês exportado." : "Modelo CSV exportado. Preencha os lançamentos e importe quando quiser.");
  }

  function showImportPreview(result) {
    const { candidates, duplicateCount } = prepareCSVImport(result.entries, state.entries);
    if (!candidates.length) { notice(duplicateCount ? "Todos os lançamentos deste CSV já estão na sua planilha." : "Nenhuma linha válida encontrada no CSV."); return; }
    openDialog(`<div class="finance-confirm"><div class="finance-confirm-icon finance-confirm-import">${svg("upload")}</div><h2>Importar lançamentos?</h2><p><strong>${candidates.length} ${candidates.length === 1 ? "lançamento pronto" : "lançamentos prontos"}</strong> para adicionar à sua planilha.</p><p>${result.rejected ? `${result.rejected} linha(s) inválida(s) serão ignoradas. ` : ""}${duplicateCount ? `${duplicateCount} linha(s) duplicada(s) serão ignoradas. ` : ""}A importação mantém seus lançamentos atuais.</p><div class="finance-dialog-footer"><button type="button" class="finance-secondary" data-finance-action="close-dialog">Cancelar</button><button type="button" class="finance-primary" data-finance-confirm-import>Importar ${candidates.length} ${svg("chevron")}</button></div></div>`);
    dialog.querySelector("[data-finance-confirm-import]").addEventListener("click", () => {
      state.demo = false; state.entries = [...state.entries, ...candidates]; persist();
      const [year, month] = candidates[0].date.split("-").map(Number); state.year = year; state.month = month - 1;
      closeDialog(); update(); notice(`${candidates.length} lançamento(s) importado(s).`);
    });
  }

  function handleClick(event) {
    const button = event.target.closest("button");
    if (!button || !container.contains(button)) return;
    if (button.dataset.financeEdit) return showEntryForm(button.dataset.financeEdit);
    if (button.dataset.financeDelete) return deleteEntry(button.dataset.financeDelete);
    if (button.dataset.financeConfirmDelete) { setEntries(active().filter((entry) => entry.id !== button.dataset.financeConfirmDelete)); closeDialog(); update(); notice("Lançamento excluído."); return; }
    if (button.dataset.financeFilter) { state.filter = button.dataset.financeFilter; update(); return; }
    const action = button.dataset.financeAction;
    if (action === "add") showEntryForm();
    else if (action === "plan") container.querySelector('[data-finance-budget]').scrollIntoView({block:'start',behavior:'smooth'});
    else if (action === "close-dialog") closeDialog();
    else if (action === "demo") startDemo();
    else if (action === "leave-demo") { state.demo = false; state.filter = "all"; state.search = ""; container.querySelector("[data-finance-search]").value = ""; update(); }
    else if (action === "clear-filter") { state.filter = "all"; state.search = ""; container.querySelector("[data-finance-search]").value = ""; update(); }
    else if (action === "previous-month" || action === "next-month") {
      const date = new Date(state.year, state.month + (action === "next-month" ? 1 : -1), 1);
      state.year = date.getFullYear(); state.month = date.getMonth(); update();
    } else if (action === "export") exportCSV();
    else if (action === "import") container.querySelector("[data-finance-file]").click();
  }
  function handleChange(event) {
    if (event.target.matches("[data-finance-month]")) { state.month = Number(event.target.value); update(); }
    if (event.target.matches("[data-finance-year]")) { state.year = Number(event.target.value); update(); }
  }
  function handleInput(event) { if (event.target.matches("[data-finance-search]")) { state.search = event.target.value; update(); } }
  async function handleFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 2 * 1024 * 1024) throw new Error("Escolha um CSV de até 2 MB.");
      const result = parseCSV(await file.text());
      if (result.entries.length > 10000) throw new Error("Importe até 10.000 lançamentos por vez.");
      showImportPreview(result);
    } catch (error) { notice(error.message || "Não foi possível ler este CSV."); }
    finally { event.target.value = ""; }
  }
  container.addEventListener("click", handleClick);
  container.addEventListener("change", handleChange);
  container.addEventListener("input", handleInput);
  container.querySelector("[data-finance-file]").addEventListener("change", handleFile);
  dialog.addEventListener("click", (event) => { if (event.target === dialog) { const rect = dialog.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeDialog(); } });
  const budgetView=mountBudget(container.querySelector('[data-finance-budget]'),{toast:notice,getMonthData:()=>{
    if(state.demo)return {demo:true};
    const month=selectedEntries();const totals=calculateTotals(month);
    const contributions=month.filter(item=>item.type==='expense'&&item.group==='essential'&&item.category==='Investimentos').reduce((sum,item)=>sum+Math.round(item.amount*100),0)/100;
    return {income:totals.income,essentials:Math.max(0,Math.round((totals.essential-contributions)*100)/100)};
  }});
  update();
  return { destroy() { destroyed = true; budgetView.destroy(); closeDialog(); container.removeEventListener("click", handleClick); container.removeEventListener("change", handleChange); container.removeEventListener("input", handleInput); container.innerHTML = ""; }, refresh: update };
}
