import { endInsertIndex, Insertion, insertLines, proseLines, splitNote } from "./NoteLines";

interface Heading {
	line: number;
	level: number;
	text: string;
}

export interface Section {
	start: number;
	end: number;
}

const HEADING = /^(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;

export interface HeadingTarget {
	text: string;
	level: number;
}

export function parseHeading(heading: string, fallbackLevel: number): HeadingTarget | null {
	const match = /^\s*(#{1,6})?\s*(.*?)\s*$/.exec(heading);
	const text = match?.[2] ?? "";
	if (text === "") return null;
	return { text, level: match?.[1]?.length ?? fallbackLevel };
}

export function insertIntoSection(note: string, heading: HeadingTarget | null, entry: string): string {
	return insertEntry(note, heading, entry).content;
}

export function insertEntry(note: string, heading: HeadingTarget | null, entry: string, asBlock = false): Insertion {
	const entryLines = entry.split(/\r?\n/);
	const headingLines = heading ? [`${"#".repeat(heading.level)} ${heading.text}`, ""] : [];
	if (note === "") {
		const lines = [...headingLines, ...entryLines];
		return { content: lines.join("\n"), line: lines.length - 1 };
	}

	const { lines, separators } = splitNote(note);
	const section = heading && findSection(lines, heading);
	if (section) return insertIntoMatchedSection(lines, separators, section, entryLines, asBlock);

	const insertAt = endInsertIndex(lines);
	const spacer = insertAt > 0 && lines[insertAt - 1].trim() !== "" ? [""] : [];
	if (!heading) return insertLines(lines, separators, insertAt, asBlock ? [...spacer, ...entryLines] : entryLines);
	return insertLines(lines, separators, insertAt, [...spacer, ...headingLines, ...entryLines]);
}

export function findSection(lines: string[], heading: HeadingTarget): Section | null {
	const headings = findHeadings(lines);
	const key = heading.text.toLowerCase();
	const match = headings.find((h) => h.text.trim().toLowerCase() === key);
	if (!match) return null;
	const next = headings.find((h) => h.line > match.line && h.level <= match.level);
	return { start: match.line + 1, end: next ? next.line : endInsertIndex(lines) };
}

export function isHeadingLine(line: string): boolean {
	return HEADING.test(line);
}

function insertIntoMatchedSection(lines: string[], separators: string[], section: Section, entryLines: string[], asBlock: boolean): Insertion {
	for (let i = section.end - 1; i >= section.start; i--) {
		if (lines[i].trim() !== "") return insertLines(lines, separators, i + 1, asBlock ? ["", ...entryLines] : entryLines);
	}
	if (section.start < section.end) return insertLines(lines, separators, section.start + 1, entryLines);
	return insertLines(lines, separators, section.start, ["", ...entryLines]);
}

function findHeadings(lines: string[]): Heading[] {
	const headings: Heading[] = [];
	for (const index of proseLines(lines)) {
		const match = HEADING.exec(lines[index]);
		if (match) headings.push({ line: index, level: match[1].length, text: match[2] });
	}
	return headings;
}
