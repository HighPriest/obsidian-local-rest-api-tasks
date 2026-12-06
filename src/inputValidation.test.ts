import { z } from "zod";

import { dateExpression, parseOrThrow } from "./inputValidation";
import { TaskErrorCode } from "./taskApiError";

describe("dateExpression", () => {
	test.each(["2026-12-06", "2028-02-29", "today", "Tomorrow", "+3d", "-2w"])(
		"accepts %s",
		(date) => {
			expect(dateExpression.safeParse(date).success).toBe(true);
		},
	);

	test.each(["2026-02-30", "2026-13-01", "2026-1-01", "06.12.2026", "+1m", "next week"])(
		"rejects %s",
		(date) => {
			expect(dateExpression.safeParse(date).success).toBe(false);
		},
	);
});

describe("parseOrThrow", () => {
	const schema = z.object({ due: dateExpression });

	test("returns the parsed input", () => {
		expect(parseOrThrow(schema, { due: "2026-12-06" }, TaskErrorCode.InvalidBody)).toEqual({
			due: "2026-12-06",
		});
	});

	test("throws a 400 with the error code and the path of each problem", () => {
		const parse = () => parseOrThrow(schema, { due: "2026-02-30" }, TaskErrorCode.InvalidBody);

		expect(parse).toThrow(
			expect.objectContaining({
				status: 400,
				errorCode: 40032,
				message: "due: is not a calendar date",
			}),
		);
	});
});
