const NAMED_DAY_OFFSETS = new Map([
	["yesterday", -1],
	["today", 0],
	["tomorrow", 1],
]);

const DAY_OR_WEEK_OFFSET = /^([+-])(\d{1,4})([dw])$/i;
const DAYS_PER_WEEK = 7;

export function isRelativeDate(expression: string): boolean {
	return dayOffset(expression) !== null;
}

/** Resolves a relative date against `today` (YYYY-MM-DD); any other value comes back as given. */
export function resolveDate(expression: string, today: string): string {
	const offset = dayOffset(expression);
	return offset === null ? expression : addDays(today, offset);
}

function dayOffset(expression: string): number | null {
	const namedOffset = NAMED_DAY_OFFSETS.get(expression.toLowerCase());
	if (namedOffset !== undefined) return namedOffset;

	const match = DAY_OR_WEEK_OFFSET.exec(expression);
	if (!match) return null;
	const [, sign, amount, unit] = match;
	const days = Number(amount) * (unit.toLowerCase() === "w" ? DAYS_PER_WEEK : 1);
	return sign === "-" ? -days : days;
}

function addDays(isoDate: string, days: number): string {
	const date = new Date(`${isoDate}T00:00:00Z`);
	date.setUTCDate(date.getUTCDate() + days);
	return date.toISOString().slice(0, 10);
}
