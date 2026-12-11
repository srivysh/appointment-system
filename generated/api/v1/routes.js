import {Hono} from "hono";
import appointmentsRoutes from "./appointments/end-points.js";
const app = new Hono();
app.route("/appointments", appointmentsRoutes);
export default app;
