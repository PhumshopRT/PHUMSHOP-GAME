#!/usr/bin/env python3
"""Deterministic, matrix-authored pixel-art compiler for Slotbound."""
from __future__ import annotations
import argparse, json
from pathlib import Path
from typing import Any
from PIL import Image

ROOT=Path(__file__).resolve().parents[2]
ASSETS=ROOT/"public"/"assets"; DATA=ROOT/"src"/"data"
FRAMES=["idle_0","idle_1","idle_2","idle_3","walk_0","walk_1","walk_2","walk_3","attack_0","attack_1","attack_2","attack_3","hit_0","hit_1","absorb_0","absorb_1","skill_0","skill_1","skill_2","skill_3"]
TIERS=["normal","advanced","rare","legendary","prism"]
FACTIONS=["empire","outlaw","forest","tribe","abyss","celestial","arcane","undead","holy","engineer"]
CLASSES=["warrior","archer","spearman","mage","cavalry","duelist"]
CLASS_INFO={"warrior":("tank","melee",140,16,28,48,.05),"archer":("ranged_dps","ranged",82,25,150,45,.08),"spearman":("reach","melee",108,20,82,47,.06),"mage":("support","magic",76,29,126,42,.05),"cavalry":("charger","melee",126,23,38,72,.07),"duelist":("assassin","melee",90,31,34,58,.18),"jester":("trickster","magic",96,24,96,50,.12)}
GLOW={"normal":["#594c61","#776283","#a48bb3"],"advanced":["#7287a5","#a9c5df","#e0efff"],"rare":["#2a9fbd","#57ddf5","#c6fbff"],"legendary":["#bd8124","#ffcb55","#fff1a6"],"prism":["#9b42d4","#e96eff","#b3faff","#fff0a1"]}
FP={
"empire":{"primary":"#3159a2","shadow":"#1e326d","light":"#6d9be2","secondary":"#b88932","sec_shadow":"#71501f","accent":"#f5d77e","motif":"crown / lion"},
"outlaw":{"primary":"#a83e48","shadow":"#642834","light":"#df6b69","secondary":"#34313e","sec_shadow":"#211f2a","accent":"#f1a38c","motif":"bandana / spikes"},
"forest":{"primary":"#347d50","shadow":"#204a39","light":"#76bd72","secondary":"#71513b","sec_shadow":"#49372d","accent":"#c7e58c","motif":"leaves / antlers"},
"tribe":{"primary":"#bb7d38","shadow":"#71452a","light":"#e3b55e","secondary":"#dfd0a0","sec_shadow":"#8c7954","accent":"#f4e6b7","motif":"fur / bone / feathers"},
"abyss":{"primary":"#563d91","shadow":"#30274e","light":"#9479d1","secondary":"#257e83","sec_shadow":"#184e5b","accent":"#64e1cb","motif":"horns / eldritch eye"},
"celestial":{"primary":"#c9d8e7","shadow":"#8296ad","light":"#f4fbff","secondary":"#5bb7d4","sec_shadow":"#377b9a","accent":"#ffdf80","motif":"halo / feather"},
"arcane":{"primary":"#814ca9","shadow":"#4d326d","light":"#c277d5","secondary":"#b34b9d","sec_shadow":"#74356f","accent":"#f0a3ed","motif":"runes / stars"},
"undead":{"primary":"#b9b69b","shadow":"#6f725d","light":"#e8e2bc","secondary":"#538453","sec_shadow":"#365c42","accent":"#a8ed77","motif":"skull / shroud"},
"holy":{"primary":"#aeb9c8","shadow":"#6d778b","light":"#eef5ff","secondary":"#c49c42","sec_shadow":"#846524","accent":"#ffeb9b","motif":"cross / radiant crest"},
"engineer":{"primary":"#b77a3f","shadow":"#71472e","light":"#dfaa61","secondary":"#5a9eae","sec_shadow":"#376675","accent":"#9df5ee","motif":"goggles / clockwork"}}
SKIN={"warm":["#f6c99f","#d98e68","#9d594f"],"deep":["#c88468","#92554b","#603a43"],"olive":["#dfbd89","#aa8359","#685347"],"pale":["#f4e0c8","#c9a58d","#8d6e75"],"cool":["#b7d4d2","#7fa9aa","#526f7b"],"ashen":["#d6d0c1","#9d988c","#686b68"],"blue":["#a8c7e9","#6e8eb7","#4e5d84"],"gold":["#ffe0a1","#cfaa67","#916947"]}
HAIR=[["#28233a","#51405a","#84627a"],["#67372e","#a3543f","#d08a58"],["#423b32","#79644a","#b39469"],["#496b4e","#79a45c","#c1cf7b"],["#253c57","#416d8c","#79b6c1"],["#7852a2","#ac78ca","#e6a7e2"],["#aeb5c4","#dce6ec","#fff4dc"],["#703b58","#b54f79","#ec8ba5"]]
METAL=["#3a394a","#797f96","#b8c5d6","#f2f6ff"]
MOUNTS={"horse":["...........OOOOOO.................","..........OAAAAAAO.................","....OO...OABBaAAAAO..............","...OAAO.OABaaaABAO..OO.............","..OABAO.OABaaaABAO.OAAO............","..OABAO..OABaaaAO...OABAO...........","...OO.....OOO.OOO.....OO............","...........O...O....................","..........OS...SO...................",".........OS.....SO..................","........OS.......SO.................",".......OO.........OO................."],
"wolf":["............OOOOOOO..................","..........OOAAAAAAO..................","......OO.OABBaAAAAO................","...OOAAOOABaaaABAO....OO.............","..OABaaOABaaaABAO...OABAO............","...OABAO.OABaaaAO....OABAO............","....OO....OOO.OOO......OO.............","............O...O.....................","...........OS...SO....................","..........OS.....SO...................",".........OO.......OO.................."],
"stag":["............OO.OO.....................","...........OAO.OAO....................","......OO...OAAAAAAO...................",".....OAAO.OABaaaABAO..OO...............","..OABAO..OABaaaABAO.OAAO...............","...OABAO..OABaaaAO...OABAO..............","....OO.....OOO.OOO.....OO...............","............O...O......................","...........OS...SO.....................","..........OS.....SO....................",".........OO.......OO..................."],
"pegasus":["............OO.OO...........OO.OO.......","...........OABAO...........OABAO........","....O....O.OAAAAAO.........OAAAAAO.......","...OABOOOABaaaABAO..OOO.OOABaaaABAO......","..OABaO.OABaaaABAO.OAAO.OABaaaABAO......","...OABAO..OABaaaAO..OABAO..OABaaaAO.......","....OO.....OOO.OOO....OO....OOO.OO........","............O...O.........................","...........OS...SO........................","..........OS.....SO.......................",".........OO.......OO........................"],
"void_beast":["............OOOOOOO.....................","...........OAAAAAAO.....................","......OO..OABBaAAAAO....................","...OAAO.OABaaaABAO....OO................","..OABAO.OABaaaABAO...OABAO...............","...OABAO..OABaaaAO....OABAO..............","....OO.....OOO.OOO......OO................","............O...O.......................","...........OS...SO......................","..........OS.....SO.....................",".........OO.......OO......................"],
"war_beast":["..........OOOOOOOO.......................",".........OAAAAAAAO.......................","....OO..OABBaAAAAO.....................","...OAAO.OABaaaABAO..OO...................","..OABAO.OABaaaABAO.OAAO...................","...OABAO..OABaaaAO...OABAO................","....OO....OOO.OOO......OO..................","...........O...O...........................","..........OS...SO..........................",".........OS.....SO.........................","........OO.......OO.........................."]}

# Each frame component below is a hand-authored ASCII pixel mask, rendered 1:1.
HEAD=["....OOOO...","..OO111OO..",".O1111112O.","O111111112O","O111111112O","O111111112O","O111111112O",".O111111OO.","..O1111O....","...OOOO....."]
TORSOS=[["..OOOOO..",".OAHAAAaO.","OAABaaaAO","OABaaabAO","OABaaaAAO",".OAAAAAO.","..OO.OO.."],["..OOBOO..",".OAHAAaAO.","OABaaaAAO","OABBBaaAO","OABaaabAO",".OAaAAAO.","..OO.OO.."],["...OOO...","..OAAAAO..",".OAaHAAaO.","OABaaaabAO","OABBAaaAO",".OAAAAAO.","..OO.OO.."],["..OOOOO..",".OAAHaAAO.","OABaaaabAO","OABBAaaAO","OABaaabAO",".OAAAAAO.","..OO.OO.."],["..OAAAO..",".OAHAAAaO.","OABaaaabAO","OABaaaabAO","OABBBaaAO",".OAAAAAO.","..OO.OO.."],["..OBOO...",".OAAHAAaO.","OABaaaabAO","OABaaabAO","OABBBaaAO",".OAAAAAO.","..OO.OO.."]]
LEGS=[["..OO..OO.",".OAA..AAO",".Oaa..aaO","..OO..OO.",".OAB..BAO",".OSs..sSO","..OS..SO."],["..OO..OO.",".OAa..AaO","..OO..OO.",".OAB..BAO",".Oaa..aaO",".OSs..sSO","..OS..SO."],["...OO.OO..","..OAA.OAAO","..Oaa.OaaO","...OO.OO..","..OAB.OBAO","..OSs.sSO.","...OS..SO."],["..OO..OO.",".OAA..AAO","..Oaa..aaO","...OO.OO..","..OAB..BAO",".OSs..sSO.","..OS..SO.."]]
ARMS=[["..OO",".OAA","OAaO",".OSO"],["..OO",".OAB","OAaO",".OSO"],[".OO.","OAAO","OaaO",".OSO"]]
HEADGEAR={"iron_cap":["...OOOO...","..OAAAAO..",".OABaaaAO.","...O...O..."],"hood":["..OOOOOO...",".OABBBBbO..","OABaaaaabO.","...O...O..."],"crest":["....G.....","...OOO....","..OAAAAO...",".OABaaaAO.."],"wizard_hat":[".....G.....","....OOO....","...OAAAAO...","..OABaaaAO.."],"crown":["...G.G.G...","..OOOOOOO..",".OABaaaabO."],"antlers":["O..O.....O..O","O.O.......O.O",".OOOAAAAAOOO.","..OABaaaAO..."],"halo":["...X.....X...",".XXX.....XXX.",".....OOOO....."],"goggles":["..OO....OO..",".OEEO..OEEO.","..OOOOOOOO..."],"tall_helm":[".....O.....","....OOO....","...OAAAAO...","..OABaaaAO.."],"prism_crest":["...X.X.X...","..OOOOOOO..",".OABGaaabO."],"jester_cap":["..G....X....G..",".OOO..OOO..OOO.","OABBBBBBBBBBBbO"]}
HAIRSTYLE={"crop":[".hhh.......","hhiih......"],"wave":["..hhhhh....",".hhiihh....","h....hh...."],"long":[".hhhh......","hhiihh.....","h...hh.....","h....h....."],"spike":["...h.h.h...","..hhhihh..."],"braid":["..hhhh.....",".hhiihh....",".....h.....",".....h....."],"bald":[],"beard":["...........","...........","...........","...........","...........","...........","..h....h...","...hhh....."],"mane":[".hhhhhh....","hhiihhh....","h...hhh....","....hhh...."]}
CAPES={"short_cape":["..OOO....",".OABO....","OABaO....",".OABO...."],"long_cape":["..OOO.....",".OABO.....","OABaO.....","OABaO.....",".OABO.....","..OBO....."],"banner":["...OOO...","...OBO...","...OBO...","..OABO...","..OO.OO..."],"leaf_cloak":["..O.O.O..",".OABABAO.","OABaABaO.",".OABaBO..","..OABO..."],"wings":["O..O....O..O","OOABO..OBAOO",".OABAOOBABO.","..OO......OO."],"runes":["..X...X..",".X.OAO.X.","...OBO...",".X.OAO.X."],"pack":["..OOOO..",".OABBaO.",".OABBaO.","..OAAO..."],"tail":["...OO.....","....OOB...","......OBO..",".......OO.."]}
WEAPONS={"short_sword":["...L...","..LM...",".LMM...","LMMM...",".SMMM..","..SM...","...S...","...S...","..OOO.."],"long_sword":["....L...","...LM...","..LMM...",".LMMM...","LMMMM...",".SMMM...","..SM....","...S....","...OOO.."],"axe":["..OOOO...",".OABAAO..","OABBBaAO.",".OABAAO..","...OS....","...OS....","...OO...."],"hammer":["..OOOOO..",".OABBBaO.","..OABAAAO..","..OOOOO...","...OS....","...OS....","...OO...."],"spear":["......L...",".....LM...","......M...","......M...",".....OM...","....OS....","...OS.....","..OS......","...S......"],"halberd":["...OOO....","..OABAO...","...OAO....","...OS......","...OS......","..OOS......","...OS......","...S......."],"bow":["...OOO...","..O...O..",".O.....O.","O.......O",".O.....O.","..O...O..","...OOO..."],"greatbow":["...OOOO...","..O....O..",".O......O.","O........O",".O......O.","..O....O..","...OOOO..."],"crossbow":["..O.....O..",".OAAAAAAAO.","OABBBOBBBAO","..OOOSOO...","...O.O....."],"staff":[".....X....","....XOX...","...XOBO...","....XOX...",".....X....",".....M....",".....M....",".....M....","....SM....","...OS......"],"tome":["..OOOOO..",".OABBaAO.","OABaBBbAO","OABBGabAO",".OABBaAO.","..OOOOO.."],"rapier":["......L.",".....LM.","....LMM.","...LMMM.","..SMMM..","...SM...","...S....","...OOO.."],"twin_daggers":["..L.....",".LM....L","LMM...LM",".S....MM",".S.....S","..OO...OO"],"katana":["....L...","...LM...","..LMM...",".LMMM...","LMMMM...",".SMMM...","..SM....","...S....","..OOO..."],"lance":["........L..",".......LM..","......LM...",".....LM....","....OS.....","...OS......","..OS.......","...S......."],"banner_spear":["...OOO...","...OBO...","...OBO...","...OBO...","....S....","...OS....","..OS.....","...S....."],"chaos_scepter":["..X.X..",".XOOOX.","XOBGBXO",".XOOOX.","...M...","...M...","..SM..."],"cards":["..OOOO..",".OABaAO.","OABBBbAO","OABGBbAO",".OABaAO.","..OOOO.."],"rune_blade":["....X....","...XMX...","..XMMM...",".XMMMM...","XMMMMM...",".SMMM....","..SM.....","...S.....","..OOO...."],"trident":["..L.L....",".LMLM....","..MMM....","...M.....","...M.....","..OS.....","...S.....","...S....."],"clock_lance":[".....OO...","....OABO..",".....OO...","......M...","......M...",".....OM...","....OS....","...OS....."]}

BOSS_HEAD=["..........OOOOOOOOOO..........",".......OOOAAAAAAAAAAOOO........",".....OOAABBBBBBBBBBBBAAO.......","...OOAABBAAAAAAAAABBBBAAO.......","..OABBAAAAAAAAAAAAAAABBAAO......",".OABBAAA1111111111AAABBAAO......","OABBAAA111111111111AABBAAO......","OABBAAA111111111111AABBAAO......","OABBAAA111111111111AABBAAO......",".OABBAAAAAAAAAAAAAAABBAAO.......","..OOABBAAAAAAAAAAABBAOO..........","....OOAABBBBBBBBBBAAO.............",".......OOOOOO.OOOOO...............","..........O.....O................."]
BOSS_BODY=["..........OOOOOOOOOO..........",".......OOOAAAAAAAAAAOOO........",".....OOAABBBBBBBBBBBBAAO.......","...OOAABBAAAAAAAAABBBBAAO.......","..OABBAAAAAAHHHAAAAAABBAAO......",".OABBAAAABAAAAAAAABAAABBAAO.....","OABBAAABAAAAAAAAAAAAABAAABAO.....","OABBBABAAAAAAAAAAAAAAAABBBBAO....","OABBAABAAAAAAAAAAAAAAAABBAAO.....","OABBAABAAAAAAAAAAAAAAAABBAAO.....",".OABBAAAAAAAAAAAAAAAAAABBAO......","..OOABBAAAAAAAAAAAAAAABBAOO.......","...OOABBAAAAAAAAAAAABBAOO..........",".....OOABBAAAAAAAABBAOO.............",".......OOOABBBBBBAOOO................."]
BOSS_ARM=["....OOOO....","...OAAAAO...","..OABaaaAO..",".OABaaaaaAO.","OABaaaaaaAO.",".OABaaaaaAO.","..OABaaaAO...","...OOO.OO....",".OABaaaAO...","OABaaaaaAO..",".OABaaaAO...","..OABaAO....","...OO.OO....."]
BOSS_LEG=["...OOOO...","..OAAAAO..",".OABaaaAO.",".OABaaaAO.","..OAAaAO..","..OABaAO..","..OABaAO..","..OABaAO..","..OABaAO..","..OABaAO..","..OABaAO..","..OABaAO..","..OABaAO..","..OOSsSO..",".OOSssSO..","..OOSsSO..","..OOOOO...","...OOO...."]
BOSS_HORNS={"branches":["O..O..............O..O","OO.OO..........OO.OO.",".OOAOO........OOAOO..."],"crystal":["....X...X.....X...X...","...XOX.XOX...XOX.XOX..","....OO.OO.....OO.OO..."],"crown":["...O...O...O...O...O...","..OOOOOOOOOOOOOOOOOOO.."],"demon":["O.O...............O.O.",".OOO.............OOO..","...OOO.........OOO...."],"rift":["...X.X.........X.X...","..XOOOX.......XOOOX..","...XXX.........XXX..."],"crest":["....O.O.O.O.O.O....","...OOAAAAAAAOOO..."]}
BOSS_BACK={"roots":["O..OO........OO..O",".OABAOO......OOABA.","..OABAO......OABAO..","...OO..........OO..."],"crystal_wings":["OO..X............X..OO",".OOXOO..........OOXOO.","...OOO........OOO..."],"tail":[".........OO","..........OB","...........OB","..........OBO",".........OOB."],"runic_wings":["O.X.O........O.X.O",".XOOO........OOOX.","...OO........OO..."],"infernal_wings":["OO......OO",".OABO..OABO.","..OABOOABO.."],"rift_shards":["X..OO....OO..X",".XOO......OOX.","..X..........X.."]}
BOSSES=[
{"id":"boss_forest_treant","name":"Ancient Treant Sovereign","stage":1,"form":"treant","horns":"branches","back":"roots","palette":"forest","ability":"Rootwake"},
{"id":"boss_cave_golem","name":"Obsidian Crystal Golem","stage":2,"form":"golem","horns":"crystal","back":"crystal_wings","palette":"abyss","ability":"Geode Rupture"},
{"id":"boss_wasteland_bloodtail","name":"Bloodtail Scourge Beast","stage":3,"form":"beast","horns":"demon","back":"tail","palette":"outlaw","ability":"Ruin Pounce"},
{"id":"boss_ruins_sentinel","name":"Runic Colossus Sentinel","stage":4,"form":"sentinel","horns":"crown","back":"runic_wings","palette":"arcane","ability":"Glyphfall"},
{"id":"boss_hell_archdemon","name":"Crimson Hell Archdemon","stage":5,"form":"demon","horns":"demon","back":"infernal_wings","palette":"outlaw","ability":"Cinder Crown"},
{"id":"boss_void_sovereign","name":"Split-Space Rift Sovereign","stage":6,"form":"rift","horns":"rift","back":"rift_shards","palette":"abyss","ability":"Fracture Gate"}]
STAGES=[("open_forest","Open Forest","forest","Mosswood / canopy"),("deep_cave","Deep Cave","abyss","Obsidian / crystal"),("wasteland","Wasteland","outlaw","Dust / rust"),("lost_ruins","Lost Ruins","arcane","Stone / runes"),("crimson_hell","Crimson Hell","outlaw","Ash / ember"),("split_space","Split Space","abyss","Void / fracture")]
ETYPES=[("grunt","swarm","melee"),("ranged","shooter","ranged"),("brute","heavy_frontline","melee"),("elite","fast_special","melee")]
ENAMES={"grunt":["Mossling Scout","Cave Skitter","Dust Raider","Ruin Husk","Cinder Imp","Rift Gnawer"],"ranged":["Briar Hexer","Crystal Spitter","Ash Slinger","Glyph Adept","Ember Caller","Void Seer"],"brute":["Barkhide Brute","Obsidian Mauler","Scrapback Ogre","Stonebound Guard","Hellforged Brute","Rift Hulk"],"elite":["Thornblade Prowler","Prism Stalker","Bloodtail Runner","Runic Vindicator","Ashen Reaver","Fracture Wraith"]}
SLOTS=["warrior","archer","spearman","mage","cavalry","duelist","jester"]
ICON={"warrior":["....OOO.....","...OAAAO....","....OS.......","...OS........","..OS.........","...S.........","...OOO......."],"archer":["..OO...OO....",".O..O.O..O...","O....O....O..",".O..O.O..O...","..OO...OO....","....S........","...SSS......."],"spearman":["......L......",".....LM......","......M......",".....OM......","....OS.......","...OS........","....S........"],"mage":["....X.X......","...XOOOX.....","....XBX......",".....M.......","....SMS......","...O...O......","...OOOO......."],"cavalry":["..OO...OO....",".OAAO.OAAO...","OABaAOABaAO..",".OAAO.OAAO...","..OO...OO....","...S.S.......","..OS...SO....."],"duelist":["..L.......L..",".LM......LM..","LMM......MM..",".S........S..","..S......S...","..OO....OO....",".............."],"jester":["..G....X....G..",".OOO..OOO..OOO.","OABBBBBBBBBBBbO","..O....O....O..","...L..L..L.....","..XXX..XXX....."]}

def rgb(c:str): return tuple(int(c[i:i+2],16) for i in (1,3,5))
def matrix(img:Image.Image,rows:list[str],x:int,y:int,p:dict[str,Any]):
    px=img.load()
    for dy,row in enumerate(rows):
        for dx,glyph in enumerate(row):
            c=p.get(glyph)
            if glyph!="." and c is not None and 0<=x+dx<img.width and 0<=y+dy<img.height:
                px[x+dx,y+dy]=rgb(c) if isinstance(c,str) else c
def palette(unit:dict[str,Any]):
    f=FP.get(unit.get("faction") or "empire",FP["empire"]);r=unit["visual_recipe"]
    skin=SKIN[r["skin"]];hair=HAIR[r["hair_ramp"]];glow=GLOW[unit["grade"]]
    return {"O":"#181425","A":f["primary"],"a":f["shadow"],"H":f["light"],"B":f["secondary"],"b":f["sec_shadow"],"G":f["accent"],"M":METAL[2],"m":METAL[0],"L":METAL[3],"S":METAL[1],"1":skin[0],"2":skin[1],"3":skin[2],"h":hair[0],"i":hair[2],"E":"#fff4dc","W":"#35243d","X":glow[-1],"x":glow[0]}
def grade_index(i:int): return (1,"normal") if i==0 else (2,"advanced") if i<=6 else (3,"rare") if i<=14 else (4,"legendary") if i<=20 else (5,"prism")
def slug(s:str): return s.lower().replace(" ","_").replace("-","_")

def recipe(cls:str,tier:int,i:int,faction:str|None,global_i:int):
    heads=["crop","wave","long","spike","braid","bald","beard","mane"]
    gears=["iron_cap","hood","crest","wizard_hat","crown","antlers","halo","goggles","tall_helm","prism_crest"]
    weapons={"warrior":["short_sword","long_sword","axe","hammer","rune_blade","katana"],"archer":["bow","greatbow","crossbow","rune_blade"],"spearman":["spear","halberd","trident","banner_spear"],"mage":["staff","tome","chaos_scepter","staff"],"cavalry":["lance","halberd","banner_spear","clock_lance"],"duelist":["twin_daggers","rapier","katana","rune_blade"],"jester":["cards","chaos_scepter","twin_daggers","tome"]}
    seed=global_i*37+i*13+tier*11+(FACTIONS.index(faction) if faction in FACTIONS else 7)
    gear="jester_cap" if cls=="jester" else gears[(seed+tier*2)%len(gears)]
    if tier==1 and cls!="jester":gear=["iron_cap","hood","crest","wizard_hat","iron_cap","hood"][CLASSES.index(cls)]
    starter_weapons={"warrior":"short_sword","archer":"bow","spearman":"spear","mage":"staff","cavalry":"lance","duelist":"twin_daggers","jester":"cards"}
    starter_offhands={"warrior":"buckler","archer":"none","spearman":"shield","mage":"orb","cavalry":"bell","duelist":"dagger","jester":"bell"}
    return {"skin":list(SKIN)[seed%len(SKIN)],"hair_ramp":seed%len(HAIR),"head":heads[(seed//3)%len(heads)],"headgear":gear,
    "armor":["lamellar","brigandine","leaf_mail","fur_plate","void_scale","feathered","rune_robe","bone_carapace","sun_plate","clockwork"][seed%10],
    "weapon":starter_weapons[cls] if tier==1 else weapons[cls][(seed//5+i)%len(weapons[cls])],"offhand":starter_offhands[cls] if tier==1 else ["buckler","orb","book","dagger","shield","bell","none"][(seed//7+i)%7],
    "back":["short_cape","long_cape","banner","leaf_cloak","wings","runes","pack","tail","none"][(seed//11+i*2)%9],
    "mount":["horse","wolf","stag","pegasus","void_beast","war_beast"][(seed//13)%6] if cls=="cavalry" else "none",
    "aura":"tier_glow" if tier>=3 else ("class_spark" if tier==2 else "none"),"heraldry":seed%18,
    "faction_motif":FP.get(faction or "empire",FP["empire"])["motif"]}

def roster():
    allies=[];global_i=0
    for cls in CLASSES+["jester"]:
        count=5 if cls=="jester" else 25;role,attack,hp,atk,rng,spd,crit=CLASS_INFO[cls];tier_map={t:[] for t in range(1,6)}
        for i in range(count):
            if cls=="jester":
                tier=i+1;grade=TIERS[i];faction=None;suffix=["oddling","pocket_trickster","chaos_mummer","star_juggler","prism_fool"][i];name=["Pocket Oddling","Juggling Jack","Chaos Mummer","Star Juggler","Prism Fool"][i]
            else:
                tier,grade=grade_index(i);faction=None if tier==1 else FACTIONS[(CLASSES.index(cls)*3+i+tier)%10]
                suffix="recruit" if tier==1 else f"{faction}_{['','starter','guard','adept','hero','apex'][tier]}"
                name=f"{cls.title()} Recruit" if tier==1 else f"{faction.title()} {cls.title()} {['','Recruit','Vanguard','Elite','Champion','Prism'][tier]}"
            uid=f"{cls}_t{tier}_{suffix}";vis=recipe(cls,tier,i,faction,global_i);scale=1+.52*(tier-1)
            u={"id":uid,"name":name,"class":cls,"tier":tier,"grade":grade,"faction":faction,"role":role,"attack_type":attack,"promotes_from":None,"promotes_to":[],
            "base_stats":{"hp":round(hp*scale),"atk":round(atk*(1+.45*(tier-1))),"atk_speed":round(1+.025*(tier-1),2),"range":rng,"move_speed":spd,"crit":round(min(.45,crit+.035*(tier-1)),3)},
            "imprint_slots":min(5,1+(tier-1)//2),"visual_recipe":vis,"assets":{"sheet":f"assets/sprites/allies/{uid}.png","atlas":f"assets/sprites/allies/{uid}.json","portrait":f"assets/portraits/{uid}.png","frame_w":64 if cls=="cavalry" else 48,"frame_h":48,"anchor":[.5,.9167]}}
            allies.append(u);tier_map[tier].append(u);global_i+=1
        if cls=="jester":
            for t in range(1,5):tier_map[t][0]["promotes_to"]=[tier_map[t+1][0]["id"]];tier_map[t+1][0]["promotes_from"]=[tier_map[t][0]["id"]]
        else:
            tier_map[1][0]["promotes_to"]=[u["id"] for u in tier_map[2]]
            for t in (2,3,4):
                src,dst=tier_map[t],tier_map[t+1]
                for j,u in enumerate(src):
                    matches=[x for x in dst if x["faction"]==u["faction"]]
                    if not matches:matches=[dst[j*len(dst)//len(src)]]
                    u["promotes_to"]=[x["id"] for x in matches[:2]]
                for child in dst:child["promotes_from"]=[x["id"] for x in src if child["id"] in x["promotes_to"]]
            for t in range(2,6):
                for child in tier_map[t]:
                    if not child["promotes_from"]:child["promotes_from"]=[tier_map[t-1][0]["id"]]
    enemies=[]
    for si,(sid,_,faction,_) in enumerate(STAGES):
        for ei,(kind,role,attack) in enumerate(ETYPES):
            eid=f"enemy_{sid}_{kind}"
            enemies.append({"id":eid,"name":ENAMES[kind][si],"class":"warrior","tier":1,"grade":"normal","stage":si+1,"enemy_type":kind,"role":role,"attack_type":attack,"faction":faction,
            "visual_recipe":{"skin":["olive","cool","warm","ashen","deep","blue"][si],"hair_ramp":si%len(HAIR),"head":["crop","wave","beard","spike"][ei],"headgear":["hood","goggles","iron_cap","crest","antlers","prism_crest"][si],"armor":["leaf_mail","void_scale","brigandine","rune_robe","bone_carapace","void_scale"][si],"weapon":["short_sword","staff","axe","rune_blade"][ei],"offhand":"none","back":["leaf_cloak","runes","pack","long_cape","tail","wings"][si],"mount":"none","heraldry":si*4+ei},
            "base_stats":{"hp":55+si*26,"atk":10+si*5,"atk_speed":1.0,"range":28 if attack=="melee" else 112,"move_speed":38+si*3,"crit":.02},
            "assets":{"sheet":f"assets/sprites/enemies/{eid}.png","atlas":f"assets/sprites/enemies/{eid}.json","frame_w":48,"frame_h":48,"anchor":[.5,.9167]}})
    bosses=[]
    for b in BOSSES:
        bosses.append({**b,"grade":"prism" if b["stage"]>=4 else "legendary","faction":b["palette"],"role":"judgment_boss","attack_type":"melee","visual_recipe":{"skin":"ashen","hair_ramp":b["stage"]%len(HAIR)},
        "base_stats":{"hp":2200+b["stage"]*650,"atk":75+b["stage"]*18,"atk_speed":.72,"range":74,"move_speed":24,"crit":.08},
        "assets":{"sheet":f"assets/sprites/bosses/{b['id']}.png","atlas":f"assets/sprites/bosses/{b['id']}.json","portrait":f"assets/portraits/{b['id']}.png","frame_w":80,"frame_h":80,"anchor":[.5,.925]}})
    slots=[{"class":c,"id":f"symbol_{c}","asset_24":f"assets/icons/slots/symbol_{c}.png","asset_32":f"assets/icons/slots/symbol_{c}_32.png"} for c in SLOTS]
    factions={f:{"palette":FP[f],"synergy":{"thresholds":[2,4,6],"description":f"{FP[f]['motif'].capitalize()} allies grant coordinated board bonuses at 2, 4, and 6 units."}} for f in FACTIONS}
    stages=[{"id":sid,"name":name,"faction":fac,"environment":env,"enemy_ids":[e["id"] for e in enemies if e["stage"]==n],"boss_id":BOSSES[n-1]["id"],"wave_type":"normal_then_judgment"} for n,(sid,name,fac,env) in enumerate(STAGES,1)]
    manifest={"version":1,"game":{"title":"Slotbound","genre":"2D Pixel-Art Roguelite Auto-Battler Defense","virtual_resolution":[640,360],"facing":{"allies":"right","enemies":"left","bosses":"left"},"filter":"nearest"},"allies":allies,"enemies":enemies,"bosses":bosses,"factions":factions,"slot_symbols":slots,"stages":stages}
    return allies,enemies,bosses,manifest

def write_json(path:Path,obj:Any):
    path.parent.mkdir(parents=True,exist_ok=True);path.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
def palette_data():
    return {"outline":{"ink":"#181425","rule":"1 px hue-shifted dark outline"},"skin_ramps":SKIN,"hair_ramps":HAIR,"materials":{"metal":METAL,"cloth":"faction primary/secondary ramps","leather":"faction shadow ramps","fur":"faction secondary ramps"},"factions":FP,"tier_glow_ramps":GLOW,"lighting":{"key":"top-left","angle_degrees":315,"shading_tones":"3-4"},"alpha":{"allowed":[0,255],"filter":"nearest-neighbor"}}
def write_plan():
    doc="""# Slotbound Character Master Plan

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
"""
    (ROOT/"docs"/"CHARACTER_MASTER_PLAN.md").write_text(doc,encoding="utf-8")

def draw_weapon(img:Image.Image,key:str,x:int,y:int,c:dict[str,str]):
    if key=="orb_staff":key="staff"
    long_shaft=["......MM.."]*18+[".....OM...","....OS....","...OS.....","..OS......","...S......"]
    if key in ("spear","lance"):
        rows=["......L...",".....LM...","......M...","......M...","......M..."]+long_shaft
    elif key in ("halberd","banner_spear","clock_lance"):
        head={"halberd":["...OOO....","..OABAO...","...OAO...."],"banner_spear":["...OOO...","...OBO...","...OBO...","...OBO..."],"clock_lance":[".....OO...","....OABO..",".....OO..."]}[key]
        rows=head+["......M..."]*13+[".....OM...","....OS....","...OS.....","..OS......","...S......"]
    elif key=="trident":
        rows=["..L.L....",".LMLM....","..MMM...."]+["...M....."]*14+["..OS.....","...S.....","...S....."]
    elif key=="staff":
        rows=[".....X....","....XOX...","...XOBO...","....XOX..."]+[".....MM..."]*15+["....SM....","...OS......","...S......."]
    elif key in ("bow","greatbow"):
        rows=( ["....OOO....","...O...O...","..O.....O..",".O.......O.","O.........O",".O.......O.","..O.....O..","...O...O...","....OOO....",".....S.....",".....S....."] if key=="greatbow" else ["...OOO...","..O...O..",".O.....O.","O.......O",".O.....O.","..O...O..","...OOO...","....S....","....S...."] )
    elif key=="twin_daggers":
        rows=["..L.....",".LM....L","LMM...LM",".S....MM","..S...S.","..OO.OO."]
    else:rows=WEAPONS.get(key,WEAPONS["short_sword"])
    matrix(img,rows,x,y,c)
def draw_mount(img:Image.Image,u:dict[str,Any],c:dict[str,str]):
    kind=u["visual_recipe"]["mount"]; ramps={"horse":["#855742","#553a3d","#c18a57"],"wolf":["#696e78","#424653","#aab5c0"],"stag":["#896446","#594439","#c6a36a"],"pegasus":["#e1e8ef","#98adbf","#fbffff"],"void_beast":["#382d57","#211f3d","#7956aa"],"war_beast":["#8e4c3c","#593342","#cb8057"]}
    pc=dict(c);pc.update({"A":ramps[kind][0],"a":ramps[kind][1],"H":ramps[kind][2]})
    matrix(img,MOUNTS[kind],11,33,pc)
    if kind=="pegasus":matrix(img,["...X....X...","..XOX..XOX..","...X....X..."],19,20,c)

def sigil(img:Image.Image,n:int,c:dict[str,str],cx:int,y:int):
    marks=[["..G..",".GGG.","..G.."],[".G.G.","..G..",".G.G."],["GGGGG","G...G","GGGGG"],["G...G",".G.G.","..G.."],["..G..",".G.G.","G...G"],["GG.GG",".GGG.","..G.."],[".GGG.","G...G",".GGG."],["G.G.G",".GGG.","G.G.G"],["..G..","G.G.G","..G.."],["GGG..","..GG.","..GGG"],["G....","GG...","GGG.."],["..GGG",".GG..","....G"],["G.G.G",".....","G.G.G"],[".G.G.","G...G",".G.G."],["..G..","GG.GG","..G.."],["G...G",".GGG.","G...G"],["..G..",".GXG.","..G.."],["G.G.G",".X.X.","G.G.G"]]
    matrix(img,marks[n%len(marks)],cx-2,y,c)

def draw_humanoid(img:Image.Image,u:dict[str,Any],frame:str,i:int):
    r=u["visual_recipe"];c=palette(u);w=img.width;cx=32 if u["class"]=="cavalry" else 24
    if u["class"]=="cavalry":draw_mount(img,u,c)
    back=r.get("back","none")
    if back in CAPES:matrix(img,CAPES[back],cx-16,23,c)
    if u["class"]=="archer":matrix(img,["..OOOO..",".OABBaO.","..OABO..","..OABO..","...OO..."],cx-17,23,c)
    li=(i-4)%4 if frame.startswith("walk") else i%4
    leg_x=cx-5 if frame.startswith("walk") and i in (4,6) else cx-3 if frame.startswith("walk") else cx-4
    matrix(img,LEGS[li],leg_x,38,c)
    bob=-1 if frame in ("idle_1","idle_3","absorb_1") else (1 if frame=="absorb_0" else 0)
    if frame.startswith("walk") and i in (4,6):bob=-1
    pose_dx=-2 if frame=="hit_0" else (1 if frame in ("attack_1","attack_2") else 0)
    if frame.startswith("walk"):pose_dx=1 if i in (4,7) else -1 if i in (5,6) else 0
    matrix(img,TORSOS[r["heraldry"]%len(TORSOS)],cx-4+pose_dx,31+bob,c)
    armor=r["armor"]
    armor_marks={"lamellar":["O.S.S.O",".SSSSS.","O.S.S.O"],"brigandine":["M...M",".M.M.","M...M"],"leaf_mail":["..G..",".GAG.","..G.."],"fur_plate":["OBOBO","B...B","O...O"],"void_scale":["x...x",".X.X.","..X.."],"feathered":["G.G.G",".GGG.","..G.."],"rune_robe":["X.X.X",".XOX.","X.X.X"],"bone_carapace":["O...O","OO.OO",".OOO."],"sun_plate":["..GGG..",".GLLLG.","..GAG.."],"clockwork":["..OOO..",".OMXMO.","..OOO.."]}
    matrix(img,armor_marks[armor],cx-3,32+bob,c)
    shoulders={"warrior":["..OOOO....OOOO..","OOABAAO..OABAAOO",".OABaaO..OABaaO."],"archer":["...OO...........","..OABO....OABO..",".OABaAO..OABaAO."],"spearman":["...OOO......OO...","..OABAO....OABO..","...OABO....OABO.."],"mage":["....OOOOOO....","..OABaaaaABO..",".OABaaaaaaABO."],"cavalry":["..OOOO....OOOO..",".OABAAO..OABAAO.","..OABO....OABO.."],"duelist":["...OO......OO...","..OABO....OABO..","...OBO....OBO..."],"jester":["..OBOO....OOB O..".replace(" ",""),".OABAAO..OABAAO.","..OBOO....OOB O..".replace(" ","")]}
    matrix(img,shoulders[u["class"]],cx-9,31+bob,c)
    sigil(img,r["heraldry"],c,cx+pose_dx,33+bob)
    if u["class"]=="mage" and r["heraldry"]%3==0:matrix(img,["..X..",".XXX.","..X.."],cx-2,37+bob,c)
    arm_swing=2 if frame in ("attack_1","attack_2") else (-2 if frame=="attack_0" else (1 if frame.startswith("walk") and i%2==0 else 0))
    matrix(img,ARMS[(r["heraldry"]//2)%3],cx-8+pose_dx,31+bob,c)
    matrix(img,ARMS[(r["heraldry"]//5)%3],cx+4+pose_dx+arm_swing,31+bob-(2 if frame=="attack_0" else 0),c)
    key=r["weapon"]
    if key in ("bow","greatbow","crossbow"):wx,wy=cx+5,21
    elif key in ("spear","lance"):wx,wy=cx-2,5
    elif key in ("halberd","trident","banner_spear","clock_lance"):wx,wy=cx-2,10
    elif key in ("staff","orb_staff","chaos_scepter"):wx,wy=cx-1,10
    elif key=="tome":wx,wy=cx+5,26
    else:wx,wy=cx+6,(28 if key=="twin_daggers" else 22)
    if frame=="attack_0":wx-=2;wy-=3
    elif frame in ("attack_1","attack_2"):wx+=3;wy-=4
    elif frame=="attack_3":wx+=1;wy+=2
    elif frame.startswith("walk"):wy+=1 if i%2 else -1
    elif frame=="hit_0":wx-=2;wy+=1
    draw_weapon(img,key,wx,wy,c)
    off=r.get("offhand","none")
    if off=="buckler":matrix(img,["...OOOO...","..OABAAO..",".OABBBaAO.","OABBBBBbAO","OABBBaBAO.",".OABBBaAO.","..OABAAO..","...OABO...","....OO...."],cx-17,27,c)
    elif off=="orb":matrix(img,["..XXX..",".XOOOX.","XOBGBXO",".XOOOX.","..XXX.."],cx-15,29,c)
    elif off=="book":matrix(img,["..OOOO..",".OABBaO.","OABaABO.","OABaABO.",".OABBO..","..OOOO.."],cx-15,28,c)
    elif off=="shield":matrix(img,["....OOO....","...OABAO...","..OABBaAO..",".OABBBaaAO.","OABBBBaabAO",".OABBBaaAO.","..OABBaAO..","...OABAO...","....OOO...."],cx-17,27,c)
    elif off=="dagger":matrix(img,["..L",".LM","LMM",".MM","..S","..S"],cx-13,28,c)
    elif off=="bell":matrix(img,["..OO..",".OAAO.","OABBAO",".OAAO.","..O.O."],cx-14,28,c)
    hy=21+bob;matrix(img,HEAD,cx-5+pose_dx,hy,c)
    if HAIRSTYLE[r["head"]]:matrix(img,HAIRSTYLE[r["head"]],cx-5+pose_dx,hy,c)
    gear=r["headgear"]
    if gear in HEADGEAR:matrix(img,HEADGEAR[gear],cx-6+pose_dx,max(3,hy-len(HEADGEAR[gear])+2),c)
    px=img.load();ey=hy+5;ex=cx-1+pose_dx
    for x in (ex,ex+3):px[x,ey]=rgb(c["E"]);px[x+1,ey]=rgb(c["W"])
    if frame=="idle_2":
        for x in (ex,ex+1,ex+3,ex+4):px[x,ey]=rgb(c["W"])
    if u["tier"]>=3:px[ex,ey-1]=rgb(c["L"])
    if u["tier"]>=4:matrix(img,["X.X","XXX","X.X"],cx-1,29+bob,c)
    if frame=="attack_0":matrix(img,[".X.","XXX",".X."],min(w-4,cx+11),19,c)
    if frame=="attack_1":matrix(img,["....L.","...LLM","..LLMM",".LMMMM","LLMMM.",".MMM.."],min(w-6,cx+12),22,c)
    if frame=="attack_2":matrix(img,[".....X","....XX","..XXXX","XXXX..","XX....","X....."],min(w-6,cx+13),18,c)
    if frame=="attack_3":matrix(img,["...X...","..X.X..",".X...X."],min(w-7,cx+12),24,c)
    if frame.startswith("hit"):
        matrix(img,["..X..",".XXX.","XXXXX",".XXX.","..X.."],min(w-5,cx+12),27,c)
        matrix(img,["X..","XX.","X.."],max(0,cx-13),28,c)
        if frame=="hit_1":matrix(img,["XXXXXXXX","XOOOOOOX","XXXXXXXX"],cx-4,32,c)
    if frame.startswith("absorb") and i==14:matrix(img,["..X..",".XOX.","XOXOX",".XOX.","..X.."],cx+8,20,c)
    if frame.startswith("skill"):
        sparks=[["...X...","..XOX..",".XOXOX.","..XOX..","...X..."],["X....X","..XX..",".XOOX.","..XX..","X....X"],["..X.X..",".XOOOX.","XOOXOOX",".XOOOX.","..X.X.."],["X..X..X",".XOXOX.","..XXX..",".XOXOX.","X..X..X"]]
        matrix(img,sparks[i%4],max(1,cx-14),12,c)

def render_humanoid(u:dict[str,Any],enemy:bool=False):
    fw=64 if u["class"]=="cavalry" else 48;sheet=Image.new("RGBA",(fw*4,240),(0,0,0,0))
    for i,key in enumerate(FRAMES):
        frame=Image.new("RGBA",(fw,48),(0,0,0,0));draw_humanoid(frame,u,key,i)
        if enemy:frame=frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        sheet.paste(frame,((i%4)*fw,(i//4)*48))
    return sheet

def draw_boss(img:Image.Image,b:dict[str,Any],frame:str,i:int):
    temp={"faction":b["palette"],"grade":b["grade"],"visual_recipe":{"skin":"ashen","hair_ramp":b["stage"]%len(HAIR)}}
    c=palette(temp);matrix(img,BOSS_BACK[b["back"]],10,34,c);matrix(img,BOSS_LEG,22,57,c);matrix(img,BOSS_LEG,48,57,c)
    bob=-1 if frame in ("idle_1","idle_3","absorb_1") else (2 if frame=="absorb_0" else 0)
    matrix(img,BOSS_ARM,12,39+bob,c);matrix(img,BOSS_ARM,56,39+bob,c)
    matrix(img,BOSS_BODY,26,36+bob,c);matrix(img,BOSS_HEAD,27,15+bob,c);matrix(img,BOSS_HORNS[b["horns"]],28,7+bob,c)
    detail={"treant":["..G..",".GOG.","..G.."],"golem":["X..X.","..X..","X..X."],"beast":["..O..",".OAO.","OABAO"],"sentinel":["XOXOX",".OAO.","XOXOX"],"demon":["..X..",".XOX.","XXOXX"],"rift":["X..X.","..O..","X..X."]}[b["form"]]
    matrix(img,detail,36,43+bob,c);px=img.load();ey=28+bob
    for x in (35,36,42,43):px[x,ey]=rgb(c["X"] if x%2 else c["L"])
    if frame=="attack_2":matrix(img,[".....X","....XX","..XXX.","XXX...","XX...."],63,28,c)
    if frame.startswith("hit"):matrix(img,["...X...","..XXX..",".XXXXX.","..XXX..","...X..."],63,35,c)
    if frame.startswith("absorb") or frame.startswith("skill"):matrix(img,["..X...X..",".X.X.X.X.","X...O...X",".X.X.X.X.","..X...X.."],33,26,c)
    if frame.startswith("skill"):matrix(img,["X...X...X","..X.X.X..",".XXXXXXX.","..X.X.X..","X...X...X"],22+(i%2)*3,20,c)
def render_boss(b:dict[str,Any]):
    sheet=Image.new("RGBA",(320,400),(0,0,0,0))
    for i,key in enumerate(FRAMES):
        frame=Image.new("RGBA",(80,80),(0,0,0,0));draw_boss(frame,b,key,i)
        frame=frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT);sheet.paste(frame,((i%4)*80,(i//4)*80))
    return sheet

def atlas(u:dict[str,Any],filename:str,fw:int,fh:int):
    return {"frames":{n:{"frame":{"x":(i%4)*fw,"y":(i//4)*fh,"w":fw,"h":fh},"rotated":False,"trimmed":False,"spriteSourceSize":{"x":0,"y":0,"w":fw,"h":fh},"sourceSize":{"w":fw,"h":fh}} for i,n in enumerate(FRAMES)},
    "meta":{"image":filename,"format":"RGBA8888","size":{"w":fw*4,"h":fh*5},"scale":"1","anchor":{"x":u["assets"]["anchor"][0],"y":u["assets"]["anchor"][1]}}}
def portrait(frame:Image.Image,tier:int,fw:int,boss:bool=False):
    crop=frame.crop((17,9,63,66)) if boss else (frame.crop((20,6,46,43)) if fw==64 else frame.crop((10,5,38,43)))
    out=Image.new("RGBA",(32,32),(0,0,0,0));out.alpha_composite(crop.resize((26,28),Image.Resampling.NEAREST),(3,2))
    col=rgb(GLOW[TIERS[tier-1]][1]);px=out.load()
    for x in range(1,31):px[x,0]=(*col,255);px[x,31]=(*col,255)
    for y in range(1,31):px[0,y]=(*col,255);px[31,y]=(*col,255)
    for x,y in ((1,1),(30,1),(1,30),(30,30)):px[x,y]=(*col,255)
    return out
def write_json(path:Path,obj:Any):
    path.parent.mkdir(parents=True,exist_ok=True);path.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
def save_unit(u:dict[str,Any],folder:str,boss:bool=False,portrait_needed:bool=False):
    sheet=render_boss(u) if boss else render_humanoid(u,folder=="enemies")
    path=ASSETS/"sprites"/folder/f"{u['id']}.png";path.parent.mkdir(parents=True,exist_ok=True);sheet.save(path,optimize=True)
    fw,fh=sheet.width//4,sheet.height//5;write_json(path.with_suffix(".json"),atlas(u,path.name,fw,fh))
    if portrait_needed:portrait(sheet.crop((0,0,fw,fh)),u.get("tier",5),fw,boss).save(ASSETS/"portraits"/f"{u['id']}.png",optimize=True)
def draw_icon(cls:str,size:int):
    img=Image.new("RGBA",(24,24),(0,0,0,0));fac="celestial" if cls=="jester" else ["empire","forest","tribe","arcane","holy","outlaw"][SLOTS.index(cls)%6];f=FP[fac]
    c={"O":"#181425","A":f["primary"],"a":f["shadow"],"H":f["light"],"B":f["secondary"],"b":f["sec_shadow"],"G":f["accent"],"L":"#f2f6ff","M":"#b8c5d6","m":"#3a394a","S":"#797f96","X":"#f8e77d","x":"#a66aff","E":"#fff4dc"}
    rows=ICON[cls];x=max(0,(24-max(map(len,rows)))//2);y=max(0,(24-len(rows))//2);matrix(img,rows,x,y,c)
    return img.resize((32,32),Image.Resampling.NEAREST) if size==32 else img

def main():
    ap=argparse.ArgumentParser();ap.add_argument("--phase1",action="store_true");args=ap.parse_args()
    allies,enemies,bosses,manifest=roster()
    write_plan();write_json(DATA/"palettes.json",palette_data());write_json(DATA/"roster_manifest.json",manifest)
    if args.phase1:
        for u in allies:
            if u["tier"]==1:save_unit(u,"allies")
        print(f"Phase 1 ready: 7 starter sheets; roster {len(allies)} allies, {len(enemies)} enemies, {len(bosses)} bosses.");return
    for u in allies:save_unit(u,"allies",portrait_needed=True)
    for u in enemies:save_unit(u,"enemies")
    for u in bosses:save_unit(u,"bosses",boss=True,portrait_needed=True)
    dest=ASSETS/"icons"/"slots";dest.mkdir(parents=True,exist_ok=True)
    for cls in SLOTS:
        draw_icon(cls,24).save(dest/f"symbol_{cls}.png",optimize=True);draw_icon(cls,32).save(dest/f"symbol_{cls}_32.png",optimize=True)
    print(f"Compiled {len(allies)} allies, {len(enemies)} enemies, {len(bosses)} bosses, 161 portraits, 14 slot icons.")
if __name__=="__main__":main()

