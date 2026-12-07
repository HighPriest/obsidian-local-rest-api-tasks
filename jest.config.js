module.exports = {
	preset: "ts-jest",
	testEnvironment: "node",
	setupFiles: ["<rootDir>/mocks/window.ts"],
	testPathIgnorePatterns: ["/node_modules/"],
	moduleNameMapper: {
		"^obsidian$": "<rootDir>/mocks/obsidian.ts",
	},
	transform: {
		"\\.ts$": ["ts-jest", { tsconfig: "tsconfig.test.json" }],
	},
};
