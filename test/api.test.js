// HTTP API: status codes and error messages, read-only raw CRUD, desk PIN.
// Uses the real Hono app (app.request), on isolated data.

import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { useIsolatedData } from "./helpers.js";

const data = useIsolatedData();
const { createApp } = await import("../server/app.js");
const app = createApp();

beforeEach(() => {
  data.reset();
  delete process.env.DESK_PIN;
});
after(() => {
  delete process.env.DESK_PIN;
  data.cleanup();
});

const json = (method, body, headers = {}) => ({
  method,
  headers: { "content-type": "application/json", ...headers },
  body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body)
});
const call = async (path, init) => {
  const res = await app.request(path, init);
  return { status: res.status, body: await res.json().catch(() => null) };
};
const register = (name, mobile) => call("/api/queue/register", json("POST", { name, mobile }));

test("health check", async () => {
  assert.deepEqual(await call("/health"), { status: 200, body: { ok: true } });
});

test("register returns 201 with the appointment", async () => {
  const res = await register("Asha Rao", "9876543210");
  assert.equal(res.status, 201);
  assert.equal(res.body.appointmentNo, 1);
  assert.equal(res.body.status, "Waiting");
});

test("bad input returns 400 with a readable message", async () => {
  const res = await register("Asha", "123");
  assert.equal(res.status, 400);
  assert.equal(res.body.error, "Mobile number must be exactly 10 digits.");

  const broken = await call("/api/queue/register", json("POST", "{not json"));
  assert.equal(broken.status, 400);
});

test("queue errors: 409 empty queue, 404 unknown id, 400 unknown status, 409 invalid transition", async () => {
  assert.equal((await call("/api/queue/call-next", json("POST"))).status, 409);
  assert.equal((await call("/api/queue/123/call", json("POST"))).status, 404);

  const { body: a } = await register("Asha", "9000000001");
  assert.equal((await call(`/api/queue/${a.id}/status`, json("PUT", { status: "Done" }))).status, 400);
  const invalid = await call(`/api/queue/${a.id}/status`, json("PUT", { status: "Completed" }));
  assert.equal(invalid.status, 409);
  assert.match(invalid.body.error, /Waiting; it cannot be set to Completed/);
});

test("full workflow over HTTP: register, call next, complete", async () => {
  const { body: a } = await register("Asha", "9000000001");
  assert.equal((await call("/api/queue/call-next", json("POST"))).body.status, "Called");
  assert.equal((await call(`/api/queue/${a.id}/status`, json("PUT", { status: "Completed" }))).body.status, "Completed");

  const state = (await call("/api/queue/state")).body;
  assert.equal(state.current.appointmentNo, 1);
  assert.equal(state.current.status, "Completed");
  assert.equal(state.stats.completed, 1);
});

test("the generated CRUD is read-only from outside", async () => {
  await register("Asha", "9000000001");

  const list = await call("/api/v1/appointments");
  assert.equal(list.status, 200);
  assert.equal(list.body.length, 1);

  for (const [method, path] of [["POST", "/api/v1/appointments"], ["PUT", `/api/v1/appointments/${list.body[0].id}`], ["DELETE", `/api/v1/appointments/${list.body[0].id}`]]) {
    const res = await call(path, json(method, { status: "Called" }));
    assert.equal(res.status, 405, `${method} ${path}`);
  }
  assert.equal(data.readData()[0].status, "Waiting", "nothing changed");
});

test("with DESK_PIN set, desk data needs the PIN but the pages and display do not", async () => {
  process.env.DESK_PIN = "4321";

  assert.equal((await call("/api/queue/state")).status, 401);
  assert.equal((await call("/api/v1/appointments")).status, 401);
  assert.equal((await call("/fs/file-sync")).status, 401);
  assert.equal((await call("/api/queue/state", { headers: { "x-desk-pin": "0000" } })).status, 401);
  assert.equal((await call("/api/queue/state", { headers: { "x-desk-pin": "4321" } })).status, 200);
  assert.equal((await register("Asha", "9000000001")).status, 401);

  assert.equal((await app.request("/display/")).status, 200);
  assert.equal((await app.request("/doctor/")).status, 200);
});

test("static pages and the KeshavSoft browser libraries are served", async () => {
  for (const path of ["/", "/doctor/", "/display/", "/vendor/dom-primitive-bindings/index.js", "/vendor/ws-primitive-bindings/index.js"]) {
    assert.equal((await app.request(path)).status, 200, path);
  }
});
