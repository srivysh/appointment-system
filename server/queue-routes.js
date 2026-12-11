// REST routes for the doctor screen, mounted at /api/queue.

import { Hono } from "hono";
import {
  getState,
  registerPatient,
  callAppointment,
  callNext,
  setStatus,
  removeAppointment
} from "./queue-service.js";

const routes = new Hono();

const readJson = (c) => c.req.json().catch(() => ({}));

routes.get("/state", async (c) => c.json(await getState()));

routes.post("/register", async (c) => c.json(await registerPatient(await readJson(c)), 201));

routes.post("/call-next", async (c) => c.json(await callNext()));

routes.post("/:id/call", async (c) => c.json(await callAppointment(c.req.param("id"))));

routes.put("/:id/status", async (c) => {
  const { status } = await readJson(c);
  return c.json(await setStatus(c.req.param("id"), status));
});

routes.delete("/:id", async (c) => c.json(await removeAppointment(c.req.param("id"))));

export default routes;
