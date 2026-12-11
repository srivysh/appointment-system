// Data access layer.
//
// Every read and write of appointments goes through the CRUD router that the
// KeshavSoft JSON API Builder generated (generated/api/v1/appointments).
// It is called in-process with Hono's `app.request()`: no HTTP round trip and
// no second copy of the file-handling code.
//
// This module adds what the generated handlers do not do on their own:
//   - one write at a time (withLock)
//   - a last-known-good backup, and recovery from a corrupt file on start-up
//   - a persistent counter so appointment numbers are never reused

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Folder holding the generated CRUD and its data/ folder. Tests point
// GENERATED_DIR at a throwaway copy so real records are never touched.
export const generatedDir = path.resolve(process.env.GENERATED_DIR || path.join(rootDir, "generated"));
const dataDir = path.join(generatedDir, "data");
export const dataFile = path.join(dataDir, "appointments.json");
export const backupFile = `${dataFile}.bak`;
const counterFile = path.join(dataDir, "counter.json");

export const importGenerated = async (relativePath) =>
  (await import(pathToFileURL(path.join(generatedDir, relativePath)).href)).default;

const crud = await importGenerated("api/v1/appointments/end-points.js");

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// ------------------------------------------------------------ file helpers

const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

// Write to a temp file, then rename: a crash mid-write cannot leave half a file.
function writeJsonAtomic(file, value) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + "\n");
  fs.renameSync(tmp, file);
}

function isValidList(file) {
  try {
    return Array.isArray(readJson(file));
  } catch {
    return false;
  }
}

// Run once at start-up. Returns what happened, for the log.
export function prepareDataFile() {
  fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(dataFile)) {
    writeJsonAtomic(dataFile, []);
    return "created an empty data file";
  }
  if (isValidList(dataFile)) return "data file OK";

  // Corrupt: keep it for inspection, then use the last good backup (or start empty).
  fs.copyFileSync(dataFile, `${dataFile}.corrupt-${Date.now()}`);
  const useBackup = fs.existsSync(backupFile) && isValidList(backupFile);
  writeJsonAtomic(dataFile, useBackup ? readJson(backupFile) : []);
  return useBackup ? "data file was corrupt: restored the last backup" : "data file was corrupt: started empty";
}

function saveBackup() {
  const tmp = `${backupFile}.tmp`;
  fs.copyFileSync(dataFile, tmp);
  fs.renameSync(tmp, backupFile);
}

// ------------------------------------------------------------ CRUD via the generated router

async function send(route, method = "GET", body) {
  const init = { method };
  if (body !== undefined) {
    init.headers = { "content-type": "application/json" };
    init.body = JSON.stringify(body);
  }

  let res;
  try {
    res = await crud.request(route, init);
  } catch (err) {
    console.error("Appointments file error:", err.message);
    throw new HttpError(500, "Could not read or save appointments. Please try again.");
  }

  const data = await res.json().catch(() => ({}));
  if (res.status === 404) throw new HttpError(404, "Appointment not found.");
  if (!res.ok) {
    console.error(`Generated CRUD ${method} ${route} failed with ${res.status}`);
    throw new HttpError(500, "Could not read or save appointments. Please try again.");
  }
  if (method !== "GET") saveBackup();
  return data;
}

export const listAppointments = () => send("/");
export const createAppointment = (row) => send("/", "POST", row);
export const updateAppointment = (id, changes) => send(`/${id}`, "PUT", changes);
export const deleteAppointment = (id) => send(`/${id}`, "DELETE");

// ------------------------------------------------------------ numbering

// The highest number ever issued is kept in counter.json, so deleting the
// last appointment never lets its number be handed out again.
export function issueAppointmentNo(existing) {
  let last = 0;
  try {
    last = Number(readJson(counterFile).lastAppointmentNo) || 0;
  } catch {
    // No counter yet: fall back to the appointments themselves.
  }
  const next = Math.max(last, ...existing.map((a) => a.appointmentNo ?? 0)) + 1;
  writeJsonAtomic(counterFile, { lastAppointmentNo: next });
  return next;
}

// ------------------------------------------------------------ write lock

// The generated handlers read the whole file, change it and write it back.
// Running our operations one at a time stops two registrations getting the
// same number and stops one write overwriting another.
let queue = Promise.resolve();
export function withLock(task) {
  const run = queue.then(task, task);
  queue = run.catch(() => {});
  return run;
}
