// Small helpers shared by both screens.

export const formatNo = (n) => String(n ?? "").padStart(3, "0");

export const formatTime = (iso) =>
  iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";

export const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (ch) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
  ));

export const statusClass = (status) => `badge badge-${String(status).toLowerCase()}`;

// Estimated wait in minutes -> "Next", "~12 min", "~1 h 30 min".
export const formatWait = (min) => {
  if (min == null) return "";
  if (min <= 0) return "Next";
  if (min < 60) return `~${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `~${h} h ${m} min` : `~${h} h`;
};

// Minutes with one decimal -> "4.5 min", or a dash when there is no data yet.
export const formatMinutes = (min) => (min == null ? "—" : `${min} min`);
