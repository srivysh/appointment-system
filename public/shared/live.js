// Opens the WebSocket to /ws and wires it with KeshavSoft ws-primitive-bindings.
// bindings.json decides which action runs for each socket event / message type.
// If the connection drops, a new socket is opened and bound again.

import { bindWs } from "/vendor/ws-primitive-bindings/index.js";

const RETRY_MS = 2000;

export function connectLive(bindings, actions) {
  const url = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`;

  const connect = () => {
    const socket = new WebSocket(url);
    bindWs(socket, bindings, actions);
    socket.addEventListener("close", () => setTimeout(connect, RETRY_MS));
  };

  connect();
}

export function setConnection(online) {
  const pill = document.getElementById("conn");
  if (!pill) return;
  pill.textContent = online ? "Live" : "Reconnecting…";
  pill.classList.toggle("online", online);
}
