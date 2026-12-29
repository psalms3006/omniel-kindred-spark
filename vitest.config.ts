import { defineConfig } from "vitest/config";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const KB_CONTENT = fs.readFileSync(
  path.resolve(__dirname, "knowledge_base.md"),
  "utf8",
);

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "node",
  },
  vite: {
    plugins: [
      {
        name: "raw-md-import",
        enforce: "pre",
        configResolved(config) {
          // Handle ?raw imports for .md files
        },
        transform(code, id) {
          if (id.endsWith("?raw") && id.includes("knowledge_base.md")) {
            return {
              code: `export default ${JSON.stringify(KB_CONTENT)}`,
              map: null,
            };
          }
          return null;
        },
      },
    ],
  },
});
