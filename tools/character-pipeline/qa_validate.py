#!/usr/bin/env python3
"""Validate generated Slotbound assets and write a machine-readable report."""
import hashlib
import json
from pathlib import Path
from PIL import Image

ROOT=Path(__file__).resolve().parents[2]
PUBLIC=ROOT/"public"
ASSETS=PUBLIC/"assets"
REPORT=ROOT/"review"/"qa_report.json"
EXPECTED_FRAMES=["idle_0","idle_1","idle_2","idle_3","walk_0","walk_1","walk_2","walk_3","attack_0","attack_1","attack_2","attack_3","hit_0","hit_1","absorb_0","absorb_1","skill_0","skill_1","skill_2","skill_3"]

def main():
    manifest=json.loads((ROOT/"src"/"data"/"roster_manifest.json").read_text(encoding="utf-8"))
    checks=[]; failures=[]
    def check(name,passed,details):
        checks.append({"name":name,"status":"pass" if passed else "fail","details":details})
        if not passed: failures.append(name)

    groups=[("allies",manifest["allies"],155),("enemies",manifest["enemies"],24),("bosses",manifest["bosses"],6)]
    sprite_records=[]; dimensions_ok=True; json_ok=True; alpha_ok=True; frames_ok=True; baseline_ok=True
    for folder,records,count in groups:
        pngs=list((ASSETS/"sprites"/folder).glob("*.png"));jsons=list((ASSETS/"sprites"/folder).glob("*.json"))
        check(f"{folder}_file_counts",len(pngs)==count and len(jsons)==count,{"png":len(pngs),"json":len(jsons),"expected_each":count})
        for unit in records:
            rel=unit["assets"]["sheet"]
            path=PUBLIC/rel
            sprite_records.append((folder,unit,path))
            try:
                im=Image.open(path).convert("RGBA")
                fw=unit["assets"]["frame_w"];fh=unit["assets"]["frame_h"]
                if im.size!=(fw*4,fh*5): dimensions_ok=False
                alpha=im.getchannel("A"); vals=set(alpha.get_flattened_data())
                if not ({0,255} >= vals and 0 in vals): alpha_ok=False
                atlas_path=PUBLIC/unit["assets"]["atlas"]
                atlas=json.loads(atlas_path.read_text(encoding="utf-8"))
                if list(atlas["frames"].keys())!=EXPECTED_FRAMES:json_ok=False
                meta=atlas["meta"]
                if meta["size"]!={"w":fw*4,"h":fh*5} or meta["image"]!=path.name:json_ok=False
                for i,key in enumerate(EXPECTED_FRAMES):
                    x=(i%4)*fw;y=(i//4)*fh
                    cell=im.crop((x,y,x+fw,y+fh)).convert("RGBA")
                    ca=cell.getchannel("A")
                    if ca.getbbox() is None:frames_ok=False
                    # The shared planted foot pixel is at the bottom row of each grounded frame.
                    expected_y=74 if folder=="bosses" else 44
                    if ca.getbbox() is None or ca.getbbox()[3]-1!=expected_y:baseline_ok=False
            except Exception as exc:
                dimensions_ok=False;json_ok=False;alpha_ok=False;frames_ok=False;baseline_ok=False
                failures.append(f"read:{unit['id']}:{type(exc).__name__}")
    check("sprite_dimensions",dimensions_ok,{"infantry":[192,240],"cavalry":[256,240],"bosses":[320,400],"contract":"4x5 frames per manifest cell size"})
    check("phaser_atlases",json_ok,"20 exact ordered frame keys; JSON Hash full-cell metadata")
    check("binary_rgba_alpha",alpha_ok,"All sprite sheets are RGBA with transparent pixels and alpha limited to 0/255")
    check("frame_occupancy",frames_ok,"All 20 cells in each sheet contain visible pixels")
    check("shared_baseline",baseline_ok,"Every frame reaches y=44 (units) or y=74 (bosses)")

    hashes={};dupes=[]
    for folder,unit,path in sprite_records:
        try:
            with Image.open(path) as im:
                im=im.convert("RGBA");digest=hashlib.sha256(str(im.size).encode()+im.tobytes()).hexdigest()
            if digest in hashes:dupes.append([hashes[digest],unit["id"]])
            else:hashes[digest]=unit["id"]
        except Exception:pass
    check("unique_unit_sprite_hashes",not dupes,{"unique":len(hashes),"expected":185,"duplicates":dupes[:20]})

    ally_classes={c:len([u for u in manifest["allies"] if u["class"]==c]) for c in ["warrior","archer","spearman","mage","cavalry","duelist","jester"]}
    tier_sizes={c:{str(t):sum(1 for u in manifest["allies"] if u["class"]==c and u["tier"]==t) for t in range(1,6)} for c in ["warrior","archer","spearman","mage","cavalry","duelist"]}
    expected_tiers={"1":1,"2":6,"3":8,"4":6,"5":4}
    tiers_ok=all(tier_sizes[c]==expected_tiers for c in tier_sizes)
    ids={u["id"] for u in manifest["allies"]}
    links_ok=len(ids)==len(manifest["allies"]) and all(all(x in ids for x in u["promotes_to"]+(u["promotes_from"] or [])) for u in manifest["allies"])
    roster_ok=(len(manifest["allies"])==155 and len(manifest["enemies"])==24 and len(manifest["bosses"])==6 and ally_classes=={"warrior":25,"archer":25,"spearman":25,"mage":25,"cavalry":25,"duelist":25,"jester":5} and tiers_ok and links_ok)
    check("roster_distribution",roster_ok,{"allies":len(manifest["allies"]),"by_class":ally_classes,"main_class_tiers":tier_sizes,"expected_tiers":expected_tiers,"promotion_links_valid":links_ok,"enemies":len(manifest["enemies"]),"bosses":len(manifest["bosses"])})

    fx_path=ROOT/"src"/"data"/"effect_manifest.json"
    fx_missing=[];fx_count=0
    if fx_path.is_file():
        fx=json.loads(fx_path.read_text(encoding="utf-8"));fx_count=len(fx.get("effects",[]))
        for item in fx.get("effects",[]):
            for key in ("sheet","atlas"):
                if not (PUBLIC/item[key]).is_file():fx_missing.append(item[key])
    else:fx_missing.append(str(fx_path))
    check("pixelfx_effects",fx_count==7 and not fx_missing,{"effects":fx_count,"expected":7,"missing":fx_missing,"license":"MIT"})

    portraits=list((ASSETS/"portraits").glob("*.png"));icons=list((ASSETS/"icons"/"slots").glob("*.png"))
    portrait_ok=len(portraits)==161 and all(Image.open(p).size==(32,32) for p in portraits)
    icon_ok=len(icons)==14 and all(Image.open(p).size in ((24,24),(32,32)) for p in icons)
    check("portrait_dimensions_and_count",portrait_ok,{"count":len(portraits),"expected":161,"dimensions":"32x32"})
    check("slot_icon_dimensions_and_count",icon_ok,{"count":len(icons),"expected":14,"sizes":["24x24","32x32"]})

    missing=[]
    for group in ("allies","enemies","bosses"):
        for unit in manifest[group]:
            for key in ("sheet","atlas"):
                if not (PUBLIC/unit["assets"][key]).is_file():missing.append(unit["assets"][key])
            if "portrait" in unit["assets"] and not (PUBLIC/unit["assets"]["portrait"]).is_file():missing.append(unit["assets"]["portrait"])
    for slot in manifest["slot_symbols"]:
        for key in ("asset_24","asset_32"):
            if not (PUBLIC/slot[key]).is_file():missing.append(slot[key])
    check("manifest_paths_exist",not missing,{"missing":missing[:30],"missing_count":len(missing)})

    report={"status":"pass" if not failures else "fail","summary":{"checks":len(checks),"passed":sum(c["status"]=="pass" for c in checks),"failed":sum(c["status"]=="fail" for c in checks),"unit_sprite_hashes":len(hashes)},"checks":checks,"failures":failures}
    REPORT.parent.mkdir(parents=True,exist_ok=True);REPORT.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(report["summary"]|{"status":report["status"],"report":str(REPORT)},ensure_ascii=False))
    if failures: raise SystemExit(1)
if __name__=="__main__":main()
