"use client";

export type Sheet = {
  name: string;
  /** Optional title rows above the table (e.g. report name, date range). */
  title?: string[];
  columns: { header: string; key: string; width?: number; numFmt?: string }[];
  /** Only the keys named in `columns` are written. */
  rows: Record<string, unknown>[];
};

/** Builds an .xlsx in the browser and downloads it. exceljs is loaded only when needed. */
export async function downloadXlsx(filename: string, sheets: Sheet[]) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "TBG Project Tracker";
  wb.created = new Date();
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name.slice(0, 31));
    let r = 1;
    for (const [i, t] of (s.title ?? []).entries()) {
      ws.getCell(r, 1).value = t;
      ws.getCell(r, 1).font = i === 0 ? { bold: true, size: 14 } : { color: { argb: "FF666666" } };
      r++;
    }
    if (s.title?.length) r++;
    const header = ws.getRow(r);
    s.columns.forEach((c, i) => {
      header.getCell(i + 1).value = c.header;
      ws.getColumn(i + 1).width = c.width ?? Math.max(12, c.header.length + 2);
      if (c.numFmt) ws.getColumn(i + 1).numFmt = c.numFmt;
    });
    header.font = { bold: true };
    header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF0FF" } };
    header.border = { bottom: { style: "thin", color: { argb: "FFCCCCCC" } } };
    for (const row of s.rows) {
      r++;
      const xr = ws.getRow(r);
      s.columns.forEach((c, i) => {
        const v = row[c.key];
        xr.getCell(i + 1).value =
          typeof v === "number" || typeof v === "string" ? v : v == null ? "" : String(v);
      });
    }
    ws.views = [{ state: "frozen", ySplit: (s.title?.length ? s.title.length + 1 : 0) + 1 }];
  }
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
