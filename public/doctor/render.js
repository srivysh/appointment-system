// Turns the server state into HTML for the doctor screen.

import { formatNo, formatTime, escapeHtml, statusClass } from "/shared/format.js";

const STATUSES = ["Waiting", "Called", "Completed"];

const statusSelect = (a) => `
  <select data-action="status" data-id="${a.id}" aria-label="Status of appointment ${a.appointmentNo}">
    ${STATUSES.map((s) => `<option ${s === a.status ? "selected" : ""}>${s}</option>`).join("")}
  </select>`;

const row = (a) => `
  <tr class="is-${a.status.toLowerCase()}">
    <td class="no">${formatNo(a.appointmentNo)}</td>
    <td>${escapeHtml(a.patientName)}</td>
    <td>${escapeHtml(a.mobileNumber)}</td>
    <td>${formatTime(a.createdAt)}</td>
    <td><span class="${statusClass(a.status)}">${a.status}</span></td>
    <td><div class="actions">
      <button type="button" data-action="call" data-id="${a.id}">${a.status === "Waiting" ? "Call" : "Call again"}</button>
      ${statusSelect(a)}
      <button type="button" class="danger" data-action="delete" data-id="${a.id}" data-no="${a.appointmentNo}">Delete</button>
    </div></td>
  </tr>`;

export function renderState({ appointments, current }) {
  document.getElementById("rows").innerHTML = appointments.map(row).join("");
  document.getElementById("empty").hidden = appointments.length > 0;

  const currentEl = document.getElementById("current");
  currentEl.innerHTML = current
    ? `<span class="current-no">${formatNo(current.appointmentNo)}</span>
       <span>
         <span class="current-name">${escapeHtml(current.patientName)}</span><br>
         <span class="${statusClass(current.status)}">${current.status}</span>
         <span class="muted">called at ${formatTime(current.calledAt)}</span>
       </span>`
    : `<span class="muted">No one has been called yet.</span>`;

  const completeBtn = document.getElementById("complete-current");
  completeBtn.disabled = !current || current.status !== "Called";
  completeBtn.dataset.id = current?.id ?? "";

  const waiting = appointments.filter((a) => a.status === "Waiting").length;
  const done = appointments.filter((a) => a.status === "Completed").length;
  document.getElementById("counts").textContent =
    `${waiting} waiting · ${done} completed · ${appointments.length} total`;
}

export function showMessage(text, kind = "ok") {
  const el = document.getElementById("form-message");
  el.textContent = text;
  el.className = `message ${kind}`;
}
