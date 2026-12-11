// Behaviour for the doctor screen.
// DOM actions are wired by dom-primitive-bindings (bindings.json),
// socket actions by ws-primitive-bindings (ws-bindings.json).

import { api } from "/shared/api.js";
import { setConnection } from "/shared/live.js";
import { formatNo } from "/shared/format.js";
import { renderState, showMessage, showBanner, setRegistering, printToken } from "./render.js";

// The last state from the server, and what the table is filtered to.
let lastState = null;
const view = { query: "", status: "All" };

const draw = () => lastState && renderState(lastState, view);

function applyState(state) {
  lastState = state;
  showBanner(null);
  draw();
}

export async function refresh() {
  try {
    applyState(await api("/state"));
  } catch (err) {
    showBanner(`Could not load appointments: ${err.message} The page will update when the connection is back.`);
  }
}

// Run a request, then redraw. The clicked button is disabled meanwhile, so a
// double click cannot send it twice. The WebSocket also pushes the new state;
// refreshing here keeps this screen right even if the socket is down.
async function run(button, request) {
  button.disabled = true;
  try {
    await request();
    await refresh();
  } catch (err) {
    showMessage(err.message, "error");
    button.disabled = false;
  }
}

const setStatus = (id, status) => api(`/${id}/status`, { method: "PUT", body: { status } });
const findAppointment = (id) => lastState?.appointments.find((a) => String(a.id) === String(id));

export const domActions = {
  onSubmit: async (event) => {
    const form = event.target.closest("#register-form");
    if (!form) return;
    event.preventDefault();

    const { name, mobile } = Object.fromEntries(new FormData(form));
    setRegistering(true);
    try {
      const created = await api("/register", { method: "POST", body: { name, mobile } });
      form.reset();
      form.elements.name.focus();
      await refresh();
      showMessage(`Registered ${created.patientName}: appointment number ${formatNo(created.appointmentNo)}.`, "ok", created.id);
    } catch (err) {
      showMessage(err.message, "error");
    } finally {
      setRegistering(false);
    }
  },

  onClick: (event) => {
    const btn = event.target.closest("button[data-action]");
    if (!btn) return;
    const { action, id, no, status } = btn.dataset;

    if (action === "call-next") run(btn, () => api("/call-next", { method: "POST" }));
    if (action === "call") run(btn, () => api(`/${id}/call`, { method: "POST" }));
    if (action === "complete" || (action === "complete-current" && id)) run(btn, () => setStatus(id, "Completed"));
    if (action === "requeue") run(btn, () => setStatus(id, "Waiting"));
    if (action === "delete" && confirm(`Delete appointment ${formatNo(no)}? This cannot be undone.`)) {
      run(btn, () => api(`/${id}`, { method: "DELETE" }));
    }
    if (action === "filter") {
      view.status = status;
      draw();
    }
    if (action === "print-token") {
      const appointment = findAppointment(id);
      if (appointment) printToken(appointment);
    }
  },

  // Typing in the search box filters the table straight away.
  onInput: (event) => {
    if (event.target.id !== "search") return;
    view.query = event.target.value;
    draw();
  }
};

export const wsActions = {
  onOpen: () => setConnection("live"),
  onState: (payload) => applyState(payload),
  onClose: () => setConnection("reconnecting")
};
