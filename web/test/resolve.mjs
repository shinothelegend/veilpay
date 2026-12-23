// Lets Node run the TypeScript sources as they are: "./format" means "./format.ts", "@/" means "src/".
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync } from "node:fs";
import path from "node:path";

const src = path.resolve(import.meta.dirname, "../src");
registerHooks({
  resolve(specifier, context, next) {
    const base = specifier.startsWith("@/") ? path.join(src, specifier.slice(2))
      : specifier.startsWith(".") && context.parentURL?.startsWith("file:") ? path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier) : null;
    return base && existsSync(`${base}.ts`) ? next(pathToFileURL(`${base}.ts`).href, context) : next(specifier, context);
  },
});
