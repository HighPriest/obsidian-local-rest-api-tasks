/**
 * A stand-in for Obsidian Local REST API in unit tests.
 *
 * Routes are mounted on a real express app behind the same bearer-token check the host
 * applies, so tests can call them with supertest; every other registration is recorded.
 */
import express from "express";
import type { App } from "obsidian";
import type {
	LocalRestApiPublicApi,
	McpPromptDefinition,
	McpResourceDefinition,
	McpResourceTemplateDefinition,
	McpToolAnnotations,
	McpToolDefinition,
	OpenApiDescription,
	StreamableEventDefinition,
	VaultSubresourceRequest,
} from "obsidian-local-rest-api";
import type { z } from "zod";

import type { HostWithState, StateDefinition } from "../extensionState";

export const API_KEY = "test-api-key";

const HOST_PLUGIN_ID = "obsidian-local-rest-api";

export interface PositionalMcpTool {
	name: string;
	description: string;
	schema: Record<string, z.ZodTypeAny>;
	callback: (args: Record<string, unknown>) => Promise<unknown>;
	annotations?: McpToolAnnotations;
}

export class FakeHost {
	apiVersion = 4;
	routePaths: string[] = [];
	positionalTools: PositionalMcpTool[] = [];
	tools: McpToolDefinition[] = [];
	resources: McpResourceDefinition[] = [];
	resourceTemplates: McpResourceTemplateDefinition[] = [];
	prompts: McpPromptDefinition[] = [];
	subresources = new Map<string, express.Router>();
	streamableEvents = new Map<string, StreamableEventDefinition>();
	openApiDescriptions: OpenApiDescription[] = [];
	states: StateDefinition[] = [];
	/** Thrown by addOpenApiDescription, as the host does when a name is already taken. */
	openApiError: Error | undefined;
	unregisterCalls = 0;

	readonly server = express();
	private publicRouter = express.Router();
	private router = express.Router();

	constructor(private app: App) {
		this.server.use(this.publicRouter);
		this.server.use((request, response, next) => {
			if (request.get("Authorization") !== `Bearer ${API_KEY}`) {
				response.status(401).json({ message: "Unauthorized" });
				return;
			}
			next();
		});
		this.server.use(express.json({ strict: false }));
		this.server.use("/vault", (request, response, next) =>
			this.dispatchSubresource(request, response, next),
		);
		this.server.use(this.router);
	}

	install(): void {
		this.app.plugins.enabledPlugins.add(HOST_PLUGIN_ID);
		this.app.plugins.plugins[HOST_PLUGIN_ID] = { getPublicApi: () => this.api };
	}

	get api(): HostWithState {
		return {
			addState: (definition: StateDefinition) => void this.states.push(definition),
			apiVersion: this.apiVersion,
			addRoute: (path) => {
				this.routePaths.push(path);
				return this.router.route(path);
			},
			addPublicRoute: (path) => this.publicRouter.route(path),
			addVaultSubresource: (name) => {
				const router = express.Router();
				this.subresources.set(name, router);
				return router;
			},
			addMcpTool: (
				nameOrDefinition: string | McpToolDefinition,
				description?: string,
				schema?: Record<string, z.ZodTypeAny>,
				callback?: (args: Record<string, unknown>) => Promise<unknown>,
				annotations?: McpToolAnnotations,
			) => this.recordMcpTool(nameOrDefinition, description, schema, callback, annotations),
			addMcpResource: (definition) => void this.resources.push(definition),
			addMcpResourceTemplate: (definition) => void this.resourceTemplates.push(definition),
			addMcpPrompt: (definition) => void this.prompts.push(definition),
			addStreamableEvent: (event, definition) =>
				void this.streamableEvents.set(event, definition),
			addOpenApiDescription: (description) => {
				if (this.openApiError) throw this.openApiError;
				this.openApiDescriptions.push(description);
			},
			unregister: () => {
				this.unregisterCalls += 1;
			},
		};
	}

	private dispatchSubresource(
		request: express.Request,
		response: express.Response,
		next: express.NextFunction,
	): void {
		for (const file of this.app.vault.getFiles()) {
			for (const [name, router] of this.subresources) {
				const prefix = `/${encodeURI(file.path)}/${name}`;
				if (request.path !== prefix && !request.path.startsWith(`${prefix}/`)) continue;

				const remainder = request.path.slice(prefix.length);
				const subresourceRequest = request as VaultSubresourceRequest;
				subresourceRequest.vaultFile = file;
				subresourceRequest.vaultSubresourceSegments = remainder
					.split("/")
					.filter((segment) => segment !== "")
					.map((segment) => decodeURIComponent(segment));
				request.url = remainder === "" ? "/" : remainder;
				router(request, response, next);
				return;
			}
		}
		next();
	}

	private recordMcpTool(
		nameOrDefinition: string | McpToolDefinition,
		description?: string,
		schema?: Record<string, z.ZodTypeAny>,
		callback?: (args: Record<string, unknown>) => Promise<unknown>,
		annotations?: McpToolAnnotations,
	): void {
		if (typeof nameOrDefinition !== "string") {
			this.tools.push(nameOrDefinition);
			return;
		}
		if (description === undefined || !schema || !callback) {
			throw new Error("addMcpTool needs a description, a schema and a callback.");
		}
		this.positionalTools.push({
			name: nameOrDefinition,
			description,
			schema,
			callback,
			annotations,
		});
	}
}
