import { describe, expect, it } from "vitest";
import { CaptureMode, DEFAULT_QUESTION_FORMAT, EntryFormat, NO_OVERRIDES, resolveFormat } from "../src/domain/CaptureMode";
import { modeSummary, previewAnswers, previewEntries } from "../src/domain/SettingsPreview";

const clock = { now: () => new Date(2026, 8, 30, 21, 37) };
const DEFAULTS: EntryFormat = {
	heading: "Journal",
	headingLevel: 2,
	textPrefix: "- {{time}} ",
	textSuffix: "",
	audioPrefix: "- {{date}} ",
	audioSuffix: " #transcribe",
};

function mode(target: CaptureMode["target"], overrides = NO_OVERRIDES, questions: CaptureMode["questions"] = [], headLine = true): CaptureMode {
	return { id: "m", title: "", target, overrides, afterSend: "default", audioLink: "default", tagGroupIds: [], questions, headLine, questionFormat: DEFAULT_QUESTION_FORMAT, layout: "list", newRow: "bottom", hint: "" };
}

const file = (alias: string, path: string) => ({ id: path, alias, path, lastUsedAt: 0 });

describe("previewEntries", () => {
	it("shows the heading line and both entries the way they are written", () => {
		expect(previewEntries(resolveFormat(DEFAULTS, NO_OVERRIDES), true, clock)).toEqual({
			heading: "## Journal",
			text: "- 21:37 Your text",
			audio: "- 2026-09-30 ![[Recording.m4a]] #transcribe",
		});
	});

	it("links audio without embedding and has no heading line when entries go to the end of the note", () => {
		const format = resolveFormat(DEFAULTS, { ...NO_OVERRIDES, headingLevel: "none" });
		const preview = previewEntries(format, false, clock);
		expect(preview.heading).toBeNull();
		expect(preview.audio).toBe("- 2026-09-30 [[Recording.m4a]] #transcribe");
	});

	it("puts a sample tag before the suffix", () => {
		const preview = previewEntries(resolveFormat(DEFAULTS, NO_OVERRIDES), true, clock, "#like");
		expect(preview.text).toBe("- 21:37 Your text #like");
		expect(preview.audio).toBe("- 2026-09-30 ![[Recording.m4a]] #like #transcribe");
	});
});

describe("previewAnswers", () => {
	const daily = { type: "daily", daysBack: 0 } as const;
	const questions = [
		{ text: "Как встал?", required: true },
		{ text: "Что делал?", required: false },
	];

	it("shows the line and the nested answers, the last one as a voice answer", () => {
		expect(previewAnswers(mode(daily, NO_OVERRIDES, questions), true, clock, "#like")).toEqual([
			"- 21:37 #like",
			"\t- **Как встал?** Your text",
			"\t- **Что делал?** ![[Recording.m4a]]",
		]);
	});

	it("shows only the answers when the line is hidden", () => {
		expect(previewAnswers(mode(daily, NO_OVERRIDES, questions, false), false, clock, "#like")).toEqual([
			"- **Как встал?** Your text #like",
			"- **Что делал?** [[Recording.m4a]]",
		]);
	});

	it("shows a single question as a text answer", () => {
		expect(previewAnswers(mode(daily, NO_OVERRIDES, [questions[0]]), true, clock)).toEqual(["- 21:37", "\t- **Как встал?** Your text"]);
	});
});

describe("previewAnswers of a table", () => {
	const questions = [
		{ text: "", required: false, noteLabel: "Дата", prefix: "{{date}}", hidden: true },
		{ text: "Что случилось?", required: true, noteLabel: "Ситуация" },
		{ text: "Мысли", required: false, suffix: " #transcribe" },
	];
	const table = { ...mode({ type: "daily", daysBack: 0 }, NO_OVERRIDES, questions), layout: "table" as const };

	it("shows the header and a sample row, the last asked column as a voice answer", () => {
		expect(previewAnswers(table, true, clock, "#like")).toEqual([
			"| Дата | Ситуация | Мысли |",
			"| --- | --- | --- |",
			"| 2026-09-30 | Your text #like | ![[Recording.m4a]] #transcribe |",
		]);
	});

	it("counts the columns in the summary", () => {
		expect(modeSummary(table, DEFAULTS)).toBe("Daily note · under “Journal” · table row, 3 columns");
	});
});

describe("modeSummary", () => {
	it("names the daily note and the inherited heading", () => {
		expect(modeSummary(mode({ type: "daily", daysBack: 0 }), DEFAULTS)).toBe("Daily note · under “Journal”");
	});

	it("says how many days back a daily mode writes", () => {
		expect(modeSummary(mode({ type: "daily", daysBack: 1 }), DEFAULTS)).toBe("Daily note, 1 day back · under “Journal”");
		expect(modeSummary(mode({ type: "daily", daysBack: 3 }), DEFAULTS)).toBe("Daily note, 3 days back · under “Journal”");
	});

	it("names a single file by its alias, or by its note name without one", () => {
		expect(modeSummary(mode({ type: "files", files: [file("Book", "Books/M.md")] }), DEFAULTS)).toBe("Book · under “Journal”");
		expect(modeSummary(mode({ type: "files", files: [file("", "Books/M.md")] }), DEFAULTS)).toBe("M · under “Journal”");
	});

	it("counts several files and skips rows without a path", () => {
		const files = [file("", "A.md"), file("", "B.md"), file("x", " ")];
		expect(modeSummary(mode({ type: "files", files }), DEFAULTS)).toBe("2 files · under “Journal”");
	});

	it("says when a files mode has no file yet", () => {
		expect(modeSummary(mode({ type: "files", files: [file("", "")] }), DEFAULTS)).toBe("No file yet · under “Journal”");
	});

	it("says end of note when the mode has no heading", () => {
		const overrides = { ...NO_OVERRIDES, headingLevel: "none" as const };
		expect(modeSummary(mode({ type: "daily", daysBack: 0 }, overrides), DEFAULTS)).toBe("Daily note · end of note");
		expect(modeSummary(mode({ type: "daily", daysBack: 0 }), { ...DEFAULTS, heading: "" })).toBe("Daily note · end of note");
	});

	it("counts the questions a mode asks", () => {
		const questions = [
			{ text: "Как встал?", required: true },
			{ text: " ", required: false },
		];
		expect(modeSummary(mode({ type: "daily", daysBack: 0 }, NO_OVERRIDES, questions), DEFAULTS)).toBe("Daily note · under “Journal” · 1 question");
		expect(modeSummary(mode({ type: "daily", daysBack: 0 }, NO_OVERRIDES, [...questions, questions[0]]), DEFAULTS)).toBe(
			"Daily note · under “Journal” · 2 questions",
		);
	});

	it("uses the mode's own heading over the default", () => {
		expect(modeSummary(mode({ type: "daily", daysBack: 0 }, { ...NO_OVERRIDES, heading: "Дневник" }), DEFAULTS)).toBe("Daily note · under “Дневник”");
	});
});
