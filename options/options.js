// Focus Pet options page (milestone 7).
// Edit the pet's name, blocked sites, damage and heal rates, the overlay toggle,
// and reset everything. Every change is saved straight to chrome.storage.local.

const els = {
  name: document.getElementById("pet-name"),
  siteList: document.getElementById("site-list"),
  sitesEmpty: document.getElementById("sites-empty"),
  addForm: document.getElementById("add-site"),
  newSite: document.getElementById("new-site"),
  siteMessage: document.getElementById("site-message"),
  damage: document.getElementById("damage"),
  damageValue: document.getElementById("damage-value"),
  damageHint: document.getElementById("damage-hint"),
  heal: document.getElementById("heal"),
  healValue: document.getElementById("heal-value"),
  overlay: document.getElementById("overlay-enabled"),
  reset: document.getElementById("reset"),
  toast: document.getElementById("toast")
};

const LIMITS = {
  damage: { min: 1, max: 20 },
  heal: { min: 1, max: 60 }
};

let settings = null;
let pet = null;
// Sites the overlay can't run on because host permission wasn't granted.
let sitesWithoutOverlay = new Set();

// ---------- Helpers ----------

// Same rules as background.js: "https://www.Instagram.com/x" -> "instagram.com".
function normalizeSite(site) {
  let s = String(site).trim().toLowerCase();
  s = s.replace(/^[a-z]+:\/\//, "").split("/")[0].split("?")[0].split("#")[0].split(":")[0];
  s = s.split("@").pop(); // drop any "user@" part
  return s.replace(/^www\./, "").replace(/\.$/, "");
}

// A bare hostname with at least one dot, e.g. "reddit.com" or "news.ycombinator.com".
const HOSTNAME_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;

function isValidHostname(host) {
  return HOSTNAME_RE.test(host);
}

// The blocked site that already covers this host, if any ("m.youtube.com" -> "youtube.com").
function coveringSite(host, sites) {
  return sites.find((s) => host === s || host.endsWith("." + s)) ?? null;
}

function sitePattern(site) {
  return `*://*.${site}/*`;
}

function clamp(value, { min, max }) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

let toastTimer = null;
function showToast(text = "Saved") {
  els.toast.textContent = text;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { els.toast.hidden = true; }, 1400);
}

function setSiteMessage(text, kind = "") {
  els.siteMessage.textContent = text;
  els.siteMessage.className = `form-message ${kind}`.trim();
}

// Read-modify-write so a save never overwrites a field changed elsewhere.
async function saveSettings(patch) {
  const { settings: current } = await chrome.storage.local.get("settings");
  settings = { ...current, ...patch };
  await chrome.storage.local.set({ settings });
  showToast();
}

// ---------- Rendering ----------

function renderSites() {
  const sites = settings?.blockedSites ?? [];
  els.siteList.replaceChildren(...sites.map((site) => {
    const li = document.createElement("li");
    li.className = "site";

    const name = document.createElement("span");
    name.className = "site-name";
    name.textContent = site;
    li.append(name);

    if (sitesWithoutOverlay.has(site)) {
      const note = document.createElement("span");
      note.className = "site-note";
      note.textContent = "no overlay";
      note.title = "Tracked, but the pet card can't show here because site access wasn't allowed.";
      li.append(note);
    }

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Remove ${site}`);
    remove.addEventListener("click", () => removeSite(site));
    li.append(remove);

    return li;
  }));
  els.sitesEmpty.hidden = sites.length > 0;
}

function renderDamage(value) {
  els.damageValue.textContent = `-${value} HP`;
  const minutes = Math.ceil(100 / value);
  els.damageHint.textContent = `A full-health pet dies after about ${minutes} min on blocked sites.`;
}

function renderHeal(value) {
  els.healValue.textContent = value === 1 ? "1 min" : `${value} min`;
}

function render() {
  if (document.activeElement !== els.name) els.name.value = pet?.name ?? "";
  els.name.disabled = !pet;

  if (!settings) return;
  renderSites();

  const damage = clamp(settings.damagePerMinute, LIMITS.damage);
  els.damage.value = String(damage);
  renderDamage(damage);

  const heal = clamp(settings.healEveryMinutes, LIMITS.heal);
  els.heal.value = String(heal);
  renderHeal(heal);

  els.overlay.checked = settings.overlayEnabled !== false;
}

// Which blocked sites lack the host permission the overlay needs.
async function refreshOverlayAccess() {
  const sites = settings?.blockedSites ?? [];
  const missing = new Set();
  await Promise.all(sites.map(async (site) => {
    try {
      if (!(await chrome.permissions.contains({ origins: [sitePattern(site)] }))) missing.add(site);
    } catch {
      missing.add(site);
    }
  }));
  sitesWithoutOverlay = missing;
  renderSites();
}

// ---------- Pet name ----------

async function saveName() {
  const name = els.name.value.trim().replace(/\s+/g, " ").slice(0, 20);
  if (!name) {
    els.name.value = pet?.name ?? "";
    return;
  }
  const { pet: current } = await chrome.storage.local.get("pet");
  if (!current || current.name === name) return;
  await chrome.storage.local.set({ pet: { ...current, name } });
  showToast();
}

els.name.addEventListener("change", saveName);
els.name.addEventListener("keydown", (event) => {
  if (event.key === "Enter") els.name.blur();
});

// ---------- Blocked sites ----------

els.addForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const raw = els.newSite.value;
  const site = normalizeSite(raw);
  const sites = settings?.blockedSites ?? [];

  if (!raw.trim()) {
    setSiteMessage("Type a site, like reddit.com.", "error");
    els.newSite.setAttribute("aria-invalid", "true");
    return;
  }
  if (!isValidHostname(site)) {
    setSiteMessage(`"${raw.trim()}" doesn't look like a website. Try something like reddit.com.`, "error");
    els.newSite.setAttribute("aria-invalid", "true");
    return;
  }
  const covered = coveringSite(site, sites);
  if (covered) {
    setSiteMessage(covered === site ? `${site} is already blocked.` : `${site} is already covered by ${covered}.`, "warn");
    return;
  }

  els.newSite.removeAttribute("aria-invalid");

  // chrome.permissions.request needs the click's user gesture, so call it
  // before any await. It resolves true at once if access is already granted.
  const permission = chrome.permissions.request({ origins: [sitePattern(site)] }).catch(() => false);

  (async () => {
    const granted = await permission;

    // Sites that the new one covers (adding "google.com" absorbs "mail.google.com").
    const { settings: current } = await chrome.storage.local.get("settings");
    const kept = (current?.blockedSites ?? []).filter((s) => !(s === site || s.endsWith("." + site)));
    await saveSettings({ blockedSites: [...kept, site] });

    els.newSite.value = "";
    if (granted) {
      setSiteMessage(`Added ${site}.`, "ok");
    } else {
      setSiteMessage(`Added ${site}. Time there still counts, but the pet card won't show without site access.`, "warn");
    }
    await refreshOverlayAccess();
  })().catch((err) => {
    console.error("Adding site failed:", err);
    setSiteMessage("Couldn't add that site. Try again.", "error");
  });
});

els.newSite.addEventListener("input", () => {
  els.newSite.removeAttribute("aria-invalid");
  if (els.siteMessage.classList.contains("error")) setSiteMessage("");
});

async function removeSite(site) {
  const { settings: current } = await chrome.storage.local.get("settings");
  await saveSettings({ blockedSites: (current?.blockedSites ?? []).filter((s) => s !== site) });
  setSiteMessage(`Removed ${site}.`, "ok");

  // Give back site access we asked for. The three default sites are required
  // in the manifest and can't be removed, so that call fails harmlessly.
  try {
    await chrome.permissions.remove({ origins: [sitePattern(site)] });
  } catch {
    // required permission: keep it
  }
  await refreshOverlayAccess();
}

// ---------- Rules ----------

// Sliders update their label live and save when released.
els.damage.addEventListener("input", () => renderDamage(clamp(els.damage.value, LIMITS.damage)));
els.damage.addEventListener("change", () => saveSettings({ damagePerMinute: clamp(els.damage.value, LIMITS.damage) }));

els.heal.addEventListener("input", () => renderHeal(clamp(els.heal.value, LIMITS.heal)));
els.heal.addEventListener("change", () => saveSettings({ healEveryMinutes: clamp(els.heal.value, LIMITS.heal) }));

els.overlay.addEventListener("change", () => saveSettings({ overlayEnabled: els.overlay.checked }));

// ---------- Reset ----------

els.reset.addEventListener("click", async () => {
  const name = pet?.name ?? "your pet";
  const ok = confirm(`Reset everything?\n\n${name}, your streak, your stats and all settings go back to the defaults. This can't be undone.`);
  if (!ok) return;

  els.reset.disabled = true;
  try {
    const result = await chrome.runtime.sendMessage({ type: "reset" });
    if (!result?.ok) throw new Error("background did not confirm the reset");
    setSiteMessage("");
    showToast("Everything was reset");
    // The storage listener re-renders with the defaults.
  } catch (err) {
    console.error("Reset failed:", err);
    showToast("Reset failed. Try again.");
  } finally {
    els.reset.disabled = false;
  }
});

// ---------- Live updates ----------

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.pet) pet = changes.pet.newValue ?? null;
  if (changes.settings) settings = changes.settings.newValue ?? null;
  if (changes.pet || changes.settings) render();
  if (changes.settings) refreshOverlayAccess();
});

// Access granted or removed from chrome://extensions while this page is open.
chrome.permissions.onAdded.addListener(refreshOverlayAccess);
chrome.permissions.onRemoved.addListener(refreshOverlayAccess);

async function load() {
  const data = await chrome.storage.local.get(["pet", "settings"]);
  pet = data.pet ?? null;
  settings = data.settings ?? null;
  render();
  await refreshOverlayAccess();
}

load();
