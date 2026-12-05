import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const DEFAULT_VAULT = "/path/to/vault";
const PLUGIN_FILES = ["main.js", "manifest.json"];

const vault = process.env.OBSIDIAN_VAULT ?? DEFAULT_VAULT;
if (!existsSync(join(vault, ".obsidian"))) {
	console.error(`No Obsidian vault at ${vault}. Set OBSIDIAN_VAULT to the vault folder.`);
	process.exit(1);
}

const missingFiles = PLUGIN_FILES.filter((file) => !existsSync(file));
if (missingFiles.length > 0) {
	console.error(`Missing ${missingFiles.join(", ")}. Run npm run build first.`);
	process.exit(1);
}

const { id: pluginId } = JSON.parse(readFileSync("manifest.json", "utf8"));
const pluginFolder = join(vault, ".obsidian", "plugins", pluginId);
mkdirSync(pluginFolder, { recursive: true });
for (const file of PLUGIN_FILES) {
	copyFileSync(file, join(pluginFolder, file));
}
console.log(`Deployed ${PLUGIN_FILES.join(", ")} to ${pluginFolder}`);
