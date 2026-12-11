// Notification sound (Web Audio chime) + spoken announcement (Speech Synthesis).
//
// Browsers only allow audio after the user interacts with the page. So:
//   - the choice "sound on/off" is remembered in localStorage;
//   - the audio itself is unlocked by a click (the sound button, or any click
//     on the page after a reload);
//   - isSoundReady() is true only when audio can really play.

const KEY = "display-sound";
let audioCtx = null;
let lastAnnounced = null;

export const isSoundWanted = () => localStorage.getItem(KEY) === "on";
export const isSoundReady = () => isSoundWanted() && audioCtx?.state === "running";

// Call from a click handler.
export async function enableSound() {
  localStorage.setItem(KEY, "on");
  audioCtx ??= new AudioContext();
  await audioCtx.resume();
}

export function disableSound() {
  localStorage.setItem(KEY, "off");
  if ("speechSynthesis" in window) speechSynthesis.cancel();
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
  const t = audioCtx.currentTime;
  tone(880, t, 0.6); //            ding
  tone(659.25, t + 0.45, 0.9); //  dong
}

function speak(text) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel(); // never queue up old announcements
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.9;
  speechSynthesis.speak(utterance);
}

// Each call (number + time it was called) is announced at most once, even if
// the same message arrives twice. "Call again" has a new time, so it repeats.
export function announce(appointment) {
  const key = `${appointment.appointmentNo}@${appointment.calledAt}`;
  if (key === lastAnnounced) return;
  lastAnnounced = key;
  if (!isSoundReady()) return;

  chime();
  setTimeout(() => {
    speak(`Appointment number ${appointment.appointmentNo}. ${appointment.patientName}, please proceed to the doctor.`);
  }, 1300);
}
