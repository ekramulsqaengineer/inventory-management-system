import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { parseProductBulkFile } from "../lib/product-bulk-import/parser";

function test(name: string, fn: () => Promise<void> | void) {
  return { name, fn };
}

const tests: Array<{ name: string; fn: () => Promise<void> | void }> = [];
function add(name: string, fn: () => Promise<void> | void) { tests.push(test(name, fn)); }

async function makeXlsxBuffer(rows: Array<Record<string, unknown>>, headers?: string[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Sheet1");
  const cols = headers ?? ["SKU", "Name", "Unit", "Purchase Price", "Selling Price"];
  ws.addRow(cols);
  for (const row of rows) {
    ws.addRow(cols.map((h) => row[h] ?? row[h.toLowerCase()] ?? null));
  }
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf as ArrayBuffer);
}

add("parses valid xlsx without opening stock column (product-only import)", async () => {
  const buf = await makeXlsxBuffer([
    { SKU: "SKU-1", Name: "Mouse", Unit: "Piece", "Purchase Price": 10, "Selling Price": 20 },
  ]);
  const parsed = await parseProductBulkFile(buf, "products.xlsx");
  assert.equal(parsed.format, "xlsx");
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0].rowNumber, 2);
  assert.equal(parsed.rows[0].data.sku, "SKU-1");
  assert.equal(parsed.rows[0].data.name, "Mouse");
  assert.equal(parsed.rows[0].data.openingStock, undefined);
});

add("ignores legacy opening stock column when present (not read/applied)", async () => {
  const buf = await makeXlsxBuffer([
    { SKU: "SKU-1", Name: "Mouse", Unit: "Piece", "Purchase Price": 10, "Selling Price": 20, "Opening Stock": 5 },
  ], ["SKU", "Name", "Unit", "Purchase Price", "Selling Price", "Opening Stock"]);
  const parsed = await parseProductBulkFile(buf, "legacy.xlsx");
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0].data.openingStock, undefined);
});

add("rejects missing required columns", async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Sheet1");
  ws.addRow(["SKU", "Name"]); // missing unit/prices
  ws.addRow(["A", "B"]);
  const buf = Buffer.from(await wb.xlsx.writeBuffer() as ArrayBuffer);
  await assert.rejects(() => parseProductBulkFile(buf, "bad.xlsx"), /Missing required columns/);
});

add("rejects unsupported extension", async () => {
  const buf = Buffer.from("hello");
  await assert.rejects(() => parseProductBulkFile(buf, "bad.txt"), /Only XLSX and CSV files are supported/);
});

add("rejects duplicate headers", async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Sheet1");
  ws.addRow(["SKU", "SKU", "Name", "Unit", "Purchase Price", "Selling Price"]);
  ws.addRow(["A", "B", "N", "U", 1, 2]);
  const buf = Buffer.from(await wb.xlsx.writeBuffer() as ArrayBuffer);
  await assert.rejects(() => parseProductBulkFile(buf, "dup.xlsx"), /Duplicate column header/);
});

add("rejects formula cells", async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Sheet1");
  ws.addRow(["SKU", "Name", "Unit", "Purchase Price", "Selling Price"]);
  const row = ws.addRow(["SKU-1", "Mouse", "Piece", 10, 20]);
  row.getCell(5).value = { formula: "1+1" } as unknown as ExcelJS.CellValue;
  const buf = Buffer.from(await wb.xlsx.writeBuffer() as ArrayBuffer);
  await assert.rejects(() => parseProductBulkFile(buf, "formula.xlsx"), /Formula/i);
});

add("rejects empty data file (no data rows)", async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Sheet1");
  ws.addRow(["SKU", "Name", "Unit", "Purchase Price", "Selling Price"]);
  const buf = Buffer.from(await wb.xlsx.writeBuffer() as ArrayBuffer);
  const parsed = await parseProductBulkFile(buf, "empty.xlsx");
  assert.equal(parsed.rows.length, 0);
});

add("parses CSV file without opening stock column", async () => {
  const csv = "SKU,Name,Unit,Purchase Price,Selling Price\nSKU-1,Mouse,Piece,10,20\n";
  const buf = Buffer.from(csv, "utf8");
  const parsed = await parseProductBulkFile(buf, "products.csv");
  assert.equal(parsed.format, "csv");
  assert.equal(parsed.rows.length, 1);
  assert.equal(String(parsed.rows[0].data.sku), "SKU-1");
});

(async () => {
  for (const t of tests) {
    try {
      await t.fn();
      console.log(`PASS: ${t.name}`);
    } catch (err: unknown) {
      console.error(`FAIL: ${t.name}`);
      const msg = err instanceof Error ? (err.stack || err.message) : String(err);
      console.error(msg);
      process.exitCode = 1;
    }
  }
})();
