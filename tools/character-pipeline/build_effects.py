#!/usr/bin/env python3
"""Export selected Pixelfx animations as separate Phaser-ready effect sheets."""
import json
import shutil
import subprocess
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
PIXELFX=ROOT/"tools"/"character-pipeline"/"pixelfx"
DEST=ROOT/"public"/"assets"/"effects"/"pixelfx"
OUT=ROOT/"src"/"data"/"effect_manifest.json"
EFFECTS=[
    ("slash_sword","melee/sword-slash","Warrior"),
    ("heavy_cleave","melee/heavy-cleave","Warrior"),
    ("double_slash","melee/double-slash","Duelist"),
    ("critical_hit","impacts/crit-hit","Duelist"),
    ("mana_burst","arcane/mana-burst","Mage"),
    ("holy_heal","holy/heal","Mage support"),
    ("healing_bloom","nature/healing-bloom","Mage support"),
]

def main():
    if not (PIXELFX/"tools"/"render.mjs").is_file():
        raise SystemExit("Pixelfx checkout is missing; see the pipeline setup instructions.")
    commit=subprocess.check_output(["git","-C",str(PIXELFX),"rev-parse","HEAD"],text=True).strip()
    DEST.mkdir(parents=True,exist_ok=True)
    records=[]
    for asset_id,source_id,job in EFFECTS:
        category,name=source_id.split("/",1)
        source=PIXELFX/"records"/category/name
        png=source/f"{name}.png";atlas=source/f"{name}.json"
        if not png.is_file() or not atlas.is_file():
            subprocess.run(["node","tools/render.mjs",source_id,"--sheet"],cwd=PIXELFX,check=True)
        data=json.loads(atlas.read_text(encoding="utf-8"))
        meta=data.get("meta",{});fx=meta.get("pixelfx",{})
        out_png=DEST/f"{asset_id}.png";out_json=DEST/f"{asset_id}.json"
        shutil.copy2(png,out_png);shutil.copy2(atlas,out_json)
        act=fx.get("act",{})
        records.append({
            "id":asset_id,"source_id":source_id,"intended_for":job,
            "sheet":f"assets/effects/pixelfx/{asset_id}.png",
            "atlas":f"assets/effects/pixelfx/{asset_id}.json",
            "frame_size":fx.get("frameSize"),"frames":fx.get("frames"),
            "columns":fx.get("columns"),"fps":fx.get("fps"),"loop":fx.get("loop",False),
            "pivot":fx.get("pivot"),"windup_seconds":act.get("windup"),
            "recovery_seconds":act.get("recovery"),
            "hit_freeze_seconds":[h.get("freeze") for h in act.get("hits",[])],
            "translucent_glow_preserved":True,
        })
    license_src=PIXELFX/"LICENSE"
    if license_src.is_file():shutil.copy2(license_src,DEST/"LICENSE")
    manifest={"source":{"repository":"https://github.com/patch-gg/pixelfx","commit":commit,"license":"MIT"},"effects":records}
    OUT.parent.mkdir(parents=True,exist_ok=True)
    OUT.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(f"Exported {len(records)} Pixelfx effect sheets to {DEST}")

if __name__=="__main__":main()
