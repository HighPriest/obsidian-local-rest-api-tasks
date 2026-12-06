import { App } from "obsidian";
import type { OpenApiDescription } from "obsidian-local-rest-api";

import { NOTE_TASKS_SUBRESOURCE, registerRoutes } from "../routes";
import { TaskErrorCode } from "../taskApiError";
import { createTaskInputSchema, updateTaskInputSchema } from "../taskInput";
import {
	noteTasksParamsSchema,
	taskQueryParamsSchema,
	taskSummaryParamsSchema,
} from "../taskQuery/parseTaskQuery";
import { FakeHost } from "../testing/fakeHost";
import { makeContext } from "../testing/testContext";
import { registerOpenApi, TASKS_OPENAPI } from "./index";

/** Schemas the host's own spec provides, which the description may reference. */
const HOST_SCHEMAS = new Set(["Error"]);

type Json = Record<string, unknown>;

function component(section: string, name: string): Json {
	const entry = TASKS_OPENAPI.components?.[section]?.[name];
	if (!entry) throw new Error(`No component ${section}.${name}.`);
	return entry;
}

function propertyNames(schemaName: string): string[] {
	return Object.keys(component("schemas", schemaName).properties as Json).sort();
}

function collectRefs(value: unknown): string[] {
	if (Array.isArray(value)) return value.flatMap(collectRefs);
	if (typeof value !== "object" || value === null) return [];
	return Object.entries(value).flatMap(([key, entry]) =>
		key === "$ref" && typeof entry === "string" ? [entry] : collectRefs(entry),
	);
}

function toOpenApiPath(expressPath: string): string {
	return expressPath.replace(/:(\w+)/g, "{$1}");
}

describe("TASKS_OPENAPI", () => {
	test("documents every route the extension registers", () => {
		const host = new FakeHost(new App());
		registerRoutes(host.api, makeContext(new App()));

		const documented = Object.keys(TASKS_OPENAPI.paths ?? {});
		for (const path of host.routePaths) expect(documented).toContain(toOpenApiPath(path));
		expect(documented).toContain(`/vault/{filename}/${NOTE_TASKS_SUBRESOURCE}/`);
		expect(documented).toContain(`/active/${NOTE_TASKS_SUBRESOURCE}/`);
	});

	test("resolves every $ref to one of its own components or the host's", () => {
		for (const ref of collectRefs(TASKS_OPENAPI)) {
			const [, , section, name] = ref.split("/");
			if (section === "schemas" && HOST_SCHEMAS.has(name)) continue;
			expect(() => component(section, name)).not.toThrow();
		}
	});

	test("lists every field the create and update bodies accept", () => {
		expect(propertyNames("TaskCreateInput")).toEqual(
			Object.keys(createTaskInputSchema.shape).sort(),
		);
		expect(propertyNames("TaskUpdateInput")).toEqual(
			Object.keys(updateTaskInputSchema.shape).sort(),
		);
	});

	test("lists every query parameter the task list accepts", () => {
		const listParameters = (TASKS_OPENAPI.paths?.["/tasks/"]?.get as Json).parameters as Json[];
		const names = listParameters.map((parameter) => parameter.name).sort();

		expect(names).toEqual(Object.keys(taskQueryParamsSchema.shape).sort());
	});

	test("lists every query parameter the task summary accepts", () => {
		const parameters = (TASKS_OPENAPI.paths?.["/tasks/summary/"]?.get as Json)
			.parameters as Json[];
		const names = parameters.map((parameter) => parameter.name).sort();

		expect(names).toEqual(Object.keys(taskSummaryParamsSchema.shape).sort());
	});

	test.each([
		`/vault/{filename}/${NOTE_TASKS_SUBRESOURCE}/`,
		`/active/${NOTE_TASKS_SUBRESOURCE}/`,
	])("lists every query parameter %s accepts", (path) => {
		const parameters = (TASKS_OPENAPI.paths?.[path]?.get as Json).parameters as Json[];
		const names = parameters.map((parameter) => parameter.name).sort();

		expect(names).toEqual(Object.keys(noteTasksParamsSchema.shape).sort());
	});

	test("names every error code the extension can answer with", () => {
		const text = JSON.stringify(TASKS_OPENAPI);
		const codes = Object.values(TaskErrorCode).filter((code) => typeof code === "number");

		for (const code of codes) expect(text).toContain(String(code));
	});
});

describe("registerOpenApi", () => {
	test("hands the description to the host", () => {
		const host = new FakeHost(new App());

		registerOpenApi(host.api);

		expect(host.openApiDescriptions).toEqual<OpenApiDescription[]>([TASKS_OPENAPI]);
	});

	test("warns and carries on when the host refuses the description", () => {
		const host = new FakeHost(new App());
		host.openApiError = new Error('OpenAPI path "/tasks/" is already described.');
		const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);

		expect(() => registerOpenApi(host.api)).not.toThrow();
		expect(warn).toHaveBeenCalledWith(expect.any(String), host.openApiError);
		warn.mockRestore();
	});
});
