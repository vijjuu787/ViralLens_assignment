import type {
  DraftList,
  DraftTable,
  PageStructure,
  PositionedCell,
  PositionedLine,
} from "../pdf-parser.types.js";
import { consumeTable } from "./table-extraction.service.js";

const COLUMN_GAP_PX = 24;
const LINE_Y_TOLERANCE = 3;
const LIST_PATTERN = /^(?:[-*•]|\d+[.)])\s+\S/;

interface Glyph {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface GlyphItem {
  str: string;
  transform: unknown[];
  width: number;
  height: number;
}

function isGlyphItem(value: unknown): value is GlyphItem {
  if (
    !value ||
    typeof value !== "object" ||
    !("str" in value) ||
    !("transform" in value)
  ) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return typeof record.str === "string" && Array.isArray(record.transform);
}

function numberAt(values: unknown[], index: number): number {
  const value = values[index];
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function cleanText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function median(values: number[]): number {
  if (values.length === 0) {
    return 12;
  }
  const sorted = [...values].sort((left, right) => left - right);
  const mid = Math.floor(sorted.length / 2);
  const upper = sorted[mid] ?? 12;
  if (sorted.length % 2 === 1) {
    return upper;
  }
  const lower = sorted[mid - 1] ?? upper;
  return (lower + upper) / 2;
}

function toLine(glyphs: Glyph[]): PositionedLine | null {
  const ordered = [...glyphs].sort((left, right) => left.x - right.x);
  const first = ordered[0];
  if (!first) {
    return null;
  }

  const cells: PositionedCell[] = [];
  let current = "";
  let cellX = first.x;
  for (const glyph of ordered) {
    const isColumnGap = /^\s+$/.test(glyph.text) && glyph.width >= COLUMN_GAP_PX;
    if (isColumnGap) {
      const text = cleanText(current);
      if (text.length > 0) {
        cells.push({ text, x: cellX });
      }
      current = "";
      cellX = glyph.x + glyph.width;
      continue;
    }
    if (current.length === 0) {
      cellX = glyph.x;
    }
    current += glyph.text;
  }
  const trailing = cleanText(current);
  if (trailing.length > 0) {
    cells.push({ text: trailing, x: cellX });
  }
  if (cells.length === 0) {
    return null;
  }

  const heights = ordered.map((glyph) => glyph.height).filter((height) => height > 0);
  return {
    y: first.y,
    x: first.x,
    height: heights.length > 0 ? Math.max(...heights) : 12,
    cells,
    text: cells.map((cell) => cell.text).join(" "),
  };
}

export function layoutLines(items: unknown[]): PositionedLine[] {
  const glyphs: Glyph[] = [];
  for (const item of items) {
    if (!isGlyphItem(item) || item.str.length === 0) {
      continue;
    }
    glyphs.push({
      text: item.str,
      x: numberAt(item.transform, 4),
      y: numberAt(item.transform, 5),
      width: typeof item.width === "number" ? item.width : 0,
      height: typeof item.height === "number" ? item.height : 0,
    });
  }

  glyphs.sort((left, right) => right.y - left.y || left.x - right.x);
  const groups: Glyph[][] = [];
  for (const glyph of glyphs) {
    const current = groups[groups.length - 1];
    const anchor = current?.[0];
    if (!current || !anchor || Math.abs(anchor.y - glyph.y) > LINE_Y_TOLERANCE) {
      groups.push([glyph]);
      continue;
    }
    current.push(glyph);
  }

  return groups.flatMap((group) => {
    const line = toLine(group);
    return line ? [line] : [];
  });
}

export function isListLine(text: string): boolean {
  return LIST_PATTERN.test(text.trim());
}

function listItem(text: string): { ordered: boolean; item: string } {
  const trimmed = text.trim();
  const ordered = /^(\d+)[.)]\s+(\S.*)$/.exec(trimmed);
  if (ordered?.[2]) {
    return { ordered: true, item: cleanText(ordered[2]) };
  }
  const bullet = /^[-*•]\s+(\S.*)$/.exec(trimmed);
  return { ordered: false, item: cleanText(bullet?.[1] ?? trimmed) };
}

function isHeading(line: PositionedLine, bodyHeight: number): boolean {
  if (line.cells.length !== 1 || isListLine(line.text) || line.text.length > 120) {
    return false;
  }
  return line.height >= 16 && line.height >= bodyHeight * 1.34;
}

function emptyStructure(): PageStructure {
  return { text: "", headings: [], paragraphs: [], lists: [], tables: [] };
}

function withText(structure: Omit<PageStructure, "text">): PageStructure {
  const blocks = [
    ...structure.headings,
    ...structure.paragraphs,
    ...structure.lists.flatMap((list) => list.items),
  ].filter((block) => block.trim().length > 0);
  return { ...structure, text: blocks.join("\n\n") };
}

export function buildPositionedStructure(
  lines: PositionedLine[],
  pageNumber: number,
): PageStructure {
  if (lines.length === 0) {
    return emptyStructure();
  }

  const bodyHeight = median(lines.map((line) => line.height));
  const headings: string[] = [];
  const paragraphs: string[] = [];
  const lists: DraftList[] = [];
  const tables: DraftTable[] = [];
  let index = 0;

  while (index < lines.length) {
    const table = consumeTable(lines, index, pageNumber);
    if (table) {
      tables.push(table.table);
      index = table.next;
      continue;
    }

    const line = lines[index];
    if (!line) {
      break;
    }

    if (isListLine(line.text)) {
      const collected = collectList(lines, index);
      lists.push(collected.list);
      index = collected.next;
      continue;
    }

    if (isHeading(line, bodyHeight)) {
      headings.push(line.text);
      index += 1;
      continue;
    }

    const paragraph = collectParagraph(lines, index, bodyHeight);
    if (paragraph.text.length > 0) {
      paragraphs.push(paragraph.text);
    }
    index = paragraph.next;
  }

  return withText({ headings, paragraphs, lists, tables });
}

function collectList(
  lines: PositionedLine[],
  start: number,
): { list: DraftList; next: number } {
  const first = lines[start];
  const initial = listItem(first?.text ?? "");
  const items = [initial.item];
  let next = start + 1;
  while (next < lines.length) {
    const line = lines[next];
    if (!line || !isListLine(line.text)) {
      break;
    }
    const item = listItem(line.text);
    if (item.ordered !== initial.ordered) {
      break;
    }
    items.push(item.item);
    next += 1;
  }
  return { list: { ordered: initial.ordered, items }, next };
}

function collectParagraph(
  lines: PositionedLine[],
  start: number,
  bodyHeight: number,
): { text: string; next: number } {
  const first = lines[start];
  if (!first) {
    return { text: "", next: start + 1 };
  }
  const parts = [first.text];
  let previous = first;
  let next = start + 1;
  while (next < lines.length) {
    const line = lines[next];
    if (
      !line ||
      isListLine(line.text) ||
      isHeading(line, bodyHeight) ||
      line.cells.length >= 2
    ) {
      break;
    }
    const gap = previous.y - line.y;
    const limit = Math.max(previous.height, line.height, 12) * 2.2;
    if (gap > limit || Math.abs(line.x - previous.x) > 24) {
      break;
    }
    parts.push(line.text);
    previous = line;
    next += 1;
  }
  return { text: cleanText(parts.join(" ")), next };
}

function splitPlainColumns(line: string): string[] | null {
  const trimmed = line.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const cells = trimmed.includes("|")
    ? trimmed
        .split("|")
        .map((cell) => cell.trim())
        .filter((cell) => cell.length > 0)
    : trimmed
        .split(/\s{2,}/)
        .map((cell) => cell.trim())
        .filter((cell) => cell.length > 0);
  return cells.length >= 2 ? cells : null;
}

function isPlainHeading(line: string, followedByBlank: boolean): boolean {
  const trimmed = line.trim();
  if (
    !followedByBlank ||
    trimmed.length === 0 ||
    trimmed.length > 80 ||
    isListLine(trimmed)
  ) {
    return false;
  }
  if (/[.!?]$/.test(trimmed)) {
    return false;
  }
  return trimmed.split(/\s+/).length <= 10;
}

export function buildPlainTextStructure(
  source: string,
  pageNumber: number,
): PageStructure {
  const raw = source.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const headings: string[] = [];
  const paragraphs: string[] = [];
  const lists: DraftList[] = [];
  const tables: DraftTable[] = [];
  let index = 0;

  while (index < raw.length) {
    const table = consumePlainTable(raw, index, pageNumber);
    if (table) {
      tables.push(table.table);
      index = table.next;
      continue;
    }

    const current = raw[index] ?? "";
    if (current.trim().length === 0) {
      index += 1;
      continue;
    }

    if (isListLine(current)) {
      const collected = collectPlainList(raw, index);
      lists.push(collected.list);
      index = collected.next;
      continue;
    }

    const next = raw[index + 1] ?? "";
    if (isPlainHeading(current, next.trim().length === 0)) {
      headings.push(cleanText(current));
      index += 1;
      continue;
    }

    const paragraph: string[] = [];
    while (index < raw.length) {
      const line = raw[index] ?? "";
      if (line.trim().length === 0 || isListLine(line) || splitPlainColumns(line)) {
        break;
      }
      paragraph.push(cleanText(line));
      index += 1;
    }
    const text = cleanText(paragraph.join(" "));
    if (text.length > 0) {
      paragraphs.push(text);
    }
  }

  return withText({ headings, paragraphs, lists, tables });
}

function consumePlainTable(
  lines: string[],
  start: number,
  pageNumber: number,
): { table: DraftTable; next: number } | null {
  const first = splitPlainColumns(lines[start] ?? "");
  if (!first) {
    return null;
  }
  const rows = [first];
  let end = start + 1;
  while (end < lines.length) {
    const cells = splitPlainColumns(lines[end] ?? "");
    if (!cells || cells.length !== first.length) {
      break;
    }
    rows.push(cells);
    end += 1;
  }
  const header = rows[0];
  if (!header || rows.length < 2) {
    return null;
  }
  return {
    table: { headers: header, rows: rows.slice(1), pageNumber },
    next: end,
  };
}

function collectPlainList(
  lines: string[],
  start: number,
): { list: DraftList; next: number } {
  const initial = listItem(lines[start] ?? "");
  const items = [initial.item];
  let next = start + 1;
  while (next < lines.length) {
    const line = lines[next] ?? "";
    if (line.trim().length === 0 || !isListLine(line)) {
      break;
    }
    const item = listItem(line);
    if (item.ordered !== initial.ordered) {
      break;
    }
    items.push(item.item);
    next += 1;
  }
  return { list: { ordered: initial.ordered, items }, next };
}
