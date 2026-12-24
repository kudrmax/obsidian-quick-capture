import { Question, noteLabel } from "./CaptureMode";
import { EntryFormatter } from "./EntryFormatter";
import { TableCell } from "./TableInserter";

export class TableEntry {
	constructor(private readonly formatter: EntryFormatter) {}

	cells(columns: readonly Question[], answers: readonly (string | null)[], tags: readonly string[]): TableCell[] {
		const asked = columns.filter((column) => !column.hidden);
		const tagged = answers.findIndex((answer) => answer !== null);
		return columns.map((column) => {
			const name = noteLabel(column);
			const template = { prefix: column.prefix ?? "", suffix: column.suffix ?? "" };
			if (column.hidden) return { column: name, content: this.formatter.format(template, "", [], name) };
			const index = asked.indexOf(column);
			const answer = answers[index] ?? null;
			if (answer === null) return { column: name, content: "" };
			return { column: name, content: this.formatter.format(template, answer, index === tagged ? tags : [], name) };
		});
	}
}
