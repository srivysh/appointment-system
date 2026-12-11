// fetch() wrapper for the /api/queue routes. Throws with the server's message.

export async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(`/api/queue${path}`, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data;
}
