// Focus Pet popup.
// Milestones 4-5: moods, death screen, revive, streak and today's blocked minutes.

const els = {
  popup: document.getElementById("popup"),
  pet: document.getElementById("pet"),
  name: document.getElementById("pet-name"),
  healthValue: document.getElementById("health-value"),
  healthBar: document.getElementById("health-bar"),
  healthFill: document.getElementById("health-fill"),
  status: document.getElementById("status"),
  streak: document.getElementById("streak"),
  todayMinutes: document.getElementById("today-minutes"),
  revive: document.getElementById("revive"),
  reviveNote: document.getElementById("revive-note")
};

const MOODS = ["happy", "sad", "sick", "dead"];
const SPRITES = { happy: "😊", sad: "😢", sick: "🤒", dead: "💀" };

let state = { pet: null, streak: null, stats: null };

// Local calendar date as "YYYY-MM-DD", matching background.js.
function todayString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// Today's minutes, or 0 if the stored count is from an earlier day
// (the popup can open after midnight before the next check resets it).
function todayBlockedMinutes(stats) {
  if (!stats || stats.todayDate !== todayString()) return 0;
  return stats.todayBlockedMinutes ?? 0;
}

function moodFor(pet) {
  if (!pet.alive || pet.health <= 0) return "dead";
  if (pet.health >= 70) return "happy";
  if (pet.health >= 40) return "sad";
  return "sick";
}

function messageFor(mood, pet) {
  const name = pet.name;
  switch (mood) {
    case "happy":
      return `${name} is happy! Keep going.`;
    case "sad":
      return `${name} misses you...`;
    case "sick":
      return `${name} is getting sick. Close the tab!`;
    case "dead": {
      const minutes = pet.blockedMinutesAtDeath ?? todayBlockedMinutes(state.stats);
      const where = pet.causeOfDeath ? ` on ${pet.causeOfDeath}` : " on distracting sites";
      const when = pet.diedAt && todayString(new Date(pet.diedAt)) !== todayString() ? "that day" : "today";
      return `${name} died. You spent ${minutes} min${where} ${when}.`;
    }
  }
}

function render() {
  const { pet, streak, stats } = state;

  if (!pet) {
    els.name.textContent = "No pet yet";
    els.status.textContent = "Reload the extension in chrome://extensions to hatch your pet.";
    return;
  }

  const health = Math.max(0, Math.min(100, Math.round(pet.health)));
  const mood = moodFor(pet);

  els.popup.classList.remove(...MOODS.map((m) => `mood-${m}`));
  els.popup.classList.add(`mood-${mood}`);

  els.pet.textContent = SPRITES[mood];
  els.name.textContent = pet.name;
  els.healthValue.textContent = `${health} / 100`;
  els.healthBar.setAttribute("aria-valuenow", String(health));
  els.healthFill.style.width = `${health}%`;
  els.status.textContent = messageFor(mood, pet);

  const days = streak?.days ?? 0;
  els.streak.textContent = `${days} ${days === 1 ? "day" : "days"}`;
  els.todayMinutes.textContent = `${todayBlockedMinutes(stats)} min on blocked sites today`;

  const dead = mood === "dead";
  els.revive.hidden = !dead;
  els.reviveNote.hidden = !dead;
}

async function load() {
  const { pet, streak, stats } = await chrome.storage.local.get(["pet", "streak", "stats"]);
  state = { pet: pet ?? null, streak: streak ?? null, stats: stats ?? null };
  render();
}

els.revive.addEventListener("click", async () => {
  els.revive.disabled = true;
  try {
    await chrome.runtime.sendMessage({ type: "revive" });
    // The storage listener below re-renders with the revived pet.
  } catch (err) {
    console.error("Revive failed:", err);
    els.status.textContent = "Couldn't revive. Try reopening the popup.";
  } finally {
    els.revive.disabled = false;
  }
});

document.getElementById("open-settings").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
  window.close();
});

// Keep the popup live while it's open.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  let changed = false;
  for (const key of ["pet", "streak", "stats"]) {
    if (changes[key]) {
      state[key] = changes[key].newValue ?? null;
      changed = true;
    }
  }
  if (changed) render();
});

load();
