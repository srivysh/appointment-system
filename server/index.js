// Entry point: one HTTP server for the REST API, static pages and WebSockets.

import { serve } from "@hono/node-server";
import { prepareDataFile, dataFile } from "./appointments-store.js";
import { createApp } from "./app.js";
import { attachLive } from "./live.js";
import { deskPinEnabled } from "./desk-access.js";

const PORT = Number(process.env.PORT ?? 3000);

console.log(`Data: ${dataFile} (${prepareDataFile()})`);

const server = serve({ fetch: createApp().fetch, port: PORT }, () => {
  console.log(`Appointment system running`);
  console.log(`  Doctor screen : http://localhost:${PORT}/doctor/`);
  console.log(`  Display screen: http://localhost:${PORT}/display/`);
  console.log(`  Desk PIN      : ${deskPinEnabled() ? "required" : "off"}`);
});

attachLive(server);
