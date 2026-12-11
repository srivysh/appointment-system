import {Hono} from "hono";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import path from "node:path";
const routes = new Hono();
const dataPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../data/appointments.json");
routes.get("/file-sync", async c => {
  const data = JSON.parse(await readFile(dataPath, "utf8"));
  return c.json(data);
});
export default routes;
