// Business rules: appointment numbers, calling and status changes.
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

const byNumber = (a, b) => a.appointmentNo - b.appointmentNo;

// The display shows the most recently called appointment, whatever its status now.
function findCurrent(appointments) {
  return appointments
    .filter((a) => a.calledAt)
    .reduce((latest, a) => (!latest || a.calledAt > latest.calledAt ? a : latest), null);
}

export async function getState() {
  const appointments = (await listAppointments()).sort(byNumber);
  return { appointments, current: findCurrent(appointments) };
}

function validatePatient({ name, mobile } = {}) {
  const patientName = String(name ?? "").trim();
  const mobileNumber = String(mobile ?? "").replace(/\s+/g, "");
  if (patientName.length < 2) throw new HttpError(400, "Enter the patient's name.");
  if (!/^\d{10}$/.test(mobileNumber)) throw new HttpError(400, "Mobile number must be 10 digits.");
  return { patientName, mobileNumber };
}

export function registerPatient(input) {
  const patient = validatePatient(input);
  return withLock(async () => {
    const all = await listAppointments();
    const appointmentNo = all.reduce((max, a) => Math.max(max, a.appointmentNo ?? 0), 0) + 1;
    const created = await createAppointment({
      appointmentNo,
      ...patient,
      status: "Waiting",
      createdAt: new Date().toISOString(),
      calledAt: null
    });
    queueEvents.emit("change", { kind: "registered", appointment: created });
    return created;
  });
}

// Calling a patient finishes the one currently with the doctor.
async function callUnlocked(all, target) {
  for (const a of all) {
    if (a.status === "Called" && String(a.id) !== String(target.id)) {
      await updateAppointment(a.id, { status: "Completed" });
    }
  }
  const called = await updateAppointment(target.id, {
    status: "Called",
    calledAt: new Date().toISOString()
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

export function setStatus(id, status) {
  if (!STATUSES.includes(status)) {
    throw new HttpError(400, `Status must be one of: ${STATUSES.join(", ")}.`);
  }
  // Setting "Called" is the same as pressing Call: it updates the display.
  if (status === "Called") return callAppointment(id);

  return withLock(async () => {
    const updated = await updateAppointment(id, { status });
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
