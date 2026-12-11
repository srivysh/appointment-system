// Test isolation: each test file gets its own copy of the KeshavSoft-generated
// CRUD and an empty data folder under .test-data/, and GENERATED_DIR points
// the app at it. The real generated/data/appointments.json is never touched.
//
// Call useIsolatedData() BEFORE importing any server module.

import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function useIsolatedData() {
  const source = path.join(root, "generated");
  const sourceData = path.join(source, "data");
  const dir = path.join(root, ".test-data", randomUUID());
  const generatedDir = path.join(dir, "generated");

  // Copy the generated code, but none of the real data.
  fs.cpSync(source, generatedDir, {
    recursive: true,
    filter: (p) => p !== sourceData && !p.startsWith(sourceData + path.sep)
  });
  const dataDir = path.join(generatedDir, "data");
  fs.mkdirSync(dataDir, { recursive: true });
  process.env.GENERATED_DIR = generatedDir;

  const dataFile = path.join(dataDir, "appointments.json");
  return {
    dataDir,
    dataFile,
    readData: () => JSON.parse(fs.readFileSync(dataFile, "utf8")),
    reset() {
      for (const file of fs.readdirSync(dataDir)) fs.rmSync(path.join(dataDir, file));
      fs.writeFileSync(dataFile, "[]\n");
    },
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true })
  };
}
