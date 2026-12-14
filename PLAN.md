# Focus Pet — Chrome Extension (v1)

A Chrome extension with a virtual pet. Time spent on distracting sites (Instagram, TikTok, YouTube) hurts the pet. Staying focused heals it. If health hits 0, the pet dies.

**Goal of v1:** small, fun, works reliably, looks good on screen recordings. No backend, no accounts, no payments, no AI APIs.

---

## Tech constraints
- Chrome Extension **Manifest V3**
- Plain **JavaScript, HTML, CSS**, with no frameworks and no build step (load unpacked directly)
- Persistence: `chrome.storage.local`
- Timing: `chrome.alarms` (MV3 service workers sleep, so never rely on `setInterval` in the background)
- Permissions: only what is needed (`storage`, `alarms`, `tabs`, plus host permissions for blocked sites)

## File structure
```
focus-pet/
├── manifest.json
├── background.js        # service worker: tracking + health logic
├── popup/
│   ├── popup.html
│   ├── popup.css
│   └── popup.js
├── content/
│   ├── overlay.js       # sad-pet overlay on blocked sites
│   └── overlay.css
├── options/
│   ├── options.html
│   ├── options.css
│   └── options.js
├── assets/
│   └── pet/             # sprites: happy, sad, sick, dead (+ icons 16/48/128)
├── README.md
└── PLAN.md
```

## Data model (`chrome.storage.local`)
```js
{
  pet: {
    name: "Mochi",
    health: 100,          // 0..100
    alive: true,
    bornAt: 1734000000000,
    diedAt: null
  },
  streak: {
    days: 0,              // consecutive days the pet stayed alive
    lastCheckedDate: "2026-12-13"
  },
  settings: {
    blockedSites: ["instagram.com", "tiktok.com", "youtube.com"],
    damagePerMinute: 5,
    healEveryMinutes: 10, // +1 health per this many minutes off blocked sites
    overlayEnabled: true
  },
  stats: {
    todayBlockedMinutes: 0,
    todayDate: "2026-12-13"
  }
}
```

## Core logic (background.js)
1. On install: write the default state above.
2. Create an alarm `tick` that fires **every 1 minute**.
3. On each `tick`:
   - Find the **active tab in the focused window**. If Chrome isn't focused, count it as "not on a blocked site".
   - If its hostname matches a blocked site (including subdomains such as `www.` and `m.`):
     - `health -= damagePerMinute`, `todayBlockedMinutes += 1`
   - Otherwise, count a focus minute. Every `healEveryMinutes` focus minutes: `health += 1` (max 100).
   - Clamp health to 0..100. If health reaches 0: `alive = false`, `diedAt = now`, `streak.days = 0`.
   - On a new calendar day: if the pet is alive, `streak.days += 1`; reset `todayBlockedMinutes`.
4. Update the extension **badge** with the current health number; badge color green > 60, yellow 30–60, red < 30, black when dead.
5. Expose a message handler for `revive` (health = 100, alive = true, new `bornAt`) and `getState`.

## Pet moods (derived from health)
| Health | Mood | Sprite | Message |
|---|---|---|---|
| 70–100 | happy | 😊 | "Mochi is happy! Keep going." |
| 40–69 | sad | 😢 | "Mochi misses you..." |
| 1–39 | sick | 🤒 | "Mochi is getting sick. Close the tab!" |
| 0 | dead | 💀 | "Mochi died. You spent X min on Instagram today." |

Start with emoji or CSS. Swap in pixel-art sprites later (free, properly licensed assets only).

## Popup
- Pet sprite, large and centered, with a simple idle animation (CSS bounce)
- Pet name (click to rename)
- Animated health bar whose color follows the mood
- Streak: "🔥 3 days"
- Today: "📱 12 min on blocked sites"
- When dead: grayscale pet, cause-of-death text, **Revive** button (resets the streak)
- Link to the settings page

## Overlay (content script on blocked sites)
- Small card fixed in the bottom-right corner: pet sprite + health + a guilt line ("You're hurting Mochi 😢")
- Updates every minute (listen to `chrome.storage.onChanged`)
- Can be minimized; never blocks the page completely in v1
- Styles fully scoped (prefix classes or use a Shadow DOM) so the site's CSS can't break it

## Options page
- Add or remove blocked sites (validate input, store bare hostnames)
- Damage per minute (1–20), heal rate
- Toggle the overlay
- "Reset everything" button (with confirm)

---

## Build milestones (one at a time, test, commit)
1. **Skeleton:** manifest + empty popup loads with no errors in `chrome://extensions`.
2. **State:** default state saved on install; popup reads and shows health.
3. **Tracking:** alarm tick + blocked-site detection + health changes. Test with `damagePerMinute: 20`.
4. **Moods and death:** mood sprites, death state, revive button, badge.
5. **Streak and stats:** daily rollover, today's minutes.
6. **Overlay:** content script on blocked sites.
7. **Options page.**
8. **Polish:** animations, icons, README with a GIF.

### Definition of done for v1
- [ ] Loads unpacked with zero console errors
- [ ] Health drops while on Instagram and recovers off it
- [ ] Pet dies at 0, revive works, streak resets
- [ ] State survives closing and reopening Chrome
- [ ] Overlay shows on blocked sites and never breaks them
- [ ] README: what it is, a GIF, install steps (load unpacked)

---

## Content plan (record while building)
Keep **OBS** recording the whole time. Save clips of:
- The empty folder → the first pet appearing (milestone 2)
- The first time health drops on Instagram (milestone 3)
- **The first death** 💀 (milestone 4): this is the hook clip
- Bugs and funny errors

**Videos from this app:**
1. "I built a pet that dies if I open Instagram" (main demo, show the death in the first 2 seconds)
2. "Building it in 3 days" (montage)
3. "I let my pet die on purpose to see what happens"
4. "You name my pet" (comment engagement), then "Mochi 2.0"
5. "Day 7 with the pet: my screen time went from X to Y" (use your real numbers)

CTA on every video: **"Comment PET and I'll send you the link."**

## Later (not v1)
- Chrome Web Store release ($5 one-time developer fee)
- Several pets and skins, levels and evolution
- Weekly report
- Firefox version
