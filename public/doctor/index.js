// Doctor screen wiring: one bindEvents call for the page, one socket for live updates.

import { bindEvents } from "/vendor/dom-primitive-bindings/index.js";
import { connectLive } from "/shared/live.js";
import bindings from "./bindings.json" with { type: "json" };
import wsBindings from "./ws-bindings.json" with { type: "json" };
import { domActions, wsActions, refresh } from "./actions.js";

bindEvents("doctor-app", bindings, domActions);
connectLive(wsBindings, wsActions);
refresh();
