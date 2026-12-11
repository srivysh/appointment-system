// Queue rules, run against the real KeshavSoft-generated CRUD handlers
// on an isolated copy of the data folder (see helpers.js).

import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { useIsolatedData } from "./helpers.js";

const data = useIsolatedData();
const svc = await import("../server/queue-service.js");
const store = await import("../server/appointments-store.js");

beforeEach(() => data.reset());
after(() => data.cleanup());

const register = (name, mobile) => svc.registerPatient({ name, mobile });
const byNo = async (no) => (await svc.getState()).appointments.find((a) => a.appointmentNo === no);

// ------------------------------------------------------------ registration

test("registration: sequential numbers, status Waiting, saved to the JSON file", async () => {
  const a = await register("Asha Rao", "9876543210");
  const b = await register("Ravi Kumar", "9123456789");

  assert.equal(a.appointmentNo, 1);
  assert.equal(b.appointmentNo, 2);
  assert.equal(a.status, "Waiting");
  assert.deepEqual(data.readData().map((r) => r.patientName), ["Asha Rao", "Ravi Kumar"]);
});

test("8 simultaneous registrations get unique numbers and ids", async () => {
  const created = await Promise.all(
    Array.from({ length: 8 }, (_, i) => register(`Patient ${String.fromCharCode(65 + i)}`, `90000000${i}${i}`))
  );
  assert.deepEqual(created.map((a) => a.appointmentNo).sort((x, y) => x - y), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(new Set(created.map((a) => a.id)).size, 8);
  assert.equal(data.readData().length, 8);
});

test("invalid names and mobile numbers are rejected with 400", async () => {
  for (const [name, mobile] of [
    ["A", "9876543210"], //            too short
    ["R2D2", "9876543210"], //         digits in name
    ["<script>", "9876543210"], //     symbols
    ["Asha", "12345"], //              too few digits
    ["Asha", "98765abcde"], //         letters
    ["Asha", "987654321012"] //        too many digits
  ]) {
    await assert.rejects(register(name, mobile), { status: 400 }, `${name} / ${mobile}`);
  }
  assert.equal(data.readData().length, 0, "nothing saved");
});

test("names and numbers are tidied: extra spaces removed, spaces/hyphens in mobile allowed", async () => {
  const a = await register("  Mary   D'Souza-Pinto ", "98765 432-10");
  assert.equal(a.patientName, "Mary D'Souza-Pinto");
  assert.equal(a.mobileNumber, "9876543210");
});

test("a mobile number already in the queue cannot register again (e.g. a double click)", async () => {
  const [first, second] = await Promise.allSettled([register("Asha Rao", "9876543210"), register("Asha Rao", "9876543210")]);
  assert.equal(first.status, "fulfilled");
  assert.equal(second.status, "rejected");
  assert.equal(second.reason.status, 409);
  assert.match(second.reason.message, /001/);

  // After the visit is completed, the same number can book again.
  const called = await svc.callNext();
  await svc.setStatus(called.id, "Completed");
  assert.equal((await register("Asha Rao", "9876543210")).appointmentNo, 2);
});

test("appointment numbers are never reused after a deletion", async () => {
  await register("First", "9000000001");
  const second = await register("Second", "9000000002");
  await svc.removeAppointment(second.id);

  const third = await register("Third", "9000000003");
  assert.equal(third.appointmentNo, 3);
});

// ------------------------------------------------------------ empty queue

test("empty queue: state is empty and call next returns 409", async () => {
  const state = await svc.getState();
  assert.deepEqual(state.appointments, []);
  assert.equal(state.current, null);
  assert.equal(state.stats.total, 0);
  await assert.rejects(svc.callNext(), { status: 409, message: /No patients are waiting/ });
});

// ------------------------------------------------------------ lifecycle

test("Waiting -> Called -> Completed records both times", async () => {
  const a = await register("Asha", "9000000001");

  const called = await svc.setStatus(a.id, "Called");
  assert.equal(called.status, "Called");
  assert.ok(called.calledAt);

  const done = await svc.setStatus(a.id, "Completed");
  assert.equal(done.status, "Completed");
  assert.ok(done.completedAt);
});

test("call next takes the lowest waiting number and completes the previous patient", async () => {
  await register("First", "9000000001");
  await register("Second", "9000000002");
  await register("Third", "9000000003");

  assert.equal((await svc.callNext()).appointmentNo, 1);
  assert.equal((await svc.callNext()).appointmentNo, 2);
  assert.equal((await byNo(1)).status, "Completed");
  assert.equal((await svc.getState()).current.appointmentNo, 2);
});

test("only one appointment is ever Called", async () => {
  const people = await Promise.all([1, 2, 3, 4].map((i) => register(`Patient ${"ABCD"[i - 1]}`, `900000000${i}`)));
  await Promise.all([svc.callAppointment(people[2].id), svc.callNext(), svc.setStatus(people[3].id, "Called")]);

  const called = (await svc.getState()).appointments.filter((a) => a.status === "Called");
  assert.equal(called.length, 1);
});

test("invalid status changes are refused", async () => {
  const a = await register("Asha", "9000000001");

  await assert.rejects(svc.setStatus(a.id, "Cancelled"), { status: 400 });
  await assert.rejects(svc.setStatus(a.id, "Completed"), { status: 409 }); // Waiting -> Completed
  await assert.rejects(svc.setStatus(a.id, "Waiting"), { status: 409 }); // Waiting -> Waiting

  await svc.callNext();
  await svc.setStatus(a.id, "Completed");
  await assert.rejects(svc.setStatus(a.id, "Waiting"), { status: 409 }); // Completed is final
  await assert.rejects(svc.callAppointment(a.id), { status: 409, message: /already completed/ });
  await assert.rejects(svc.setStatus(999, "Called"), { status: 404 });
});

test("Called -> Waiting puts the patient back in the queue", async () => {
  const a = await register("Asha", "9000000001");
  await svc.callNext();
  await svc.setStatus(a.id, "Waiting");

  const state = await svc.getState();
  assert.equal(state.current, null);
  assert.equal(state.appointments[0].calledAt, null);
  assert.equal((await svc.callNext()).appointmentNo, 1, "can be called again");
});

test("call again re-announces: the call time changes", async () => {
  const a = await register("Asha", "9000000001");
  const first = await svc.callNext();
  await new Promise((r) => setTimeout(r, 5));
  const again = await svc.callAppointment(a.id);
  assert.equal(again.status, "Called");
  assert.notEqual(again.calledAt, first.calledAt);
});

test("deleting: not while with the doctor; unknown ids return 404", async () => {
  const a = await register("Asha", "9000000001");
  await svc.callNext();
  await assert.rejects(svc.removeAppointment(a.id), { status: 409 });

  await svc.setStatus(a.id, "Completed");
  await svc.removeAppointment(a.id);
  assert.equal(data.readData().length, 0);
  await assert.rejects(svc.removeAppointment(a.id), { status: 404 });
});

// ------------------------------------------------------------ events for the live screens

test("every change emits an event", async () => {
  const kinds = [];
  const listen = (e) => kinds.push(e.kind);
  svc.queueEvents.on("change", listen);
  try {
    const a = await register("Asha", "9000000001");
    await svc.callNext();
    await svc.setStatus(a.id, "Completed");
    await svc.removeAppointment(a.id);
  } finally {
    svc.queueEvents.off("change", listen);
  }
  assert.deepEqual(kinds, ["registered", "called", "status", "deleted"]);
});

// ------------------------------------------------------------ persistence and recovery

test("JSON persistence: the file matches the state, and a backup is kept", async () => {
  await register("Asha", "9000000001");
  await svc.callNext();

  const onDisk = data.readData();
  assert.equal(onDisk[0].status, "Called");
  assert.deepEqual(JSON.parse(fs.readFileSync(store.backupFile, "utf8")), onDisk);
});

test("a corrupt data file is restored from the backup on start-up", async () => {
  await register("Asha", "9000000001");
  fs.writeFileSync(data.dataFile, '[{"broken": '); // simulate a crash mid-write

  assert.match(store.prepareDataFile(), /restored the last backup/);
  assert.equal(data.readData()[0].patientName, "Asha");
  assert.ok(fs.readdirSync(data.dataDir).some((f) => f.includes(".corrupt-")), "corrupt copy kept");
});

test("a corrupt data file with no backup starts empty instead of crashing", () => {
  fs.writeFileSync(data.dataFile, "not json");
  assert.match(store.prepareDataFile(), /started empty/);
  assert.deepEqual(data.readData(), []);
});

// ------------------------------------------------------------ display privacy, stats, estimates

test("the display view has no mobile numbers and shortens queued names", async () => {
  await register("Asha Rao", "9876543210");
  await register("Lakshmi Iyer", "9123456789");
  await svc.callNext();

  const view = svc.toDisplayState(await svc.getState());
  assert.doesNotMatch(JSON.stringify(view), /9876543210|9123456789|mobile/i);
  assert.equal(view.current.patientName, "Asha Rao"); // the called patient is announced in full
  assert.deepEqual(view.upNext.map((a) => a.name), ["Lakshmi I."]);
  assert.equal(view.waitingCount, 1);
});

test("stats average the wait and consultation times", () => {
  const t = (min) => new Date(Date.UTC(2026, 0, 1, 9, min)).toISOString();
  assert.deepEqual(
    svc.buildStats([
      { status: "Completed", createdAt: t(0), calledAt: t(10), completedAt: t(16) },
      { status: "Called", createdAt: t(5), calledAt: t(25), completedAt: null },
      { status: "Waiting", createdAt: t(20), calledAt: null, completedAt: null }
    ]),
    { total: 3, waiting: 1, called: 1, completed: 1, avgWaitMin: 15, avgConsultMin: 6 }
  );
});

test("waiting patients get a queue position and an estimated wait", async () => {
  await register("First", "9000000001");
  await register("Second", "9000000002");
  await register("Third", "9000000003");
  await svc.callNext();

  const waiting = (await svc.getState()).appointments.filter((a) => a.status === "Waiting");
  assert.deepEqual(waiting.map((a) => a.position), [1, 2]);
  assert.deepEqual(waiting.map((a) => a.estimatedWaitMin), [svc.DEFAULT_CONSULT_MIN, 2 * svc.DEFAULT_CONSULT_MIN]);
});
