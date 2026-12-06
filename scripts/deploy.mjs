import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const VAULT_PATH_FILE = ".local/vault-path";
const PLUGIN_FILES = ["main.js", "manifest.json"];

const vault = process.env.OBSIDIAN_VAULT ?? readVaultPathFile();
if (!vault) {
	console.error(
		`No vault given. Set OBSIDIAN_VAULT, or write the vault folder into ${VAULT_PATH_FILE}.`,
	);
	process.exit(1);
}
if (!existsSync(join(vault, ".obsidian"))) {
	console.error(`No Obsidian vault at ${vault}.`);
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

function readVaultPathFile() {
	if (!existsSync(VAULT_PATH_FILE)) return undefined;
	return readFileSync(VAULT_PATH_FILE, "utf8").trim() || undefined;
}
