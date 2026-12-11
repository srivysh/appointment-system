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

  wss.on("connection", async (socket) => {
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
