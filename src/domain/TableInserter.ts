import { Insertion, insertLines, proseLines, splitNote } from "./NoteLines";
import { findSection, HeadingTarget, insertEntry, isHeadingLine, Section } from "./SectionInserter";

export type RowPlacement = "bottom" | "top";

export interface TableCell {
	column: string;
	content: string;
}

interface Table {
	header: number;
	end: number;
	columns: string[];
}

const DELIMITER_CELL = /^:?-+:?$/;

export function insertTableRow(note: string, heading: HeadingTarget | null, cells: readonly TableCell[], placement: RowPlacement): Insertion {
	const { lines, separators } = splitNote(note);
	const section = heading ? findSection(lines, heading) : { start: 0, end: lines.length };
	for (const table of section ? findTables(lines, section) : []) {
		const row = placeCells(table.columns, cells);
		if (!row) continue;
		const indent = /^\s*/.exec(lines[table.header])?.[0] ?? "";
		return insertLines(lines, separators, placement === "top" ? table.header + 2 : table.end, [indent + rowLine(row)]);
	}
	const names = cells.map((cell) => cell.column);
	const table = [rowLine(names), rowLine(names.map(() => "---")), rowLine(cells.map((cell) => cell.content))];
	return insertEntry(note, heading, table.join("\n"), true);
}

export function tableLines(cells: readonly TableCell[]): string[] {
	return insertTableRow("", null, cells, "bottom").content.split("\n");
}

function findTables(lines: string[], section: Section): Table[] {
	const prose = new Set(proseLines(lines).filter((index) => index >= section.start && index < section.end));
	const tables: Table[] = [];
	for (let index = section.start; index < section.end; index++) {
		if (!prose.has(index) || !prose.has(index + 1) || !lines[index].includes("|") || !lines[index + 1].includes("|")) continue;
		const columns = splitCells(lines[index]);
		const delimiter = splitCells(lines[index + 1]);
		if (delimiter.length !== columns.length || !delimiter.every((cell) => DELIMITER_CELL.test(cell))) continue;
		let end = index + 2;
		while (prose.has(end) && lines[end].trim() !== "" && !isHeadingLine(lines[end])) end++;
		tables.push({ header: index, end, columns });
		index = end - 1;
	}
	return tables;
}

function placeCells(columns: string[], cells: readonly TableCell[]): string[] | null {
	const names = columns.map(columnKey);
	const row = columns.map(() => "");
	const taken = new Set<number>();
	for (const cell of cells) {
		const key = columnKey(cell.column);
		const index = names.findIndex((name, candidate) => name === key && !taken.has(candidate));
		if (index === -1) return null;
		taken.add(index);
		row[index] = cell.content;
	}
	return row;
}

function columnKey(name: string): string {
	return name.replace(/\\\|/g, "|").trim().toLowerCase();
}

function rowLine(cells: readonly string[]): string {
	return `| ${cells.map(cellText).join(" | ")} |`;
}

function cellText(content: string): string {
	return content
		.trim()
		.replace(/\r?\n/g, "<br>")
		.replace(/\\[\s\S]|\|/g, (match) => (match === "|" ? "\\|" : match));
}

function splitCells(line: string): string[] {
	const text = line.trim();
	const cells: string[] = [];
	let cell = "";
	for (let index = 0; index < text.length; index++) {
		const char = text[index];
		if (char === "\\" && index + 1 < text.length) {
			cell += char + text[++index];
		} else if (char === "|") {
			cells.push(cell);
			cell = "";
		} else {
			cell += char;
		}
	}
	cells.push(cell);
	if (text.startsWith("|")) cells.shift();
	if (cells[cells.length - 1] === "") cells.pop();
	return cells.map((value) => value.trim());
}
