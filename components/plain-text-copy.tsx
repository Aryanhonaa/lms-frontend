"use client";

import { useEffect } from "react";

const DECORATIVE = /[●•▪▸►✓✕✖★☆▶◀]/gu;

function flattenCellText(value: string): string {
  return value
    .replace(DECORATIVE, "")
    .replace(/\u00a0/g, " ")
    .replace(/[\r\n\t]+/g, " / ")
    .replace(/\s+/g, " ")
    .trim();
}

function cellFromNode(node: Node | null): HTMLTableCellElement | null {
  if (!node) {
    return null;
  }
  const element = node instanceof Element ? node : node.parentElement;
  return element?.closest("td, th") ?? null;
}

function rowFromNode(node: Node | null): HTMLTableRowElement | null {
  return cellFromNode(node)?.closest("tr") ?? null;
}

function tableFromNode(node: Node | null): HTMLTableElement | null {
  if (!node) {
    return null;
  }
  const element = node instanceof Element ? node : node.parentElement;
  return element?.closest("table") ?? null;
}

/** Prefer explicit copy text; otherwise flatten visible cell content for Excel. */
function cellCopyText(cell: HTMLTableCellElement): string {
  const explicit = cell.getAttribute("data-copy")?.trim();
  if (explicit) {
    return flattenCellText(explicit);
  }
  return flattenCellText(cell.innerText || cell.textContent || "");
}

function rowsInTable(table: HTMLTableElement): HTMLTableRowElement[] {
  return Array.from(table.querySelectorAll("tr")).filter((row) => row.closest("table") === table);
}

function cellsInRow(row: HTMLTableRowElement, table: HTMLTableElement): HTMLTableCellElement[] {
  return Array.from(row.querySelectorAll("th, td")).filter(
    (cell) => cell.closest("tr") === row && cell.closest("table") === table,
  ) as HTMLTableCellElement[];
}

/** Build TSV for a full table or a selected row/cell range. One line per row, tab-separated cells. */
export function tableToTsv(
  table: HTMLTableElement,
  options?: {
    startRow?: number;
    endRow?: number;
    startCell?: HTMLTableCellElement | null;
    endCell?: HTMLTableCellElement | null;
  },
): string | null {
  const rows = rowsInTable(table);
  if (rows.length === 0) {
    return null;
  }

  let rowStart = options?.startRow ?? 0;
  let rowEnd = options?.endRow ?? rows.length - 1;
  if (rowStart > rowEnd) {
    [rowStart, rowEnd] = [rowEnd, rowStart];
  }

  const lines: string[] = [];
  for (let rowIndex = rowStart; rowIndex <= rowEnd; rowIndex += 1) {
    const row = rows[rowIndex];
    const cells = cellsInRow(row, table);
    if (cells.length === 0) {
      continue;
    }

    let cellStart = 0;
    let cellEnd = cells.length - 1;
    if (rowIndex === rowStart && options?.startCell) {
      const index = cells.indexOf(options.startCell);
      if (index >= 0) {
        cellStart = index;
      }
    }
    if (rowIndex === rowEnd && options?.endCell) {
      const index = cells.indexOf(options.endCell);
      if (index >= 0) {
        cellEnd = index;
      }
    }
    if (cellStart > cellEnd) {
      [cellStart, cellEnd] = [cellEnd, cellStart];
    }

    const values = cells.slice(cellStart, cellEnd + 1).map(cellCopyText);
    if (values.every((value) => value.length === 0)) {
      continue;
    }
    lines.push(values.join("\t"));
  }

  return lines.length > 0 ? `${lines.join("\n")}\n` : null;
}

/**
 * Build TSV from the selected table range: one line per row, tab-separated cells.
 * Collapses inner newlines so Excel does not split a single UI row into many spreadsheet rows.
 */
function selectionToTsv(selection: Selection): string | null {
  if (selection.rangeCount === 0) {
    return null;
  }
  const range = selection.getRangeAt(0);
  const table =
    tableFromNode(range.commonAncestorContainer) ??
    tableFromNode(selection.anchorNode) ??
    tableFromNode(selection.focusNode);
  if (!table) {
    return null;
  }

  const rows = rowsInTable(table);
  const startRowEl = rowFromNode(range.startContainer) ?? rowFromNode(selection.anchorNode);
  const endRowEl = rowFromNode(range.endContainer) ?? rowFromNode(selection.focusNode);
  const startCell = cellFromNode(range.startContainer) ?? cellFromNode(selection.anchorNode);
  const endCell = cellFromNode(range.endContainer) ?? cellFromNode(selection.focusNode);

  let rowStart = startRowEl ? rows.indexOf(startRowEl) : 0;
  let rowEnd = endRowEl ? rows.indexOf(endRowEl) : rows.length - 1;
  if (rowStart < 0) {
    rowStart = 0;
  }
  if (rowEnd < 0) {
    rowEnd = rows.length - 1;
  }

  return tableToTsv(table, { startRow: rowStart, endRow: rowEnd, startCell, endCell });
}

export async function copyTableToClipboard(table: HTMLTableElement): Promise<boolean> {
  const tsv = tableToTsv(table);
  if (!tsv) {
    return false;
  }
  try {
    await navigator.clipboard.writeText(tsv);
    return true;
  } catch {
    return false;
  }
}

/** Excel keeps hyperlinks when a copied selection includes HTML anchors. Tables copy as plain TSV. */
export function PlainTextCopy() {
  useEffect(() => {
    function onMouseDown(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }
      // Links inside tables steal drag-select; keep them selectable for Excel copy.
      const link = target.closest("table a");
      if (link instanceof HTMLAnchorElement) {
        link.draggable = false;
      }
    }

    function onCopy(event: ClipboardEvent) {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || !event.clipboardData) {
        return;
      }
      const tsv = selectionToTsv(selection);
      if (!tsv) {
        return;
      }
      event.clipboardData.setData("text/plain", tsv);
      // Prevent Excel from preferring HTML (with <br> / anchors) over our flat TSV.
      event.clipboardData.setData("text/html", "");
      event.preventDefault();
    }

    document.addEventListener("mousedown", onMouseDown, true);
    document.addEventListener("copy", onCopy);
    return () => {
      document.removeEventListener("mousedown", onMouseDown, true);
      document.removeEventListener("copy", onCopy);
    };
  }, []);
  return null;
}
