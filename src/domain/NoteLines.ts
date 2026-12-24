export interface SplitNote {
	lines: string[];
	separators: string[];
}

export interface Insertion {
	content: string;
	line: number;
}

const FENCE = /^[ \t]*(```|~~~)/;
const BYTE_ORDER_MARK = "\uFEFF";

export function splitNote(note: string): SplitNote {
	const parts = note.split(/(\r?\n)/);
	return {
		lines: parts.filter((_, index) => index % 2 === 0),
		separators: parts.filter((_, index) => index % 2 === 1),
	};
}

export function insertLines(lines: string[], separators: string[], insertAt: number, inserted: string[]): Insertion {
	const separator = separators[insertAt - 1] ?? separators[0] ?? "\n";
	lines.splice(insertAt, 0, ...inserted);
	separators.splice(insertAt, 0, ...inserted.map(() => separator));
	return { content: joinNote(lines, separators), line: insertAt + inserted.length - 1 };
}

export function endInsertIndex(lines: string[]): number {
	return lines[lines.length - 1] === "" ? lines.length - 1 : lines.length;
}

export function proseLines(lines: string[]): number[] {
	const prose: number[] = [];
	let fence: string | null = null;
	for (let index = skipFrontmatter(lines); index < lines.length; index++) {
		const fenceMatch = FENCE.exec(lines[index]);
		if (fenceMatch) {
			if (fence === null) fence = fenceMatch[1];
			else if (fenceMatch[1] === fence) fence = null;
			continue;
		}
		if (fence === null) prose.push(index);
	}
	return prose;
}

function joinNote(lines: string[], separators: string[]): string {
	return lines.map((line, index) => line + (separators[index] ?? "")).join("");
}

function skipFrontmatter(lines: string[]): number {
	const first = lines[0]?.startsWith(BYTE_ORDER_MARK) ? lines[0].slice(1) : lines[0];
	if (first !== "---") return 0;
	const end = lines.indexOf("---", 1);
	return end === -1 ? 0 : end + 1;
}
