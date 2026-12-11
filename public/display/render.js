// Draws the display screen from the server state.

import { formatNo, formatTime, formatWait, escapeHtml, statusClass } from "/shared/format.js";

const UP_NEXT_COUNT = 5;
const $ = (id) => document.getElementById(id);

function renderNow(current) {
  if (current) {
    $("now-number").textContent = formatNo(current.appointmentNo);
    $("now-name").textContent = current.patientName;
    $("now-status").className = statusClass(current.status);
    $("now-status").textContent = current.status;
    $("now-time").textContent = `Called at ${formatTime(current.calledAt)}`;
  } else {
    $("now-number").textContent = "---";
    $("now-name").textContent = "Please wait to be called";
    $("now-status").className = "";
    $("now-status").textContent = "";
    $("now-time").textContent = "";
  }
}

function renderUpNext(appointments) {
  const waiting = appointments.filter((a) => a.status === "Waiting");
  $("up-next").innerHTML = waiting
    .slice(0, UP_NEXT_COUNT)
    .map((a) => `<li><b>${formatNo(a.appointmentNo)}</b><span class="who">${escapeHtml(a.patientName)}</span>
      <span class="eta">${formatWait(a.estimatedWaitMin)}</span></li>`)
    .join("") || `<li class="none"><span>No one waiting</span></li>`;
  $("waiting-count").textContent =
    waiting.length > UP_NEXT_COUNT ? `+${waiting.length - UP_NEXT_COUNT} more waiting` : "";
}

// Helps a patient who missed their call: their number stays visible here.
function renderRecent(recent = []) {
  $("recent").innerHTML = recent
    .map((a) => `<li><b>${formatNo(a.appointmentNo)}</b><span class="who">${escapeHtml(a.patientName)}</span>
      <span class="eta">${formatTime(a.calledAt)}</span></li>`)
    .join("") || `<li class="none"><span>—</span></li>`;
}

export function renderState({ appointments, current, recent }) {
  renderNow(current);
  renderUpNext(appointments);
  renderRecent(recent);
}

export function flash() {
  const card = $("now");
  card.classList.remove("flash");
  void card.offsetWidth; // restart the CSS animation
  card.classList.add("flash");
}

export function renderSoundButton(on) {
  const btn = $("sound-btn");
  btn.setAttribute("aria-pressed", String(on));
  btn.textContent = on ? "🔔 Sound on" : "🔇 Sound off — click to enable";
}

export function renderClock() {
  const now = new Date();
  const el = $("clock");
  el.dateTime = now.toISOString();
  el.textContent = now.toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
