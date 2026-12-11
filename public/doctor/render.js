// Turns the server state into HTML for the doctor screen.

import {
  formatNo,
  formatTime,
  formatWait,
  formatMinutes,
  escapeHtml,
  statusClass
} from "/shared/format.js";

const STATUSES = ["Waiting", "Called", "Completed"];
const FILTERS = ["All", ...STATUSES];

const $ = (id) => document.getElementById(id);

// ------------------------------------------------------------ table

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
    <td class="wait">${a.status === "Waiting" ? formatWait(a.estimatedWaitMin) : ""}</td>
    <td><div class="actions">
      <button type="button" data-action="call" data-id="${a.id}">${a.status === "Waiting" ? "Call" : "Call again"}</button>
      ${statusSelect(a)}
      <button type="button" data-action="print-token" data-id="${a.id}" title="Print a token slip for the patient">Token</button>
      <button type="button" class="danger" data-action="delete" data-id="${a.id}" data-no="${a.appointmentNo}">Delete</button>
    </div></td>
  </tr>`;

// Search matches the name, the mobile number or the appointment number.
function matches(a, { query, status }) {
  if (status !== "All" && a.status !== status) return false;
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    a.patientName.toLowerCase().includes(q) ||
    a.mobileNumber.includes(q) ||
    formatNo(a.appointmentNo) === q.padStart(3, "0")
  );
}

function renderTable(appointments, view) {
  const shown = appointments.filter((a) => matches(a, view));
  $("rows").innerHTML = shown.map(row).join("");

  const empty = $("empty");
  empty.hidden = shown.length > 0;
  empty.textContent = appointments.length
    ? "No appointments match this search."
    : "No appointments yet. Register a patient to begin.";

  const count = (s) => (s === "All" ? appointments.length : appointments.filter((a) => a.status === s).length);
  $("filters").innerHTML = FILTERS.map(
    (s) => `<button type="button" data-action="filter" data-status="${s}" aria-pressed="${s === view.status}">${s} <span class="count">${count(s)}</span></button>`
  ).join("");
}

// ------------------------------------------------------------ current + stats

function renderCurrent(current, appointments) {
  $("current").innerHTML = current
    ? `<span class="current-no">${formatNo(current.appointmentNo)}</span>
       <span>
         <span class="current-name">${escapeHtml(current.patientName)}</span><br>
         <span class="${statusClass(current.status)}">${current.status}</span>
         <span class="muted">called at ${formatTime(current.calledAt)}</span>
       </span>`
    : `<span class="muted">No one has been called yet.</span>`;

  const completeBtn = $("complete-current");
  completeBtn.disabled = !current || current.status !== "Called";
  completeBtn.dataset.id = current?.id ?? "";

  const next = appointments.find((a) => a.status === "Waiting");
  $("next-hint").textContent = next
    ? `Next in line: ${formatNo(next.appointmentNo)} · ${next.patientName}`
    : "Nobody is waiting.";
}

function renderStats(stats) {
  $("stat-waiting").textContent = stats.waiting;
  $("stat-completed").textContent = stats.completed;
  $("stat-total").textContent = stats.total;
  $("stat-wait").textContent = formatMinutes(stats.avgWaitMin);
  $("stat-consult").textContent = formatMinutes(stats.avgConsultMin);
}

export function renderState({ appointments, current, stats }, view) {
  renderTable(appointments, view);
  renderCurrent(current, appointments);
  renderStats(stats);
}

// ------------------------------------------------------------ messages + token

export function showMessage(text, kind = "ok", printId = null) {
  const el = $("form-message");
  el.className = `message ${kind}`;
  el.innerHTML = escapeHtml(text) + (printId
    ? ` <button type="button" class="link" data-action="print-token" data-id="${printId}">Print token slip</button>`
    : "");
}

// Fills the hidden slip and opens the browser's print dialog.
export function printToken(a) {
  $("token-slip").innerHTML = `
    <p class="token-title">Appointment token</p>
    <p class="token-no">${formatNo(a.appointmentNo)}</p>
    <p class="token-name">${escapeHtml(a.patientName)}</p>
    <p>Registered ${new Date(a.createdAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</p>
    ${a.status === "Waiting" && a.position
      ? `<p>Position in queue: <b>${a.position}</b> · Estimated wait: <b>${formatWait(a.estimatedWaitMin)}</b></p>`
      : ""}
    <p class="token-foot">Please wait until your number appears on the display screen.</p>`;
  window.print();
}
