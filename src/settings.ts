import { AfterSend, CaptureMode, DEFAULT_QUESTION_FORMAT, EntryFormat, isDaysBack, ModeTarget, NO_OVERRIDES, Question, QuestionFormat } from "./domain/CaptureMode";
import { DEFAULT_DAY_END, isDayEnd } from "./domain/DiaryDayClock";
import { parseHeading } from "./domain/SectionInserter";

export interface QuickTag {
	tag: string;
	icon: string;
}

export interface TagGroup {
	id: string;
	name: string;
	tags: QuickTag[];
	closeOnPick: boolean;
}

export interface CaptureSettings {
	defaults: EntryFormat;
	embedAudio: boolean;
	afterSend: AfterSend;
	openKeyboardOnMobile: boolean;
	dayEndsAt: string;
	tagGroups: TagGroup[];
	modes: CaptureMode[];
	lastDestinationId: string;
}

const DAILY_MODE_ID = "daily";
const DEFAULT_HEADING_LEVEL = 2;

export const DEFAULT_SETTINGS: CaptureSettings = {
	defaults: {
		heading: "",
		headingLevel: DEFAULT_HEADING_LEVEL,
		textPrefix: "- {{time}} ",
		textSuffix: "",
		audioPrefix: "- {{time}} ",
		audioSuffix: "",
	},
	embedAudio: true,
	afterSend: "close",
	openKeyboardOnMobile: true,
	dayEndsAt: DEFAULT_DAY_END,
	tagGroups: [],
	modes: [dailyMode([])],
	lastDestinationId: DAILY_MODE_ID,
};

interface LegacySettings extends Omit<EntryFormat, "headingLevel"> {
	embedAudio: boolean;
	afterSend: AfterSend;
	tagGroups: Omit<TagGroup, "id" | "closeOnPick">[];
}

export function loadSettings(saved: unknown): CaptureSettings {
	const data = typeof saved === "object" && saved !== null ? (saved as Record<string, unknown>) : {};
	const settings = "modes" in data ? migrateModes(data) : migrateLegacy(data as Partial<LegacySettings>);
	return structuredClone(settings);
}

type ModeChoices = "afterSend" | "audioLink" | "questions" | "headLine" | "questionFormat" | "layout" | "newRow" | "hint";
type SavedMode = Omit<CaptureMode, ModeChoices> & Partial<Pick<CaptureMode, ModeChoices>>;
type SavedTarget = ModeTarget | { type: "daily"; daysBack?: unknown };
type MultiFileMode = Omit<SavedMode, "target"> & { target: SavedTarget };
type SingleFileMode = Omit<SavedMode, "target"> & { target: { type: "file"; path: string } };

interface SavedSettings extends Omit<CaptureSettings, "modes"> {
	modes: (MultiFileMode | SingleFileMode)[];
	lastModeId?: string;
}

function migrateModes(data: Record<string, unknown>): CaptureSettings {
	const saved = data as Partial<SavedSettings>;
	const { lastModeId, modes, ...rest } = { ...DEFAULT_SETTINGS, ...saved } as SavedSettings;
	return {
		...rest,
		defaults: knownKeys(DEFAULT_SETTINGS.defaults, rest.defaults),
		dayEndsAt: isDayEnd(rest.dayEndsAt) ? rest.dayEndsAt : DEFAULT_DAY_END,
		tagGroups: rest.tagGroups.map((group) => ({ ...group, closeOnPick: group.closeOnPick === true })),
		modes: modes.map((mode) => {
			const filesMode = toFilesMode(mode);
			return {
				afterSend: "default",
				audioLink: "default",
				headLine: true,
				...filesMode,
				layout: filesMode.layout === "table" ? "table" : "list",
				newRow: filesMode.newRow === "top" ? "top" : "bottom",
				questionFormat: questionFormat(filesMode.questionFormat),
				...modeHint(filesMode),
				overrides: knownKeys(NO_OVERRIDES, filesMode.overrides),
			};
		}),
		lastDestinationId: saved.lastDestinationId ?? lastModeId ?? DAILY_MODE_ID,
	};
}

function knownKeys<T extends object>(template: T, saved: Partial<T> | undefined): T {
	const values = (saved ?? {}) as Record<string, unknown>;
	return Object.fromEntries(Object.entries(template).map(([key, value]) => [key, key in values ? values[key] : value])) as T;
}

type SavedQuestion = Question & { hint?: string };

function modeHint(mode: SavedMode): Pick<CaptureMode, "questions" | "hint"> {
	const questions = (mode.questions ?? []) as SavedQuestion[];
	const questionHints = questions.map((question) => question.hint?.trim() ?? "").filter((hint) => hint !== "");
	return {
		questions: questions.map(({ hint: _hint, ...question }) => question),
		hint: mode.hint ?? questionHints.join("\n\n"),
	};
}

function questionFormat(saved: Partial<QuestionFormat> | undefined): QuestionFormat {
	return {
		line: { ...DEFAULT_QUESTION_FORMAT.line, ...saved?.line },
		text: { ...DEFAULT_QUESTION_FORMAT.text, ...saved?.text },
		voice: { ...DEFAULT_QUESTION_FORMAT.voice, ...saved?.voice },
	};
}

function toFilesMode(mode: MultiFileMode | SingleFileMode): SavedMode {
	if (mode.target.type === "daily") {
		const daysBack = isDaysBack(mode.target.daysBack) ? mode.target.daysBack : 0;
		return { ...mode, target: { type: "daily", daysBack } };
	}
	if (mode.target.type !== "file") return mode as SavedMode;
	const file = { id: mode.id, alias: mode.title, path: mode.target.path, lastUsedAt: 0 };
	return { ...mode, target: { type: "files", files: [file] } };
}

let idCounter = 0;

export function newId(): string {
	if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
	idCounter += 1;
	return `${Date.now().toString(36)}-${idCounter.toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function migrateLegacy(legacy: Partial<LegacySettings>): CaptureSettings {
	const format = { ...DEFAULT_SETTINGS.defaults, ...pickFormat(legacy) };
	const heading = parseHeading(format.heading, DEFAULT_HEADING_LEVEL);
	const tagGroups = (legacy.tagGroups ?? []).map((group, index) => ({ id: `group-${index + 1}`, ...group, closeOnPick: false }));
	return {
		defaults: { ...format, heading: heading?.text ?? "", headingLevel: heading?.level ?? DEFAULT_HEADING_LEVEL },
		embedAudio: legacy.embedAudio ?? DEFAULT_SETTINGS.embedAudio,
		afterSend: legacy.afterSend ?? DEFAULT_SETTINGS.afterSend,
		openKeyboardOnMobile: DEFAULT_SETTINGS.openKeyboardOnMobile,
		dayEndsAt: DEFAULT_DAY_END,
		tagGroups,
		modes: [dailyMode(tagGroups.map((group) => group.id))],
		lastDestinationId: DAILY_MODE_ID,
	};
}

function pickFormat(legacy: Partial<LegacySettings>): Partial<EntryFormat> {
	const keys = ["heading", "textPrefix", "textSuffix", "audioPrefix", "audioSuffix"] as const;
	return Object.fromEntries(keys.filter((key) => typeof legacy[key] === "string").map((key) => [key, legacy[key]]));
}

function dailyMode(tagGroupIds: string[]): CaptureMode {
	return { id: DAILY_MODE_ID, title: "", target: { type: "daily", daysBack: 0 }, overrides: { ...NO_OVERRIDES }, afterSend: "default", audioLink: "default", tagGroupIds, questions: [], headLine: true, questionFormat: structuredClone(DEFAULT_QUESTION_FORMAT), layout: "list", newRow: "bottom", hint: "" };
}
