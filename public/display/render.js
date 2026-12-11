// Draws the display screen from the public state sent by the server:
// { current, upNext, waitingCount, recent }. It never receives mobile numbers.

import { formatNo, formatTime, formatWait, escapeHtml, statusClass } from "/shared/format.js";
import { isSoundReady, isSoundWanted } from "./sound.js";

const $ = (id) => document.getElementById(id);

function renderNow(current) {
  $("now").classList.toggle("is-idle", !current);
  if (current) {
    $("now-number").textContent = formatNo(current.appointmentNo);
    $("now-name").textContent = current.patientName;
    $("now-status").className = statusClass(current.status);
    $("now-status").textContent = current.status === "Called" ? "Please proceed to the doctor" : current.status;
    $("now-time").textContent = `Called at ${formatTime(current.calledAt)}`;
  } else {
    $("now-number").textContent = "– – –";
    $("now-name").textContent = "Please wait for your number";
    $("now-status").className = "";
    $("now-status").textContent = "";
    $("now-time").textContent = "Numbers are called in order. Listen for the chime.";
  }
}

const listItem = (no, name, right) =>
  `<li><b>${formatNo(no)}</b><span class="who">${escapeHtml(name)}</span><span class="eta">${right}</span></li>`;

function renderUpNext(upNext, waitingCount) {
  $("up-next").innerHTML =
    upNext.map((a) => listItem(a.appointmentNo, a.name, formatWait(a.estimatedWaitMin))).join("") ||
    `<li class="none">No one waiting</li>`;
  const more = waitingCount - upNext.length;
  $("waiting-count").textContent = more > 0 ? `+${more} more waiting` : "";
}

// Helps a patient who missed their call: their number stays visible here.
function renderRecent(recent) {
  $("recent").innerHTML =
    recent.map((a) => listItem(a.appointmentNo, a.name, formatTime(a.calledAt))).join("") ||
    `<li class="none">None yet</li>`;
}

export function renderState({ current, upNext = [], waitingCount = 0, recent = [] }) {
  renderNow(current);
  renderUpNext(upNext, waitingCount);
  renderRecent(recent);
}

export function flash() {
  const card = $("now");
  card.classList.remove("flash");
  void card.offsetWidth; // restart the CSS animation
  card.classList.add("flash");
}

// Three states: off / on but waiting for a click (after a reload) / on.
export function renderSoundButton() {
  const btn = $("sound-btn");
  const ready = isSoundReady();
  const needsClick = isSoundWanted() && !ready;
  btn.setAttribute("aria-pressed", String(ready));
  btn.dataset.state = ready ? "on" : needsClick ? "pending" : "off";
  btn.textContent = ready ? "🔔 Sound on" : needsClick ? "🔈 Click to activate sound" : "🔇 Sound off: click to turn on";
}

export function renderFullscreenButton() {
  $("fullscreen-btn").textContent = document.fullscreenElement ? "Exit full screen" : "⛶ Full screen";
}

export function renderClock() {
  const now = new Date();
  const el = $("clock");
  el.dateTime = now.toISOString();
  el.textContent = now.toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
