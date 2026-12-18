import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

// Short UTC build timestamp like "04-14 17:42" — surfaced in the UI so
// you can verify at a glance which build the browser is actually running.
const buildTime = (() => {
	const d = new Date();
	const pad = (n: number) => n.toString().padStart(2, "0");
	return `${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
})();

const config = defineConfig({
	define: {
		__BUILD_TIME__: JSON.stringify(buildTime),
	},
	plugins: [
		devtools(),
		tsconfigPaths({ projects: ["./tsconfig.json"] }),
		tailwindcss(),
		tanstackStart(),
		viteReact(),
	],
});

export default config;
