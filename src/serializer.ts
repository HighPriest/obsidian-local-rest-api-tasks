import type { TaskDatesDto, TaskDto, TaskPriority } from "./taskDto";

export interface TaskLineFields {
	status: string;
	description: string;
	priority: TaskPriority;
	recurrence: string | null;
	onCompletion: string | null;
	taskId: string | null;
	dependsOn: string[];
	dates: TaskDatesDto;
	blockLink: string | null;
}

export interface TaskLineLayout {
	indentation: string;
	listMarker: string;
	hardBreak: string;
}

export const NEW_TASK_LAYOUT: TaskLineLayout = { indentation: "", listMarker: "-", hardBreak: "" };

const TASK_LINE = /^([\s>]*)([-*+]|\d+[.)]) +\[(.)\]/u;
const HARD_BREAK = / {2,}$/;

const PRIORITY_SYMBOLS: Record<TaskPriority, string> = {
	highest: "🔺",
	high: "⏫",
	medium: "🔼",
	none: "",
	low: "🔽",
	lowest: "⏬",
};

export function readTaskLineLayout(line: string): TaskLineLayout | null {
	const match = TASK_LINE.exec(line);
	if (!match) return null;
	return {
		indentation: match[1],
		listMarker: match[2],
		hardBreak: HARD_BREAK.exec(line)?.[0] ?? "",
	};
}

export function readStatusSymbol(line: string): string | null {
	return TASK_LINE.exec(line)?.[3] ?? null;
}

export function taskLineFieldsOf(task: TaskDto): TaskLineFields {
	return {
		status: task.status.symbol,
		description: task.description,
		priority: task.priority,
		recurrence: task.recurrence,
		onCompletion: task.onCompletion,
		taskId: task.taskId,
		dependsOn: [...task.dependsOn],
		dates: { ...task.dates },
		blockLink: task.blockLink,
	};
}

/** Writes the line in the Tasks emoji format, with the fields in the order Tasks 8 writes them. */
export function serializeTaskLine(fields: TaskLineFields, layout: TaskLineLayout): string {
	const { dates } = fields;
	const components = [
		fields.description,
		field("🆔", fields.taskId),
		field("⛔", fields.dependsOn.length > 0 ? fields.dependsOn.join(",") : null),
		PRIORITY_SYMBOLS[fields.priority] || null,
		field("🔁", fields.recurrence),
		field("🏁", fields.onCompletion),
		field("➕", dates.created),
		field("🛫", dates.start),
		field("⏳", dates.scheduled),
		field("📅", dates.due),
		field("❌", dates.cancelled),
		field("✅", dates.done),
		fields.blockLink,
	];
	const body = components.filter((component) => component !== null).join(" ");
	const { indentation, listMarker, hardBreak } = layout;
	return `${indentation}${listMarker} [${fields.status}] ${body}${hardBreak}`;
}

function field(symbol: string, value: string | null): string | null {
	return value === null ? null : `${symbol} ${value}`;
}
