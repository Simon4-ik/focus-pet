// Focus Pet overlay: a small card in the bottom-right corner of blocked sites.
// Lives in a closed Shadow DOM so the site's CSS can't touch it, and only the
// card itself takes clicks, so it never blocks the page.
// Styles are inlined below because a Shadow DOM can't use the page's stylesheets.

(() => {
  const HOST_TAG = "focus-pet-overlay";

  // Injected twice (extension reloaded, or registered + injected into an open tab)?
  // Tear down the old copy first so there's only ever one card.
  try {
    if (typeof window.__focusPetCleanup === "function") window.__focusPetCleanup();
  } catch {
    // the old copy belonged to a previous extension load; its context is gone
  }
  document.querySelectorAll(HOST_TAG).forEach((el) => el.remove());

  const CSS = `
    :host { all: initial; }

    .card {
      --mood: #4caf6a;
      position: fixed;
      right: 16px;
      bottom: 16px;
      z-index: 2147483647;
      display: flex;
      align-items: center;
      gap: 12px;
      width: 264px;
      padding: 12px 12px 12px 14px;
      border-radius: 16px;
      background: #fdf6ec;
      color: #3a2e25;
      box-shadow: 0 8px 28px rgba(40, 25, 10, 0.28), 0 0 0 1px rgba(58, 46, 37, 0.08);
      font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
      font-size: 13px;
      line-height: 1.35;
      text-align: left;
      animation: slide-in 0.35s ease-out;
      pointer-events: auto;
    }

    .card[hidden] { display: none; }

    .card.mood-happy { --mood: #4caf6a; }
    .card.mood-sad   { --mood: #e0a800; }
    .card.mood-sick  { --mood: #d93025; }
    .card.mood-dead  { --mood: #555555; }

    .sprite {
      position: relative;
      flex: none;
      line-height: 0;
      animation: bob 1.8s ease-in-out infinite;
    }
    .mood-sick .sprite { animation: shiver 0.35s linear infinite; }
    .mood-dead .sprite { animation: none; }
    .sprite img { display: block; width: 44px; height: 44px; image-rendering: pixelated; }
    .sprite.hit { animation: hit 0.5s ease; }

    .damage {
      position: absolute;
      left: 50%;
      top: -6px;
      transform: translateX(-50%);
      color: #d93025;
      font-size: 15px;
      font-weight: 800;
      line-height: 1;
      pointer-events: none;
      animation: float-up 1.2s ease-out forwards;
    }

    .body { flex: 1; min-width: 0; }

    .title {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      margin-bottom: 5px;
      font-weight: 700;
    }
    .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .health { flex: none; margin-left: 8px; font-size: 12px; color: #7a6a5c; font-variant-numeric: tabular-nums; }

    .track { height: 8px; border-radius: 4px; background: #ead9c4; overflow: hidden; }
    .fill {
      height: 100%;
      border-radius: 4px;
      background: var(--mood);
      transition: width 0.6s ease, background-color 0.6s ease;
    }

    .line { margin-top: 6px; color: #5a4a3c; }

    .toggle {
      align-self: flex-start;
      flex: none;
      width: 22px;
      height: 22px;
      margin: -4px -4px 0 0;
      padding: 0;
      border: none;
      border-radius: 50%;
      background: transparent;
      color: #7a6a5c;
      font: 700 16px/22px system-ui, sans-serif;
      cursor: pointer;
    }
    .toggle:hover { background: #ead9c4; }
    .toggle:focus-visible { outline: 2px solid var(--mood); outline-offset: 1px; }

    /* Minimized: a small pill with the pet and its health */
    .card.minimized {
      width: auto;
      gap: 6px;
      padding: 6px 8px 6px 10px;
      border-radius: 999px;
      cursor: pointer;
    }
    .card.minimized .sprite img { width: 26px; height: 26px; }
    .card.minimized .body { display: none; }
    .card.minimized .mini-health { display: inline; }
    .card.minimized .toggle { align-self: center; margin: 0; }

    .mini-health {
      display: none;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      color: var(--mood);
    }

    @keyframes slide-in { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }
    @keyframes bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
    @keyframes shiver {
      0%, 100% { transform: translateX(0); }
      25% { transform: translateX(-2px) rotate(-3deg); }
      75% { transform: translateX(2px) rotate(3deg); }
    }
    @keyframes hit {
      0%, 100% { transform: none; }
      20% { transform: translateX(-5px) rotate(-8deg); }
      40% { transform: translateX(5px) rotate(8deg); }
      60% { transform: translateX(-3px); }
    }
    @keyframes float-up {
      from { opacity: 1; transform: translate(-50%, 0); }
      to { opacity: 0; transform: translate(-50%, -28px); }
    }

    @media (prefers-reduced-motion: reduce) {
      .card, .sprite, .sprite.hit, .mood-sick .sprite, .damage { animation: none; }
      .fill { transition: none; }
    }
  `;

  const MOODS = ["happy", "sad", "sick", "dead"];
  function spriteUrl(mood) {
    try {
      return chrome.runtime.getURL(`assets/pet/${mood}-128.png`);
    } catch {
      return ""; // extension was reloaded; this copy is orphaned
    }
  }

  // ---------- DOM ----------

  const host = document.createElement(HOST_TAG);
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `
    <style>${CSS}</style>
    <div class="card" role="status" aria-live="polite" hidden>
      <div class="sprite" aria-hidden="true"><img alt=""></div>
      <span class="mini-health"></span>
      <div class="body">
        <div class="title"><span class="name"></span><span class="health"></span></div>
        <div class="track"><div class="fill"></div></div>
        <div class="line"></div>
      </div>
      <button type="button" class="toggle"></button>
    </div>
  `;

  const els = {
    card: root.querySelector(".card"),
    sprite: root.querySelector(".sprite"),
    spriteImg: root.querySelector(".sprite img"),
    miniHealth: root.querySelector(".mini-health"),
    name: root.querySelector(".name"),
    health: root.querySelector(".health"),
    fill: root.querySelector(".fill"),
    line: root.querySelector(".line"),
    toggle: root.querySelector(".toggle")
  };

  // Attach to <html>, not <body>: single-page apps like YouTube re-render the body.
  document.documentElement.appendChild(host);

  // ---------- State ----------

  let state = { pet: null, settings: null, minimized: false };
  let lastHealth = null;

  function normalizeSite(site) {
    let s = String(site).trim().toLowerCase();
    s = s.replace(/^[a-z]+:\/\//, "").split("/")[0].split(":")[0];
    return s.replace(/^www\./, "");
  }

  // Same rule as background.js: the site itself or any subdomain.
  function isBlockedHere(blockedSites) {
    const here = location.hostname.toLowerCase();
    return (blockedSites ?? []).some((site) => {
      const s = normalizeSite(site);
      return s && (here === s || here.endsWith("." + s));
    });
  }

  function moodFor(pet) {
    if (!pet.alive || pet.health <= 0) return "dead";
    if (pet.health >= 70) return "happy";
    if (pet.health >= 40) return "sad";
    return "sick";
  }

  function lineFor(mood, pet, settings) {
    const name = pet.name;
    switch (mood) {
      case "happy":
        return `You're hurting ${name} 😢 (-${settings.damagePerMinute} health every minute here)`;
      case "sad":
        return `${name} misses you... close this tab?`;
      case "sick":
        return `${name} is getting sick. Close the tab!`;
      case "dead":
        return `${name} died${pet.causeOfDeath ? ` on ${pet.causeOfDeath}` : ""}. Open Focus Pet to revive.`;
    }
  }

  function showDamage(amount) {
    els.sprite.classList.remove("hit");
    void els.sprite.offsetWidth; // restart the animation
    els.sprite.classList.add("hit");

    const float = document.createElement("span");
    float.className = "damage";
    float.textContent = `-${amount}`;
    els.sprite.appendChild(float);
    setTimeout(() => float.remove(), 1300);
  }

  function render() {
    const { pet, settings, minimized } = state;
    const visible = Boolean(pet && settings && settings.overlayEnabled && isBlockedHere(settings.blockedSites));
    els.card.hidden = !visible;
    if (!visible) return;

    const health = Math.max(0, Math.min(100, Math.round(pet.health)));
    const mood = moodFor(pet);

    els.card.classList.remove(...MOODS.map((m) => `mood-${m}`));
    els.card.classList.add(`mood-${mood}`);
    els.card.classList.toggle("minimized", minimized);

    if (els.spriteImg.dataset.mood !== mood) {
      const url = spriteUrl(mood);
      if (url) {
        els.spriteImg.src = url;
        els.spriteImg.dataset.mood = mood;
      }
    }

    els.name.textContent = pet.name;
    els.health.textContent = `${health} / 100`;
    els.miniHealth.textContent = String(health);
    els.fill.style.width = `${health}%`;
    els.line.textContent = lineFor(mood, pet, settings);

    els.toggle.textContent = minimized ? "+" : "–";
    els.toggle.setAttribute("aria-label", minimized ? "Expand Focus Pet" : "Minimize Focus Pet");
    els.card.title = minimized ? `${pet.name}: ${health} / 100` : "";

    if (lastHealth !== null && health < lastHealth) showDamage(lastHealth - health);
    lastHealth = health;
  }

  // ---------- Events ----------

  function setMinimized(minimized) {
    state.minimized = minimized;
    render();
    try {
      chrome.storage.local.set({ overlayMinimized: minimized });
    } catch {
      // extension was reloaded; this copy is orphaned
    }
  }

  els.toggle.addEventListener("click", (event) => {
    event.stopPropagation();
    setMinimized(!state.minimized);
  });

  // Clicking anywhere on the minimized pill expands it.
  els.card.addEventListener("click", () => {
    if (state.minimized) setMinimized(false);
  });

  function onStorageChanged(changes, area) {
    if (area !== "local") return;
    if (changes.pet) state.pet = changes.pet.newValue ?? null;
    if (changes.settings) state.settings = changes.settings.newValue ?? null;
    if (changes.overlayMinimized) state.minimized = Boolean(changes.overlayMinimized.newValue);
    if (changes.pet || changes.settings || changes.overlayMinimized) render();
  }

  chrome.storage.onChanged.addListener(onStorageChanged);

  window.__focusPetCleanup = () => {
    try {
      chrome.storage.onChanged.removeListener(onStorageChanged);
    } catch {
      // context already gone
    }
    host.remove();
  };

  chrome.storage.local.get(["pet", "settings", "overlayMinimized"]).then(({ pet, settings, overlayMinimized }) => {
    state = { pet: pet ?? null, settings: settings ?? null, minimized: Boolean(overlayMinimized) };
    render();
  });
})();
