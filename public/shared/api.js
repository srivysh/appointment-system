// fetch() wrapper for the doctor desk's /api/queue routes.
// Throws an Error with the server's message. If the server asks for the desk
// PIN (only when DESK_PIN is set), the user is asked once per browser tab.

const PIN_KEY = "desk-pin";

export const deskPin = () => sessionStorage.getItem(PIN_KEY) ?? "";

export async function api(path, { method = "GET", body } = {}, askForPin = true) {
  const headers = { "x-desk-pin": deskPin() };
  if (body) headers["content-type"] = "application/json";

  let res;
  try {
    res = await fetch(`/api/queue${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error("Cannot reach the server. Check the connection and try again.");
  }

  if (res.status === 401 && askForPin) {
    const pin = prompt("This desk is protected. Enter the desk PIN:");
    if (pin) {
      sessionStorage.setItem(PIN_KEY, pin.trim());
      return api(path, { method, body }, false);
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status}).`);
  return data;
}
