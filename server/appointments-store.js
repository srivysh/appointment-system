// Data access layer.
//
// All reads/writes of the JSON file go through the CRUD router that the
// KeshavSoft JSON API Builder generated (generated/api/v1/appointments).
// We call that router in-process with Hono's `app.request()`, so no extra
// HTTP round trip and no second copy of the file-handling code.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crud from "../generated/api/v1/appointments/end-points.js";

const dataFile = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../generated/data/appointments.json"
);

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// A fresh clone has no data file (it is git-ignored): start with an empty list.
export function ensureDataFile() {
  if (!fs.existsSync(dataFile)) {
    fs.mkdirSync(path.dirname(dataFile), { recursive: true });
    fs.writeFileSync(dataFile, "[]\n");
  }
}

async function send(route, method = "GET", body) {
  const init = { method };
  if (body !== undefined) {
    init.headers = { "content-type": "application/json" };
    init.body = JSON.stringify(body);
  }
  const res = await crud.request(route, init);
  const data = await res.json();
  if (!res.ok) throw new HttpError(res.status, data.error ?? "Request failed");
  return data;
}

export const listAppointments = () => send("/");
export const createAppointment = (row) => send("/", "POST", row);
export const updateAppointment = (id, changes) => send(`/${id}`, "PUT", changes);
export const deleteAppointment = (id) => send(`/${id}`, "DELETE");

// The generated handlers do read-modify-write on one file. Running our
// operations one at a time prevents two registrations getting the same
// appointment number, or one write overwriting another.
let queue = Promise.resolve();
export function withLock(task) {
  const run = queue.then(task, task);
  queue = run.catch(() => {});
  return run;
}
