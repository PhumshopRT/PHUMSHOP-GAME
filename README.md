# Slotbound Pixel: 2D Roguelite Auto-Battler

A Slotbound-faithful 2D pixel-art roguelite auto-battler defense game built with **Phaser 3**, **TypeScript**, **Vite**, and pre-baked **`pixelfx`** sprite-sheet VFX. Designed for both **iPad Safari (Touch Landscape & Portrait)** and **PC (Mouse + Keyboard)**.

## Architecture & Key Decisions (JEV System One)
- **Hybrid DOM Cabinet + Phaser 3 Canvas:** Pixel-art DOM shell powers the Top Status Bar, 3x3 Slot Cabinet, Bottom Synergy/Items/Inspector strip, and modals (`44px+` touch targets), while Phaser 3 owns the 2D side-lane battlefield, drag-and-drop, animations, and GPU sprite VFX.
- **Responsive iPad & Desktop Layout:** Side-by-side cabinet + battlefield in Landscape/Desktop; automatically stacks Battlefield on top and Slot Cabinet on bottom in Portrait mode.
- **Baked `pixelfx` VFX:** 17 real sprite-sheet effects baked into `public/assets/fx/` (`sword-slash`, `double-slash`, `thrust`, `heavy-cleave`, `hit-spark`, `crit-hit`, `shield-block`, `ground-slam`, `fireball`, `frost-nova`, `zap-hit`, `heal`, `poof`, `coin-drop`, `level-up`, `collect-burst`, `heart-lost`).
- **Auto-Plugging Codex Assets:** Automatically loads `src/data/roster_manifest.json` and `public/assets/sprites/` + `public/assets/icons/slots/` when available, falling back cleanly to 16-bit procedural pixel placeholders beforehand.

## Controls
### iPad / Touch
- **Spin / Nudge / Start Wave / Shop:** Tap cabinet arcade buttons (`44px+` targets).
- **Move Unit:** Drag any unit inside the left deployment zone.
- **Absorb:** Drag a donor unit onto a target unit until the green `ABSORB!` ring appears, or toggle `ABSORB: ON` and tap target then donor.
- **Protect Key Units:** Tap unit -> tap `LOCK [L]` before using `ABSORB UNLOCKED`.

### PC Keyboard Shortcuts
- `Space`: Spin 3x3 Slot Machine
- `1` / `2` / `3`: Nudge Column 1 / 2 / 3 (`Shift+1/2/3` nudges reverse)
- `Enter`: Start Wave / Judgment Wave
- `A`: Toggle Absorb Mode
- `L`: Lock / Unlock Selected Unit
- `S`: Open Essence Shop
- `F`: Toggle `1x / 2x` Battle Speed
- `Esc`: Close Modal

## Scripts
```bash
npm install
npm test
npm run typecheck
npm run build
npm run dev
```
