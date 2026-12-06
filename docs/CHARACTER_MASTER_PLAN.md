# Slotbound Character Master Plan

## Art direction and rig
Hand-authored ASCII pixel masks are stamped one source pixel at a time; character parts do not use antialiased primitives. Shared hue-shifted outline is #181425, lighting is top-left at 315 degrees, and each material uses a stepped 3–4 tone ramp. PNGs use RGBA with binary alpha and nearest-neighbor scaling.

Virtual resolution is 640×360. Allies face right; enemies and bosses face left. Infantry use 48×48 frames, a 20×24 head-to-boot envelope centered at x=24, and grounded feet at y=44. Cavalry use 64×48 frames; mount contacts y=44 and rider remains infantry scale. Bosses use 80×80 frames, anchor (40,74), and a 2–2.5× silhouette.

The visual target follows the supplied Slotbound screenshots: short, sturdy fantasy figures; prominent equipment silhouettes; dark inked edges; compact high-contrast palettes; and tiny bright accents reserved for eyes, metal and magic. The screenshots guide proportion and readability; every sprite here has original masks and recipes.

## Classes and roster
Each main class has 25 units: one normal starter, six advanced branches, eight rare elites, six legendary evolutions, and four prism apex units. Ten factions recur across branches; recipes combine face/hair, headgear, armor, weapon geometry, offhand, back silhouette, faction motif and tier effects. Jesters have five factionless wildcard forms across all tiers. Promotion paths are stored in both directions.

| Class | Job | Shape language |
|---|---|---|
| Warrior | tank / bruiser | shields, broad blades, axes, hammers, heavy helms |
| Archer | physical backline | bows, crossbows, quivers, ranger hoods |
| Spearman | reach / anti-charge | spears, pikes, halberds, tridents |
| Mage | AoE / healer support | staves, tomes, robes, healing glyphs |
| Cavalry | charger / banner | horse, wolf, stag, pegasus, void mount |
| Duelist | high-crit carry | twin daggers, katana, rapier, agile coats |
| Jester | wildcard | cap, cards, bells, chaos energy |

## Factions
Empire is royal blue/gold; Outlaw crimson/charcoal; Forest emerald/bark; Tribe ochre/bone/fur; Abyss purple/teal; Celestial pearl/cyan/gold; Arcane violet/magenta; Undead ivory/necrotic green; Holy silver/radiant gold; Engineer brass/copper/cyan lens. Each has 2/4/6 synergy thresholds. Shared skin, hair, metal and tier glow ramps live in palettes.json.

## Animation and Phaser handoff
Each 4×5 sheet orders idle_0..3, walk_0..3, attack_0..3, hit_0, hit_1, absorb_0, absorb_1, skill_0..3. Dimensions are 192×240 infantry, 256×240 cavalry and 320×400 boss. JSON Hash entries are untrimmed full cells, source size matches the frame, scale is 1, and anchors are bottom-center. Grounded motion keeps the planted baseline stable.

Run build_all.py --phase1 for the architecture and seven starter sheets; inspect the 4× animation contact sheet. Run build_all.py for full compilation, qa_validate.py for machine checks, and build_review_sheets.py for class, foe, boss and slot sheets. Optional Pixelfx exports in public/assets/effects are separate effect atlases; the effect manifest records timing, source and license. Phaser uses manifest paths and anchors with nearest filtering and integer camera zoom. Runtime game code is outside this package.
