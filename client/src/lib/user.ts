import { v4 as uuidv4 } from "uuid";

const KEY = "whiteboard-user";

const PALETTE = [
  "#e11d48",
  "#ea580c",
  "#ca8a04",
  "#16a34a",
  "#0891b2",
  "#2563eb",
  "#7c3aed",
  "#db2777",
];

export function getLocalUser(): { id: string; name: string; color: string } {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* ignore */
  }
  const user = {
    id: uuidv4(),
    name: `Guest ${Math.floor(Math.random() * 900 + 100)}`,
    color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
  };
  localStorage.setItem(KEY, JSON.stringify(user));
  return user;
}

export function setLocalUserName(name: string) {
  const u = getLocalUser();
  u.name = name.slice(0, 40);
  localStorage.setItem(KEY, JSON.stringify(u));
  return u;
}
