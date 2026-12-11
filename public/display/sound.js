// Notification sound (Web Audio chime) + spoken announcement (Speech Synthesis).
// Browsers block audio until the user interacts with the page, so the display
// has a button that turns sound on. The choice is remembered in localStorage.

const KEY = "display-sound";
let audioCtx = null;

export const isSoundOn = () => localStorage.getItem(KEY) === "on";

export function setSound(on) {
  localStorage.setItem(KEY, on ? "on" : "off");
  if (on) {
    audioCtx ??= new AudioContext();
    audioCtx.resume();
  }
}

function tone(freq, start, duration) {
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.4, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(start);
  osc.stop(start + duration);
}

function chime() {
  audioCtx ??= new AudioContext();
  audioCtx.resume();
  const t = audioCtx.currentTime;
  tone(880, t, 0.6);       // ding
  tone(659.25, t + 0.45, 0.9); // dong
}

function speak(text) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.9;
  speechSynthesis.speak(utterance);
}

export function announce(appointment) {
  if (!isSoundOn()) return;
  chime();
  setTimeout(() => {
    speak(`Appointment number ${appointment.appointmentNo}. ${appointment.patientName}, please proceed to the doctor.`);
  }, 1300);
}
