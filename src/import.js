"use strict";

const KEY = "store";
const SCHEMES = new Set(["http", "https", "socks5", "socks4"]);
const uid = () => Math.random().toString(36).slice(2, 9);

const fileEl = document.getElementById("file");
const msgEl = document.getElementById("msg");
const noteEl = document.getElementById("note");
const choiceEl = document.getElementById("choice");

let incoming = null;

const note = (t) => (noteEl.textContent = t);

function valid(p) {
  return (
    p &&
    typeof p.name === "string" &&
    p.name.trim() &&
    SCHEMES.has(p.scheme) &&
    typeof p.host === "string" &&
    p.host.trim() &&
    Number.isInteger(p.port) &&
    p.port >= 1 &&
    p.port <= 65535
  );
}

const normalize = (p) => ({
  id: uid(),
  name: p.name.trim(),
  scheme: p.scheme,
  host: p.host.trim(),
  port: p.port,
  bypass: typeof p.bypass === "string" ? p.bypass : "",
});

fileEl.addEventListener("change", async () => {
  const file = fileEl.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const list = Array.isArray(data)
      ? data
      : Array.isArray(data.profiles)
        ? data.profiles
        : null;
    if (!list) throw new Error("no profiles array found");

    const good = list.filter(valid).map(normalize);
    const skipped = list.length - good.length;
    if (good.length === 0) {
      note(`nothing valid to import (${skipped} skipped)`);
      return;
    }
    incoming = good;
    msgEl.textContent =
      `found ${good.length} profile${good.length > 1 ? "s" : ""}` +
      (skipped ? ` · ${skipped} skipped` : "");
    choiceEl.hidden = false;
  } catch (e) {
    note("could not read file: " + e.message);
  }
});

document.getElementById("merge").addEventListener("click", () => commit("merge"));
document.getElementById("replace").addEventListener("click", () => commit("replace"));

async function commit(mode) {
  if (!incoming) return;
  const data = await chrome.storage.local.get(KEY);
  const store = data[KEY] || { profiles: [], activeId: null };

  if (mode === "replace") {
    store.profiles = incoming;
    store.activeId = null; // ids are regenerated, so don't claim a live row
  } else {
    store.profiles = store.profiles.concat(incoming);
  }

  await chrome.storage.local.set({ [KEY]: store });
  note(`imported ${incoming.length} (${mode}) — closing…`);
  setTimeout(() => window.close(), 700);
}
