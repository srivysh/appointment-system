// Draws the display screen from the server state.

import { formatNo, formatTime, escapeHtml, statusClass } from "/shared/format.js";

const UP_NEXT_COUNT = 5;

export function renderState({ appointments, current }) {
  const number = document.getElementById("now-number");
  const name = document.getElementById("now-name");
  const status = document.getElementById("now-status");
  const time = document.getElementById("now-time");

  if (current) {
    number.textContent = formatNo(current.appointmentNo);
    name.textContent = current.patientName;
    status.className = statusClass(current.status);
    status.textContent = current.status;
    time.textContent = `Called at ${formatTime(current.calledAt)}`;
  } else {
    number.textContent = "---";
    name.textContent = "Please wait to be called";
    status.className = "";
    status.textContent = "";
    time.textContent = "";
  }

  const waiting = appointments.filter((a) => a.status === "Waiting");
  document.getElementById("up-next").innerHTML = waiting
    .slice(0, UP_NEXT_COUNT)
    .map((a) => `<li><b>${formatNo(a.appointmentNo)}</b><span>${escapeHtml(a.patientName)}</span></li>`)
    .join("") || `<li><span>No one waiting</span></li>`;
  document.getElementById("waiting-count").textContent =
    waiting.length > UP_NEXT_COUNT ? `+${waiting.length - UP_NEXT_COUNT} more waiting` : "";
}

export function flash() {
  const card = document.getElementById("now");
  card.classList.remove("flash");
  void card.offsetWidth; // restart the CSS animation
  card.classList.add("flash");
}

export function renderSoundButton(on) {
  const btn = document.getElementById("sound-btn");
  btn.setAttribute("aria-pressed", String(on));
  btn.textContent = on ? "🔔 Sound on" : "🔇 Sound off — click to enable";
}
