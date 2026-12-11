import fsRoutes from "./endpoints/fs/routes.js";
import {serve} from "@hono/node-server";
import {pathToFileURL} from "node:url";
import path from "node:path";
import apiRoutes from "./api/routes.js";
import {Hono} from "hono";
import {serveStatic} from '@hono/node-server/serve-static';
const app = new Hono();
app.use('/*', serveStatic({
  root: './public'
}));
app.route("/api", apiRoutes);
app.route("/fs", fsRoutes);
export default app;
export function startServer(port = Number(process.env.PORT ?? 3000)) {
  return serve({
    fetch: app.fetch,
    port: port,
    hostname: "0.0.0.0"
  });
}
startServer(Number(process.env.PORT ?? 3000));
