# Appointment Registration & Notification System

[![Tests](https://github.com/srivysh/appointment-system/actions/workflows/test.yml/badge.svg)](https://github.com/srivysh/appointment-system/actions/workflows/test.yml)

A small clinic queue app with two screens:

- **Doctor desk** (`/doctor/`): register a patient (name + mobile), get an appointment number, see all appointments, call a patient, and change status (Waiting → Called → Completed).
- **Display screen** (`/display/`): waiting-room screen showing the appointment being called, the patient's name, the latest status and who is up next. It updates instantly over WebSockets and plays a chime plus a spoken announcement when a new patient is called.

Data is stored in a JSON file. The CRUD layer is **generated** by KeshavSoft's JSON API Builder.

### Beyond the brief

| Feature | Where |
| --- | --- |
| Live queue stats: waiting, completed, average wait, average consultation time | Doctor desk |
| Estimated wait per patient (patients ahead × average consultation) | Doctor desk, display "Up next", token slip |
| Search by name, mobile or number, plus status filters with counts | Doctor desk |
| Printable token slip for the patient (number, position, estimated wait) | Doctor desk → **Token** |
| One active appointment per mobile number (no double registration) | Server |
| "Recently called" list, so a patient who missed their call sees their number | Display |
| Live clock and a full-screen button for a waiting-room TV | Display |
| 17 automated tests, run by GitHub Actions on Node 20 and 22 | `test/`, `.github/workflows/` |

## Live demo

**https://appointment-system-nftt.onrender.com**

- Doctor desk: https://appointment-system-nftt.onrender.com/doctor/
- Display screen: https://appointment-system-nftt.onrender.com/display/

Try it: open the doctor desk and the display side by side (or the display on your phone), register a patient, then click **Call next**. The display updates instantly. Click **Sound off — click to enable** on the display once to hear the chime and announcement.

Hosted on Render's free plan, deployed from `render.yaml` in this repository. The service sleeps after 15 minutes without visitors, so the first visit can take about 50 seconds. The JSON file lives on the server's temporary disk, so saved appointments reset when the service restarts or redeploys.

| Doctor desk | Display screen |
| --- | --- |
| ![Doctor desk](docs/screenshots/doctor.png) | ![Display screen](docs/screenshots/display.png) |

---

## Installation and running

Requirements: Node.js 20 or later, npm, Git.

```bash
git clone <your-repo-url> appointment-system
cd appointment-system
npm install
npm start
```

Open:

- Doctor desk: http://localhost:3000/doctor/
- Display screen: http://localhost:3000/display/ (open it in another window, tab or device on the same network)

On the display, click **Sound off — click to enable** once. Browsers block audio until someone interacts with the page.

To use another port, set the `PORT` environment variable, for example `PORT=4000 npm start` (in PowerShell: `$env:PORT=4000; npm start`).

### Regenerating the CRUD backend

The generated code is committed in `generated/`, so `npm start` works straight after `npm install`. To rebuild it from the JSON definitions in `builder/input/`, run:

```bash
npm run build:api
```

A rebuild keeps any appointments already saved in `generated/data/appointments.json`.

### Automated tests

```bash
npm test
```

Uses Node's built-in test runner (`node --test`), so no test framework is installed. The queue tests run against the real KeshavSoft-generated CRUD handlers and the real JSON file; the file is saved before the tests and restored afterwards. They cover:

- sequential numbering, and 8 simultaneous registrations getting unique numbers and ids
- validation (name, 10-digit mobile) and the duplicate-mobile rule
- call next, calling out of order, auto-completing the previous patient, 404/409 errors
- status rules (only Waiting / Called / Completed; Called = Call; Waiting = back in the queue)
- the change events that drive the live screens
- wait / consultation averages and per-patient estimates
- formatting helpers, including HTML escaping of patient names

GitHub Actions runs the same tests on every push (badge at the top).

---

## KeshavSoft repositories and packages used

| Package / repository | Where | What it does here |
| --- | --- | --- |
| [`json-api-builder-create-folders`](https://github.com/keshavsoft/json-api-builder-create-folders) | `builder/build.js` | Stage 1: creates the API folder tree from `tree.json` |
| [`json-api-builder-create-files`](https://github.com/keshavsoft/json-api-builder-create-files) | `builder/build.js` | Stage 2: creates the route files |
| [`json-api-builder-insert-content`](https://github.com/keshavsoft/json-api-builder-insert-content) | `builder/build.js` | Stage 3: writes Hono router code from ESTree JSON templates |
| [`json-api-builder-alter-content`](https://github.com/keshavsoft/json-api-builder-alter-content) | `builder/build.js` | Stage 4: mounts child routers (`/api` → `/v1` → `/appointments`) |
| [`json-api-builder-create-app`](https://github.com/keshavsoft/json-api-builder-create-app) | `builder/build.js` | Stage 5: generates a standalone `generated/app.js` |
| [`json-api-builder-create-endpoints`](https://github.com/keshavsoft/json-api-builder-create-endpoints) | `builder/build.js` | Stage 6: generates the **list / create / read / update / delete** handlers that persist to `data/appointments.json`, plus `GET /fs/file-sync` |
| [`json-api-builder-orchestrator`](https://github.com/keshavsoft/json-api-builder-orchestrator) | reference | `builder/build.js` follows its v3 stage order; the input layout comes from its samples |
| [`dom-primitive-bindings`](https://github.com/keshavsoft/dom-primitive-bindings) | `public/*/index.js` | One delegated listener per event type on each page, wired from `bindings.json` to `actions.js` |
| [`ws-primitive-bindings`](https://github.com/keshavsoft/ws-primitive-bindings) | `public/shared/live.js` | Routes WebSocket events and `type`d JSON messages to actions, from `ws-bindings.json` |

Repositories I looked at but did not use:

- `appointment-notifier`, `appointment-notifier-v1` and `-v2`, and `appointment-booking`: these are ready-made appointment applications, which rule 4 forbids. I used them only to see which libraries KeshavSoft uses (`ws` on the server).
- `json-to-dom-table` and `json-renderers`: these are declarative table renderers. A short template-string renderer was simpler to explain for one small table.

### Notes from integrating the libraries

- **`json-api-builder-orchestrator@1.2.3` (npm) does not run.** Its `v1` and `v2` entry points import named exports (`createApp`, `createFiles`) that the current stage packages no longer provide. The repository's `src/v3` uses the current API but is not published. `builder/build.js` therefore calls the seven stage packages directly, in the same order as v3.
- **`ws-primitive-bindings` is not published to npm.** It is installed from GitHub, pinned to a commit (see `package.json`).
- Both front-end libraries ship plain ES modules. The server exposes them to the browser at `/vendor/<package>/`, so the browser runs the installed versions with no bundler and no CDN.

## Additional dependencies (and why)

| Dependency | Why |
| --- | --- |
| `hono`, `@hono/node-server` | The generated CRUD code is written for Hono (and `create-app` adds `@hono/node-server`), so the server uses the same framework rather than a competing one. |
| `ws` | WebSocket server for real-time updates. This is the same library KeshavSoft's own appointment-notifier projects use. Browsers use the built-in `WebSocket`. |

No front-end framework is used: the pages are plain HTML, CSS and ES modules.

---

## Architecture

```
               builder/input/*.json  ──(npm run build:api: KeshavSoft JSON API Builder)──▶  generated/
                                                                                              api/v1/appointments/handlers/*.js
                                                                                              data/appointments.json

 Browser: Doctor desk                          Node.js server (server/index.js, Hono)
 ┌─────────────────────────┐   fetch /api/queue/*   ┌──────────────────────────────┐
 │ dom-primitive-bindings  │ ─────────────────────▶ │ queue-routes.js              │
 │ (submit/click/change)   │                        │   ▼                          │
 │ ws-primitive-bindings   │ ◀──── ws /ws ────────┐ │ queue-service.js             │
 └─────────────────────────┘                      │ │  numbering, call, status     │
                                                  │ │  emits "change" events       │
 Browser: Display (any number)                    │ │   ▼                          │
 ┌─────────────────────────┐                      │ │ appointments-store.js        │
 │ ws-primitive-bindings   │ ◀──── ws /ws ────────┤ │  app.request() into the      │
 │ render + chime + speech │                      │ │  GENERATED CRUD router ──────┼──▶ generated/data/appointments.json
 └─────────────────────────┘                      │ │   ▲                          │
                                                  └─┤ live.js (ws): sends full     │
                                                    │  state on connect + change   │
                                                    └──────────────────────────────┘
```

### Request flow: "Call next patient"

1. The doctor clicks the button. `dom-primitive-bindings` runs `onClick` in `public/doctor/actions.js`, which sends `POST /api/queue/call-next`.
2. `queue-service.callNext()` takes a lock, lists appointments through the generated `list` handler, marks the previous `Called` appointment `Completed` (with a `completedAt` time), then sets the next waiting one to `Called` with a `calledAt` time. Both writes go through the generated `update` handler.
3. The service emits `change { kind: "called", appointment }`. `live.js` sends `{ type: "state", event, appointments, current, recent, stats }` to every connected socket.
4. On each display, `ws-primitive-bindings` sends the `state` message to `onState`. That redraws the screen and, because `event.kind === "called"`, flashes the card and plays the announcement.

### Folder layout

```
builder/                 JSON definitions + build script for the KeshavSoft API Builder
  input/api.json         resource "appointments": GET, POST, GET/:id, PUT/:id, DELETE/:id
  input/source-of-truth/ tree.json + ESTree router templates
  build.js
generated/               output of the builder (Hono routers, CRUD handlers, data file)
server/
  index.js               composes everything: /api/queue, generated /api and /fs, static files, /ws
  appointments-store.js  data access through the generated CRUD router; write lock
  queue-service.js       business rules: numbers, call / call next, statuses, change events
  queue-routes.js        REST routes for the doctor desk
  live.js                WebSocket hub (with a 25 s heartbeat)
test/                    node:test suites for the queue rules and helpers
.github/workflows/       GitHub Actions: npm test on Node 20 and 22
render.yaml              Render blueprint used for the live demo
public/
  shared/                styles, fetch wrapper, socket connector, formatting helpers
  doctor/                index.html, bindings.json, ws-bindings.json, actions.js, render.js
  display/               index.html, bindings.json, ws-bindings.json, actions.js, render.js, sound.js
```

Each screen follows the KeshavSoft "3-file standard": `bindings.json` (what), `actions.js` (behaviour) and `index.js` (one `bindEvents` / `bindWs` call).

### Data model (`generated/data/appointments.json`)

```json
{
  "id": 1797014134018,
  "appointmentNo": 1,
  "patientName": "Ramesh Kumar",
  "mobileNumber": "9848012345",
  "status": "Waiting",
  "createdAt": "2026-12-11T18:35:34.013Z",
  "calledAt": null,
  "completedAt": null
}
```

- `id` is the record key. The generated `create` handler would use `Date.now()`, which can repeat when two patients register in the same millisecond, so the service passes an id that is always larger than every existing one.
- `appointmentNo` is the number shown to patients: the next number after the highest existing one.
- `calledAt` / `completedAt` give the wait time (registered → called) and consultation time (called → completed) used for the stats.
- The **current** appointment (shown on the display) is the one with the latest `calledAt`, so its status still shows after the doctor marks it Completed.

### API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/queue/state` | `{ appointments, current, recent, stats }`; waiting appointments also carry `position` and `estimatedWaitMin` |
| POST | `/api/queue/register` | body `{ name, mobile }`: validates and creates with the next number, status `Waiting` (409 if that mobile is already in the queue) |
| POST | `/api/queue/call-next` | calls the lowest-numbered waiting patient |
| POST | `/api/queue/:id/call` | calls a specific appointment (also used for "Call again") |
| PUT | `/api/queue/:id/status` | body `{ status }`: `Waiting`, `Called` or `Completed` |
| DELETE | `/api/queue/:id` | deletes an appointment |
| GET/POST/PUT/DELETE | `/api/v1/appointments[/:id]` | raw generated CRUD (screens are notified after writes) |
| GET | `/fs/file-sync` | generated: raw contents of the JSON file |
| GET | `/health` | health check for the hosting platform |
| WS | `/ws` | server → client `{ type: "state", event, appointments, current, recent, stats }` |

### Design decisions

- **Business rules sit next to the generated CRUD, not inside it.** Regenerating the backend never overwrites custom logic. The store calls the generated router in-process with Hono's `app.request()`, so every file read and write uses the generated handlers.
- **One write at a time.** The generated handlers read, change and rewrite the whole file. `withLock()` runs operations in sequence, so two registrations cannot get the same number and one update cannot overwrite another.
- **Full state in every message.** A display that refreshes or reconnects gets the complete state straight away (refresh recovery). The `event` field is `null` on connect, so a refreshed display does not replay the sound.
- **Calling a patient completes the previous one,** which matches how a clinic works. "Mark completed" and the status dropdown let the doctor set any status manually. Setting a patient back to `Waiting` clears their call time, so they rejoin the queue.
- **One active appointment per mobile number.** A second registration while the first is Waiting or Called is refused with the existing number, which stops accidental double booking. After the visit is completed the number can register again.
- **Estimated wait = patients ahead × average consultation time.** The patient with the doctor counts as one ahead. Until a consultation has been timed, 10 minutes is assumed; each patient counts as at least 1 minute.
- **Stats and estimates are computed, not stored.** `getState()` derives them from the timestamps on every request, so they can never go out of date.

## Bonus features implemented

- WebSocket real-time updates, with automatic reconnection (every 2 s) and a Live / Reconnecting indicator
- Audio: a Web Audio chime plus a spoken announcement (Speech Synthesis API) of the number and name
- Multiple display screens: every connected screen receives the update, including several doctor desks
- Recovery after a browser refresh: the server sends the current state on connect

## Testing it manually

1. Run `npm start`, then open `/doctor/` and `/display/` side by side.
2. Register 2 or 3 patients. Numbers 001, 002, … appear in the table and in "Up next" on the display.
3. Try an invalid mobile number (not 10 digits). The form shows an error and nothing is saved.
4. Click **Call next patient**. The display shows the patient, flashes and plays the announcement (if sound is on).
5. Call another patient. The previous one becomes Completed. Use the status dropdown or **Mark completed**: the display's status badge changes.
6. Refresh the display. It recovers the current appointment immediately.
7. Register the same mobile number twice. The second attempt is refused with the existing appointment number.
8. Type in the search box or click a status filter. Click **Token** on a row to print the patient's slip.
9. On the display, check "Up next" (estimated waits) and "Recently called", and try **Full screen**.
10. Open `/fs/file-sync` or `generated/data/appointments.json` to see the stored JSON.
