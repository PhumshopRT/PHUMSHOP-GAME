import { UnitDef } from '../types/game';

export interface ActiveSkillDef {
  id: string;
  nameEn: string;
  nameTh: string;
  descEn: string;
  descTh: string;
  cooldownSec: number;
  dmgMult: number;
  targets: number;
  kind: 'damage' | 'aoe' | 'heal' | 'shield';
  color: string;
  icon: string;
}

export function getUnitActiveSkill(def: UnitDef): ActiveSkillDef {
  const tierBoost = (def.tier - 1) * 0.15;
  const cd = Math.max(2.5, Number((4.8 - (def.tier - 1) * 0.4).toFixed(1)));

  if (def.attack_type === 'heal' || def.role === 'healer') {
    const healPct = Math.round((135 + tierBoost * 100));
    const dmgReduction = def.tier >= 3 ? 20 : 10;
    return {
      id: `skill_${def.class}_heal_t${def.tier}`,
      nameEn: def.tier >= 4 ? 'Sanctuary Hymn' : 'Sacred Mend',
      nameTh: def.tier >= 4 ? 'บทสวดพิทักษ์' : 'ฟื้นฟูศักดิ์สิทธิ์',
      descEn: `Restores ${healPct}% ATK health to the lowest-HP ally and grants ${dmgReduction}% shield.`,
      descTh: `ฟื้นฟู HP ${healPct}% ของ ATK ให้เพื่อนที่เลือดน้อยสุด พร้อมเสริมเกราะ ${dmgReduction}%`,
      cooldownSec: cd,
      dmgMult: Number((1.35 + tierBoost).toFixed(2)),
      targets: def.tier >= 4 ? 3 : 2,
      kind: 'heal',
      color: '#4ade80',
      icon: 'assets/ui/items/heart_tonic.png'
    };
  }

  switch (def.class) {
    case 'warrior': {
      const pct = Math.round((145 + tierBoost * 100));
      const targets = def.tier >= 4 ? 3 : 2;
      return {
        id: `skill_warrior_t${def.tier}`,
        nameEn: def.tier >= 4 ? 'Bastion Breaker' : 'Shield Slam',
        nameTh: def.tier >= 4 ? 'โล่ทลายทัพ' : 'กระแทกโล่พิฆาต',
        descEn: `Strikes up to ${targets} frontline foes for ${pct}% ATK damage and fortifies self shield.`,
        descTh: `ฟาดโล่ใส่ศัตรูแนวหน้าสูงสุด ${targets} ตัว ทำดาเมจ ${pct}% ATK พร้อมเสริมโล่ตัวเอง`,
        cooldownSec: cd,
        dmgMult: Number((1.45 + tierBoost).toFixed(2)),
        targets,
        kind: 'shield',
        color: '#60a5fa',
        icon: 'assets/ui/cores/aegis_anvil.png'
      };
    }
    case 'archer': {
      const arrows = def.tier >= 4 ? 4 : 3;
      const pct = Math.round((125 + tierBoost * 100));
      return {
        id: `skill_archer_t${def.tier}`,
        nameEn: def.tier >= 4 ? 'Gale Barrage' : 'Piercing Volley',
        nameTh: def.tier >= 4 ? 'พายุศรทลายฟ้า' : 'ยิงศรระดม',
        descEn: `Fires ${arrows} rapid arrows dealing ${pct}% ATK damage across nearby targets.`,
        descTh: `ยิงศรต่อเนื่อง ${arrows} ดอก สร้างความเสียหายรวม ${pct}% ATK ใส่เป้าหมายใกล้เคียง`,
        cooldownSec: cd,
        dmgMult: Number((1.25 + tierBoost).toFixed(2)),
        targets: arrows,
        kind: 'damage',
        color: '#4ade80',
        icon: 'assets/ui/imprints/volley.png'
      };
    }
    case 'spearman': {
      const pct = Math.round((155 + tierBoost * 100));
      const targets = def.tier >= 3 ? 3 : 2;
      return {
        id: `skill_spearman_t${def.tier}`,
        nameEn: def.tier >= 4 ? 'Dragon Skewer' : 'Phalanx Thrust',
        nameTh: def.tier >= 4 ? 'หอกมังกรทะลวง' : 'แทงหอกทะลุแนว',
        descEn: `Pierces up to ${targets} lined enemies for ${pct}% ATK damage in long reach.`,
        descTh: `แทงทะลุศัตรูที่เรียงแถวสูงสุด ${targets} ตัว ทำดาเมจ ${pct}% ATK`,
        cooldownSec: cd,
        dmgMult: Number((1.55 + tierBoost).toFixed(2)),
        targets,
        kind: 'aoe',
        color: '#2dd4bf',
        icon: 'assets/ui/imprints/thorns.png'
      };
    }
    case 'mage': {
      const pct = Math.round((140 + tierBoost * 100));
      const targets = def.tier >= 4 ? 5 : 4;
      return {
        id: `skill_mage_t${def.tier}`,
        nameEn: def.tier >= 4 ? 'Arcane Meteor' : 'Runic Nova',
        nameTh: def.tier >= 4 ? 'อุกกาบาตอาคม' : 'ระเบิดวงแหวนเวท',
        descEn: `Blasts up to ${targets} enemies in area for ${pct}% ATK magic splash damage.`,
        descTh: `ระเบิดพลังเวทใส่ศัตรูเป็นวงกว้างสูงสุด ${targets} ตัว ทำดาเมจ ${pct}% ATK`,
        cooldownSec: cd,
        dmgMult: Number((1.4 + tierBoost).toFixed(2)),
        targets,
        kind: 'aoe',
        color: '#c084fc',
        icon: 'assets/ui/imprints/arcane_echo.png'
      };
    }
    case 'cavalry': {
      const pct = Math.round((160 + tierBoost * 100));
      const targets = def.tier >= 4 ? 4 : 3;
      return {
        id: `skill_cavalry_t${def.tier}`,
        nameEn: def.tier >= 4 ? 'Apex Trample' : 'Cavalry Charge',
        nameTh: def.tier >= 4 ? 'ทัพอาชาบดขยี้' : 'พุ่งชนทะลวงแนว',
        descEn: `Charges through enemies hitting up to ${targets} targets for ${pct}% ATK heavy cleave.`,
        descTh: `ควบม้าพุ่งชนศัตรูสูงสุด ${targets} ตัว สร้างดาเมจหนัก ${pct}% ATK`,
        cooldownSec: cd,
        dmgMult: Number((1.6 + tierBoost).toFixed(2)),
        targets,
        kind: 'aoe',
        color: '#fbbf24',
        icon: 'assets/ui/cores/war_drum.png'
      };
    }
    case 'duelist': {
      const pct = Math.round((175 + tierBoost * 100));
      return {
        id: `skill_duelist_t${def.tier}`,
        nameEn: def.tier >= 4 ? 'Phantom Flurry' : 'Twin Rend',
        nameTh: def.tier >= 4 ? 'เพลงดาบเงาสังหาร' : 'ฟันคู่พิฆาต',
        descEn: `Unleashes rapid lethal strikes for ${pct}% ATK damage with heightened crit power.`,
        descTh: `ฟันต่อเนื่องความเร็วสูงทำดาเมจ ${pct}% ATK พร้อมแรงคริติคอลรุนแรง`,
        cooldownSec: cd,
        dmgMult: Number((1.75 + tierBoost).toFixed(2)),
        targets: 2,
        kind: 'damage',
        color: '#fb7185',
        icon: 'assets/ui/imprints/executioner.png'
      };
    }
    default: {
      const pct = Math.round((150 + tierBoost * 100));
      return {
        id: `skill_jester_t${def.tier}`,
        nameEn: 'Wildcard Encore',
        nameTh: 'กลไพ่ปริศนา',
        descEn: `Deals ${pct}% ATK chaotic magic damage to up to 3 enemies and arcs frost.`,
        descTh: `ปล่อยเวทปั่นป่วนใส่ศัตรูสูงสุด 3 ตัว ทำดาเมจ ${pct}% ATK`,
        cooldownSec: cd,
        dmgMult: Number((1.5 + tierBoost).toFixed(2)),
        targets: 3,
        kind: 'aoe',
        color: '#67e8f9',
        icon: 'assets/ui/imprints/chain.png'
      };
    }
  }
}
