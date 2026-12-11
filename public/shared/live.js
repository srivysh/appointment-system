// Opens the WebSocket to /ws and wires it with KeshavSoft ws-primitive-bindings.
// ws-bindings.json decides which action runs for each socket event / message type.
// If the connection drops, a new socket is opened (1 s, 2 s, 4 s … up to 10 s)
// and bound again; the server then sends the full state, so nothing is missed.

import { bindWs } from "/vendor/ws-primitive-bindings/index.js";

const MAX_RETRY_MS = 10_000;

export function connectLive(bindings, actions, { role, pin = () => "" }) {
  let retryMs = 1000;

  const connect = () => {
    const url = new URL("/ws", location.href);
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    url.searchParams.set("role", role);
    if (pin()) url.searchParams.set("pin", pin());

    const socket = new WebSocket(url);
    bindWs(socket, bindings, actions);
    socket.addEventListener("open", () => (retryMs = 1000));
    socket.addEventListener("close", () => {
      setTimeout(connect, retryMs);
      retryMs = Math.min(retryMs * 2, MAX_RETRY_MS);
    });
  };

  setConnection("connecting");
  connect();
}

// Connection pill: "connecting" (first load), "live", "reconnecting".
const PILL_TEXT = { connecting: "Connecting…", live: "Live", reconnecting: "Reconnecting…" };

export function setConnection(status) {
  const pill = document.getElementById("conn");
  if (!pill) return;
  pill.textContent = PILL_TEXT[status];
  pill.dataset.status = status;
}
