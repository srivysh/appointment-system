// The HTTP application: REST API, generated KeshavSoft routes and static files.
// server/index.js starts it; the tests call it directly with app.request().

import path from "node:path";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import { serveStatic } from "@hono/node-server/serve-static";

import { HttpError, importGenerated } from "./appointments-store.js";
import { requireDeskAccess } from "./desk-access.js";
import queueRoutes from "./queue-routes.js";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// serveStatic expects a root relative to the working directory.
const fromCwd = (...parts) => path.relative(process.cwd(), path.join(rootDir, ...parts)) || ".";

// KeshavSoft-generated routers.
const generatedApi = await importGenerated("api/routes.js"); //            /api/v1/appointments[/:id]
const generatedFileSync = await importGenerated("endpoints/fs/routes.js"); // /fs/file-sync

export function createApp() {
  const app = new Hono();

  app.onError((err, c) => {
    if (err instanceof HttpError) return c.json({ error: err.message }, err.status);
    console.error(err);
    return c.json({ error: "Something went wrong on the server." }, 500);
  });

  // Browsers must re-check pages and scripts on every load. Without this they
  // may keep an old script after a deploy and break against the new server.
  app.use("*", async (c, next) => {
    await next();
    c.header("Cache-Control", "no-cache");
  });

  app.get("/health", (c) => c.json({ ok: true }));

  // Doctor desk API: validation, lifecycle rules and the write lock live here.
  app.use("/api/*", requireDeskAccess);
  app.route("/api/queue", queueRoutes);

  // The generated CRUD is exposed read-only. Its write handlers have no
  // validation or locking, so all changes must go through /api/queue.
  app.use("/api/v1/*", async (c, next) => {
    if (c.req.method !== "GET") {
      return c.json({ error: "Read-only. Use the /api/queue endpoints to make changes." }, 405);
    }
    await next();
  });
  app.route("/api", generatedApi);

  app.use("/fs/*", requireDeskAccess);
  app.route("/fs", generatedFileSync); // GET /fs/file-sync shows the JSON file

  // Browser copies of the KeshavSoft front-end libraries.
  const vendor = (pkg) =>
    serveStatic({
      root: fromCwd("node_modules", pkg, "src"),
      rewriteRequestPath: (p) => p.replace(`/vendor/${pkg}`, "")
    });
  app.use("/vendor/dom-primitive-bindings/*", vendor("dom-primitive-bindings"));
  app.use("/vendor/ws-primitive-bindings/*", vendor("ws-primitive-bindings"));

  app.use("/*", serveStatic({ root: fromCwd("public") }));

  return app;
}
