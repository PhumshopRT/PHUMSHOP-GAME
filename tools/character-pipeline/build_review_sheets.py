#!/usr/bin/env python3
"""Build nearest-neighbor 4x review sheets over checkerboard backdrops."""
import json
import argparse
from pathlib import Path
from PIL import Image
from build_all import FRAMES, SLOTS

ROOT=Path(__file__).resolve().parents[2]
PUBLIC=ROOT/"public"
ASSETS=PUBLIC/"assets"
OUT=ROOT/"review"
SCALE=4

def checker(w,h,ground_y=None):
    im=Image.new("RGBA",(w,h),(0,0,0,0));p=im.load()
    for y in range(h):
        for x in range(w):
            if ground_y is not None and y>=ground_y:
                p[x,y]=(69,116,63,255) if ((x+y//2)%7) else (93,143,73,255)
            else:
                p[x,y]=(72,70,86,255) if ((x//4+y//4)%2==0) else (100,98,113,255)
    return im

def frame(path,index):
    sh=Image.open(path).convert("RGBA");fw=sh.width//4;fh=sh.height//5
    return sh.crop(((index%4)*fw,(index//4)*fh,(index%4+1)*fw,(index//4+1)*fh))

def cell_for(path,index,cell_w,cell_h,ground_y=None,center_y=False):
    bg=checker(cell_w,cell_h,ground_y);spr=frame(path,index)
    x=(cell_w-spr.width)//2;y=(cell_h-spr.height) if center_y else 0
    bg.alpha_composite(spr,(x,y))
    return bg

def save4(im,path):
    path.parent.mkdir(parents=True,exist_ok=True)
    im.resize((im.width*SCALE,im.height*SCALE),Image.Resampling.NEAREST).save(path,optimize=True)

def phase1(manifest):
    classes=["warrior","archer","spearman","mage","cavalry","duelist","jester"]
    base=Image.new("RGBA",(64*len(classes),48*len(FRAMES)),(0,0,0,0))
    for col,cls in enumerate(classes):
        unit=next(u for u in manifest["allies"] if u["class"]==cls and u["tier"]==1)
        path=PUBLIC/unit["assets"]["sheet"]
        for i in range(len(FRAMES)):
            tile=cell_for(path,i,64,48,44)
            base.alpha_composite(tile,(col*64,i*48))
    save4(base,OUT/"phase1_7classes_anim.png")

def class_sheets(manifest):
    for cls in ["warrior","archer","spearman","mage","cavalry","duelist","jester"]:
        units=[u for u in manifest["allies"] if u["class"]==cls]
        cols=5 if len(units)>5 else 5;rows=(len(units)+cols-1)//cols;cw=64 if cls=="cavalry" else 48;ch=48
        sheet=Image.new("RGBA",(cols*cw,rows*ch),(0,0,0,0))
        for i,u in enumerate(units):
            tile=cell_for(PUBLIC/u["assets"]["sheet"],0,cw,ch)
            sheet.alpha_composite(tile,((i%cols)*cw,(i//cols)*ch))
        save4(sheet,OUT/(f"class_{cls}_{len(units)}.png"))

def enemy_boss_sheet(manifest):
    records=[("enemy",u) for u in manifest["enemies"]]+[("boss",u) for u in manifest["bosses"]]
    cols=5;cw=80;ch=80;rows=(len(records)+cols-1)//cols
    sheet=Image.new("RGBA",(cols*cw,rows*ch),(0,0,0,0))
    for i,(kind,u) in enumerate(records):
        bg=checker(cw,ch,74)
        spr=frame(PUBLIC/u["assets"]["sheet"],0)
        if kind=="enemy":bg.alpha_composite(spr,(16,30))
        else:bg.alpha_composite(spr,(0,0))
        sheet.alpha_composite(bg,((i%cols)*cw,(i//cols)*ch))
    save4(sheet,OUT/"enemies_and_bosses.png")

def slot_sheet(manifest):
    cw,ch=60,40;cols=7;sheet=Image.new("RGBA",(cw*cols,ch),(0,0,0,0))
    for i,entry in enumerate(manifest["slot_symbols"]):
        bg=checker(cw,ch)
        im24=Image.open(PUBLIC/entry["asset_24"]).convert("RGBA")
        im32=Image.open(PUBLIC/entry["asset_32"]).convert("RGBA")
        bg.alpha_composite(im24,(0,8));bg.alpha_composite(im32,(28,4))
        sheet.alpha_composite(bg,(i*cw,0))
    save4(sheet,OUT/"slot_icons_review.png")

def main():
    ap=argparse.ArgumentParser();ap.add_argument("--phase1-only",action="store_true");args=ap.parse_args()
    manifest=json.loads((ROOT/"src"/"data"/"roster_manifest.json").read_text(encoding="utf-8"))
    OUT.mkdir(parents=True,exist_ok=True)
    phase1(manifest)
    if args.phase1_only:
        print("Phase 1 animation review generated in",OUT);return
    class_sheets(manifest);enemy_boss_sheet(manifest);slot_sheet(manifest)
    print("Review sheets generated in",OUT)
if __name__=="__main__":main()
