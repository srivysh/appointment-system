// Small helpers shared by both screens.

export const formatNo = (n) => String(n ?? "").padStart(3, "0");

export const formatTime = (iso) =>
  iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";

export const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (ch) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
  ));

export const statusClass = (status) => `badge badge-${String(status).toLowerCase()}`;
