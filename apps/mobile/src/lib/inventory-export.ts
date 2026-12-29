import * as FileSystem from "expo-file-system/legacy";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";

const safeFileName = (name: string) =>
  name.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/\.[^.]+$/, "");
const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character]!;
  });

export async function shareInventoryCsv(
  fileName: string,
  headers: string[],
  rows: (string | number)[][],
) {
  const directory = FileSystem.cacheDirectory;
  if (!directory) throw new Error("The device export cache is unavailable.");
  if (!(await Sharing.isAvailableAsync()))
    throw new Error("Sharing files is not available on this device.");
  const quote = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
  const contents = [
    headers.map(quote).join(","),
    ...rows.map((row) => row.map(quote).join(",")),
  ].join("\n");
  const uri = `${directory}${safeFileName(fileName)}.csv`;
  await FileSystem.writeAsStringAsync(uri, contents, { encoding: FileSystem.EncodingType.UTF8 });
  await Sharing.shareAsync(uri, {
    mimeType: "text/csv",
    UTI: "public.comma-separated-values-text",
  });
}

export async function shareInventoryExcel(
  fileName: string,
  headers: string[],
  rows: (string | number)[][],
) {
  const directory = FileSystem.cacheDirectory;
  if (!directory) throw new Error("The device export cache is unavailable.");
  if (!(await Sharing.isAvailableAsync()))
    throw new Error("Sharing files is not available on this device.");
  const head = headers.map((value) => `<th>${escapeHtml(value)}</th>`).join("");
  const body = rows
    .map(
      (row) => `<tr>${row.map((value) => `<td>${escapeHtml(String(value))}</td>`).join("")}</tr>`,
    )
    .join("");
  const html = `<html><head><meta charset="utf-8"></head><body><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></body></html>`;
  const uri = `${directory}${safeFileName(fileName)}.xls`;
  await FileSystem.writeAsStringAsync(uri, html, { encoding: FileSystem.EncodingType.UTF8 });
  await Sharing.shareAsync(uri, {
    mimeType: "application/vnd.ms-excel",
    UTI: "com.microsoft.excel.xls",
  });
}

export async function printInventoryPdf(
  title: string,
  headers: string[],
  rows: (string | number)[][],
  action: "print" | "share",
) {
  const tableHead = headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("");
  const tableRows = rows
    .map(
      (row) => `<tr>${row.map((value) => `<td>${escapeHtml(String(value))}</td>`).join("")}</tr>`,
    )
    .join("");
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>
    body{font:12px Arial,sans-serif;color:#151316;padding:24px}h1{font-size:20px;margin:0 0 8px}
    p{color:#555;margin:0 0 18px}table{border-collapse:collapse;width:100%}
    th{background:#151316;color:#fbbf24;text-align:left}th,td{padding:8px;border:1px solid #ddd}
    tr:nth-child(even){background:#f6f6f6}
  </style></head><body><h1>${escapeHtml(title)}</h1><p>${rows.length} records · ${escapeHtml(new Date().toLocaleString("en-GB"))}</p>
  <table><thead><tr>${tableHead}</tr></thead><tbody>${tableRows}</tbody></table></body></html>`;
  if (action === "print") {
    await Print.printAsync({ html });
    return;
  }
  if (!(await Sharing.isAvailableAsync()))
    throw new Error("Sharing files is not available on this device.");
  const file = await Print.printToFileAsync({ html });
  await Sharing.shareAsync(file.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf" });
}
