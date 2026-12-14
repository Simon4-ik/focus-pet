// Focus Pet service worker.
// Milestones 1-5: default state, 1-minute tick, blocked-site detection, health changes,
// death, badge, revive, daily streak and stats. Milestone 6: overlay registration.

// Local calendar date as "YYYY-MM-DD" (not UTC, so the day rolls over at local midnight).
function todayString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function createDefaultState() {
  const today = todayString();
  return {
    pet: {
      name: "Mochi",
      health: 100,
      alive: true,
      bornAt: Date.now(),
      diedAt: null,
      causeOfDeath: null,
      blockedMinutesAtDeath: null
    },
    streak: {
      days: 0,
      lastCheckedDate: today
    },
    settings: {
      blockedSites: ["instagram.com", "tiktok.com", "youtube.com"],
      damagePerMinute: 5,
      healEveryMinutes: 10,
      overlayEnabled: true
    },
    stats: {
      todayBlockedMinutes: 0,
      todayDate: today,
      focusMinutes: 0 // focus minutes counted toward the next +1 heal
    }
  };
}

// Write any missing top-level keys. A fresh install gets the full default state;
// a reload or update keeps the existing pet and only fills gaps.
async function ensureState() {
  const defaults = createDefaultState();
  const existing = await chrome.storage.local.get(Object.keys(defaults));
  const missing = {};
  for (const key of Object.keys(defaults)) {
    if (existing[key] === undefined) missing[key] = defaults[key];
  }
  if (Object.keys(missing).length > 0) {
    await chrome.storage.local.set(missing);
  }
  return Object.keys(missing);
}

// ---------- Tracking (milestone 3) ----------

const TICK_ALARM = "tick";

// Make sure the 1-minute alarm exists. Alarms usually survive restarts,
// but re-checking on install and startup is cheap and safe.
async function ensureAlarm() {
  const existing = await chrome.alarms.get(TICK_ALARM);
  if (!existing) {
    await chrome.alarms.create(TICK_ALARM, { periodInMinutes: 1 });
  }
}

// Turn "https://www.Instagram.com/x" or "www.instagram.com" into "instagram.com".
function normalizeSite(site) {
  let s = String(site).trim().toLowerCase();
  s = s.replace(/^[a-z]+:\/\//, "").split("/")[0].split(":")[0];
  return s.replace(/^www\./, "");
}

// The blocked site this hostname belongs to (the site itself or any subdomain
// such as www. or m.), or null. Lookalikes such as "notinstagram.com" don't match.
function matchBlockedSite(hostname, blockedSites) {
  const host = hostname.toLowerCase();
  for (const site of blockedSites) {
    const s = normalizeSite(site);
    if (s && (host === s || host.endsWith("." + s))) return s;
  }
  return null;
}

function isBlockedHost(hostname, blockedSites) {
  return matchBlockedSite(hostname, blockedSites) !== null;
}

// Hostname of the active tab in the focused Chrome window, or null when
// Chrome isn't focused or the tab has no web URL (new tab page, chrome://, etc.).
async function getActiveHostname() {
  let win;
  try {
    win = await chrome.windows.getLastFocused();
  } catch {
    return null; // no windows open
  }
  if (!win || !win.focused) return null;

  const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
  if (!tab || !tab.url) return null;

  try {
    const url = new URL(tab.url);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.hostname;
  } catch {
    return null;
  }
}

async function tick() {
  const state = await chrome.storage.local.get(["pet", "streak", "settings", "stats"]);
  if (!state.pet || !state.streak || !state.settings || !state.stats) {
    await ensureState();
    return;
  }

  const { pet, streak, settings, stats } = state;

  // The day can roll over while the pet is dead, so do this before the alive check.
  if (applyDailyRollover(pet, streak, stats)) {
    await chrome.storage.local.set({ streak, stats });
  }

  if (!pet.alive) return; // nothing to track until the pet is revived

  const hostname = await getActiveHostname();
  const blockedSite = hostname === null ? null : matchBlockedSite(hostname, settings.blockedSites);
  const onBlockedSite = blockedSite !== null;

  if (onBlockedSite) {
    pet.health -= settings.damagePerMinute;
    stats.todayBlockedMinutes += 1;
  } else {
    stats.focusMinutes = (stats.focusMinutes ?? 0) + 1;
    if (stats.focusMinutes >= settings.healEveryMinutes) {
      stats.focusMinutes = 0;
      pet.health += 1;
    }
  }

  pet.health = Math.max(0, Math.min(100, pet.health));

  if (pet.health === 0) {
    pet.alive = false;
    pet.diedAt = Date.now();
    pet.causeOfDeath = blockedSite; // e.g. "instagram.com", shown in the popup
    pet.blockedMinutesAtDeath = stats.todayBlockedMinutes; // still correct after midnight resets today's count
    streak.days = 0;
  }

  await chrome.storage.local.set({ pet, streak, stats });

  console.log(
    `[tick] ${hostname ?? "(not on a web page / Chrome not focused)"} ->`,
    onBlockedSite ? `BLOCKED, -${settings.damagePerMinute}` : `focus (${stats.focusMinutes}/${settings.healEveryMinutes} to heal)`,
    `| health ${pet.health}`,
    pet.alive ? "" : "| PET DIED"
  );
}

// ---------- Streak and daily stats (milestone 5) ----------

// On the first check of a new calendar day: a living pet adds 1 to the streak,
// and today's blocked minutes start again from 0. Mutates the objects passed in;
// returns true if anything changed.
function applyDailyRollover(pet, streak, stats, today = todayString()) {
  let changed = false;

  if (streak.lastCheckedDate !== today) {
    if (pet.alive) streak.days += 1;
    streak.lastCheckedDate = today;
    changed = true;
  }

  if (stats.todayDate !== today) {
    stats.todayBlockedMinutes = 0;
    stats.todayDate = today;
    changed = true;
  }

  return changed;
}

// Run the rollover outside a tick too (e.g. when Chrome starts in the morning).
async function rolloverNow() {
  const { pet, streak, stats } = await chrome.storage.local.get(["pet", "streak", "stats"]);
  if (!pet || !streak || !stats) return;
  if (applyDailyRollover(pet, streak, stats)) {
    await chrome.storage.local.set({ streak, stats });
  }
}

// ---------- Badge, revive, messages (milestone 4) ----------

// Same thresholds as the popup and overlay.
function moodFor(pet) {
  if (!pet.alive || pet.health <= 0) return "dead";
  if (pet.health >= 70) return "happy";
  if (pet.health >= 40) return "sad";
  return "sick";
}

// The toolbar icon shows the pet's current face.
let currentIconMood = null;
async function updateIcon(pet) {
  const mood = pet ? moodFor(pet) : "happy";
  if (mood === currentIconMood) return;
  await chrome.action.setIcon({
    path: {
      16: `assets/pet/${mood}-16.png`,
      32: `assets/pet/${mood}-32.png`
    }
  });
  currentIconMood = mood;
}

// Badge shows health; color follows the plan: green > 60, yellow 30-60, red < 30, black when dead.
async function updateBadge(pet) {
  if (pet === undefined) ({ pet } = await chrome.storage.local.get("pet"));
  if (!pet) {
    await chrome.action.setBadgeText({ text: "" });
    await updateIcon(null);
    return;
  }

  let text;
  let color;
  if (!pet.alive) {
    text = "RIP";
    color = "#000000";
  } else {
    const health = Math.round(pet.health);
    text = String(health);
    color = health > 60 ? "#2e9d4f" : health >= 30 ? "#e0a800" : "#d93025";
  }

  await chrome.action.setBadgeText({ text });
  await chrome.action.setBadgeBackgroundColor({ color });
  await updateIcon(pet);
  if (chrome.action.setBadgeTextColor) {
    await chrome.action.setBadgeTextColor({ color: "#ffffff" });
  }
}

async function revive() {
  const { pet, streak, stats } = await chrome.storage.local.get(["pet", "streak", "stats"]);
  const newPet = {
    ...pet,
    health: 100,
    alive: true,
    bornAt: Date.now(),
    diedAt: null,
    causeOfDeath: null,
    blockedMinutesAtDeath: null
  };
  await chrome.storage.local.set({
    pet: newPet,
    streak: { ...streak, days: 0, lastCheckedDate: todayString() },
    stats: { ...stats, focusMinutes: 0 }
  });
  console.log(`[revive] ${newPet.name} is back with 100 health`);
  return newPet;
}

// Options page "Reset everything": wipe storage and write a fresh default state.
// The storage listener below then refreshes the badge and the overlay registration.
async function resetEverything() {
  await chrome.storage.local.clear();
  await chrome.storage.local.set(createDefaultState());
  await ensureAlarm();
  console.log("[reset] everything back to defaults");
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "getState") {
    chrome.storage.local.get(null).then(sendResponse);
    return true; // keep the channel open for the async reply
  }
  if (message?.type === "revive") {
    revive().then((pet) => sendResponse({ ok: true, pet }));
    return true;
  }
  if (message?.type === "reset") {
    resetEverything()
      .then(() => sendResponse({ ok: true }))
      .catch((err) => {
        console.error("[reset] failed:", err);
        sendResponse({ ok: false });
      });
    return true;
  }
  return false;
});

// ---------- Overlay registration (milestone 6) ----------

const OVERLAY_SCRIPT_ID = "focus-pet-overlay";
const OVERLAY_FILES = ["content/overlay.js"];

// "instagram.com" -> "*://*.instagram.com/*", which also matches the bare domain.
function sitePattern(site) {
  return `*://*.${site}/*`;
}

// Patterns for the blocked sites the extension has permission to run on.
// The three defaults are granted in the manifest; sites added later need
// permission granted from the options page (milestone 7).
async function overlayMatchPatterns() {
  const { settings } = await chrome.storage.local.get("settings");
  const sites = [...new Set((settings?.blockedSites ?? []).map(normalizeSite).filter(Boolean))];
  const patterns = [];
  for (const site of sites) {
    const pattern = sitePattern(site);
    try {
      if (await chrome.permissions.contains({ origins: [pattern] })) patterns.push(pattern);
    } catch {
      // invalid pattern: skip it rather than break registration for every site
    }
  }
  return patterns;
}

// Register the overlay content script for the current blocked sites.
// Calls are chained so two syncs never race into a duplicate-ID error.
let overlaySync = Promise.resolve();
function syncOverlayRegistration({ injectIntoOpenTabs = false } = {}) {
  overlaySync = overlaySync
    .catch(() => {})
    .then(async () => {
      const matches = await overlayMatchPatterns();
      const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [OVERLAY_SCRIPT_ID] });
      if (existing.length > 0) {
        await chrome.scripting.unregisterContentScripts({ ids: [OVERLAY_SCRIPT_ID] });
      }
      if (matches.length > 0) {
        await chrome.scripting.registerContentScripts([{
          id: OVERLAY_SCRIPT_ID,
          matches,
          js: OVERLAY_FILES,
          runAt: "document_idle"
        }]);
      }
      // Registered scripts only run on pages loaded afterwards, so also
      // inject into blocked-site tabs that are already open.
      if (injectIntoOpenTabs && matches.length > 0) {
        const tabs = await chrome.tabs.query({ url: matches });
        await Promise.all(tabs.map((tab) =>
          chrome.scripting.executeScript({ target: { tabId: tab.id }, files: OVERLAY_FILES }).catch(() => {})
        ));
      }
      console.log("[overlay] registered for:", matches.length ? matches.join(", ") : "(no sites)");
    })
    .catch((err) => console.error("[overlay] registration failed:", err));
  return overlaySync;
}

// Any change to the pet (tick, revive, or an edit from the console) refreshes the badge.
// A change to the blocked sites re-registers the overlay.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.pet) updateBadge(changes.pet.newValue);
  if (changes.settings) {
    const before = JSON.stringify(changes.settings.oldValue?.blockedSites ?? []);
    const after = JSON.stringify(changes.settings.newValue?.blockedSites ?? []);
    if (before !== after) syncOverlayRegistration({ injectIntoOpenTabs: true });
  }
});

// Permission granted or removed from chrome://extensions or the options page.
chrome.permissions.onAdded.addListener(() => syncOverlayRegistration({ injectIntoOpenTabs: true }));
chrome.permissions.onRemoved.addListener(() => syncOverlayRegistration());

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === TICK_ALARM) tick();
});

chrome.runtime.onStartup.addListener(async () => {
  await ensureAlarm();
  await rolloverNow();
  await updateBadge();
  await syncOverlayRegistration();
});

chrome.runtime.onInstalled.addListener(async (details) => {
  const written = await ensureState();
  await ensureAlarm();
  await updateBadge();
  await syncOverlayRegistration({ injectIntoOpenTabs: true });
  console.log("Focus Pet", details.reason, "- wrote defaults for:", written.length ? written.join(", ") : "nothing (state already exists)");
});
