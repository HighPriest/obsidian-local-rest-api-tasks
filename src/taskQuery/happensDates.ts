import type { TaskDto } from "../taskDto";

const HAPPENS_DATE_FIELDS = ["due", "scheduled", "start"] as const;

/** The dates Tasks' `happens` looks at: due, scheduled and start, those the task has. */
export function happensDates(task: TaskDto): string[] {
	return HAPPENS_DATE_FIELDS.map((field) => task.dates[field]).filter(
		(date): date is string => date !== null,
	);
}

export function earliestHappensDate(task: TaskDto): string | null {
	return happensDates(task).sort()[0] ?? null;
}
