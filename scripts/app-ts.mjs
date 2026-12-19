// Lets a script use the app's own TypeScript (Node 22.18+ strips the types): "@/x" and extensionless imports resolve to
// the files in src. Import this first, then `await import("../src/...")`.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

const SRC = new URL("../src/", import.meta.url);
registerHooks({
  resolve(spec, ctx, next) {
    if (!spec.startsWith("@/") && !spec.startsWith(".")) return next(spec, ctx);
    const base = spec.startsWith("@/") ? new URL(spec.slice(2), SRC) : new URL(spec, ctx.parentURL);
    const hit = [base.href, `${base.href}.ts`, `${base.href}/index.ts`].find((u) => /\.\w+$/.test(u) && existsSync(fileURLToPath(u)));
    return next(hit ?? spec, ctx);
  },
});
