// Entry point: one HTTP server for the REST API, static pages and WebSockets.

import path from "node:path";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";

import generatedApi from "../generated/api/routes.js";       // KeshavSoft-generated CRUD
import generatedFileSync from "../generated/endpoints/fs/routes.js";
import { ensureDataFile, HttpError } from "./appointments-store.js";
import { queueEvents } from "./queue-service.js";
import queueRoutes from "./queue-routes.js";
import { attachLive } from "./live.js";

const PORT = Number(process.env.PORT ?? 3000);
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// serveStatic expects a root relative to the working directory.
const fromCwd = (...parts) => path.relative(process.cwd(), path.join(rootDir, ...parts)) || ".";

ensureDataFile();

const app = new Hono();

app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: err.message }, err.status);
  console.error(err);
  return c.json({ error: "Something went wrong on the server." }, 500);
});

// Health check for the hosting platform.
app.get("/health", (c) => c.json({ ok: true }));

// Business routes used by the doctor screen.
app.route("/api/queue", queueRoutes);

// Raw CRUD (GET/POST/PUT/DELETE /api/v1/appointments) from the generator.
// If someone edits data through it directly, still tell the screens.
app.use("/api/v1/*", async (c, next) => {
  await next();
  if (c.req.method !== "GET" && c.res.status < 400) queueEvents.emit("change", { kind: "updated" });
});
app.route("/api", generatedApi);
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

const server = serve({ fetch: app.fetch, port: PORT }, () => {
  console.log(`Appointment system running`);
  console.log(`  Doctor screen : http://localhost:${PORT}/doctor/`);
  console.log(`  Display screen: http://localhost:${PORT}/display/`);
});

attachLive(server);
