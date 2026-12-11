// Business rules: appointment numbers, calling, status changes and queue stats.
// Every change emits a "change" event; server/live.js pushes it to browsers.

import { EventEmitter } from "node:events";
import {
  HttpError,
  listAppointments,
  createAppointment,
  updateAppointment,
  deleteAppointment,
  withLock
} from "./appointments-store.js";

export const STATUSES = ["Waiting", "Called", "Completed"];
export const queueEvents = new EventEmitter();

// Used for wait estimates until real consultations have been timed.
export const DEFAULT_CONSULT_MIN = 10;
const RECENT_COUNT = 3;

const byNumber = (a, b) => a.appointmentNo - b.appointmentNo;
const now = () => new Date().toISOString();
const isActive = (a) => a.status === "Waiting" || a.status === "Called";

// ---------------------------------------------------------------- state

// The display shows the most recently called appointment, whatever its status now.
function findCurrent(appointments) {
  return appointments
    .filter((a) => a.calledAt)
    .reduce((latest, a) => (!latest || a.calledAt > latest.calledAt ? a : latest), null);
}

const minutesBetween = (from, to) => (new Date(to) - new Date(from)) / 60_000;
const average = (nums) => (nums.length ? nums.reduce((sum, n) => sum + n, 0) / nums.length : null);
const oneDecimal = (n) => (n === null ? null : Math.round(n * 10) / 10);

export function buildStats(appointments) {
  const count = (status) => appointments.filter((a) => a.status === status).length;
  // Wait = registered -> called. Consultation = called -> completed.
  const waits = appointments
    .filter((a) => a.calledAt)
    .map((a) => minutesBetween(a.createdAt, a.calledAt));
  const consults = appointments
    .filter((a) => a.calledAt && a.completedAt)
    .map((a) => minutesBetween(a.calledAt, a.completedAt));

  return {
    total: appointments.length,
    waiting: count("Waiting"),
    called: count("Called"),
    completed: count("Completed"),
    avgWaitMin: oneDecimal(average(waits)),
    avgConsultMin: oneDecimal(average(consults))
  };
}

// Each waiting patient gets their place in the queue and a rough wait:
// (patients ahead of them, including the one with the doctor) x average consultation.
function withEstimates(appointments, stats) {
  const perPatient = Math.max(1, stats.avgConsultMin ?? DEFAULT_CONSULT_MIN);
  const someoneWithDoctor = stats.called > 0 ? 1 : 0;
  let position = 0;

  return appointments.map((a) => {
    if (a.status !== "Waiting") return a;
    position += 1;
    const ahead = position - 1 + someoneWithDoctor;
    return { ...a, position, estimatedWaitMin: Math.round(ahead * perPatient) };
  });
}

export async function getState() {
  const sorted = (await listAppointments()).sort(byNumber);
  const stats = buildStats(sorted);
  const current = findCurrent(sorted);
  const recent = sorted
    .filter((a) => a.calledAt && a.id !== current?.id)
    .sort((a, b) => (a.calledAt < b.calledAt ? 1 : -1))
    .slice(0, RECENT_COUNT);

  return { appointments: withEstimates(sorted, stats), current, recent, stats };
}

// ---------------------------------------------------------------- registration

function validatePatient({ name, mobile } = {}) {
  const patientName = String(name ?? "").trim().replace(/\s+/g, " ");
  const mobileNumber = String(mobile ?? "").replace(/\s+/g, "");
  if (patientName.length < 2) throw new HttpError(400, "Enter the patient's name.");
  if (patientName.length > 60) throw new HttpError(400, "Patient name is too long (60 characters max).");
  if (!/^\d{10}$/.test(mobileNumber)) throw new HttpError(400, "Mobile number must be 10 digits.");
  return { patientName, mobileNumber };
}

export async function registerPatient(input) {
  const patient = validatePatient(input);
  return withLock(async () => {
    const all = await listAppointments();

    // One active appointment per mobile number: stops double registration.
    const existing = all.find((a) => isActive(a) && a.mobileNumber === patient.mobileNumber);
    if (existing) {
      const no = String(existing.appointmentNo).padStart(3, "0");
      throw new HttpError(409, `This mobile number is already in the queue (appointment ${no}).`);
    }

    const appointmentNo = all.reduce((max, a) => Math.max(max, a.appointmentNo ?? 0), 0) + 1;
    // The generated handler would use Date.now() as the id, which repeats if two
    // patients register in the same millisecond. Always pick a larger id.
    const id = all.reduce((max, a) => Math.max(max, Number(a.id) || 0), Date.now() - 1) + 1;
    const created = await createAppointment({
      id,
      appointmentNo,
      ...patient,
      status: "Waiting",
      createdAt: now(),
      calledAt: null,
      completedAt: null
    });
    queueEvents.emit("change", { kind: "registered", appointment: created });
    return created;
  });
}

// ---------------------------------------------------------------- calling

// Calling a patient finishes the one currently with the doctor.
async function callUnlocked(all, target) {
  for (const a of all) {
    if (a.status === "Called" && String(a.id) !== String(target.id)) {
      await updateAppointment(a.id, { status: "Completed", completedAt: now() });
    }
  }
  const called = await updateAppointment(target.id, {
    status: "Called",
    calledAt: now(),
    completedAt: null
  });
  queueEvents.emit("change", { kind: "called", appointment: called });
  return called;
}

export function callAppointment(id) {
  return withLock(async () => {
    const all = await listAppointments();
    const target = all.find((a) => String(a.id) === String(id));
    if (!target) throw new HttpError(404, "Appointment not found.");
    return callUnlocked(all, target);
  });
}

export function callNext() {
  return withLock(async () => {
    const all = await listAppointments();
    const next = all.filter((a) => a.status === "Waiting").sort(byNumber)[0];
    if (!next) throw new HttpError(409, "No patients are waiting.");
    return callUnlocked(all, next);
  });
}

// ---------------------------------------------------------------- status

export async function setStatus(id, status) {
  if (!STATUSES.includes(status)) {
    throw new HttpError(400, `Status must be one of: ${STATUSES.join(", ")}.`);
  }
  // Setting "Called" is the same as pressing Call: it updates the display.
  if (status === "Called") return callAppointment(id);

  const changes =
    status === "Completed"
      ? { status, completedAt: now() }
      : { status, calledAt: null, completedAt: null }; // back to Waiting = back in the queue

  return withLock(async () => {
    const updated = await updateAppointment(id, changes);
    queueEvents.emit("change", { kind: "status", appointment: updated });
    return updated;
  });
}

export function removeAppointment(id) {
  return withLock(async () => {
    await deleteAppointment(id);
    queueEvents.emit("change", { kind: "deleted", id });
    return { deleted: true };
  });
}
