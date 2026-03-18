const state = {
  rawItems: [],
  filteredItems: [],
  selectedUid: null,
  lastUpdated: null,
  view: "list",
  calendarDate: stripTime(new Date()),
};

const SHEET_ID = "1cfybPC8rbcaP13llA7qwChlSrauYYgPsH6yxNzlbCqE";
const SHEET_NAME = "planejamento";

const dom = {
  timeline: document.querySelector("#timeline"),
  summaryGrid: document.querySelector("#summaryGrid"),
  connectionStatus: document.querySelector("#connectionStatus"),
  lastUpdated: document.querySelector("#lastUpdated"),
  projectFilter: document.querySelector("#projectFilter"),
  statusFilter: document.querySelector("#statusFilter"),
  ownerFilter: document.querySelector("#ownerFilter"),
  rangeFilter: document.querySelector("#rangeFilter"),
  searchInput: document.querySelector("#searchInput"),
  reloadButton: document.querySelector("#reloadButton"),
  listViewButton: document.querySelector("#listViewButton"),
  calendarViewButton: document.querySelector("#calendarViewButton"),
  calendarToolbar: document.querySelector("#calendarToolbar"),
  calendarMonthLabel: document.querySelector("#calendarMonthLabel"),
  prevMonthButton: document.querySelector("#prevMonthButton"),
  nextMonthButton: document.querySelector("#nextMonthButton"),
  calendarView: document.querySelector("#calendarView"),
  dayTemplate: document.querySelector("#dayTemplate"),
  itemTemplate: document.querySelector("#itemTemplate"),
};

const TYPE_COLORS = {
  evento: "#d95d39",
  divulgacao: "#ff8c42",
  inscricao: "#7c6cf2",
  "abre inscricoes": "#7c6cf2",
  "fecha inscricoes": "#8d99ae",
  preparacao: "#2d6a4f",
  "prep operacional": "#2d6a4f",
  "prep logistica": "#52796f",
  "envio material": "#277da1",
  material: "#277da1",
  check: "#b56576",
  validacao: "#6d597a",
  curadoria: "#264653",
  selecao: "#e76f51",
};

init();

function init() {
  bindEvents();
  loadData();
}

function bindEvents() {
  dom.reloadButton.addEventListener("click", loadData);
  dom.projectFilter.addEventListener("change", applyFilters);
  dom.statusFilter.addEventListener("change", applyFilters);
  dom.ownerFilter.addEventListener("change", applyFilters);
  dom.rangeFilter.addEventListener("change", applyFilters);
  dom.searchInput.addEventListener("input", applyFilters);
  dom.listViewButton.addEventListener("click", () => setView("list"));
  dom.calendarViewButton.addEventListener("click", () => setView("calendar"));
  dom.prevMonthButton.addEventListener("click", () => shiftCalendarMonth(-1));
  dom.nextMonthButton.addEventListener("click", () => shiftCalendarMonth(1));
}

async function loadData() {
  dom.connectionStatus.textContent = "Carregando planilha...";

  try {
    const rows = await fetchSheetRows(SHEET_ID, SHEET_NAME);
    state.rawItems = normalizeRows(rows);
    state.lastUpdated = new Date();
    populateFilters(state.rawItems);
    applyFilters();
    dom.connectionStatus.textContent = `${state.rawItems.length} atividades carregadas da base principal.`;
    dom.lastUpdated.textContent = `Atualizado em ${formatDateTime(state.lastUpdated)}`;
  } catch (error) {
    dom.connectionStatus.textContent = "Nao foi possivel ler a planilha.";
    dom.lastUpdated.textContent = "Verifique se o Google Sheets esta publicado ou use Apps Script.";
    dom.timeline.innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`;
    dom.summaryGrid.innerHTML = "";
  }
}

async function fetchSheetRows(sheetId, sheetName) {
  const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?sheet=${encodeURIComponent(sheetName)}&tqx=out:json`;
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("Falha ao acessar a URL da planilha.");
  }

  const text = await response.text();
  const json = parseGvizResponse(text);
  const table = json.table;

  if (!table || !table.cols || !table.rows) {
    throw new Error("A resposta da planilha veio vazia ou em formato inesperado.");
  }

  const headers = table.cols.map((column) => sanitizeHeader(column.label));
  return table.rows.map((row) => {
    const record = {};
    headers.forEach((header, index) => {
      record[header] = cellToString(row.c?.[index]);
    });
    return record;
  });
}

function parseGvizResponse(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");

  if (start === -1 || end === -1) {
    throw new Error("Nao foi possivel interpretar a resposta do Google Sheets.");
  }

  return JSON.parse(text.slice(start, end + 1));
}

function sanitizeHeader(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "_");
}

function cellToString(cell) {
  if (!cell) {
    return "";
  }

  if (cell.f) {
    return String(cell.f).trim();
  }

  if (cell.v === null || cell.v === undefined) {
    return "";
  }

  if (typeof cell.v === "string") {
    return cell.v.trim();
  }

  return String(cell.v).trim();
}

function normalizeRows(rows) {
  return rows
    .map((row) => {
      const date = parseSheetDate(row.data);
      const endDate = parseSheetDate(row.data_fim);

      return {
        uid: row.uid || crypto.randomUUID(),
        id: row.id || "",
        projeto: row.projeto || "Sem projeto",
        ciclo: row.ciclo || "",
        tipo: row.tipo || "evento",
        data: date,
        dataFim: endDate,
        nome: row.nome || "Sem nome",
        gerado: normalizeBoolean(row.gerado),
        responsavel: row.responsavel || "",
        status: normalizeStatus(row.status),
        notas: row.notas || "",
      };
    })
    .filter((item) => item.data instanceof Date && !Number.isNaN(item.data.valueOf()))
    .sort((a, b) => a.data - b.data);
}

function parseSheetDate(value) {
  if (!value) {
    return null;
  }

  if (/^Date\(/.test(value)) {
    const parts = value.match(/\d+/g)?.map(Number);
    if (!parts || parts.length < 3) {
      return null;
    }
    return new Date(parts[0], parts[1], parts[2]);
  }

  const isoCandidate = new Date(value);
  if (!Number.isNaN(isoCandidate.valueOf())) {
    return stripTime(isoCandidate);
  }

  const brMatch = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (brMatch) {
    return new Date(Number(brMatch[3]), Number(brMatch[2]) - 1, Number(brMatch[1]));
  }

  return null;
}

function normalizeBoolean(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return normalized === "sim" || normalized === "true";
}

function normalizeStatus(value) {
  const normalized = String(value || "pendente").trim().toLowerCase();
  if (normalized === "em andamento") {
    return "em andamento";
  }
  if (normalized === "feito") {
    return "feito";
  }
  if (normalized === "cancelado") {
    return "cancelado";
  }
  return "pendente";
}

function populateFilters(items) {
  fillSelect(dom.projectFilter, uniqueValues(items.map((item) => item.projeto)), "Todos");
  fillSelect(dom.statusFilter, uniqueValues(items.map((item) => item.status)), "Todos");
  fillSelect(dom.ownerFilter, uniqueValues(items.map((item) => item.responsavel).filter(Boolean)), "Todos");
}

function fillSelect(select, values, defaultLabel) {
  const currentValue = select.value;
  select.innerHTML = "";

  const defaultOption = document.createElement("option");
  defaultOption.value = "";
  defaultOption.textContent = defaultLabel;
  select.appendChild(defaultOption);

  values.forEach((value) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.appendChild(option);
  });

  select.value = values.includes(currentValue) ? currentValue : "";
}

function uniqueValues(values) {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

function applyFilters() {
  const today = stripTime(new Date());
  const project = dom.projectFilter.value;
  const status = dom.statusFilter.value;
  const owner = dom.ownerFilter.value;
  const search = dom.searchInput.value.trim().toLowerCase();
  const range = dom.rangeFilter.value;

  let items = [...state.rawItems];

  if (project) {
    items = items.filter((item) => item.projeto === project);
  }
  if (status) {
    items = items.filter((item) => item.status === status);
  }
  if (owner) {
    items = items.filter((item) => item.responsavel === owner);
  }
  if (search) {
    items = items.filter((item) => {
      const text = [item.nome, item.projeto, item.ciclo, item.tipo, item.notas, item.responsavel]
        .join(" ")
        .toLowerCase();
      return text.includes(search);
    });
  }
  if (state.view !== "calendar" && range !== "all") {
    const limit = addDays(today, Number(range));
    items = items.filter((item) => item.data >= today && item.data <= limit);
  }

  state.filteredItems = items;
  renderSummary(items);
  renderCurrentView(items);
}

function renderCurrentView(items) {
  if (state.view === "calendar") {
    dom.timeline.hidden = true;
    dom.calendarView.hidden = false;
    renderCalendar(items);
    return;
  }

  dom.timeline.hidden = false;
  dom.calendarView.hidden = true;
  renderTimeline(items);
}

function renderSummary(items) {
  const today = stripTime(new Date());
  const nextSevenDays = addDays(today, 7);
  const upcoming = items.filter((item) => item.data >= today);
  const dueSoon = items.filter((item) => item.data >= today && item.data <= nextSevenDays);
  const finished = items.filter((item) => item.status === "feito");
  const activeProjects = uniqueValues(items.map((item) => item.projeto));

  const cards = [
    { label: "Atividades visiveis", value: items.length },
    { label: "Nos proximos 7 dias", value: dueSoon.length },
    { label: "Projetos no recorte", value: activeProjects.length },
    { label: "Concluidas no recorte", value: finished.length },
  ];

  dom.summaryGrid.innerHTML = cards
    .map((card) => `<article class="summary-card"><p>${card.label}</p><strong>${card.value}</strong></article>`)
    .join("");
}

function renderTimeline(items) {
  dom.timeline.innerHTML = "";

  if (!items.length) {
    dom.timeline.innerHTML = '<div class="empty-state">Nenhuma atividade encontrada com os filtros atuais.</div>';
    return;
  }

  const grouped = groupByDay(items);
  grouped.forEach(([dayKey, dayItems]) => {
    const fragment = dom.dayTemplate.content.cloneNode(true);
    const groupNode = fragment.querySelector(".day-group");
    const day = new Date(`${dayKey}T00:00:00`);

    fragment.querySelector(".day-label").textContent = formatWeekday(day);
    fragment.querySelector(".day-title").textContent = formatDate(day);
    fragment.querySelector(".day-subtle").textContent = `${dayItems.length} item(ns)`;

    const dayItemsNode = fragment.querySelector(".day-items");
    dayItems.forEach((item) => {
      dayItemsNode.appendChild(renderItem(item));
    });

    dom.timeline.appendChild(groupNode);
  });
}

function renderCalendar(items) {
  dom.calendarView.innerHTML = "";
  dom.calendarMonthLabel.textContent = formatMonthYear(state.calendarDate);

  const weekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sab"];
  weekdays.forEach((weekday) => {
    const node = document.createElement("div");
    node.className = "calendar-weekday";
    node.textContent = weekday;
    dom.calendarView.appendChild(node);
  });

  const firstDay = new Date(state.calendarDate.getFullYear(), state.calendarDate.getMonth(), 1);
  const lastDay = new Date(state.calendarDate.getFullYear(), state.calendarDate.getMonth() + 1, 0);
  const startDate = addDays(firstDay, -firstDay.getDay());
  const endDate = addDays(lastDay, 6 - lastDay.getDay());
  const today = stripTime(new Date());

  for (let date = new Date(startDate); date <= endDate; date = addDays(date, 1)) {
    const dayNode = document.createElement("article");
    dayNode.className = "calendar-day";

    if (date.getMonth() !== state.calendarDate.getMonth()) {
      dayNode.classList.add("is-outside-month");
    }
    if (toDateKey(date) === toDateKey(today)) {
      dayNode.classList.add("is-today");
    }

    const dayItems = items.filter((item) => toDateKey(item.data) === toDateKey(date));

    const head = document.createElement("div");
    head.className = "calendar-day-head";
    head.innerHTML = `
      <span class="calendar-day-number">${date.getDate()}</span>
      <span class="calendar-day-count">${dayItems.length ? `${dayItems.length} item(ns)` : ""}</span>
    `;

    const list = document.createElement("div");
    list.className = "calendar-day-items";
    dayItems.slice(0, 4).forEach((item) => {
      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = "calendar-pill";
      pill.style.borderLeftColor = colorForType(item.tipo);
      pill.innerHTML = `
        <strong>${escapeHtml(normalizeDisplayText(item.nome))}</strong>
        <p>${escapeHtml(normalizeDisplayText(item.projeto))}</p>
      `;
      pill.addEventListener("click", () => {
        state.selectedUid = item.uid;
        setView("list");
      });
      list.appendChild(pill);
    });

    if (dayItems.length > 4) {
      const more = document.createElement("p");
      more.className = "calendar-day-count";
      more.textContent = `+${dayItems.length - 4} mais`;
      list.appendChild(more);
    }

    dayNode.appendChild(head);
    dayNode.appendChild(list);
    dom.calendarView.appendChild(dayNode);
  }
}

function renderItem(item) {
  const fragment = dom.itemTemplate.content.cloneNode(true);
  const article = fragment.querySelector(".timeline-item");
  const button = fragment.querySelector(".item-button");
  const details = fragment.querySelector(".item-details");
  const typeBar = fragment.querySelector(".type-bar");
  const statusDot = fragment.querySelector(".item-status-dot");
  const statusText = fragment.querySelector(".item-status-text");
  const nameNode = fragment.querySelector(".item-name");
  const projectNode = fragment.querySelector(".item-project");
  const dateNode = fragment.querySelector(".item-date");
  const metaNode = fragment.querySelector(".item-meta");
  const ownerNode = fragment.querySelector(".item-owner");

  article.dataset.uid = item.uid;
  button.addEventListener("click", () => toggleDetails(item.uid));

  if (state.selectedUid === item.uid) {
    article.classList.add("is-selected");
    details.hidden = false;
    details.appendChild(renderDetails(item));
  }

  const dayOffset = diffInDays(item.data, stripTime(new Date()));
  if (dayOffset < 0) {
    article.classList.add("is-overdue");
  } else if (dayOffset <= 3) {
    article.classList.add("is-due-soon");
  }

  typeBar.style.background = colorForType(item.tipo);
  if (nameNode) {
    nameNode.textContent = normalizeDisplayText(item.nome);
  }
  if (projectNode) {
    projectNode.textContent = normalizeDisplayText(item.projeto);
  }
  if (dateNode) {
    dateNode.textContent = formatDateWithWeekday(item.data);
  }
  if (metaNode) {
    metaNode.textContent = buildMeta(item);
  }
  if (ownerNode) {
    ownerNode.textContent = normalizeDisplayText(item.responsavel || "Nao definido");
  }
  if (statusText) {
    statusText.textContent = normalizeDisplayText(item.status);
  }
  if (statusDot) {
    statusDot.classList.add(`status-${slugify(item.status)}`);
  }

  return article;
}

function renderDetails(item) {
  const wrapper = document.createElement("div");
  const title = document.createElement("h4");
  title.textContent = "Proximas etapas do ciclo";
  wrapper.appendChild(title);

  const relatedItems = state.rawItems
    .filter((candidate) => candidate.ciclo && candidate.ciclo === item.ciclo)
    .sort((a, b) => a.data - b.data)
    .filter((candidate) => candidate.data >= item.data);

  const list = document.createElement("div");
  list.className = "detail-list";

  if (!relatedItems.length) {
    const empty = document.createElement("p");
    empty.className = "item-meta";
    empty.textContent = "Nao ha proximas etapas mapeadas para este ciclo.";
    wrapper.appendChild(empty);
    return wrapper;
  }

  relatedItems.forEach((step) => {
    const row = document.createElement("div");
    row.className = "detail-step";

    const date = document.createElement("div");
    date.className = "detail-date";
    date.textContent = formatDate(step.data);

    const content = document.createElement("div");
    content.className = "detail-content";

    const strong = document.createElement("strong");
    strong.textContent = normalizeDisplayText(step.nome);

    const description = document.createElement("p");
    description.textContent = buildMeta(step);

    content.appendChild(strong);
    content.appendChild(description);

    row.appendChild(date);
    row.appendChild(content);
    list.appendChild(row);
  });

  wrapper.appendChild(list);
  return wrapper;
}

function toggleDetails(uid) {
  state.selectedUid = state.selectedUid === uid ? null : uid;
  renderTimeline(state.filteredItems);
}

function setView(view) {
  const previousView = state.view;
  state.view = view;
  if (view === "calendar" && dom.rangeFilter) {
    dom.rangeFilter.value = "all";
  }
  if (view !== previousView) {
    applyFilters();
  }
  dom.listViewButton.classList.toggle("is-active", view === "list");
  dom.calendarViewButton.classList.toggle("is-active", view === "calendar");
  if (dom.calendarToolbar) {
    dom.calendarToolbar.hidden = view !== "calendar";
  }
  if (dom.timeline) {
    dom.timeline.hidden = view === "calendar";
  }
  if (dom.calendarView) {
    dom.calendarView.hidden = view !== "calendar";
  }
  renderCurrentView(state.filteredItems);
}

function shiftCalendarMonth(delta) {
  state.calendarDate = new Date(state.calendarDate.getFullYear(), state.calendarDate.getMonth() + delta, 1);
  renderCurrentView(state.filteredItems);
}

function buildMeta(item) {
  const parts = [];
  if (item.notas) {
    parts.push(normalizeDisplayText(item.notas));
  }
  return parts.join(" • ");
}

function normalizeDisplayText(value) {
  return String(value ?? "")
    .replace(/\s*[–—-]\s*/g, " | ")
    .replace(/\s+\|\s+/g, " | ")
    .trim();
}

function groupByDay(items) {
  const groups = new Map();
  items.forEach((item) => {
    const key = toDateKey(item.data);
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key).push(item);
  });
  return [...groups.entries()];
}

function colorForType(type) {
  const key = String(type || "").trim().toLowerCase();
  return TYPE_COLORS[key] || "#d95d39";
}

function formatCountdown(dayOffset) {
  if (dayOffset === 0) {
    return "hoje";
  }
  if (dayOffset === 1) {
    return "amanha";
  }
  if (dayOffset > 1) {
    return `D-${dayOffset}`;
  }
  return `${Math.abs(dayOffset)} dia(s) atrasado`;
}

function formatDate(date) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatDateWithWeekday(date) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    weekday: "short",
  }).format(date);
}

function formatWeekday(date) {
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
  }).format(date);
}

function formatDateTime(date) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatMonthYear(date) {
  return new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
  }).format(date);
}

function stripTime(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function diffInDays(a, b) {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((stripTime(a) - stripTime(b)) / msPerDay);
}

function toDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function slugify(value) {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "-")
    .toLowerCase();
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
