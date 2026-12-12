import type { DraftTable, PositionedLine } from "../pdf-parser.types.js";

const COLUMN_ALIGN_PX = 15;

function sameGrid(left: PositionedLine, right: PositionedLine): boolean {
  if (left.cells.length < 2 || left.cells.length !== right.cells.length) {
    return false;
  }
  return left.cells.every((cell, index) => {
    const other = right.cells[index];
    return other !== undefined && Math.abs(cell.x - other.x) <= COLUMN_ALIGN_PX;
  });
}

function looksTabular(lines: PositionedLine[]): boolean {
  const cells = lines.flatMap((line) => line.cells);
  if (cells.length < 4) {
    return false;
  }
  const shortCells = cells.filter((cell) => cell.text.length <= 80).length;
  return shortCells / cells.length >= 0.5;
}

/**
 * A table is two or more consecutive lines that share the same column x
 * positions. The first line is the header. Those lines stay out of paragraphs.
 */
export function consumeTable(
  lines: PositionedLine[],
  start: number,
  pageNumber: number,
): { table: DraftTable; next: number } | null {
  const first = lines[start];
  if (!first || first.cells.length < 2) {
    return null;
  }

  let end = start + 1;
  while (end < lines.length) {
    const next = lines[end];
    if (!next || !sameGrid(first, next)) {
      break;
    }
    end += 1;
  }

  if (end - start < 2) {
    return null;
  }

  const group = lines.slice(start, end);
  if (!looksTabular(group)) {
    return null;
  }

  const headerLine = group[0];
  if (!headerLine) {
    return null;
  }

  return {
    table: {
      headers: headerLine.cells.map((cell) => cell.text),
      rows: group.slice(1).map((line) => line.cells.map((cell) => cell.text)),
      pageNumber,
    },
    next: end,
  };
}
