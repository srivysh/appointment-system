// WebSocket hub at /ws.
// - On connect: send the full state, so a refreshed display recovers at once.
// - On every change: send the full state to every connected screen
//   (any number of doctor and display screens).
// Message shape: { type: "state", event, appointments, current }

import { WebSocketServer, WebSocket } from "ws";
import { getState, queueEvents } from "./queue-service.js";

export function attachLive(httpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  const message = async (event = null) => JSON.stringify({ type: "state", event, ...(await getState()) });

  // Heartbeat: ping every 25 s. Hosting proxies close idle sockets, and a
  // display can sit idle for a long time; a socket that misses a pong is dropped
  // (the browser then reconnects on its own).
  const heartbeat = setInterval(() => {
    for (const client of wss.clients) {
      if (client.isAlive === false) {
        client.terminate();
        continue;
      }
      client.isAlive = false;
      client.ping();
    }
  }, 25_000);
  wss.on("close", () => clearInterval(heartbeat));

  wss.on("connection", async (socket) => {
    socket.isAlive = true;
    socket.on("pong", () => (socket.isAlive = true));
    try {
      socket.send(await message());
    } catch (err) {
      console.error("Could not send initial state:", err.message);
    }
  });

  queueEvents.on("change", async (event) => {
    try {
      const payload = await message(event);
      for (const client of wss.clients) {
        if (client.readyState === WebSocket.OPEN) client.send(payload);
      }
    } catch (err) {
      console.error("Broadcast failed:", err.message);
    }
  });

  return wss;
}
