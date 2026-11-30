function cellText(value: string | number | null | undefined): string {
  return value === null || value === undefined ? "" : String(value);
}

function csvCell(value: string | number | null | undefined): string {
  const text = cellText(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function triggerDownload(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function downloadCsv(filename: string, header: readonly string[], rows: Array<Array<string | number>>) {
  const text = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
  triggerDownload(filename, new Blob([`\uFEFF${text}`], { type: "text/csv;charset=utf-8" }));
}

function xmlEscape(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** Excel 2003 XML workbook. Opens in Excel without an extra spreadsheet library. */
export function downloadExcel(filename: string, header: readonly string[], rows: Array<Array<string | number>>) {
  const sheetRows = [header, ...rows]
    .map(
      (row) =>
        `<Row>${row
          .map((value) => {
            const text = cellText(value);
            if (typeof value === "number" && Number.isFinite(value)) {
              return `<Cell><Data ss:Type="Number">${value}</Data></Cell>`;
            }
            return `<Cell><Data ss:Type="String">${xmlEscape(text)}</Data></Cell>`;
          })
          .join("")}</Row>`,
    )
    .join("");

  const workbook = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Worksheet ss:Name="Courses">
    <Table>${sheetRows}</Table>
  </Worksheet>
</Workbook>`;

  triggerDownload(filename, new Blob([workbook], { type: "application/vnd.ms-excel;charset=utf-8" }));
}
