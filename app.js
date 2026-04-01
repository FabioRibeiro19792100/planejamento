const state = {
  rawItems: [],
  filteredItems: [],
  selectedUid: null,
  lastUpdated: null,
  view: "list",
  calendarDate: stripTime(new Date()),
};

const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyJnA85_lUNCvTw5Yl4lqX5sE4s4LIXWPm_fIck8NfRH6SsZyxlJdFH_2lVoGfBD_TRDA/exec";

const dom = {
  timeline: document.querySelector("#timeline"),
  weeklyOverview: document.querySelector("#weeklyOverview"),
  summaryGrid: document.querySelector("#summaryGrid"),
  connectionStatus: document.querySelector("#connectionStatus"),
  lastUpdated: document.querySelector("#lastUpdated"),
  projectFilter: document.querySelector("#projectFilter"),
  statusFilter: document.querySelector("#statusFilter"),
  ownerFilterChips: document.querySelector("#ownerFilterChips"),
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
  dom.projectFilter.addEventListener("input", applyFilters);
  dom.statusFilter.addEventListener("change", applyFilters);
  dom.statusFilter.addEventListener("input", applyFilters);
  dom.rangeFilter.addEventListener("change", applyFilters);
  dom.rangeFilter.addEventListener("input", applyFilters);
  dom.searchInput.addEventListener("input", applyFilters);
  dom.listViewButton.addEventListener("click", () => setView("list"));
  dom.calendarViewButton.addEventListener("click", () => setView("calendar"));
  dom.prevMonthButton.addEventListener("click", () => shiftCalendarMonth(-1));
  dom.nextMonthButton.addEventListener("click", () => shiftCalendarMonth(1));
}

async function loadData() {
  dom.connectionStatus.textContent = "Carregando planilha...";

  try {
    const rows = await fetchSheetRows();
    state.rawItems = normalizeRows(rows);
    state.lastUpdated = new Date();
    state.view = "list";
    populateFilters(state.rawItems);
    dom.listViewButton.classList.add("is-active");
    dom.calendarViewButton.classList.remove("is-active");
    dom.timeline.hidden = false;
    dom.calendarView.hidden = true;
    dom.calendarToolbar.hidden = true;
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

async function fetchSheetRows() {
  if (!APPS_SCRIPT_URL) {
    throw new Error("Configure a URL do Apps Script em app.js.");
  }

  const url = `${APPS_SCRIPT_URL}${APPS_SCRIPT_URL.includes("?") ? "&" : "?"}ts=${Date.now()}`;
  const response = await fetch(url, { cache: "no-store" });

  if (!response.ok) {
    throw new Error("Falha ao acessar a API do Apps Script.");
  }

  const json = await response.json();
  if (!json || !Array.isArray(json.items)) {
    throw new Error("A resposta da API veio vazia ou em formato inesperado.");
  }

  return json.items;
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

  const brMatch = String(value).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (brMatch) {
    return new Date(Number(brMatch[3]), Number(brMatch[2]) - 1, Number(brMatch[1]));
  }

  const isoMatch = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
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
  fillOwnerCheckboxes(uniquePeople(items.flatMap((item) => splitResponsibleNames(item.responsavel)).filter(Boolean)));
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

function uniquePeople(values) {
  const byNormalized = new Map();

  values.forEach((value) => {
    const normalized = normalizeFilterValue(value);
    if (!normalized) {
      return;
    }
    if (!byNormalized.has(normalized)) {
      byNormalized.set(normalized, value.trim());
    }
  });

  return [...byNormalized.values()].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

function fillOwnerCheckboxes(values) {
  const selected = getSelectedOwners();
  dom.ownerFilterChips.innerHTML = "";

  values.forEach((value) => {
    const label = document.createElement("label");
    label.className = "toolbar-owner-option";

    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = value;
    input.checked = selected.includes(value);
    input.addEventListener("change", applyFilters);

    const text = document.createElement("span");
    text.textContent = value;

    label.appendChild(input);
    label.appendChild(text);
    dom.ownerFilterChips.appendChild(label);
  });
}

function applyFilters() {
  const today = stripTime(new Date());
  const project = normalizeFilterValue(dom.projectFilter.value);
  const status = normalizeFilterValue(dom.statusFilter.value);
  const owners = getSelectedOwners().map((name) => normalizeFilterValue(name));
  const search = dom.searchInput.value.trim().toLowerCase();
  const range = dom.rangeFilter.value;

  let items = [...state.rawItems];

  // "Tudo" no contexto operacional significa todo o horizonte futuro,
  // nao o historico inteiro do ano.
  items = items.filter((item) => item.data >= today);

  if (project) {
    items = items.filter((item) => normalizeFilterValue(item.projeto) === project);
  }
  if (status) {
    items = items.filter((item) => normalizeFilterValue(item.status) === status);
  }
  if (owners.length) {
    items = items.filter((item) => {
      const itemOwners = splitResponsibleNames(item.responsavel).map((name) => normalizeFilterValue(name));
      return owners.some((owner) => itemOwners.includes(owner));
    });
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
  renderWeeklyOverview(items);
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

function renderWeeklyOverview(items) {
  const today = stripTime(new Date());
  const weekStart = startOfWeek(today);
  const weekEnd = addDays(weekStart, 6);
  const nextWeekStart = addDays(weekEnd, 1);
  const nextWeekEnd = addDays(nextWeekStart, 6);

  const thisWeek = items.filter((item) => item.data >= weekStart && item.data <= weekEnd);
  const nextWeek = items.filter((item) => item.data >= nextWeekStart && item.data <= nextWeekEnd);

  const deliveries = thisWeek.filter((item) => isPrimaryDelivery(item));
  const preparations = thisWeek.filter((item) => !isPrimaryDelivery(item) && (item.gerado || item.tipo !== "evento"));
  const summary = buildWeeklyPanoramicSummary(thisWeek, deliveries, preparations);
  const energy = buildWeeklyEnergy(thisWeek, deliveries, preparations);
  const dispersions = buildWeeklyDispersions(thisWeek);
  const radar = buildWeeklyPanoramicRadar(nextWeek);

  dom.weeklyOverview.innerHTML = `
    <details class="overview-shell">
      <summary class="overview-toggle">
        <div class="overview-header">
          <div>
            <h2>Briefing da Semana</h2>
            <p class="overview-period">${formatDate(weekStart)} a ${formatDate(weekEnd)}</p>
            <p class="overview-summary">${escapeHtml(summary)}</p>
          </div>
          <span class="overview-chevron">›</span>
        </div>
      </summary>
      <div class="overview-content">
        <div class="overview-grid">
        <article class="overview-block">
          <h3><span class="overview-icon">→</span> Onde Colocar Energia</h3>
          ${renderOverviewBullets(energy, "Sem frentes dominantes nesta semana.")}
        </article>
        <article class="overview-block">
          <h3><span class="overview-icon">△</span> O Que Pode Nos Dispersar</h3>
          ${renderOverviewBullets(dispersions, "Nao ha sinais fortes de dispersao nesta semana.")}
        </article>
        <article class="overview-block">
          <h3><span class="overview-icon">↗</span> Semana Seguinte</h3>
          ${renderOverviewBullets(radar, "Nada no radar para a proxima semana.")}
        </article>
        </div>
      </div>
    </details>
  `;
}

function renderOverviewBullets(items, emptyMessage) {
  if (!items.length) {
    return `<p class="overview-empty">${emptyMessage}</p>`;
  }

  return `
    <div class="overview-list">
      ${items
        .map(
          (item) => `
            <p class="overview-bullet">- ${escapeHtml(item)}</p>
          `,
        )
        .join("")}
    </div>
  `;
}

function buildWeeklyPanoramicSummary(thisWeek, deliveries, preparations) {
  if (!thisWeek.length) {
    return "A semana esta vazia no cronograma atual.";
  }

  const dominantProjects = uniqueValues(thisWeek.map((item) => item.projeto)).slice(0, 3).join(", ");
  if (preparations.length >= deliveries.length) {
    return `Esta e uma semana mais de preparacao e destravamento do que de volume final. A leitura geral aponta para concentracao em ${dominantProjects}, com necessidade de coordenacao antes de entrar no proximo ciclo com pendencias abertas.`;
  }
  return `A semana pede execucao com foco e pouca dispersao. As frentes de ${dominantProjects} concentram o que realmente importa agora, e a qualidade da semana depende mais de clareza de dono do que de volume bruto.`;
}

function buildWeeklyEnergy(items, deliveries, preparations) {
  const bullets = [];
  const dominantProjects = uniqueValues(items.map((item) => item.projeto)).slice(0, 3);

  if (dominantProjects.length) {
    bullets.push(`A energia da semana deveria se concentrar em ${dominantProjects.join(", ")}, porque e nessas frentes que a preparacao desta semana afeta a capacidade de entrar bem na seguinte.`);
  }

  if (preparations.length) {
    const first = preparations[0];
    bullets.push(`O principal ganho desta semana vem de destravar ${normalizeDisplayText(first.nome)} em ${normalizeDisplayText(first.projeto)}, em vez de pulverizar atencao em frentes menores.`);
  }

  if (deliveries.length) {
    const first = deliveries[0];
    bullets.push(`Entre as entregas ja visiveis, ${normalizeDisplayText(first.nome)} e a que melhor representa o centro de gravidade da semana.`);
  }

  return bullets.slice(0, 3);
}

function buildWeeklyDispersions(items) {
  const bullets = [];
  const withoutOwner = items.filter((item) => !item.responsavel);
  const congestedDays = groupByDay(items).filter(([, dayItems]) => dayItems.length >= 3);
  const recurringMeetings = items.filter((item) => normalizeFilterValue(item.nome).includes("reuniao"));

  if (withoutOwner.length) {
    const projects = uniqueValues(withoutOwner.map((item) => item.projeto)).slice(0, 2);
    bullets.push(`Ainda ha atividades sem dono claro, especialmente em ${projects.join(" e ")}, e isso tende a empurrar o time para reacao em vez de preparo.`);
  }

  if (congestedDays.length) {
    bullets.push("A semana esta comprimida em poucos dias, o que pode transformar coordenacao em atropelo se tudo disputar a mesma janela.");
  }

  if (recurringMeetings.length && items.length > recurringMeetings.length) {
    bullets.push("Rotinas recorrentes podem roubar foco das frentes mais estruturantes se nao entrarem em modo manutencao.");
  }

  return bullets.slice(0, 3);
}

function buildWeeklyPanoramicRadar(items) {
  const primary = items.filter((item) => isPrimaryDelivery(item)).slice(0, 3);

  return primary.map(
    (item) =>
      `${formatShortDate(item.data)} traz ${normalizeDisplayText(item.nome)} em ${normalizeDisplayText(item.projeto)}, entao a semana atual precisa terminar mais organizada do que cheia.`,
  );
}

function isPrimaryDelivery(item) {
  const tipo = normalizeFilterValue(item.tipo);
  const nome = normalizeFilterValue(item.nome);

  if (!item.gerado) {
    return true;
  }

  return (
    tipo === "evento" ||
    nome.includes("oficina") ||
    nome.includes("lancamento") ||
    nome.includes("reuniao") ||
    nome.includes("expedicao") ||
    nome.includes("jam")
  );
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
  const weekend = isWeekend(item.data);

  if (weekend) {
    article.classList.add("is-weekend");
  }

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
    metaNode.innerHTML = buildMeta(item, weekend);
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
  title.textContent = "Proximas etapas vinculadas";
  wrapper.appendChild(title);

  const relatedItems = getLinkedFutureItems(item);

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

function getLinkedFutureItems(item) {
  const futureItems = state.rawItems
    .filter((candidate) => candidate.uid !== item.uid && candidate.data > item.data)
    .sort((a, b) => a.data - b.data);

  const sameCycle = futureItems.filter(
    (candidate) =>
      normalizeFilterValue(candidate.ciclo) &&
      normalizeFilterValue(candidate.ciclo) === normalizeFilterValue(item.ciclo),
  );

  if (sameCycle.length) {
    return sameCycle;
  }

  const sameProjectAndTheme = futureItems.filter(
    (candidate) =>
      normalizeFilterValue(candidate.projeto) === normalizeFilterValue(item.projeto) &&
      sharesRelevantToken(item, candidate),
  );

  if (sameProjectAndTheme.length) {
    return sameProjectAndTheme;
  }

  return [];
}

function sharesRelevantToken(baseItem, candidate) {
  const baseTokens = extractRelevantTokens(baseItem);
  const candidateTokens = extractRelevantTokens(candidate);

  return candidateTokens.some((token) => baseTokens.includes(token));
}

function extractRelevantTokens(item) {
  const text = [item.projeto, item.ciclo, item.nome].join(" ");
  const stopwords = new Set([
    "academia",
    "led",
    "divulgacao",
    "inscricoes",
    "inscricao",
    "abre",
    "fecha",
    "prep",
    "preparacao",
    "aprovacao",
    "envia",
    "material",
    "workshop",
    "evento",
    "triagem",
    "call",
    "de",
    "da",
    "do",
    "das",
    "dos",
    "e",
  ]);

  return normalizeFilterValue(text)
    .split(/[^a-z0-9]+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 4 && !stopwords.has(token));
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
  if (view === "calendar") {
    ensureCalendarDate(state.filteredItems);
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

function ensureCalendarDate(items) {
  if (!items.length) {
    return;
  }

  const visibleMonthHasItems = items.some(
    (item) =>
      item.data.getFullYear() === state.calendarDate.getFullYear() &&
      item.data.getMonth() === state.calendarDate.getMonth(),
  );

  if (visibleMonthHasItems) {
    return;
  }

  const today = stripTime(new Date());
  const todayMonthHasItems = items.some(
    (item) => item.data.getFullYear() === today.getFullYear() && item.data.getMonth() === today.getMonth(),
  );

  if (todayMonthHasItems) {
    state.calendarDate = new Date(today.getFullYear(), today.getMonth(), 1);
    return;
  }

  const firstUpcomingItem = items.find((item) => item.data >= today) || items[0];
  state.calendarDate = new Date(firstUpcomingItem.data.getFullYear(), firstUpcomingItem.data.getMonth(), 1);
}

function buildMeta(item, weekend = false) {
  const parts = [];
  if (item.notas) {
    parts.push(normalizeDisplayText(item.notas));
  }
  let text = escapeHtml(parts.join(" • "));

  if (weekend) {
    text += `${text ? " " : ""}<span class="inline-tag is-weekend">! final de semana</span>`;
  }

  return text;
}

function normalizeDisplayText(value) {
  return String(value ?? "")
    .replace(/\s*[–—-]\s*/g, " | ")
    .replace(/\s+\|\s+/g, " | ")
    .trim();
}

function normalizeFilterValue(value) {
  return String(value ?? "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function splitResponsibleNames(value) {
  return String(value ?? "")
    .split(/\s*(?:\/|\||,|;|\be\b)\s*/i)
    .map((part) => part.trim())
    .filter(Boolean);
}

function getSelectedOwners() {
  return [...dom.ownerFilterChips.querySelectorAll('input[type="checkbox"]:checked')].map((input) => input.value);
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

function formatShortDate(date) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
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

function startOfWeek(date) {
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  return addDays(date, diff);
}

function isWeekend(date) {
  const day = date.getDay();
  return day === 0 || day === 6;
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
