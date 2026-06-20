"use strict";

const KEY = "store";

// ---- badge: mirror proxy state onto the toolbar icon ----
async function syncBadge() {
  let on = false;
  try {
    const details = await chrome.proxy.settings.get({ incognito: false });
    on = details?.value?.mode === "fixed_servers";
  } catch (_) {
    on = false;
  }
  await chrome.action.setBadgeText({ text: on ? "ON" : "" });
  await chrome.action.setBadgeBackgroundColor({ color: "#3fcf8e" });
}

// ---- right-click menu on the toolbar icon ----
chrome.runtime.onInstalled.addListener(async () => {
  await syncBadge();
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({ id: "export", title: "Export profiles…", contexts: ["action"] });
  chrome.contextMenus.create({ id: "import", title: "Import profiles…", contexts: ["action"] });
  chrome.contextMenus.create({ id: "sep", type: "separator", contexts: ["action"] });
  chrome.contextMenus.create({ id: "release", title: "Release proxy control", contexts: ["action"] });
});

chrome.runtime.onStartup.addListener(reconcile);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.store) syncBadge();
});

// on browser launch, re-assert the active profile so displayed and actual state agree
async function reconcile() {
  const data = await chrome.storage.local.get(KEY);
  const store = data[KEY];
  const p = store?.activeId && store.profiles.find((x) => x.id === store.activeId);
  if (p) {
    await chrome.proxy.settings.set({ value: fixedConfig(p), scope: "regular" });
  }
  await syncBadge();
}

function fixedConfig(p) {
  return {
    mode: "fixed_servers",
    rules: {
      singleProxy: { scheme: p.scheme, host: p.host, port: p.port },
      bypassList: (p.bypass || "")
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    },
  };
}

chrome.contextMenus.onClicked.addListener(async (info) => {
  if (info.menuItemId === "export") await exportProfiles();
  if (info.menuItemId === "import") await openImport();
  if (info.menuItemId === "release") await releaseControl();
});

// hand the proxy setting back to the system / another extension
async function releaseControl() {
  await chrome.proxy.settings.clear({ scope: "regular" });
  const data = await chrome.storage.local.get(KEY);
  const store = data[KEY] || { profiles: [], activeId: null };
  store.activeId = null;
  await chrome.storage.local.set({ [KEY]: store });
}

// export: serialize profiles (no ids, no active route) and save to disk
async function exportProfiles() {
  const data = await chrome.storage.local.get(KEY);
  const store = data[KEY] || { profiles: [] };
  const payload = {
    calcite: 1,
    exportedAt: new Date().toISOString(),
    profiles: (store.profiles || []).map(({ name, scheme, host, port, bypass }) => ({
      name,
      scheme,
      host,
      port,
      bypass: bypass || "",
    })),
  };
  const json = JSON.stringify(payload, null, 2);
  const url = "data:application/json;charset=utf-8," + encodeURIComponent(json);
  await chrome.downloads.download({ url, filename: "calcite-profiles.json", saveAs: true });
}

// import: a service worker has no DOM, so open a small window with a file picker
function openImport() {
  return chrome.windows.create({
    url: chrome.runtime.getURL("import.html"),
    type: "popup",
    width: 360,
    height: 260,
  });
}
