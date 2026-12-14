# Focus Pet 🐾

A Chrome extension with a tiny pixel pet that **gets hurt every minute you spend on distracting sites** (Instagram, TikTok, YouTube) and **heals while you stay focused**. Let its health hit 0 and it dies.

<!-- Demo GIF goes here once it's recorded: ![Focus Pet demo](docs/demo.gif) -->

![Mochi in all four moods: happy, sad, sick and dead](docs/moods.png)

## How it works

- Once a minute, Focus Pet checks the tab you're looking at.
- **On a blocked site:** your pet loses health (5 per minute by default).
- **Anywhere else:** your pet heals +1 health every 10 minutes.
- As health drops, your pet goes from happy 😊 to sad 😢 to sick 🤒. At 0 it dies 💀, and the popup tells you exactly how many minutes it cost.
- Keep your pet alive through midnight to grow your 🔥 streak. Reviving a dead pet resets the streak.
- The toolbar icon shows your pet's face and its health, so you can see how it's doing without opening anything.
- On blocked sites, a small card in the corner reminds you who you're hurting. You can minimize it, and it never covers the page.

## Install (load unpacked)

Focus Pet isn't on the Chrome Web Store yet. To try it:

1. Download this repo: **Code → Download ZIP**, then unzip it. (Or `git clone https://github.com/Simon4-ik/focus-pet.git`.)
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top-right corner).
4. Click **Load unpacked** and choose the `focus-pet` folder (the one with `manifest.json` in it).
5. Pin Focus Pet from the puzzle-piece menu so the pet is always in your toolbar.

To update later, replace the folder (or `git pull`) and click the reload button on the Focus Pet card in `chrome://extensions`. Your pet survives reloads.

## Settings

Open the popup and click **⚙️ Settings** (or right-click the toolbar icon → **Options**) to:

- Rename your pet (you can also click its name in the popup)
- Add or remove blocked sites. Adding a site asks Chrome for access to it so the reminder card can show there. Time on the site counts either way.
- Change how much damage a minute costs (1–20) and how fast your pet heals
- Turn the reminder card on or off
- Reset everything

## Privacy

Everything stays on your computer in Chrome's local extension storage. There's no account, no server and no analytics. Focus Pet only looks at the address of the tab you're on, to check it against your blocked list.

## Project layout

```
manifest.json        Chrome extension manifest (Manifest V3)
background.js        Service worker: the 1-minute tick, health, streak, badge, icon
popup/               The toolbar popup
content/overlay.js   The reminder card on blocked sites (Shadow DOM)
options/             The settings page
assets/pet/          Pixel-art sprites, one per mood and size
tools/make_sprites.py  Draws the sprites (python tools/make_sprites.py, needs Pillow)
```

Plain JavaScript, HTML and CSS: no build step and no dependencies.
