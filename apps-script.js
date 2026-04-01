const SHEET_ID = "1cfybPC8rbcaP13llA7qwChlSrauYYgPsH6yxNzlbCqE";
const SHEET_NAME = "planejamento";

function doGet() {
  try {
    const spreadsheet = SpreadsheetApp.openById(SHEET_ID);
    const sheet = spreadsheet.getSheetByName(SHEET_NAME);

    if (!sheet) {
      return jsonResponse({ error: `Aba ${SHEET_NAME} nao encontrada.` }, 404);
    }

    const range = sheet.getDataRange();
    const values = range.getValues();
    const displayValues = range.getDisplayValues();

    if (!values.length || !displayValues.length) {
      return jsonResponse({ items: [] });
    }

    const [headers, ...rows] = values;
    const [, ...displayRows] = displayValues;
    const normalizedHeaders = headers.map(normalizeHeader);

    const items = rows
      .filter((row) => row.some((cell) => String(cell).trim() !== ""))
      .map((row, rowIndex) => {
        const item = {};
        const displayRow = displayRows[rowIndex] || [];

        normalizedHeaders.forEach((header, index) => {
          item[header] = normalizeCell(row[index], displayRow[index]);
        });

        return item;
      });

    return jsonResponse({
      items,
      count: items.length,
      sheet: SHEET_NAME,
      generated_at: new Date().toISOString(),
    });
  } catch (error) {
    return jsonResponse(
      { error: error && error.message ? error.message : "Erro ao ler planilha." },
      500,
    );
  }
}

function normalizeHeader(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "_");
}

function normalizeCell(value, displayValue) {
  if (value instanceof Date) {
    return String(displayValue || "").trim();
  }

  if (typeof value === "boolean") {
    return value;
  }

  if (value === null || value === undefined) {
    return "";
  }

  return String(value).trim();
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
