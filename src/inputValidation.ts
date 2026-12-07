import { z } from "zod";

import { isRelativeDate } from "./relativeDate";
import { TaskApiError, type TaskErrorCode } from "./taskApiError";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export const DATE_EXPRESSION_FORMS =
	"YYYY-MM-DD, today, yesterday, tomorrow, or a number of days or weeks from today such as " +
	"+3d or -1w";

/** A YYYY-MM-DD date or a relative date, which callers resolve with `resolveDate`. */
export const dateExpression = z.string().superRefine((value, context) => {
	if (isRelativeDate(value)) return;
	if (!ISO_DATE.test(value)) {
		context.addIssue({ code: "custom", message: `must be ${DATE_EXPRESSION_FORMS}` });
	} else if (!isCalendarDate(value)) {
		context.addIssue({ code: "custom", message: "is not a calendar date" });
	}
});

export const booleanFlag = z.enum(["true", "false"]).transform((flag) => flag === "true");

export function parseOrThrow<Output>(
	schema: z.ZodType<Output, z.ZodTypeDef, unknown>,
	input: unknown,
	errorCode: TaskErrorCode,
): Output {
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
