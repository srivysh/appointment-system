// Generates the JSON-file CRUD backend in ../generated using the
// KeshavSoft "JSON API Builder" stage packages.
//
// The stages are called one by one, in the same order as the official
// orchestrator (keshavsoft/json-api-builder-orchestrator, src/v3).
// The published orchestrator package (1.2.3) imports older stage APIs, so we
// call the stages directly instead of going through it.
//
// Usage: npm run build:api

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import createFolders from "json-api-builder-create-folders";
import createFiles from "json-api-builder-create-files";
import insertContent from "json-api-builder-insert-content";
import hookRoutes from "json-api-builder-alter-content";
import buildApp from "json-api-builder-create-app";
import { createFileSyncEndpoint, createEndpoints } from "json-api-builder-create-endpoints";

const builderDir = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = builderDir; // contains input/api.json and input/data/*
const outputRoot = path.resolve(builderDir, "..", "generated");
const sourceRoot = path.join(clientRoot, "input", "source-of-truth");
const templatePath = path.join(sourceRoot, "templates");
const tree = JSON.parse(fs.readFileSync(path.join(sourceRoot, "tree.json"), "utf8"));

// createEndpoints copies input/data/*.json over the output data files.
// Keep any appointments already saved so a rebuild never wipes real data.
const liveDataFile = path.join(outputRoot, "data", "appointments.json");
const savedData = fs.existsSync(liveDataFile) ? fs.readFileSync(liveDataFile, "utf8") : null;

createFolders({ tree, outputRoot });                  // 1. folders from tree.json
createFiles({ tree, outputRoot });                    // 2. empty files from tree.json
insertContent({ tree, outputRoot, templatePath });    // 3. Hono router templates (ESTree -> JS)
hookRoutes({ tree, outputRoot, sourceRoot });         // 4. mount child routers into parents
buildApp({ clientRoot, outputRoot });                 // 5. standalone app.js
createFileSyncEndpoint({ clientRoot, outputRoot });   // 6a. GET /fs/file-sync (raw JSON view)
createEndpoints({ clientRoot, outputRoot });          // 6b. CRUD handlers for api.json resources

if (savedData !== null) fs.writeFileSync(liveDataFile, savedData);

console.log(`Backend generated in ${path.relative(process.cwd(), outputRoot) || "."}`);
console.log(`Data file: ${path.relative(process.cwd(), liveDataFile)}${savedData !== null ? " (existing data kept)" : ""}`);
