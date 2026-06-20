"use strict";

const $ = (s) => document.querySelector(s);

const KEY = "store";
const DEFAULT_BYPASS = "localhost, 127.0.0.1, ::1";

const els = {
  listView: $("#list-view"),
  editorView: $("#editor-view"),
  profiles: $("#profiles"),
  empty: $("#empty"),
  pill: $("#pill"),
  note: $("#note"),
  editorTitle: $("#editor-title"),
  editorNote: $("#editor-note"),
  del: $("#del"),
  f: {
    name: $("#f-name"),
    scheme: $("#f-scheme"),
    host: $("#f-host"),
    port: $("#f-port"),
    bypass: $("#f-bypass"),
  },
};

let editingId = null;

const uid = () => Math.random().toString(36).slice(2, 9);
const parseBypass = (t) =>
  t.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);

async function getStore() {
  const data = await chrome.storage.local.get(KEY);
  return data[KEY] || { profiles: [], activeId: null };
}
const setStore = (s) => chrome.storage.local.set({ [KEY]: s });

const configFor = (p) => ({
  mode: "fixed_servers",
  rules: {
    singleProxy: { scheme: p.scheme, host: p.host, port: p.port },
    bypassList: parseBypass(p.bypass || ""),
  },
});

// ---- render ----
async function render() {
  const store = await getStore();
  const details = await chrome.proxy.settings.get({ incognito: false });
  const mode = details?.value?.mode ?? "unknown";
  const control = details?.levelOfControl ?? "unknown";
  const ours =
    control === "controlled_by_this_extension" ||
    control === "controllable_by_this_extension";
  const routing = mode === "fixed_servers" && ours;

  els.pill.className =
    "pill " + (routing ? "on" : mode === "direct" ? "direct" : "off");
  els.pill.textContent = routing ? "routing" : mode === "direct" ? "direct" : "system";

  els.profiles.replaceChildren();
  els.profiles.append(directRow(mode === "direct" && ours));
  els.empty.hidden = store.profiles.length > 0;
  for (const p of store.profiles) {
    els.profiles.append(rowFor(p, routing && store.activeId === p.id));
  }

  els.note.textContent = ours ? "" : `proxy is ${control.replaceAll("_", " ")}`;
}

// pinned "no proxy" route — selected like any profile, amber when live
function directRow(active) {
  const row = document.createElement("div");
  row.className = "profile is-direct" + (active ? " active" : "");

  const wire = document.createElement("span");
  wire.className = "wire";

  const act = document.createElement("button");
  act.className = "activate";
  act.title = "bypass all proxies for this profile";
  act.addEventListener("click", goDirect);

  const name = document.createElement("span");
  name.className = "name";
  name.textContent = "Direct";

  const ep = document.createElement("span");
  ep.className = "endpoint";
  ep.textContent = "no proxy · bypass all";
  act.append(name, ep);

  const tag = document.createElement("span");
  tag.className = "tag";
  if (active) {
    const dot = document.createElement("span");
    dot.className = "dot";
    tag.append(dot, document.createTextNode("direct"));
  }

  row.append(wire, act, tag);
  return row;
}

function rowFor(p, live) {
  const row = document.createElement("div");
  row.className = "profile" + (live ? " active" : "");

  const wire = document.createElement("span");
  wire.className = "wire";

  const act = document.createElement("button");
  act.className = "activate";
  act.title = "route through this proxy";
  act.addEventListener("click", () => activate(p.id));

  const name = document.createElement("span");
  name.className = "name";
  name.textContent = p.name;

  const ep = document.createElement("span");
  ep.className = "endpoint";
  ep.textContent = `${p.scheme} · ${p.host}:${p.port}`;
  act.append(name, ep);

  const tag = document.createElement("span");
  tag.className = "tag";
  if (live) {
    const dot = document.createElement("span");
    dot.className = "dot";
    tag.append(dot, document.createTextNode("live"));
  }

  const edit = document.createElement("button");
  edit.className = "edit";
  edit.title = "edit";
  edit.textContent = "⋯";
  edit.addEventListener("click", () => openEditor(p.id));

  row.append(wire, act, tag, edit);
  return row;
}

// ---- actions ----
async function activate(id) {
  const store = await getStore();
  const p = store.profiles.find((x) => x.id === id);
  if (!p) return;
  await chrome.proxy.settings.set({ value: configFor(p), scope: "regular" });
  store.activeId = id;
  await setStore(store);
  await render();
}

async function goDirect() {
  await chrome.proxy.settings.set({ value: { mode: "direct" }, scope: "regular" });
  await clearActive();
}

async function clearActive() {
  const store = await getStore();
  store.activeId = null;
  await setStore(store);
  await render();
}

// ---- editor ----
function showEditor(on) {
  els.listView.hidden = on;
  els.editorView.hidden = !on;
}

async function openEditor(id) {
  editingId = id ?? null;
  els.editorNote.textContent = "";
  if (id) {
    const store = await getStore();
    const p = store.profiles.find((x) => x.id === id);
    els.editorTitle.textContent = "edit profile";
    els.f.name.value = p.name;
    els.f.scheme.value = p.scheme;
    els.f.host.value = p.host;
    els.f.port.value = p.port;
    els.f.bypass.value = p.bypass || "";
    els.del.hidden = false;
  } else {
    els.editorTitle.textContent = "new profile";
    els.f.name.value = "";
    els.f.scheme.value = "http";
    els.f.host.value = "";
    els.f.port.value = "";
    els.f.bypass.value = DEFAULT_BYPASS;
    els.del.hidden = true;
  }
  showEditor(true);
  els.f.name.focus();
}

function closeEditor() {
  showEditor(false);
  editingId = null;
}

async function saveEditor() {
  const name = els.f.name.value.trim();
  const scheme = els.f.scheme.value;
  const host = els.f.host.value.trim();
  const port = parseInt(els.f.port.value, 10);
  const bypass = els.f.bypass.value;

  if (!name) return (els.editorNote.textContent = "name is required");
  if (!host) return (els.editorNote.textContent = "host is required");
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    return (els.editorNote.textContent = "port must be 1-65535");

  const store = await getStore();
  if (editingId) {
    const p = store.profiles.find((x) => x.id === editingId);
    Object.assign(p, { name, scheme, host, port, bypass });
    // re-apply live config if we just edited the active profile
    if (store.activeId === editingId) {
      await chrome.proxy.settings.set({ value: configFor(p), scope: "regular" });
    }
  } else {
    store.profiles.push({ id: uid(), name, scheme, host, port, bypass });
  }
  await setStore(store);
  closeEditor();
  await render();
}

async function deleteProfile() {
  if (!editingId) return;
  const store = await getStore();
  store.profiles = store.profiles.filter((x) => x.id !== editingId);
  if (store.activeId === editingId) {
    store.activeId = null;
    await chrome.proxy.settings.set({ value: { mode: "direct" }, scope: "regular" });
  }
  await setStore(store);
  closeEditor();
  await render();
}

// ---- wiring ----
$("#add").addEventListener("click", () => openEditor());
$("#cancel").addEventListener("click", closeEditor);
$("#save").addEventListener("click", saveEditor);
$("#del").addEventListener("click", deleteProfile);

document.addEventListener("keydown", (e) => {
  if (els.editorView.hidden) return;
  if (e.key === "Escape") closeEditor();
  if (e.key === "Enter" && e.target.tagName !== "SELECT") saveEditor();
});

// reflect external changes (e.g. an import) while the list is open
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.store && els.editorView.hidden) render();
});

render();
