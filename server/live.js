// WebSocket hub at /ws.
//
// Two kinds of screen connect:
//   /ws?role=display   waiting-room screens: public view only (no mobile numbers)
//   /ws?role=doctor    doctor desks: full state (needs the desk PIN if one is set)
//
// - On connect: send the current state, so a refreshed screen recovers at once.
// - On every change: send the new state to every connected screen.
// Message shape: { type: "state", event, ...state }. `event` is null on connect,
// so a reconnecting display never replays an announcement.

import { WebSocketServer, WebSocket } from "ws";
import { getState, toDisplayState, toDisplayEvent, queueEvents } from "./queue-service.js";
import { hasDeskAccess } from "./desk-access.js";

const HEARTBEAT_MS = 25_000;

const messageFor = (role, state, event) =>
  JSON.stringify(
    role === "doctor"
      ? { type: "state", event, ...state }
      : { type: "state", event: toDisplayEvent(event), ...toDisplayState(state) }
  );

export function attachLive(httpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  // Heartbeat: hosting proxies close idle sockets, and a display can sit idle
  // for hours. A socket that misses a pong is dropped; the browser reconnects.
  const heartbeat = setInterval(() => {
    for (const client of wss.clients) {
      if (client.isAlive === false) {
        client.terminate();
        continue;
      }
      client.isAlive = false;
      client.ping();
    }
  }, HEARTBEAT_MS);
  wss.on("close", () => clearInterval(heartbeat));

  wss.on("connection", async (socket, req) => {
    const params = new URL(req.url, "http://localhost").searchParams;
    socket.role = params.get("role") === "doctor" ? "doctor" : "display";
    if (socket.role === "doctor" && !hasDeskAccess(params.get("pin"))) {
      socket.close(4401, "Desk PIN required");
      return;
    }

    socket.isAlive = true;
    socket.on("pong", () => (socket.isAlive = true));
    try {
      socket.send(messageFor(socket.role, await getState(), null));
    } catch (err) {
      console.error("Could not send initial state:", err.message);
    }
  });

  queueEvents.on("change", async (event) => {
    try {
      const state = await getState();
      const messages = { doctor: messageFor("doctor", state, event), display: messageFor("display", state, event) };
      for (const client of wss.clients) {
        if (client.readyState === WebSocket.OPEN && client.role) client.send(messages[client.role]);
      }
    } catch (err) {
      console.error("Broadcast failed:", err.message);
    }
  });

  return wss;
}
