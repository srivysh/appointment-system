// Tests for the queue rules, run against the real KeshavSoft-generated CRUD
// and the real JSON file. The file's contents are saved before the tests and
// restored afterwards, so running `npm test` never loses saved appointments.
//
// Run: npm test

import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  registerPatient,
  callNext,
  callAppointment,
  setStatus,
  removeAppointment,
  getState,
  buildStats,
  queueEvents,
  DEFAULT_CONSULT_MIN
} from "../server/queue-service.js";

const dataFile = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../generated/data/appointments.json"
);
let saved = null;

before(() => {
  saved = fs.existsSync(dataFile) ? fs.readFileSync(dataFile, "utf8") : null;
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
});
beforeEach(() => fs.writeFileSync(dataFile, "[]\n"));
after(() => {
  if (saved === null) fs.rmSync(dataFile, { force: true });
  else fs.writeFileSync(dataFile, saved);
});

const register = (name, mobile) => registerPatient({ name, mobile });
const statusOf = async (no) => (await getState()).appointments.find((a) => a.appointmentNo === no).status;

// ------------------------------------------------------------ registration

test("registration gives sequential appointment numbers and saves to the JSON file", async () => {
  const a = await register("Asha Rao", "9876543210");
  const b = await register("Ravi Kumar", "9123456789");

  assert.equal(a.appointmentNo, 1);
  assert.equal(b.appointmentNo, 2);
  assert.equal(a.status, "Waiting");

  const onDisk = JSON.parse(fs.readFileSync(dataFile, "utf8"));
  assert.deepEqual(onDisk.map((r) => r.patientName), ["Asha Rao", "Ravi Kumar"]);
});

test("simultaneous registrations never share a number or an id", async () => {
  const created = await Promise.all(
    Array.from({ length: 8 }, (_, i) => register(`Patient ${i}`, `90000000${String(i).padStart(2, "0")}`))
  );
  const numbers = created.map((a) => a.appointmentNo).sort((x, y) => x - y);
  assert.deepEqual(numbers, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(new Set(created.map((a) => a.id)).size, 8);
});

test("invalid input is rejected with a 400 and a clear message", async () => {
  await assert.rejects(register("A", "9876543210"), { status: 400, message: /name/ });
  await assert.rejects(register("Asha", "12345"), { status: 400, message: /10 digits/ });
  await assert.rejects(register("Asha", "98765abcde"), { status: 400 });
  // Spaces in the mobile number are allowed and removed.
  const ok = await register("  Asha   Rao ", "98765 43210");
  assert.equal(ok.patientName, "Asha Rao");
  assert.equal(ok.mobileNumber, "9876543210");
});

test("the same mobile number cannot be in the queue twice", async () => {
  await register("Asha Rao", "9876543210");
  await assert.rejects(register("Asha R", "9876543210"), { status: 409, message: /001/ });

  // Once that visit is completed, the number can register again.
  await callNext();
  await setStatus((await getState()).current.id, "Completed");
  const again = await register("Asha Rao", "9876543210");
  assert.equal(again.appointmentNo, 2);
});

// ------------------------------------------------------------ calling

test("call next takes the lowest waiting number and completes the previous patient", async () => {
  await register("First", "9000000001");
  await register("Second", "9000000002");

  const one = await callNext();
  assert.equal(one.appointmentNo, 1);
  assert.equal(one.status, "Called");

  const two = await callNext();
  assert.equal(two.appointmentNo, 2);
  assert.equal(await statusOf(1), "Completed");

  const state = await getState();
  assert.equal(state.current.appointmentNo, 2);
  assert.ok(state.appointments[0].completedAt, "previous patient gets a completedAt time");
});

test("call next with nobody waiting returns 409", async () => {
  await assert.rejects(callNext(), { status: 409 });
});

test("calling a patient out of order works, and an unknown id returns 404", async () => {
  await register("First", "9000000001");
  const second = await register("Second", "9000000002");

  const called = await callAppointment(second.id);
  assert.equal(called.appointmentNo, 2);
  assert.equal(await statusOf(1), "Waiting");

  await assert.rejects(callAppointment(123), { status: 404 });
});

// ------------------------------------------------------------ status

test("status can only be Waiting, Called or Completed", async () => {
  const a = await register("Asha", "9000000001");
  await assert.rejects(async () => setStatus(a.id, "Cancelled"), { status: 400 });
});

test("setting Called acts like the Call button; setting Waiting puts the patient back in the queue", async () => {
  const a = await register("Asha", "9000000001");

  await setStatus(a.id, "Called");
  assert.equal((await getState()).current.appointmentNo, 1);

  await setStatus(a.id, "Waiting");
  const state = await getState();
  assert.equal(state.current, null);
  assert.equal(state.appointments[0].calledAt, null);
});

test("deleting an appointment removes it from the file", async () => {
  const a = await register("Asha", "9000000001");
  await removeAppointment(a.id);
  assert.equal((await getState()).appointments.length, 0);
  await assert.rejects(removeAppointment(a.id), { status: 404 });
});

// ------------------------------------------------------------ live events

test("every change emits an event for the live screens", async () => {
  const kinds = [];
  const listen = (e) => kinds.push(e.kind);
  queueEvents.on("change", listen);
  try {
    const a = await register("Asha", "9000000001");
    await callNext();
    await setStatus(a.id, "Completed");
    await removeAppointment(a.id);
  } finally {
    queueEvents.off("change", listen);
  }
  assert.deepEqual(kinds, ["registered", "called", "status", "deleted"]);
});

// ------------------------------------------------------------ stats and estimates

test("stats average the wait and consultation times", () => {
  const t = (min) => new Date(Date.UTC(2026, 0, 1, 9, min)).toISOString();
  const stats = buildStats([
    { status: "Completed", createdAt: t(0), calledAt: t(10), completedAt: t(16) },
    { status: "Called", createdAt: t(5), calledAt: t(25), completedAt: null },
    { status: "Waiting", createdAt: t(20), calledAt: null, completedAt: null }
  ]);
  assert.deepEqual(stats, {
    total: 3,
    waiting: 1,
    called: 1,
    completed: 1,
    avgWaitMin: 15, // (10 + 20) / 2
    avgConsultMin: 6
  });
});

test("waiting patients get a queue position and an estimated wait", async () => {
  await register("First", "9000000001");
  await register("Second", "9000000002");
  await register("Third", "9000000003");
  await callNext(); // #1 is with the doctor

  const waiting = (await getState()).appointments.filter((a) => a.status === "Waiting");
  assert.deepEqual(waiting.map((a) => a.position), [1, 2]);
  // No consultation has finished yet, so the default length is used.
  assert.deepEqual(waiting.map((a) => a.estimatedWaitMin), [DEFAULT_CONSULT_MIN, 2 * DEFAULT_CONSULT_MIN]);
});
