import * as FileSystem from "expo-file-system/legacy";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { renderSalesDocument, type PdfDocument } from "../../../../src/lib/sales-pdf";

export type SalesPdfAction = "print" | "share";

export async function exportSalesPdf(
  document: PdfDocument,
  fileName: string,
  action: SalesPdfAction,
) {
  const directory = FileSystem.cacheDirectory;
  if (!directory) throw new Error("The device PDF cache is unavailable.");

  const safeFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/\.pdf$/i, "");
  const dataUri = renderSalesDocument(document).output("datauristring");
  const base64 = dataUri.slice(dataUri.indexOf(",") + 1);
  if (!base64) throw new Error("The shared sales document renderer returned an empty PDF.");

  const uri = `${directory}${safeFileName || "sales-document"}.pdf`;
  await FileSystem.writeAsStringAsync(uri, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });

  if (action === "print") {
    await Print.printAsync({ uri });
  } else {
    if (!(await Sharing.isAvailableAsync())) {
      throw new Error("Sharing PDFs is not available on this device.");
    }
    await Sharing.shareAsync(uri, {
      mimeType: "application/pdf",
      UTI: "com.adobe.pdf",
    });
  }
  return uri;
}

export async function shareSalesCsv(
  fileName: string,
  headers: string[],
  rows: (string | number)[][],
) {
  const directory = FileSystem.cacheDirectory;
  if (!directory) throw new Error("The device export cache is unavailable.");
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("Sharing files is not available on this device.");
  }
  const escape = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
  const csv = [headers.map(escape).join(","), ...rows.map((row) => row.map(escape).join(","))].join(
    "\n",
  );
  const uri = `${directory}${fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}.csv`;
  await FileSystem.writeAsStringAsync(uri, csv, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  await Sharing.shareAsync(uri, {
    mimeType: "text/csv",
    UTI: "public.comma-separated-values-text",
  });
  return uri;
}

export type { PdfDocument };
