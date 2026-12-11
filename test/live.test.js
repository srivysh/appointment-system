// WebSocket behaviour with a real server on a random port and real clients:
// multiple screens, privacy of the display feed, refresh/reconnect recovery,
// recovery after a server restart, and the desk PIN.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { WebSocket } from "ws";
import { serve } from "@hono/node-server";
import { useIsolatedData } from "./helpers.js";

const data = useIsolatedData();
data.reset();
const { createApp } = await import("../server/app.js");
const { attachLive } = await import("../server/live.js");
const svc = await import("../server/queue-service.js");

let running = null;

async function startServer() {
  const server = serve({ fetch: createApp().fetch, port: 0, hostname: "127.0.0.1" });
  await once(server, "listening");
  const wss = attachLive(server);
  return { server, wss, port: server.address().port };
}

async function stopServer({ server, wss }) {
  for (const client of wss.clients) client.terminate();
  await new Promise((r) => wss.close(r));
  await new Promise((r) => server.close(r));
}

// A test client that queues incoming messages so tests can await them in order.
async function connect(query) {
  const socket = new WebSocket(`ws://127.0.0.1:${running.port}/ws?${query}`);
  const inbox = [];
  const waiting = [];
  socket.on("message", (raw) => {
    const msg = JSON.parse(raw);
    const resolve = waiting.shift();
    resolve ? resolve(msg) : inbox.push(msg);
  });
  const next = () =>
    inbox.length
      ? Promise.resolve(inbox.shift())
      : new Promise((resolve, reject) => {
          waiting.push(resolve);
          setTimeout(() => reject(new Error("no message within 3 s")), 3000);
        });
  const closed = once(socket, "close");
  await Promise.race([once(socket, "open"), closed]);
  return { socket, next, closed };
}

before(async () => {
  running = await startServer();
});
after(async () => {
  if (running) await stopServer(running);
  delete process.env.DESK_PIN;
  data.cleanup();
});

test("every screen gets the state on connect, then every change", async () => {
  const displayA = await connect("role=display");
  const displayB = await connect("role=display");
  const doctor = await connect("role=doctor");

  for (const client of [displayA, displayB, doctor]) {
    const snapshot = await client.next();
    assert.equal(snapshot.type, "state");
    assert.equal(snapshot.event, null, "snapshot is not an event, so no sound is replayed");
  }

  await svc.registerPatient({ name: "Asha Rao", mobile: "9876543210" });
  for (const client of [displayA, displayB, doctor]) {
    assert.equal((await client.next()).event.kind, "registered");
  }

  await svc.callNext();
  const [a, b, d] = await Promise.all([displayA.next(), displayB.next(), doctor.next()]);
  for (const msg of [a, b]) {
    assert.equal(msg.event.kind, "called");
    assert.equal(msg.current.appointmentNo, 1);
    assert.equal(msg.current.patientName, "Asha Rao");
  }
  assert.equal(d.current.status, "Called");

  for (const client of [displayA, displayB, doctor]) client.socket.close();
});

test("display messages never contain mobile numbers; doctor messages do", async () => {
  const display = await connect("role=display");
  const doctor = await connect("role=doctor");
  const fromDisplay = JSON.stringify(await display.next());
  const fromDoctor = JSON.stringify(await doctor.next());

  assert.doesNotMatch(fromDisplay, /9876543210|mobileNumber/);
  assert.match(fromDoctor, /9876543210/);
  display.socket.close();
  doctor.socket.close();
});

test("a refreshed or reconnected display recovers the current appointment at once", async () => {
  const first = await connect("role=display");
  await first.next();
  first.socket.close();
  await first.closed;

  const again = await connect("role=display");
  const snapshot = await again.next();
  assert.equal(snapshot.event, null);
  assert.equal(snapshot.current.appointmentNo, 1);
  assert.equal(snapshot.current.status, "Called");
  again.socket.close();
});

test("after a server restart, screens reconnect to the same saved state", async () => {
  await stopServer(running);
  running = await startServer(); // new server process state, same JSON file

  const display = await connect("role=display");
  const snapshot = await display.next();
  assert.equal(snapshot.current.patientName, "Asha Rao");
  assert.equal(snapshot.current.status, "Called");
  display.socket.close();
});

test("with DESK_PIN set, a doctor socket needs the PIN; displays do not", async () => {
  process.env.DESK_PIN = "4321";
  try {
    const rejected = await connect("role=doctor&pin=0000");
    const [code] = await rejected.closed;
    assert.equal(code, 4401);

    const doctor = await connect("role=doctor&pin=4321");
    assert.equal((await doctor.next()).type, "state");
    doctor.socket.close();

    const display = await connect("role=display");
    assert.equal((await display.next()).type, "state");
    display.socket.close();
  } finally {
    delete process.env.DESK_PIN;
  }
});
