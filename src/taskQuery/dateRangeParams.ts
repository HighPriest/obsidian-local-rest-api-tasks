import { TASK_DATE_FIELDS } from "../taskDto";

export const RANGE_DATE_FIELDS = [...TASK_DATE_FIELDS, "happens"] as const;
export type RangeDateField = (typeof RANGE_DATE_FIELDS)[number];

const RANGE_BOUNDS = ["Before", "After", "On"] as const;
type RangeBound = (typeof RANGE_BOUNDS)[number];

export type DateRangeParamName = `${RangeDateField}${RangeBound}`;

export interface DateRangeParam {
	name: DateRangeParamName;
	description: string;
}

const FIELD_LABELS: Record<RangeDateField, string> = {
	due: "Due",
	scheduled: "Scheduled",
	start: "Starting",
	created: "Created",
	done: "Done",
	cancelled: "Cancelled",
	happens: "Due, scheduled or starting",
};

const BOUND_LABELS: Record<RangeBound, string> = {
	Before: "strictly before",
	After: "strictly after",
	On: "on",
};

export const DATE_RANGE_PARAMS: DateRangeParam[] = RANGE_DATE_FIELDS.flatMap((field) =>
	RANGE_BOUNDS.map((bound) => ({
		name: `${field}${bound}` as const,
		description: `${FIELD_LABELS[field]} ${BOUND_LABELS[bound]} this date.`,
	})),
);
