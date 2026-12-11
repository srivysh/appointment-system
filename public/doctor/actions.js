// Behaviour for the doctor screen.
// DOM actions are wired by dom-primitive-bindings (bindings.json),
// socket actions by ws-primitive-bindings (ws-bindings.json).

import { api } from "/shared/api.js";
import { setConnection } from "/shared/live.js";
import { formatNo } from "/shared/format.js";
import { renderState, showMessage } from "./render.js";

export async function refresh() {
  renderState(await api("/state"));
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

export const domActions = {
  onSubmit: async (event) => {
    const form = event.target.closest("#register-form");
    if (!form) return;
    event.preventDefault();

    const { name, mobile } = Object.fromEntries(new FormData(form));
    try {
      const created = await api("/register", { method: "POST", body: { name, mobile } });
      showMessage(`Registered ${created.patientName} — appointment number ${formatNo(created.appointmentNo)}.`);
      form.reset();
      form.elements.name.focus();
      await refresh();
    } catch (err) {
      showMessage(err.message, "error");
    }
  },

  onClick: (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const { action, id, no } = button.dataset;

    if (action === "call") run(() => api(`/${id}/call`, { method: "POST" }));
    if (action === "call-next") run(() => api("/call-next", { method: "POST" }));
    if (action === "complete-current" && id) {
      run(() => api(`/${id}/status`, { method: "PUT", body: { status: "Completed" } }));
    }
    if (action === "delete" && confirm(`Delete appointment ${formatNo(no)}?`)) {
      run(() => api(`/${id}`, { method: "DELETE" }));
    }
  },

  onChange: (event) => {
    const select = event.target.closest('select[data-action="status"]');
    if (!select) return;
    run(() => api(`/${select.dataset.id}/status`, { method: "PUT", body: { status: select.value } }));
  }
};

export const wsActions = {
  onOpen: () => setConnection(true),
  onState: (payload) => renderState(payload),
  onClose: () => setConnection(false)
};
