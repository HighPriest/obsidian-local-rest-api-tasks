import type { LocalRestApiPublicApi, OpenApiObject } from "obsidian-local-rest-api";

import type { ExtensionContext } from "./context";
import type { TasksSource, TasksSourceState } from "./tasksSource";

export interface StateDefinition {
	description: string;
	schema?: OpenApiObject;
	read: () => unknown;
}

/** Extension API 4 (Local REST API 5.4.0) added `addState`; npm's types stop at API 3. */
export interface HostWithState extends LocalRestApiPublicApi {
	addState(definition: StateDefinition): void;
}

export interface ExtensionState {
	version: string;
	tasksPlugin: TasksSourceState;
	taskCount: number | null;
}

const STATE_SCHEMA: OpenApiObject = {
	type: "object",
	properties: {
		version: { type: "string", description: "The installed version of this extension." },
		tasksPlugin: {
			type: "string",
			enum: ["unavailable", "cold", "warm"],
			description:
				"`unavailable`: the Tasks plugin is not enabled. `cold`: it is still indexing " +
				"the vault, and task routes answer 503. `warm`: task routes are ready.",
		},
		taskCount: {
			type: ["integer", "null"],
			description: "How many tasks the Tasks plugin has indexed, or null unless `warm`.",
		},
	},
	required: ["version", "tasksPlugin", "taskCount"],
};

export function registerState(
	api: HostWithState,
	context: ExtensionContext,
	version: string,
): void {
	api.addState({
		description: "Whether the Tasks plugin is ready for the task routes and tools.",
		schema: STATE_SCHEMA,
		read: () => readExtensionState(context.tasksSource, version),
	});
}

export function readExtensionState(tasksSource: TasksSource, version: string): ExtensionState {
	const tasksPlugin = tasksSource.state();
	const taskCount = tasksPlugin === "warm" ? tasksSource.tasks().length : null;
	return { version, tasksPlugin, taskCount };
}
