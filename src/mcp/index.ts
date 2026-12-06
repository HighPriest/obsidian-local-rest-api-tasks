import type { LocalRestApiPublicApi } from "obsidian-local-rest-api";

import type { ExtensionContext } from "../context";
import { registerReadTools } from "./readTools";
import { registerWriteTools } from "./writeTools";

export {
	GET_TASK_TOOL,
	LIST_STATUSES_TOOL,
	LIST_TASKS_TOOL,
	SUMMARIZE_TASKS_TOOL,
} from "./readTools";
export {
	BATCH_TASKS_TOOL,
	CREATE_TASK_TOOL,
	DELETE_TASK_TOOL,
	MOVE_TASK_TOOL,
	TOGGLE_TASK_TOOL,
	UPDATE_TASK_TOOL,
} from "./writeTools";

export function registerMcp(api: LocalRestApiPublicApi, context: ExtensionContext): void {
	registerReadTools(api, context);
	registerWriteTools(api, context);
}
