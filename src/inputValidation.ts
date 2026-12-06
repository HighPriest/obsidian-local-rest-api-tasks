import { z } from "zod";

import { TaskApiError, type TaskErrorCode } from "./taskApiError";

export const isoDate = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/, "must be a YYYY-MM-DD date")
	.refine(isCalendarDate, "is not a calendar date");

export const booleanFlag = z.enum(["true", "false"]).transform((flag) => flag === "true");

export function parseOrThrow<Schema extends z.ZodTypeAny>(
	schema: Schema,
	input: unknown,
	errorCode: TaskErrorCode,
): z.output<Schema> {
	const parsed = schema.safeParse(input);
	if (parsed.success) return parsed.data;

	const problems = parsed.error.issues.map(
		(issue) => `${issue.path.join(".") || "input"}: ${issue.message}`,
	);
	throw new TaskApiError(errorCode, problems.join("; "));
}

function isCalendarDate(date: string): boolean {
	const parsed = new Date(`${date}T00:00:00Z`);
	return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date);
}
