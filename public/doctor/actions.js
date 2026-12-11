// Behaviour for the doctor screen.
// DOM actions are wired by dom-primitive-bindings (bindings.json),
// socket actions by ws-primitive-bindings (ws-bindings.json).

import { api } from "/shared/api.js";
import { setConnection } from "/shared/live.js";
import { formatNo } from "/shared/format.js";
import { renderState, showMessage, printToken } from "./render.js";

// The last state from the server, and what the table is filtered to.
let lastState = null;
const view = { query: "", status: "All" };

const draw = () => lastState && renderState(lastState, view);

export async function refresh() {
  lastState = await api("/state");
  draw();
}

// Run a request, then redraw. The WebSocket also pushes the new state,
// but refreshing here keeps this screen correct even if the socket is down.
async function run(request) {
  try {
    await request();
    await refresh();
  } catch (err) {
    showMessage(err.message, "error");
  }
}

const findAppointment = (id) => lastState?.appointments.find((a) => String(a.id) === String(id));

export const domActions = {
  onSubmit: async (event) => {
    const form = event.target.closest("#register-form");
    if (!form) return;
    event.preventDefault();

    const { name, mobile } = Object.fromEntries(new FormData(form));
    try {
      const created = await api("/register", { method: "POST", body: { name, mobile } });
      form.reset();
      form.elements.name.focus();
      await refresh();
      showMessage(
        `Registered ${created.patientName} — appointment number ${formatNo(created.appointmentNo)}.`,
        "ok",
        created.id
      );
    } catch (err) {
      showMessage(err.message, "error");
    }
  },

  onClick: (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const { action, id, no, status } = button.dataset;

    if (action === "call") run(() => api(`/${id}/call`, { method: "POST" }));
    if (action === "call-next") run(() => api("/call-next", { method: "POST" }));
    if (action === "complete-current" && id) {
      run(() => api(`/${id}/status`, { method: "PUT", body: { status: "Completed" } }));
    }
    if (action === "delete" && confirm(`Delete appointment ${formatNo(no)}?`)) {
      run(() => api(`/${id}`, { method: "DELETE" }));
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

  onChange: (event) => {
    const select = event.target.closest('select[data-action="status"]');
    if (!select) return;
    run(() => api(`/${select.dataset.id}/status`, { method: "PUT", body: { status: select.value } }));
  },

  // Typing in the search box filters the table straight away.
  onInput: (event) => {
    if (event.target.id !== "search") return;
    view.query = event.target.value;
    draw();
  }
};

export const wsActions = {
  onOpen: () => setConnection(true),
  onState: (payload) => {
    lastState = payload;
    draw();
  },
  onClose: () => setConnection(false)
};
