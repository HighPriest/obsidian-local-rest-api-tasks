import type { McpToolResult } from "obsidian-local-rest-api";
import { z } from "zod";

import { asTaskApiError } from "../taskApiError";

export const TASK_ID_DESCRIPTION =
	"Task ids look like `<base64url path>:<1-based line>:<8 hex hash>` and go stale when the " +
	"task's line is edited; list or get the task again for a fresh id.";

export const taskIdArgument = z.string().describe("A task id from task_list, or a Tasks 🆔 value.");

export function toQueryParams(args: Record<string, unknown>): Record<string, string | string[]> {
	const params: Record<string, string | string[]> = {};
	for (const [name, value] of Object.entries(args)) {
		if (value === undefined) continue;
		params[name] = Array.isArray(value) ? value.map(String) : String(value);
	}
	return params;
}

export function toToolText(value: unknown): string {
	return JSON.stringify(value);
}

export async function runTool(produce: () => unknown): Promise<McpToolResult> {
	try {
		return { content: [{ type: "text", text: toToolText(await produce()) }] };
	} catch (error) {
		const apiError = asTaskApiError(error);
		if (!apiError) throw error;
		return { isError: true, content: [{ type: "text", text: toToolText(apiError.toBody()) }] };
	}
}
