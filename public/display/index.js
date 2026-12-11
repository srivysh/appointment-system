// Display screen wiring. The current appointment arrives over the WebSocket
// as soon as it connects, so a refreshed screen recovers by itself.

import { bindEvents } from "/vendor/dom-primitive-bindings/index.js";
import { connectLive } from "/shared/live.js";
import bindings from "./bindings.json" with { type: "json" };
import wsBindings from "./ws-bindings.json" with { type: "json" };
import { domActions, wsActions } from "./actions.js";
import { renderSoundButton, renderFullscreenButton, renderClock } from "./render.js";

bindEvents("display-app", bindings, domActions);
connectLive(wsBindings, wsActions, { role: "display" });

renderSoundButton();
renderClock();
setInterval(renderClock, 15_000);
document.addEventListener("fullscreenchange", renderFullscreenButton); // Esc also leaves full screen
