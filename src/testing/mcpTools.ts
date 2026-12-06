import type { McpToolDefinition, McpToolResult } from "obsidian-local-rest-api";

import type { TaskErrorBody } from "../taskApiError";
import type { FakeHost } from "./fakeHost";

export interface ToolCall {
	result: McpToolResult;
	body: unknown;
}

export function findTool(host: FakeHost, name: string): McpToolDefinition {
	const tool = host.tools.find((candidate) => candidate.name === name);
	if (!tool) throw new Error(`Tool ${name} is not registered.`);
	return tool;
}

export async function callTool(
	host: FakeHost,
	name: string,
	args: Record<string, unknown> = {},
): Promise<ToolCall> {
	const result = await findTool(host, name).callback(args);
	const [content] = result.content;
	const body = content.type === "text" && !result.isError ? JSON.parse(content.text) : undefined;
	return { result, body };
}

export function errorText(result: McpToolResult): string {
	const [content] = result.content;
	return content.type === "text" ? content.text : "";
}

export function toolError(result: McpToolResult): TaskErrorBody {
	return JSON.parse(errorText(result));
}
