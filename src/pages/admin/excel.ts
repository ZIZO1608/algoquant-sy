// Branded Excel exports for the admin. exceljs is loaded only when an export is clicked,
// so it never ships to site visitors.
import type { Workbook, Worksheet } from "exceljs";
import { isAr, tr } from "./tr";

const C = {
  ink: "FF050B18",
  ink2: "FF081F3B",
  aq: "FF089BFB",
  deep: "FF0566C4",
  mute: "FF8EA6C7",
  text: "FF0D1A31",
  zebra: "FFF3F8FE",
  line: "FFDCE4EE",
  white: "FFFFFFFF",
};
const FONT = "Calibri";
const ARABIC = /[؀-ۿ]/;

export type Column = { header: string; width: number; wrap?: boolean; center?: boolean; numFmt?: string };
export type Cell = string | number | Date | { text: string; link: string } | { text: string; fill: string; color: string } | null;
export type Table = { title: string; columns: Column[]; rows: Cell[][] };

/** Sheet banner: logo, title, subtitle, accent bar. Returns the next free row. */
function banner(ws: Worksheet, logo: number | null, cols: number, title: string, subtitle: string) {
  const fill = (row: number, argb: string) => {
    for (let c = 1; c <= cols; c++) ws.getCell(row, c).fill = { type: "pattern", pattern: "solid", fgColor: { argb } };
  };
  ws.getRow(1).height = 40;
  ws.getRow(2).height = 22;
  ws.getRow(3).height = 4;
  ws.getRow(4).height = 8;
  fill(1, C.ink);
  fill(2, C.ink);
  fill(3, C.aq);
  ws.mergeCells(1, 2, 1, cols);
  ws.mergeCells(2, 2, 2, cols);
  const t = ws.getCell(1, 2);
  t.value = title;
  t.font = { name: FONT, size: 18, bold: true, color: { argb: C.white } };
  t.alignment = { vertical: "bottom", indent: 1 };
  const s = ws.getCell(2, 2);
  s.value = subtitle;
  s.font = { name: FONT, size: 10, color: { argb: C.mute } };
  s.alignment = { vertical: "top", indent: 1 };
  if (logo !== null) ws.addImage(logo, { tl: { col: 0.25, row: 0.2 }, ext: { width: 44, height: 44 }, editAs: "oneCell" });
  return 5;
}

function writeTable(ws: Worksheet, start: number, table: Table, opts: { filter?: boolean; freeze?: boolean } = {}) {
  const { columns, rows } = table;
  const head = ws.getRow(start);
  head.height = 24;
  columns.forEach((col, i) => {
    const c = head.getCell(i + 1);
    c.value = col.header;
    c.font = { name: FONT, size: 11, bold: true, color: { argb: C.white } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.deep } };
    c.alignment = { vertical: "middle", horizontal: col.center ? "center" : "left", indent: col.center ? 0 : 1 };
    c.border = { bottom: { style: "medium", color: { argb: C.aq } } };
  });
  rows.forEach((values, r) => {
    const row = ws.getRow(start + 1 + r);
    values.forEach((v, i) => {
      const c = row.getCell(i + 1);
      const col = columns[i];
      const base = { name: FONT, size: 11, color: { argb: C.text } };
      c.font = base;
      if (r % 2 === 1) c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.zebra } };
      c.border = { bottom: { style: "thin", color: { argb: C.line } } };
      let text = "";
      if (v instanceof Date) {
        // Excel has no time zones: store the admin's local wall-clock time
        c.value = new Date(v.getTime() - v.getTimezoneOffset() * 60000);
        c.numFmt = "dd mmm yyyy  hh:mm";
      } else if (v && typeof v === "object" && "link" in v) {
        c.value = { text: v.text, hyperlink: v.link };
        c.font = { ...base, color: { argb: C.deep }, underline: true };
        text = v.text;
      } else if (v && typeof v === "object" && "fill" in v) {
        c.value = v.text;
        c.font = { ...base, bold: true, color: { argb: v.color } };
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: v.fill } };
        text = v.text;
      } else {
        c.value = v ?? "";
        text = typeof v === "string" ? v : "";
        if (typeof v === "number" && col?.numFmt) c.numFmt = col.numFmt;
      }
      const rtl = ARABIC.test(text);
      c.alignment = {
        vertical: "top",
        wrapText: !!col?.wrap,
        ...(col?.center ? { horizontal: "center" as const } : { indent: 1 }),
        ...(rtl && !col?.center ? { horizontal: "right" as const, readingOrder: "rtl" as const } : {}),
      };
    });
  });
  columns.forEach((col, i) => (ws.getColumn(i + 1).width = col.width));
  const last = start + rows.length;
  if (opts.filter && rows.length) ws.autoFilter = { from: { row: start, column: 1 }, to: { row: last, column: columns.length } };
  if (opts.freeze) ws.views = [{ rightToLeft: isAr, state: "frozen", ySplit: start, showGridLines: false }];
  return last + 1;
}

function footer(ws: Worksheet, row: number, cols: number) {
  ws.mergeCells(row + 1, 1, row + 1, cols);
  const c = ws.getCell(row + 1, 1);
  c.value = tr("AlgoQuant · algoquant-sy.com · Contains customer data, keep it private.");
  c.font = { name: FONT, size: 9, italic: true, color: { argb: C.mute } };
  c.alignment = { indent: 1 };
}

async function logoId(wb: Workbook) {
  try {
    const buf = await (await fetch("/brand/algoquant-icon-192.png")).arrayBuffer();
    return wb.addImage({ buffer: buf as never, extension: "png" });
  } catch {
    return null;
  }
}

/**
 * Builds and downloads a branded workbook: the main table (filters, frozen header) plus
 * optional summary tables on a second sheet.
 */
export async function downloadExcel(name: string, main: Table, subtitle: string, summary: Table[] = []) {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = "AlgoQuant";
  wb.created = new Date();
  const logo = await logoId(wb);

  const ws = wb.addWorksheet(main.title, {
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "5:5" },
    properties: { tabColor: { argb: C.aq } },
  });
  const cols = main.columns.length;
  const start = banner(ws, logo, cols, tr("AlgoQuant · {0}", main.title), subtitle);
  footer(ws, writeTable(ws, start, main, { filter: true, freeze: true }), cols);

  if (summary.length) {
    const ss = wb.addWorksheet(tr("Summary"), { properties: { tabColor: { argb: C.deep } }, pageSetup: { fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    const width = Math.max(...summary.map((t) => t.columns.length));
    // the banner runs wider than the small tables so the title and subtitle fit
    const span = Math.max(width + 3, 6);
    let row = banner(ss, logo, span, tr("AlgoQuant · Summary"), subtitle);
    ss.views = [{ rightToLeft: isAr, showGridLines: false }];
    for (const t of summary) {
      const k = ss.getCell(row, 1);
      k.value = t.title.toUpperCase();
      k.font = { name: FONT, size: 10, bold: true, color: { argb: C.deep } };
      row = writeTable(ss, row + 1, t) + 1;
    }
    for (let i = 0; i < span; i++) ss.getColumn(i + 1).width = Math.max(14, ...summary.map((t) => t.columns[i]?.width ?? 0));
  }

  const blob = new Blob([await wb.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
