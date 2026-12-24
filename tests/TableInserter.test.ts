import { describe, expect, it } from "vitest";
import { insertTableRow, TableCell } from "../src/domain/TableInserter";

const ROW: TableCell[] = [
	{ column: "Дата", content: "2026-09-29" },
	{ column: "Ситуация", content: "Опоздал" },
	{ column: "Мысли", content: "Подвёл всех" },
];
const TABLE = ["| Дата | Ситуация | Мысли |", "| --- | --- | --- |", "| 2026-09-28 | Спор | Не прав |"];
const NEW_ROW = "| 2026-09-29 | Опоздал | Подвёл всех |";
const HEADING = { text: "СМЭР", level: 2 };

const add = (note: string, heading: typeof HEADING | null = null, cells = ROW, placement: "bottom" | "top" = "bottom") =>
	insertTableRow(note, heading, cells, placement);

describe("insertTableRow", () => {
	it("starts a table in an empty note", () => {
		expect(add("")).toEqual({ content: [TABLE[0], TABLE[1], NEW_ROW].join("\n"), line: 2 });
	});

	it("adds a row below the last one", () => {
		const note = ["Intro", "", ...TABLE, "", "Outro", ""].join("\n");
		expect(add(note)).toEqual({ content: ["Intro", "", ...TABLE, NEW_ROW, "", "Outro", ""].join("\n"), line: 5 });
	});

	it("adds a row right under the header when new rows go to the top", () => {
		expect(add(TABLE.join("\n"), null, ROW, "top")).toEqual({
			content: [TABLE[0], TABLE[1], NEW_ROW, TABLE[2]].join("\n"),
			line: 2,
		});
	});

	it("adds the first row to a table that has only a header", () => {
		const note = [TABLE[0], TABLE[1], ""].join("\n");
		expect(add(note).content).toBe([TABLE[0], TABLE[1], NEW_ROW, ""].join("\n"));
		expect(add(note, null, ROW, "top").content).toBe([TABLE[0], TABLE[1], NEW_ROW, ""].join("\n"));
	});

	it("finds the columns by name, whatever their order, case and alignment, and leaves the other columns empty", () => {
		const note = ["| мысли | Заметки | ДАТА | Ситуация |", "|:--|--:|:-:|---|"].join("\n");
		expect(add(note).content).toBe(`${note}\n| Подвёл всех |  | 2026-09-29 | Опоздал |`);
	});

	it("skips a table that lacks a column and takes the next one that has them all", () => {
		const other = ["| Дата | Сон |", "| --- | --- |", "| 2026-09-28 | 7 |"];
		const note = [...other, "", ...TABLE].join("\n");
		expect(add(note).content).toBe([...other, "", ...TABLE, NEW_ROW].join("\n"));
	});

	it("starts a new table after a blank line when the note has no table with these columns", () => {
		const note = "| Дата | Сон |\n| --- | --- |\n| 2026-09-28 | 7 |\n";
		expect(add(note)).toEqual({ content: `${note}\n${TABLE[0]}\n${TABLE[1]}\n${NEW_ROW}\n`, line: 6 });
	});

	it("looks only under the heading", () => {
		const note = [...TABLE, "", "## СМЭР", "", "Текст", "", "## Дальше", ""].join("\n");
		expect(add(note, HEADING).content).toBe(
			[...TABLE, "", "## СМЭР", "", "Текст", "", TABLE[0], TABLE[1], NEW_ROW, "", "## Дальше", ""].join("\n"),
		);
	});

	it("adds a row to the table under the heading", () => {
		const note = ["## СМЭР", "", ...TABLE, "", "## Дальше", "", ...TABLE, ""].join("\n");
		expect(add(note, HEADING)).toEqual({
			content: ["## СМЭР", "", ...TABLE, NEW_ROW, "", "## Дальше", "", ...TABLE, ""].join("\n"),
			line: 5,
		});
	});

	it("creates a missing heading with the table under it", () => {
		expect(add("Текст\n", HEADING).content).toBe(["Текст", "", "## СМЭР", "", TABLE[0], TABLE[1], NEW_ROW, ""].join("\n"));
	});

	it("starts the table right under an empty heading", () => {
		expect(add("## СМЭР\n", HEADING).content).toBe(["## СМЭР", "", TABLE[0], TABLE[1], NEW_ROW, ""].join("\n"));
	});

	it("ignores tables in code blocks and frontmatter", () => {
		const note = ["```", ...TABLE, "```"].join("\n");
		expect(add(note).content).toBe([note, "", TABLE[0], TABLE[1], NEW_ROW].join("\n"));
	});

	it("does not take a line with a pipe for a table without the delimiter row", () => {
		const note = "Дата | Ситуация | Мысли\nтекст";
		expect(add(note).content).toBe([note, "", TABLE[0], TABLE[1], NEW_ROW].join("\n"));
	});

	it("keeps pipes and line breaks of an answer inside its cell", () => {
		const cells = [
			{ column: "a|b", content: "[[Note|alias]] and x \\| y" },
			{ column: "c", content: " first\nsecond\r\nthird " },
		];
		const first = add("", null, cells).content;
		expect(first).toBe("| a\\|b | c |\n| --- | --- |\n| [[Note\\|alias]] and x \\| y | first<br>second<br>third |");
		expect(add(first, null, cells).content).toBe(`${first}\n| [[Note\\|alias]] and x \\| y | first<br>second<br>third |`);
	});

	it("fills two columns of the same name in order", () => {
		const cells = [
			{ column: "A", content: "1" },
			{ column: "A", content: "2" },
		];
		expect(add("| A | A |\n|---|---|", null, cells).content).toBe("| A | A |\n|---|---|\n| 1 | 2 |");
		expect(add("| A | B |\n|---|---|", null, cells).content).toBe("| A | B |\n|---|---|\n\n| A | A |\n| --- | --- |\n| 1 | 2 |");
	});

	it("keeps the indent and line endings of the table", () => {
		const note = "  | Дата | Ситуация | Мысли |\r\n  |---|---|---|\r\n  | a | b | c |\r\n";
		expect(add(note).content).toBe(`${note}  ${NEW_ROW}\r\n`);
	});

	it("ends the table at a heading that follows without a blank line", () => {
		const note = [...TABLE, "### Итог", "текст"].join("\n");
		expect(add(note).content).toBe([...TABLE, NEW_ROW, "### Итог", "текст"].join("\n"));
	});

	it("reads a table written without the outer pipes", () => {
		const note = "Дата | Ситуация | Мысли\n--- | --- | ---\na | b | c";
		expect(add(note).content).toBe(`${note}\n${NEW_ROW}`);
	});
});
