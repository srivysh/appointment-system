// Optional desk PIN.
//
// If the DESK_PIN environment variable is set, everything the doctor desk can
// see or change (patient mobile numbers, registration, calling, statuses)
// needs that PIN, sent as the `x-desk-pin` header (or `?pin=` on the doctor's
// WebSocket). The waiting-room display never needs it: it only receives
// public data.
//
// If DESK_PIN is not set (the default, and the public demo), the desk is open
// so evaluators can try it without credentials.

export const deskPinEnabled = () => Boolean(process.env.DESK_PIN);

export const hasDeskAccess = (pin) => !deskPinEnabled() || pin === process.env.DESK_PIN;

// Hono middleware.
export async function requireDeskAccess(c, next) {
  if (!hasDeskAccess(c.req.header("x-desk-pin"))) {
    return c.json({ error: "Desk PIN required." }, 401);
  }
  await next();
}
