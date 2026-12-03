import writeXlsxFile, {
  type Row,
  type SheetData,
} from "write-excel-file/browser";
import { LAVIE_ATTRIBUTION, type LavieTable } from "./lavieArtifactExport";

/**
 * LAVIE-03B: spreadsheet export (lazy chunk; `write-excel-file`, MIT, with
 * `fflate`, MIT). The table goes on the first sheet with a bold header; an
 * empty row and the attribution row close it.
 */
const SHEET_NAME_MAX = 31;

function cellValue(value: string | number | null) {
  if (value === null || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  return value;
}

export async function tableToXlsx(
  table: LavieTable,
  sheetName: string,
): Promise<Blob> {
  const header: Row = table.columns.map((column) => ({
    value: column,
    fontWeight: "bold",
  }));
  const body: Row[] = table.rows.map((row) => row.map(cellValue));
  const width = Math.max(1, table.columns.length);
  const data: SheetData = [
    header,
    ...body,
    [],
    [{ value: LAVIE_ATTRIBUTION, fontStyle: "italic" }],
  ];
  const name = sheetName
    .replace(/[\\/?*[\]:]/g, " ")
    .trim()
    .slice(0, SHEET_NAME_MAX);
  return writeXlsxFile(data, {
    sheet: name || "Lavie",
    columns: Array.from({ length: width }, () => ({ width: 18 })),
  }).toBlob();
}
