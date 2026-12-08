import { CORES_BY_ID } from './cores';
import { FACTIONS } from './factions';
import { AWAKENING_CARDS, IMPRINTS_BY_ID } from './imprints';
import { ITEMS_BY_ID } from './items';
import { META_TREE } from './metaTree';
import { getRarityDisplay } from './rarities';
import { STAGES_BY_ID } from './stages';
import {
  ClassId,
  CoreDef,
  Difficulty,
  FactionId,
  GradeId,
  ImprintDef,
  Language,
  StageId,
  UnitRole
} from '../types/game';

interface LocalizedPair {
  name: string;
  desc: string;
}

const CLASS_NAMES_I18N: Record<Language, Record<ClassId, string>> = {
  th: {
    warrior: 'นักรบ',
    archer: 'นักธนู',
    spearman: 'พลหอก',
    mage: 'นักเวท',
    cavalry: 'ทหารม้า',
    duelist: 'นักดวล',
    jester: 'ตัวตลก'
  },
  en: {
    warrior: 'Warrior',
    archer: 'Archer',
    spearman: 'Spearman',
    mage: 'Mage',
    cavalry: 'Cavalry',
    duelist: 'Duelist',
    jester: 'Jester'
  }
};

const GRADE_NAMES_TH: Record<Exclude<GradeId, 'special'>, string> = {
  normal: 'ปกติ',
  advanced: 'ขั้นสูง',
  rare: 'หายาก',
  legendary: 'ตำนาน',
  prism: 'ปริซึม'
};

const IMPRINT_RARITY_I18N: Record<Language, Record<ImprintDef['tier'], string>> = {
  th: {
    common: 'ปกติ',
    rare: 'หายาก',
    epic: 'มหากาพย์'
  },
  en: {
    common: 'Common',
    rare: 'Rare',
    epic: 'Epic'
  }
};

const ROLE_NAMES_I18N: Record<Language, Record<UnitRole, string>> = {
  th: {
    tank: 'แทงค์',
    ranged: 'ระยะไกล',
    reach: 'หอกยาว',
    mage: 'จอมเวท',
    healer: 'ฮีลเลอร์',
    charger: 'ทะลวง',
    assassin: 'นักฆ่า',
    wildcard: 'ตัวแทนอิสระ'
  },
  en: {
    tank: 'TANK',
    ranged: 'RANGED',
    reach: 'REACH',
    mage: 'MAGE',
    healer: 'HEALER',
    charger: 'CHARGER',
    assassin: 'ASSASSIN',
    wildcard: 'WILDCARD'
  }
};

const DIFFICULTY_I18N: Record<Language, Record<Difficulty, string>> = {
  th: {
    easy: 'ง่าย',
    normal: 'ปกติ',
    hard: 'ยาก'
  },
  en: {
    easy: 'EASY',
    normal: 'NORMAL',
    hard: 'HARD'
  }
};

const CORE_CAT_I18N: Record<Language, Record<CoreDef['category'], string>> = {
  th: {
    slot: 'สล็อต',
    economy: 'เศรษฐกิจ',
    combat: 'ต่อสู้'
  },
  en: {
    slot: 'SLOT',
    economy: 'ECONOMY',
    combat: 'COMBAT'
  }
};

const STAGES_TH: Record<StageId, LocalizedPair> = {
  open_forest: {
    name: 'ป่าเปิด',
    desc: 'ทุ่งหญ้าชายป่าแสงแดด ที่กองโจรก็อบลินบุกหยั่งเชิงหน้าประตู'
  },
  deep_cave: {
    name: 'ถ้ำผลึกลึก',
    desc: 'โพรงถ้ำเรืองแสงใต้พิภพที่สั่นสะเทือนด้วยแรงโกเลมออบซิเดียน'
  },
  wasteland: {
    name: 'ดินแดนรกร้าง',
    desc: 'หุบผาเพลิงเดือด แหล่งล่าของฝูงอสูรหางเลือด'
  },
  lost_ruins: {
    name: 'ซากโบราณสาบสูญ',
    desc: 'ป้อมปราการพังทลายที่เฝ้าโดยหุ่นศิลาอักขระโบราณ'
  },
  crimson_hell: {
    name: 'นรกสีชาด',
    desc: 'ปราการเถ้าถ่านเหนือแม่น้ำลาวาของจอมปีศาจเพลิง'
  },
  split_space: {
    name: 'ห้วงมิติแตกสลาย',
    desc: 'ขอบฟ้าแห่งดวงดาวที่ความจริงกำลังฉีกขาดออกจากกัน'
  }
};

const FACTIONS_TH: Record<FactionId, LocalizedPair> = {
  empire: {
    name: 'จักรวรรดิ',
    desc: 'มอบโล่พลังชีวิตสูงสุดตอนเริ่มเวฟ (+15% / +35% / +65%)'
  },
  outlaw: {
    name: 'นอกกฎหมาย',
    desc: 'เพิ่มพลังโจมตีทั้งทีม (+18% / +40% / +75%)'
  },
  forest: {
    name: 'พงไพร',
    desc: 'ฟื้นฟู HP ต่อวินาที (+2% / +4.5% / +8% HP สูงสุด/วิ)'
  },
  tribe: {
    name: 'ชนเผ่า',
    desc: 'เพิ่มความเร็วโจมตีทั้งทีม (+15% / +35% / +65%)'
  },
  abyss: {
    name: 'ห้วงอเวจี',
    desc: 'เพิ่มโอกาสคริติคอล (+10% / +22% / +38%) และความแรงคริ'
  },
  celestial: {
    name: 'สวรรค์',
    desc: 'ขยายระยะโจมตี (+15 / +35 / +60) และเพิ่มโล่เริ่มเวฟ'
  },
  arcane: {
    name: 'อาคม',
    desc: 'เสริมความเสียหายเวทและสกิล (+22% / +50% / +95%)'
  },
  undead: {
    name: 'อันเดด',
    desc: 'ดูดเลือดเมื่อโจมตี (+8% / +18% / +30%)'
  },
  holy: {
    name: 'ศักดิ์สิทธิ์',
    desc: 'ลดดาเมจที่ได้รับ (10% / 20% / 35%) และเสริมฮีล'
  },
  engineer: {
    name: 'วิศวกร',
    desc: 'เพิ่มทั้ง ATK และความเร็วโจมตี (+10% / +24% / +45%)'
  }
};

const CORES_TH: Record<string, LocalizedPair> = {
  twisted_bell: {
    name: 'กระดิ่งบิดเบี้ยว',
    desc: 'การหมุนที่พลาดครั้งแรกของแต่ละเวฟ จะสุ่มหมุนซ้ำให้อัตโนมัติฟรี 1 ครั้ง'
  },
  ban_stamp: {
    name: 'ตราแบนคลาส',
    desc: 'เลือกแบนสัญลักษณ์คลาสพื้นฐาน 1 ตัว ไม่ให้ออกบนวงล้อสล็อต'
  },
  nutrient_leaf: {
    name: 'ใบไม้บำรุง',
    desc: 'ทุกครั้งที่ดูดซับ จะลดค่าหมุนครั้งถัดไปในเวฟนี้ลง 25 ทอง (ต่ำสุด 25G)'
  },
  coin_sack: {
    name: 'ถุงเหรียญทอง',
    desc: 'รับ +45 ทองทันที และรับเพิ่ม +35 ทองหลังจบทุกเวฟ'
  },
  double_ledger: {
    name: 'บัญชีคู่ทวีคูณ',
    desc: 'ชนะ 2 เพย์ไลน์ขึ้นไปในการหมุนเดียว รับโบนัส +40 ทอง'
  },
  golden_crest: {
    name: 'ตรามงกุฎทอง',
    desc: 'รับ +2 ชาร์จเขย่าทันที และรับเพิ่ม +1 ชาร์จทุกครั้งที่เริ่มเวฟใหม่'
  },
  prism_magnet: {
    name: 'แม่เหล็กปริซึม',
    desc: 'เพิ่มความถี่สัญลักษณ์ตัวตลก และคูณอัตราอัญเชิญ หายาก/ตำนาน/ปริซึม 1.6 เท่า'
  },
  war_drum: {
    name: 'กลองศึกปลุกใจ',
    desc: 'ยูนิตฝ่ายเราทุกตัวได้รับพลังโจมตี +22%'
  },
  aegis_anvil: {
    name: 'ทั่งโล่เอจิส',
    desc: 'ยูนิตฝ่ายเราได้รับ HP สูงสุด +25% และเริ่มเวฟพร้อมโล่ 15%'
  },
  essence_vein: {
    name: 'สายแร่เอสเซนส์',
    desc: 'รับ +6 เอสเซนส์ทันที และรับเพิ่ม +3 เอสเซนส์ทุกครั้งที่ผ่านเวฟ'
  },
  blood_pact: {
    name: 'พันธสัญญาโลหิต',
    desc: 'ยูนิตฝ่ายเราได้รับดูดเลือด +12% และโอกาสคริติคอล +10%'
  },
  overclock_gear: {
    name: 'เฟืองเร่งจังหวะ',
    desc: 'ยูนิตฝ่ายเราทุกตัวได้รับความเร็วโจมตี +25%'
  },
  echo_reel: {
    name: 'รีลเสียงสะท้อน',
    desc: 'เพิ่มขีดจำกัดกองทัพ +1 ทันที และรับ +1 ชาร์จเขย่าทุกๆ 2 การหมุน'
  },
  lucky_horseshoe: {
    name: 'เกือกม้านำโชค',
    desc: 'เพิ่มอัตราขั้นสูงขึ้นไป 1.35 เท่า และเรียกกองหนุนเพิ่มทุกการชนะรอบที่ 3'
  }
};

const ITEMS_TH: Record<string, LocalizedPair> = {
  free_spin_token: {
    name: 'เหรียญทองนำโชค',
    desc: 'รับ +120 ทองทันทีสำหรับหมุนสล็อตเพิ่ม'
  },
  nudge_kit: {
    name: 'ประแจเขย่าคอลัมน์',
    desc: 'เพิ่ม +2 ชาร์จเขย่าสำหรับขยับแถวสล็อต'
  },
  golden_lever: {
    name: 'คันโยกทองคำ',
    desc: 'เพิ่มอัตราอัญเชิญระดับ หายาก/ตำนาน/ปริซึม 2.5 เท่า ในการหมุนครั้งถัดไป'
  },
  fate_stone_basic: {
    name: 'ศิลาชะตาขั้นสูง',
    desc: 'อัญเชิญยูนิตระดับ 2 ขั้นสูงแบบสุ่มลงสนามทันที'
  },
  fate_stone_rare: {
    name: 'ศิลาชะตาสายลม',
    desc: 'อัญเชิญยูนิตระดับ 3 หายากพร้อมตราประทับติดตัว 1 ชิ้น'
  },
  fate_stone_legendary: {
    name: 'ศิลาชะตาตำนาน',
    desc: 'อัญเชิญแชมเปียนระดับ 4 ตำนานแบบสุ่มลงสนามทันที!'
  },
  fate_stone_prism: {
    name: 'ศิลาชะตาปริซึม',
    desc: 'อัญเชิญสุดยอดยูนิตระดับ 5 ปริซึมลงสนามทันที!'
  },
  command_banner: {
    name: 'ธงบัญชาการ',
    desc: 'เพิ่มขีดจำกัดจำนวนยูนิตในสนามถาวร +1 สำหรับรอบนี้'
  },
  absorb_elixir: {
    name: 'น้ำยาดูดซับพลัง',
    desc: 'เพิ่ม +3 เลเวลดูดซับให้ยูนิตที่กำลังเลือกอยู่ทันที'
  },
  heart_tonic: {
    name: 'ยาบำรุงหัวใจ',
    desc: 'ฟื้น +1 ชีวิต (หรือเพิ่มพลังชีวิตสูงสุด +1 หากหัวใจเต็ม)'
  },
  battle_whetstone: {
    name: 'หินลับดาบศึก',
    desc: 'ฝ่ายเราทุกตัวสร้างความเสียหายแรงขึ้น +30% ในเวฟถัดไป'
  },
  iron_gauntlet: {
    name: 'ถุงมือเสริมพลัง',
    desc: 'ฝ่ายเราทุกตัวได้รับ ATK +8% ถาวรตลอดรอบนี้'
  },
  steel_cuirass: {
    name: 'เกราะเหล็กกล้า',
    desc: 'ฝ่ายเราทุกตัวได้รับ HP สูงสุด +10% ถาวรตลอดรอบนี้'
  },
  manual_warrior: {
    name: 'ตำราสายนักรบ',
    desc: 'นักรบทุกตัวได้รับ ATK +10% และ SPD +8% ต่อเลเวล'
  },
  manual_archer: {
    name: 'ตำราสายนักธนู',
    desc: 'นักธนูทุกตัวได้รับ ATK +10% และ SPD +8% ต่อเลเวล'
  },
  manual_spearman: {
    name: 'ตำราสายพลหอก',
    desc: 'พลหอกทุกตัวได้รับ ATK +10% และ SPD +8% ต่อเลเวล'
  },
  manual_mage: {
    name: 'ตำราสายนักเวท',
    desc: 'นักเวททุกตัวได้รับ ATK +10% และ SPD +8% ต่อเลเวล'
  },
  manual_cavalry: {
    name: 'ตำราสายทหารม้า',
    desc: 'ทหารม้าทุกตัวได้รับ ATK +10% และ SPD +8% ต่อเลเวล'
  },
  manual_duelist: {
    name: 'ตำราสายนักดวล',
    desc: 'นักดวลทุกตัวได้รับ ATK +10% และ SPD +8% ต่อเลเวล'
  }
};

const IMPRINTS_TH: Record<string, LocalizedPair> = {
  chain: {
    name: 'โซ่สายฟ้า',
    desc: 'การโจมตีชิ่งสายฟ้าใส่ศัตรูใกล้เคียงเพิ่มอีก 1 ตัว'
  },
  overlord: {
    name: 'จอมราชัน',
    desc: 'พลังโจมตี +24% และ HP สูงสุด +18%'
  },
  shadow_clone: {
    name: 'ร่างแยกเงา',
    desc: 'ความเร็วโจมตี +28% และโอกาสคริติคอล +8%'
  },
  volley: {
    name: 'ระดมยิง',
    desc: 'ยิงกระสุนหรือคลื่นกระแทกเพิ่ม +1 นัดต่อการโจมตี'
  },
  vampiric: {
    name: 'แวมไพร์',
    desc: 'ฟื้นฟู HP 15% จากความเสียหายที่ทำได้'
  },
  frostbite: {
    name: 'เหมันต์เยือกแข็ง',
    desc: 'การโจมตีทำให้ศัตรูเคลื่อนที่ช้าลง 30%'
  },
  thorns: {
    name: 'เกราะหนาม',
    desc: 'HP สูงสุด +25% และสะท้อนความเสียหายที่ได้รับ 25%'
  },
  executioner: {
    name: 'เพชฌฆาต',
    desc: 'คริติคอล +15% และตีศัตรูที่ HP ต่ำกว่า 35% แรงขึ้น +30%'
  },
  aegis: {
    name: 'โล่เอจิส',
    desc: 'เริ่มทุกเวฟพร้อมเกราะโล่ 30% ของ HP สูงสุด'
  },
  frenzy: {
    name: 'คลั่งศึก',
    desc: 'ความเร็วโจมตี +22%'
  },
  arcane_echo: {
    name: 'เสียงก้องอาคม',
    desc: 'พลังโจมตี +22% และโอกาสคริติคอล +6%'
  },
  midas_touch: {
    name: 'หัตถ์ไมดาส',
    desc: 'รับโบนัส +4 ทองทุกครั้งที่สังหารศัตรูได้'
  }
};

const AWAKENINGS_TH: Record<string, LocalizedPair> = {
  awake_titan_might: {
    name: 'พละกำลังไททัน',
    desc: 'พลังโจมตี +35% และ HP สูงสุด +25%'
  },
  awake_blade_tempest: {
    name: 'พายุคมดาบ',
    desc: 'ความเร็วโจมตี +35% และโอกาสคริติคอล +12%'
  },
  awake_shock_impact: {
    name: 'คลื่นกระแทกทลาย',
    desc: 'การโจมตีกระจายดาเมจหมู่ 40% ในรัศมี 46px (ATK +20%)'
  },
  awake_radiant_vitality: {
    name: 'ชีพอมตะเจิดจรัส',
    desc: 'HP สูงสุด +45% และฟื้นฟู HP 3%/วิ ระหว่างต่อสู้'
  },
  awake_prism_ascension: {
    name: 'จุติแห่งปริซึม',
    desc: 'พลังโจมตี +65%, ความเร็วโจมตี +35%, คริติคอล +20%'
  },
  awake_execution_god: {
    name: 'คำพิพากษาสูงสุด',
    desc: 'ความแรงคริติคอล +100% และพลังโจมตี +40%'
  }
};

const META_NODES_TH: Record<string, LocalizedPair> = {
  starting_gold: {
    name: 'คลังพ่อค้า',
    desc: 'เพิ่มทองเริ่มต้น +60 ต่อขั้นเมื่อเริ่มรอบใหม่'
  },
  starting_lives: {
    name: 'ประตูเหล็กปราการ',
    desc: 'เพิ่มจำนวนชีวิตสูงสุดและเริ่มต้น +1 ต่อขั้น'
  },
  command_limit: {
    name: 'บัญชาการแม่ทัพ',
    desc: 'เพิ่มขีดจำกัดจำนวนยูนิตลงสนาม +1 ต่อขั้น'
  },
  starting_nudges: {
    name: 'เฟืองปรับแต่ง',
    desc: 'เพิ่มชาร์จเขย่าสล็อตเริ่มต้น +1 ต่อขั้น'
  },
  dormant_power: {
    name: 'พลังแฝงหลับใหล',
    desc: 'ปลดล็อกการ์ดปลุกพลังสำหรับยูนิตระดับ 3+ (หายาก+) ที่ดูดซับ Lv.30, 60 และ 100'
  },
  essence_gain: {
    name: 'เครื่องสกัดผลึก',
    desc: 'รับเอสเซนส์เพิ่ม +2 ต่อขั้นทุกครั้งที่ผ่านเวฟ'
  },
  interest_cap: {
    name: 'ดอกเบี้ยคลังหลวง',
    desc: 'รับดอกเบี้ย 10% จากทองคงเหลือหลังจบเวฟ (สูงสุด +50G ต่อขั้น)'
  },
  squad_atk: {
    name: 'เหล็กหลอมศึก',
    desc: 'เพิ่มพลังโจมตีพื้นฐาน +8% ให้ยูนิตฝ่ายเราทุกตัวต่อขั้น'
  },
  squad_hp: {
    name: 'จิตใจเหล็กกล้า',
    desc: 'เพิ่ม HP สูงสุด +10% ให้ยูนิตฝ่ายเราทุกตัวต่อขั้น'
  },
  starting_essence: {
    name: 'เอสเซนส์สำรอง',
    desc: 'รับเอสเซนส์เริ่มต้น +3 ต่อขั้นสำหรับซื้อของช่วงต้นเกม'
  },
  core_fast_charge: {
    name: 'คลื่นพ้องคอร์',
    desc: 'ลดจำนวนรอบหมุนต่อการสุ่มเลือกคอร์จาก 4 เหลือ 3 ครั้ง'
  },
  prism_blessing: {
    name: 'พรแห่งปริซึม',
    desc: 'เพิ่มน้ำหนักตัวตลก +2% และเร่งอัตราอัญเชิญ หายาก/ตำนาน/ปริซึม ต่อขั้น'
  }
};

export function getClassName(cls: ClassId, lang: Language): string {
  return CLASS_NAMES_I18N[lang][cls] ?? cls;
}

export function getGradeLabel(grade: GradeId, tier: number, lang: Language): string {
  const rar = getRarityDisplay(grade, tier);
  if (lang === 'en') return rar.label;
  return GRADE_NAMES_TH[rar.id] ?? rar.label;
}

export function getImprintRarityLabel(tier: ImprintDef['tier'], lang: Language): string {
  return IMPRINT_RARITY_I18N[lang][tier] ?? tier;
}

export function getRoleLabel(role: UnitRole, lang: Language): string {
  return ROLE_NAMES_I18N[lang][role] ?? role;
}

export function getDifficultyLabel(diff: Difficulty, lang: Language): string {
  return DIFFICULTY_I18N[lang][diff] ?? diff.toUpperCase();
}

export function getCoreCategoryLabel(cat: CoreDef['category'], lang: Language): string {
  return CORE_CAT_I18N[lang][cat] ?? cat.toUpperCase();
}

export function getStageText(stageId: StageId, lang: Language): { name: string; subtitle: string } {
  const en = STAGES_BY_ID[stageId];
  if (lang === 'th' && STAGES_TH[stageId]) {
    return { name: STAGES_TH[stageId].name, subtitle: STAGES_TH[stageId].desc };
  }
  return { name: en?.name ?? stageId, subtitle: en?.subtitle ?? '' };
}

export function getFactionText(factionId: FactionId, lang: Language): { name: string; summary: string } {
  const en = FACTIONS[factionId];
  if (lang === 'th' && FACTIONS_TH[factionId]) {
    return { name: FACTIONS_TH[factionId].name, summary: FACTIONS_TH[factionId].desc };
  }
  return { name: en?.name ?? factionId, summary: en?.summary ?? '' };
}

export function getCoreText(coreId: string, lang: Language): LocalizedPair {
  const en = CORES_BY_ID[coreId];
  if (lang === 'th' && CORES_TH[coreId]) return CORES_TH[coreId];
  return { name: en?.name ?? coreId, desc: en?.description ?? '' };
}

export function getItemText(itemId: string, lang: Language): LocalizedPair {
  const en = ITEMS_BY_ID[itemId];
  if (lang === 'th' && ITEMS_TH[itemId]) return ITEMS_TH[itemId];
  return { name: en?.name ?? itemId, desc: en?.description ?? '' };
}

export function getImprintText(imprintId: string, lang: Language): LocalizedPair {
  const en = IMPRINTS_BY_ID[imprintId];
  if (lang === 'th' && IMPRINTS_TH[imprintId]) return IMPRINTS_TH[imprintId];
  return { name: en?.name ?? imprintId, desc: en?.description ?? '' };
}

export function getAwakeningText(cardId: string, lang: Language): LocalizedPair {
  const en = AWAKENING_CARDS.find((c) => c.id === cardId);
  if (lang === 'th' && AWAKENINGS_TH[cardId]) return AWAKENINGS_TH[cardId];
  return { name: en?.name ?? cardId, desc: en?.description ?? '' };
}

export function getMetaNodeText(nodeId: string, lang: Language): LocalizedPair {
  const en = META_TREE.find((n) => n.id === nodeId);
  if (lang === 'th' && META_NODES_TH[nodeId]) return META_NODES_TH[nodeId];
  return { name: en?.name ?? nodeId, desc: en?.description ?? '' };
}

export function localizeReason(raw: string, lang: Language): string {
  if (lang === 'en') return raw;
  const needGold = raw.match(/NEED (\d+) GOLD/i);
  if (needGold) return `ต้องใช้ ${needGold[1]} ทอง`;
  if (raw.includes('UNIT CAP EXCEEDED')) return 'ยูนิตเต็มขีดจำกัด: โปรดดูดซับก่อน';
  if (raw.includes('WAIT FOR PREP PHASE')) return 'กรุณารอช่วงเตรียมทัพ';
  if (raw.includes('RESOLVE PENDING CHOICE')) return 'กรุณาเลือกหน้าต่างที่ค้างอยู่ก่อน';
  if (raw.includes('Resolve pending choice first')) return 'กรุณาเลือกหน้าต่างที่ค้างอยู่ก่อน';
  if (raw.includes('SAME UNIT')) return 'ไม่สามารถดูดซับตัวเองได้';
  if (raw.includes('MISSING UNIT')) return 'ไม่พบยูนิตเป้าหมาย';
  if (raw.includes('DONOR IS LOCKED')) return 'ยูนิตนี้ถูกล็อกอยู่';
  if (raw.includes('Boss breached your gate')) return 'บอสทะลวงแนวป้องกันได้แล้ว! จบรอบทันที';
  if (raw.includes('Judgment Wave failed')) return 'ป้องกันเวฟพิพากษาล้มเหลว! จบรอบทันที';
  if (raw.includes('Time expired on Boss Wave')) return 'หมดเวลาในเวฟบอส! จบรอบทันที';
  if (raw.includes('Time expired on Judgment Wave')) return 'หมดเวลาในเวฟพิพากษา! จบรอบทันที';
  if (raw.includes('Wave timer expired')) return 'หมดเวลา! หัวใจทั้งหมดสูญสิ้นแล้ว';
  if (raw.includes('All Lives lost')) return 'หัวใจหมดแล้ว! แนวป้องกันพังทลาย';
  if (raw.startsWith('Stage Cleared!')) {
    const matchedStage = Object.values(STAGES_BY_ID).find((st) => raw.includes(st.name));
    if (matchedStage) {
      return `เคลียร์ด่านสำเร็จ! พิชิต ${getStageText(matchedStage.id, 'th').name} แล้ว!`;
    }
    return 'เคลียร์ด่านสำเร็จ!';
  }
  if (raw.includes('Slot Luck already maxed')) return 'เลเวลโชคสล็อตเต็มแล้ว!';
  if (raw.includes('Upgrade Slot Luck in Prep Phase')) return 'อัปเกรดโชคได้เฉพาะช่วงเตรียมทัพ';
  if (raw.includes('Not enough Essence')) return 'เอสเซนส์ไม่เพียงพอ';
  if (raw.includes('Already purchased')) return 'ซื้อสินค้านี้ไปแล้ว';
  if (raw.includes('Item bag full')) return 'กระเป๋าไอเทมเต็ม (8/8 ช่อง)! ใช้ไอเทมก่อน';
  if (raw.includes('Shop only open in Prep Phase')) return 'ร้านค้าเปิดเฉพาะช่วงเตรียมทัพ';
  if (raw.includes('Use items during Prep Phase')) return 'ใช้ไอเทมได้เฉพาะช่วงเตรียมทัพ';
  if (raw.includes('MAX RANK')) return 'เลเวลสูงสุดแล้ว';
  if (raw.includes('INSUFFICIENT ORIGINITE')) return 'ออริจิไนต์ไม่เพียงพอ';
  if (raw.includes('REQUIRES ')) {
    const reqId = raw.replace('REQUIRES ', '').trim();
    return `ต้องปลดล็อก ${getMetaNodeText(reqId, 'th').name} ก่อน`;
  }
  return raw;
}

export function getUiStrings(lang: Language) {
  if (lang === 'th') {
    return {
      // Top Bar
      stagePrefix: 'ด่าน',
      goldTip: 'ทองสำหรับหมุนสล็อต',
      livesTip: 'ชีวิตคงเหลือ',
      unitsTip: 'ยูนิตในสนาม / ขีดจำกัดกองทัพ',
      essenceTip: 'ผลึกเอสเซนส์สำหรับร้านค้า',
      waveTip: 'ความคืบหน้าเวฟ',
      checkpointTip: 'นับถอยหลังสู่เวฟพิพากษา / เวฟบอส',
      bossWaveShort: 'เวฟบอส!',
      hordeWaveShort: 'ฝูงมอน!',
      inWaves: (n: number) => `อีก ${n} เวฟ`,
      autoOn: 'อัตโน:เปิด',
      autoOff: 'อัตโน:ปิด',
      settingsBtn: 'ตั้งค่า',
      hubBtn: 'ด่าน',
      // Cabinet
      nudgesLeft: 'ชาร์จเขย่าคงเหลือ',
      banBtn: 'แบน',
      banNone: 'ไม่มี',
      capTag: 'เต็ม!',
      goldTag: 'ทอง!',
      bookTitle: 'สมุดสะสมและตารางอัตราออก',
      capAlert: 'ยูนิตเกินขีดจำกัด! โปรดดูดซับยูนิตก่อน',
      pullLeverLabel: 'ดึงคันโยกหมุนสล็อต',
      nudgeColTip: (col: number, left: number) => `เขย่าคอลัมน์ ${col} (เหลือ ${left} ครั้ง)`,
      oddsTitle: 'อัตราอัญเชิญปัจจุบัน: ปกติ / ขั้นสูง / หายาก / ตำนาน / ปริซึม',
      coreMeterLabel: 'คอร์',
      coreMeterTip: 'จำนวนหมุนจนกว่าจะได้เลือกคอร์ใหม่',
      spinning: 'กำลังหมุน...',
      spinBtn: (cost: number) => `หมุน (${cost}G)`,
      capExceedShort: 'เกินขีดจำกัด!',
      fighting: 'กำลังสู้...',
      bossFightBtn: 'สู้บอส!',
      hordeFightBtn: 'สู้ฝูงมอน!',
      fightBtn: 'สู้ [Enter]',
      absorbOn: 'ดูดซับ:เปิด',
      absorbOff: 'ดูดซับ:ปิด',
      luckMaxBtn: (max: number) => `โชคเต็ม (${max}/${max})`,
      luckBtn: (lv: number, max: number, cost: number) => `โชค ${lv}/${max} (${cost}G)`,
      luckMaxTip: 'โชคสล็อตถึงเลเวลสูงสุดแล้ว',
      // Shop & Battle Viewport
      skeletonMerchantDefault: 'พ่อค้าโครงกระดูก',
      skeletonMerchantHint: 'เลือกซื้อน้ำยา ตำราคลาส และศิลาชะตา',
      shopHeader: (ess: number) => `ร้านค้าโครงกระดูก | เอสเซนส์: ${ess}`,
      prepShopTag: 'ช่วงเตรียมทัพ',
      engagingWave: 'กำลังต่อสู้...',
      nextCheck: (w: number) => `ด่านตรวจถัดไป: W${w}`,
      bossWaveHeader: (w: number) => `เวฟบอส ${w}: ห้ามหลุดถึงประตูเด็ดขาด!`,
      judgmentWaveHeader: (w: number) => `เวฟพิพากษา ${w}: ฝูงมอนบุกเต็มกำลัง!`,
      normalWaveHeader: (w: number) => `เวฟ ${w}: ป้องกันประตูฝั่งซ้าย`,
      soldLabel: 'หมด',
      exitShopTitle: 'ออกจากร้านค้า',
      exitShopDesc: 'กลับสู่หน้าจอจัดวางทัพบนสนามรบ',
      exitShopBtn: 'ออก',
      rerollTitle: 'สุ่มสินค้าใหม่',
      rerollDesc: (cost: number) => `รีเฟรชสินค้า 3 ช่องในร้านด้วย ${cost} เอสเซนส์`,
      shopHint: 'ชี้ที่สินค้าหรือตำราด้านล่างเพื่อดูรายละเอียด',
      battleHint: 'ลากยูนิตเพื่อย้ายตำแหน่ง / วางทับเพื่อดูดซับ',
      hotkeysHint: '[Space] หมุน | [1-3] เขย่า | [S] ร้าน | [Enter] สู้',
      chancePrefix: 'โอกาส',
      trayCapTip: 'ช่องไอเทมใช้งาน (สูงสุด 8 ชนิด)',
      // Side tabs
      tabSyn: 'ผสาน',
      tabTree: 'อัปเกรด',
      tabBook: 'สมุด',
      tabShop: 'ร้าน',
      tabStage: 'ด่าน',
      tabFight: 'สู้',
      // Bottom Dock & Inspector
      relicsLabel: (n: number) => `เรลิก & ตำราคลาส (${n}/6)`,
      emptySocketTip: 'ช่องว่างสำหรับเรลิกหรือตำราคลาส',
      noSynergyYet: 'ยังไม่มีโบนัสเผ่า 2+ ตัว',
      wildcard: 'อิสระ',
      absorbLv: 'ดูดซับ Lv.',
      maxTier: 'ระดับสูงสุด',
      promoLabel: 'เลื่อนขั้น',
      impLabel: 'ตรา',
      awakeLabel: 'ปลุกพลัง',
      awakeDormantLocked: 'ยังไม่ได้ปลดพลังแฝง',
      awakeUnlockTier3: 'ปลดล็อกที่ระดับ 3+',
      awakeReady: 'พร้อมปลุก Lv.30/60/100',
      none: 'ไม่มี',
      lockedBtn: 'ล็อกแล้ว [L]',
      lockBtn: 'ล็อก [L]',
      absorbAllBtn: 'ดูดซับทั้งหมด',
      inspectorEmpty: 'แตะหรือหมุนสล็อตเพื่อเลือกยูนิต ดูค่าพลัง ล็อก หรือดูดซับซ้ำ',
      combatTelemetry: (sec: number, killed: number, total: number) =>
        `เวลา ${sec}วิ | กำจัด ${killed}/${total}`,
      // Modals
      close: 'ปิด',
      coreDraftTitle: 'เลือกคอร์ 1 จาก 3 ชิ้น',
      promoChoiceTitle: 'เลือกสายเลื่อนขั้นยูนิต',
      imprintFoundTitle: (name: string) => `พบตราประทับ: ${name}`,
      graftTitle: 'สลักตราประทับลงช่องว่าง',
      graftDescOk: 'ติดตั้งสกิลติดตัวนี้ลงในช่องตราประทับที่ว่างอยู่',
      graftDescFull: 'ช่องตราประทับเต็มแล้ว หรือมีตราประทับซ้ำอยู่แล้ว',
      convertTitle: (bonus: number) => `แปรรูป (+${bonus} เลเวลดูดซับ)`,
      convertDesc: 'เปลี่ยนตราประทับเป็นเลเวลดูดซับล้วนให้ตัวหลักแทน',
      awakeningTitle: (th: number) => `ปลุกพลังแฝงหลับใหล (LV ${th})`,
      hubTitle: 'SLOTBOUND PIXEL: ศูนย์บัญชาการ',
      hubIntro: 'หมุนสล็อต 3x3 เพื่ออัญเชิญกองทัพ ดูดซับตัวซ้ำปั้นตัวแบก และต้านเวฟพิพากษาพร้อมบอส',
      lockedTag: '(ล็อกอยู่)',
      bestWave: (w: number) => `เวฟสูงสุด: ${w}`,
      metaTreeBtn: (orig: number) => `ต้นไม้อัปเกรด (${orig} ออริจิไนต์)`,
      settingsBtnModal: 'ตั้งค่าเกม',
      resumeRunBtn: 'กลับเข้าเกมเดิม',
      startNewRunBtn: 'เริ่มรอบใหม่',
      metaTitle: 'ต้นไม้อัปเกรดถาวร (ออริจิไนต์)',
      requiresPrefix: 'ต้องมีก่อน',
      maxedLabel: 'เต็มขั้นแล้ว',
      costOriginite: (c: number) => `ใช้: ${c} ออริจิไนต์`,
      banModalTitle: 'ตราแบนคลาส: เลือก 1 สัญลักษณ์ที่ห้ามออก',
      currentlyBanned: 'กำลังแบนอยู่ตอนนี้',
      clickToBan: 'คลิกเพื่อแบนออกจากวงล้อสล็อต',
      settingsTitle: 'ตั้งค่าเกมและเสียง',
      languageRow: 'ภาษา (Language)',
      masterVol: 'เสียงหลัก',
      sfxVol: 'เสียงเอฟเฟกต์',
      musicVol: 'เสียงดนตรี',
      camShake: 'แรงสั่นหน้าจอ',
      reduceFlash: 'ลดแสงแฟลชหน้าจอ',
      on: 'เปิด',
      off: 'ปิด',
      resetSaveLabel: 'ล้างข้อมูลเซฟในเครื่อง',
      resetSaveBtn: 'รีเซ็ตเซฟ',
      victoryTitle: 'ชัยชนะ!',
      defeatTitle: 'พ่ายแพ้',
      wavesClearedStat: (c: number, m: number) => `ผ่านเวฟ: ${c}/${m}`,
      originiteEarnedStat: (e: number) => `ได้รับออริจิไนต์: +${e}`,
      upgradeTreeBtn: 'ต้นไม้อัปเกรด',
      stageHubBtn: 'เลือกด่าน',
      enterEndlessBtn: 'ลุยโหมดไร้สิ้นสุด',
      retryStageBtn: 'เล่นด่านนี้ซ้ำ',
      bookTitleModal: 'สมุดสะสมและตารางอัตราออก',
      book7Classes: '7 คลาสประจำตู้สล็อต',
      unitsCount: (n: number) => `${n} ยูนิต`,
      liveSummonRates: 'อัตราอัญเชิญปัจจุบัน',
      tierRowLabel: (grade: string, tier: number, cnt: number) =>
        `${grade} (ระดับ ${tier} | ${cnt} ตัว)`,
      prismJackpotNote: '(การันตีเมื่อออกครบ 9 ช่อง!)',
      nextLuckNote: (lv: number, deltaText: string) => `โชคขั้นถัดไป Lv.${lv}: ${deltaText}`,
      treeHeading: (clsName: string) => `สายพัฒนาคลาส ${clsName} (ระดับ 1-5)`,
      bookBottomTip:
        'จับคู่ 3 ช่องบน 8 เพย์ไลน์ (ตัวตลกแทนได้ทุกคลาส) เพื่อสุ่มระดับ ปกติ ถึง ปริซึม ลากตัวซ้ำหรือกด ดูดซับทั้งหมด เพื่อเลื่อนขั้นและปลุกพลัง (Lv.30/60/100) เวฟพิพากษา: 5/15/25 บอส: 10/20/30',
      synTitle: '10 สายสัมพันธ์เผ่าพันธุ์ (ยูนิตระดับ 2+)',
      // Toasts & Banners
      toastRecovered: 'กู้คืนข้อมูลเซฟจากไฟล์สำรองแล้ว',
      toastCannotSpin: 'ไม่สามารถหมุนสล็อตได้',
      toastJackpot: 'แจ็กพอตปริซึม! อัญเชิญยูนิตระดับ 5 สำเร็จ!',
      toastPull: (grade: string, name: string, pct: string) => `สุ่มได้ ${grade}: ${name} (${pct}%)`,
      toastBellWin: 'กระดิ่งบิดเบี้ยวสุ่มใหม่ให้ชนะสำเร็จ!',
      toastBellMiss: 'กระดิ่งบิดเบี้ยวช่วยสุ่มใหม่ฟรี 1 ครั้ง!',
      toastNoNudge: 'ไม่มีชาร์จเขย่าคงเหลือ!',
      toastNudgeJackpot: 'เขย่าได้แจ็กพอต! อัญเชิญปริซึม!',
      toastPromoted: 'ยูนิตเลื่อนขั้นสำเร็จ!',
      toastAbsorbed: (lv: number) => `ดูดซับสำเร็จ +${lv} เลเวล!`,
      toastNoDonors: 'ไม่มี ยูนิตที่ปลดล็อก สำหรับดูดซับ',
      toastMassAbsorb: (cnt: number, name: string) => `ดูดซับ ${cnt} ยูนิตเข้าสู่ ${name} สำเร็จ!`,
      toastSummonFirst: 'อัญเชิญยูนิตอย่างน้อย 1 ตัวก่อนเริ่มสู้!',
      toastWaveClear: (g: number, e: number) => `ผ่านเวฟ! +${g}G, +${e} เอสเซนส์`,
      toastEndless: (maxW: number) => `เปิดโหมดไร้สิ้นสุด! ทะลุเวฟ ${maxW} กันเลย!`,
      toastResetSave: 'ล้างข้อมูลเซฟเรียบร้อยแล้ว',
      toastShopUpgraded: (name: string, lv: number) => `อัปเกรด ${name} เป็น Lv.${lv}!`,
      toastShopActivated: (name: string) => `เปิดใช้งาน ${name} แล้ว!`,
      toastShopPurchased: (name: string) => `ซื้อ ${name} เรียบร้อย!`,
      toastItemUsed: (name: string) => `ใช้ ${name} สำเร็จ!`,
      toastLuckUp: (lv: number) => `อัปเกรดโชคสล็อตเป็น Lv.${lv}!`,
      canvasAbsorb: 'ดูดซับ!',
      canvasWaveStart: (w: number) => `เริ่มเวฟ ${w}`,
      canvasJudgmentBanner: (w: number) => `เวฟพิพากษา ${w}: ฝูงมอนบุก!`,
      canvasBossBanner: (w: number, name: string) => `เวฟบอส ${w}: ${name}!`,
      // Unit Detail & Upgrade Panel
      detailsBtn: 'รายละเอียด',
      unitPanelTitle: 'ข้อมูลยูนิตและอัปเกรด',
      levelPromoSection: 'เลเวลและการเลื่อนขั้น',
      statsSection: 'ค่าสถานะการต่อสู้',
      nextPromoSection: 'สายเลื่อนขั้นถัดไป',
      maxTierReached: 'ถึงระดับสูงสุดแล้ว (Tier 5 ปริซึม)',
      skillsImprintsSection: 'ช่องสกิล / ตราประทับ',
      emptySkillSlot: 'ช่องสกิลว่าง (รับได้จากการสุ่มหรือดูดซับยูนิตที่มีตรา)',
      awakeningSection: 'ปลุกพลังแฝง (Lv.30 / 60 / 100)',
      upgradeFeedSection: 'อัปเลเวล / ใส่สกิล / อัปเกรด',
      useElixirBtn: (cnt: number) => `ใช้น้ำยาดูดซับ +3 Lv (มี ${cnt})`,
      classManualLabel: (clsName: string, lv: number) => `ตำราสาย${clsName} Lv.${lv}`,
      buyManualBtn: (cost: number) => `อัปเกรดตำรา (+1 Lv · ${cost} เอสเซนส์)`,
      feedUnitHint: 'เลือกยูนิตด้านล่างเพื่อดูดซับเพิ่มเลเวลหรือถ่ายโอนตราประทับ:',
      feedBtn: (lv: number) => `ป้อน +${lv} Lv`,
      noFeedUnits: 'ไม่มียูนิตที่ปลดล็อกให้ป้อน (ปลดล็อกหรือหมุนเพิ่ม)',
      prepOnlyUpgrade: 'สามารถอัปเกรดและป้อนยูนิตได้ในช่วงเตรียมทัพเท่านั้น',
      statHp: 'พลังชีวิต',
      statAtk: 'พลังโจมตี',
      statSpd: 'ความเร็วตี',
      statCrit: 'คริติคอล',
      statRng: 'ระยะโจมตี',
      statKills: 'สังหาร',
      statShield: 'โล่เริ่มเวฟ',
      statLifesteal: 'ดูดเลือด',
      statDr: 'ลดดาเมจ',
      awakeNeedDormant: 'ปลดล็อกโหนด พลังแฝงหลับใหล ก่อน',
      awakeNeedTier3: 'ต้องเป็นยูนิตระดับ 3+ (หายาก+)',
      awakeReachLv: (lv: number) => `ถึงดูดซับ Lv.${lv}`,
      graftTag: (impName: string) => `+ตรา: ${impName}`,
      titleTagline: 'สล็อตพิกเซล x จัดทัพออโต้แบทเทิล',
      playBtn: 'เริ่มเล่น',
      modeCampaign: 'แคมเปญ',
      modeCampaignDesc: 'พิชิต 20 เวฟ ฝ่าด่านพิพากษาและบอส',
      modeEndless: 'ไร้ที่สิ้นสุด',
      modeEndlessDesc: 'ไต่เวฟไม่จำกัด (ปลดล็อกเมื่อผ่านแคมเปญ)',
      optionBtn: 'ตั้งค่า',
      upgradeNav: 'ผังอัปเกรด',
      collectionNav: 'สารานุกรม',
      achievementsNav: 'ความสำเร็จ',
      continueRun: 'เล่นต่อ',
      newRunBtn: 'เริ่มรอบใหม่',
      backToTitle: 'หน้าหลัก',
      rarityRatesTitle: 'โอกาสออกระดับยูนิต',
      jackpotNote: 'ไลน์คู่ / ทริปเปิล / ทแยง เพิ่มโอกาสออกระดับสูง!',
      cabinetPullTip: 'ดึงคันโยก [Space] เพื่อหมุน',
      coreCountdownTip: (spinsLeft: number) => `อีก ${spinsLeft} รอบเลือกคอร์ (คลิกเพื่อเปิด)`,
      coreReadyBadge: 'เลือกคอร์พร้อม!',
      nextWaveTitle: (wave: number) => `ศัตรูเวฟ ${wave}`,
      absorbPortalLabel: 'ดูดซับ',
      holdToAbsorbCount: (n: number) => `กดค้างเพื่อดูดซับ (${n})`,
      holdProgressHint: 'กดค้าง...',
      imprintSlotsHeader: 'ช่องตรา (Imprints)',
      imprintSlotLocked: (reqTier: number) => `ล็อก (ต้องการระดับ ${reqTier})`,
      imprintSlotEmpty: 'ช่องว่าง',
      awakeningTabTitle: (roman: string) => `ปลุกพลัง ${roman}`,
      activeSkillLabel: 'สกิลใช้งาน',
      cooldownLabel: (sec: number) => `คูลดาวน์ ${sec.toFixed(1)} วิ`,
      statsPopoverTitle: 'ค่าพลังและสายเลื่อนขั้น',
      statHpShort: 'HP',
      statAtkShort: 'ATK',
      statSpdShort: 'SPD',
      statRangeShort: 'RNG',
      imprintFoundBanner: 'พบตราสกิลใหม่!',
      imprintSwapBtn: 'สลับ',
      imprintAttachBtn: 'ติดตั้ง',
      imprintConvertLvBtn: (lvGain: number) => `แปลงเป็น Absorb LV +${lvGain}`,
      imprintCancelBtn: 'ยกเลิก',
      imprintPickSlotHint: 'เลือกช่องด้านซ้าย: ✓ ติดตั้ง หรือ ⇄ สลับแทนที่',
      coreBackBtn: 'ย้อนกลับ',
      coreRerollBtn: (cost: number) => `สุ่มใหม่ (${cost} เอสเซนส์)`,
      promoSubtitle: 'เลือกสายวิวัฒนาการ (เลื่อนขั้น)',
      awakeScrollTitle: (roman: string) => `เลือกการปลุกพลัง ${roman}`,
      maxTierLabel: 'ระดับสูงสุด MAX',
      dpsHeader: 'สถิติการรบ (Last Damage)',
      dpsTabDmg: 'โจมตี',
      dpsTabTaken: 'รับดาเมจ',
      dpsTabHeal: 'ฮีล',
      dpsTabKills: 'สังหาร',
      dpsEmpty: 'เริ่มสู้เวฟเพื่อเก็บสถิติดาเมจ',
      tabDps: 'DPS',
      tabSynergy: 'พวกพ้อง',
      bestUnitTitle: 'ยูนิตดีเด่น (Best Unit)',
      totalTimeLabel: 'เวลาที่ใช้',
      upgradeTreeTitle: 'ผังอัปเกรด (Upgrade Tree)',
      upgradeBeforeAfter: (before: string, after: string) => `${before} -> ${after}`,
      branchSupply: 'คลังและเสบียง',
      branchCombat: 'พลังรบกองทัพ',
      branchSlot: 'สล็อตและคอร์',
      branchAwakening: 'ปลุกพลังและเอสเซนส์',
      achievementsTitle: 'ความสำเร็จ (Achievements)',
      achievementsProgress: (done: number, total: number) => `ปลดล็อก ${done} / ${total}`,
      shopBuyBtn: (cost: number) => `ซื้อ (${cost} เอสเซนส์)`,
      shopNeedEssence: 'เอสเซนส์ไม่พอ',
      shopTapHint: 'แตะไอเทมเพื่อดูความสามารถ แตะปุ่มซื้อเพื่อยืนยัน',
      useItemBtn: 'ใช้งานไอเทม',
      bestWaveLabel: (w: number) => `สถิติสูงสุด เวฟ ${w}`,
      endlessScaleTip: 'ตัวคูณความแกร่งศัตรูโหมดไร้ที่สิ้นสุด'
    };
  }

  return {
    stagePrefix: 'Stage',
    goldTip: 'Gold for Slot Spins',
    livesTip: 'Lives remaining',
    unitsTip: 'Deployed Units / Command Limit',
    essenceTip: 'Essence Crystals for Shop',
    waveTip: 'Wave Progress',
    checkpointTip: 'Countdown to Judgment / Boss Checkpoint Wave',
    bossWaveShort: 'BOSS WAVE!',
    hordeWaveShort: 'HORDE!',
    inWaves: (n: number) => `in ${n} waves`,
    autoOn: 'AUTO:ON',
    autoOff: 'AUTO:OFF',
    settingsBtn: 'SET',
    hubBtn: 'HUB',
    nudgesLeft: 'Nudge charges left',
    banBtn: 'BAN',
    banNone: 'NO',
    capTag: 'CAP!',
    goldTag: 'GOLD!',
    bookTitle: 'Collection Book & Rarity Paytable',
    capAlert: 'CAP EXCEEDED! Absorb units first.',
    pullLeverLabel: 'Pull Slot Lever to Spin',
    nudgeColTip: (col: number, left: number) => `Nudge Column ${col} (${left} left)`,
    oddsTitle: 'Live Summon Odds: Normal / Advanced / Rare / Legendary / Prism',
    coreMeterLabel: 'CORE',
    coreMeterTip: 'Spins until next Core Draft',
    spinning: 'SPINNING...',
    spinBtn: (cost: number) => `SPIN (${cost}g)`,
    capExceedShort: 'UNIT CAP EXCEEDED',
    fighting: 'FIGHTING...',
    bossFightBtn: 'BOSS FIGHT!',
    hordeFightBtn: 'HORDE FIGHT!',
    fightBtn: 'FIGHT [ENTER]',
    absorbOn: 'ABSORB:ON',
    absorbOff: 'ABSORB:OFF',
    luckMaxBtn: (max: number) => `LUCK MAX (${max}/${max})`,
    luckBtn: (lv: number, max: number, cost: number) => `LUCK ${lv}/${max} (${cost}g)`,
    luckMaxTip: 'Slot Luck at max level',
    skeletonMerchantDefault: 'Skeleton Merchant',
    skeletonMerchantHint: 'Browse Potions, Manuals & Fate Stones.',
    shopHeader: (ess: number) => `SKELETON SHOP | ESSENCE: ${ess}`,
    prepShopTag: 'PREP SHOP',
    engagingWave: 'ENGAGING WAVE...',
    nextCheck: (w: number) => `Next Check: W${w}`,
    bossWaveHeader: (w: number) => `BOSS WAVE ${w}: Breach ends run!`,
    judgmentWaveHeader: (w: number) => `JUDGMENT W${w}: Massive horde rush!`,
    normalWaveHeader: (w: number) => `Wave ${w}: Hold the left gate`,
    soldLabel: 'SOLD',
    exitShopTitle: 'Leave Shop',
    exitShopDesc: 'Return directly to your battlefield formation.',
    exitShopBtn: 'EXIT',
    rerollTitle: 'Reroll Shop',
    rerollDesc: (cost: number) => `Refresh all 3 Skeleton Shop offers for ${cost} Essence.`,
    shopHint: 'Hover items & bottom Manuals to inspect stats.',
    battleHint: 'Drag to move / drop onto unit to ABSORB.',
    hotkeysHint: '[Space] Spin | [1-3] Nudge | [S] Shop | [Enter] Fight',
    chancePrefix: 'CHANCE',
    trayCapTip: 'Unique Consumable Item Slots',
    tabSyn: 'SYN',
    tabTree: 'TREE',
    tabBook: 'BOOK',
    tabShop: 'SHOP',
    tabStage: 'STAGE',
    tabFight: 'FIGHT',
    relicsLabel: (n: number) => `RELICS & MANUALS (${n}/6)`,
    emptySocketTip: 'Empty Relic/Manual Socket',
    noSynergyYet: 'No Tier 2+ Faction Synergy yet',
    wildcard: 'WILDCARD',
    absorbLv: 'Absorb Lv.',
    maxTier: 'MAX TIER',
    promoLabel: 'Promo',
    impLabel: 'Imp',
    awakeLabel: 'Awake',
    awakeDormantLocked: 'Dormant Power locked',
    awakeUnlockTier3: 'Unlocks at Tier 3+',
    awakeReady: 'Ready Lv.30/60/100',
    none: 'None',
    lockedBtn: 'LOCKED [L]',
    lockBtn: 'LOCK [L]',
    absorbAllBtn: 'ABSORB ALL',
    inspectorEmpty: 'Tap or spin a unit on the battlefield to inspect stats, lock, or absorb duplicates.',
    combatTelemetry: (sec: number, killed: number, total: number) =>
      `TIME ${sec}s | FOES ${killed}/${total}`,
    close: 'CLOSE',
    coreDraftTitle: 'CORE DRAFT: CHOOSE 1 OF 3',
    promoChoiceTitle: 'CHOOSE PROMOTION BRANCH',
    imprintFoundTitle: (name: string) => `IMPRINT FOUND: ${name}`,
    graftTitle: 'GRAFT IMPRINT',
    graftDescOk: 'Equip this passive trait into an open Imprint slot.',
    graftDescFull: 'Imprint slots full or duplicate.',
    convertTitle: (bonus: number) => `CONVERT (+${bonus} ABSORB LV)`,
    convertDesc: 'Convert into pure Absorb Levels instead.',
    awakeningTitle: (th: number) => `DORMANT POWER AWAKENING (LV ${th})`,
    hubTitle: 'SLOTBOUND PIXEL: EXPEDITION HUB',
    hubIntro: 'Spin the 3x3 slot machine to summon your army, Absorb duplicates into carries, and survive fatal Judgment & Boss Waves.',
    lockedTag: '(LOCKED)',
    bestWave: (w: number) => `Best Wave: ${w}`,
    metaTreeBtn: (orig: number) => `META TREE (${orig} ORIGINITE)`,
    settingsBtnModal: 'SETTINGS',
    resumeRunBtn: 'RESUME RUN',
    startNewRunBtn: 'START NEW RUN',
    metaTitle: 'ORIGINITE UPGRADE TREE',
    requiresPrefix: 'Requires',
    maxedLabel: 'MAXED',
    costOriginite: (c: number) => `COST: ${c} Originite`,
    banModalTitle: 'BAN STAMP: EXCLUDE 1 SYMBOL',
    currentlyBanned: 'CURRENTLY BANNED',
    clickToBan: 'Click to ban from slot reels',
    settingsTitle: 'SETTINGS',
    languageRow: 'Language / ภาษา',
    masterVol: 'Master Volume',
    sfxVol: 'SFX Volume',
    musicVol: 'Music Volume',
    camShake: 'Camera Shake',
    reduceFlash: 'Reduce Screen Flashes',
    on: 'ON',
    off: 'OFF',
    resetSaveLabel: 'Reset Local Save Data',
    resetSaveBtn: 'RESET SAVE',
    victoryTitle: 'VICTORY!',
    defeatTitle: 'DEFEAT',
    wavesClearedStat: (c: number, m: number) => `Waves Cleared: ${c}/${m}`,
    originiteEarnedStat: (e: number) => `Originite Earned: +${e}`,
    upgradeTreeBtn: 'UPGRADE TREE',
    stageHubBtn: 'STAGE HUB',
    enterEndlessBtn: 'ENTER ENDLESS MODE',
    retryStageBtn: 'RETRY STAGE',
    bookTitleModal: 'COLLECTION BOOK & RARITY PAYTABLE',
    book7Classes: '7 SLOTBOUND CLASSES',
    unitsCount: (n: number) => `${n} UNITS`,
    liveSummonRates: 'LIVE SUMMON RATES',
    tierRowLabel: (grade: string, tier: number, cnt: number) =>
      `${grade.toUpperCase()} (TIER ${tier} | ${cnt})`,
    prismJackpotNote: '(Guaranteed on 9-cell Jackpot!)',
    nextLuckNote: (lv: number, deltaText: string) => `Next Lv.${lv}: ${deltaText}`,
    treeHeading: (clsName: string) => `${clsName.toUpperCase()} TREE (TIER 1-5)`,
    bookBottomTip:
      'Match 3 across 8 paylines (Jester = Wildcard) to roll from Normal to Prism. Drag units onto carries or tap ABSORB ALL to promote & unlock Awakenings (LV 30/60/100). Judgment Waves: 5/15/25. Bosses: 10/20/30.',
    synTitle: '10 FACTION SYNERGIES (TIER 2+ UNITS)',
    toastRecovered: 'Recovered save from backup.',
    toastCannotSpin: 'Cannot spin',
    toastJackpot: 'PRISM JACKPOT! Tier 5 Prism Unit Summoned!',
    toastPull: (grade: string, name: string, pct: string) => `${grade.toUpperCase()} PULL: ${name} (${pct}%)`,
    toastBellWin: 'Twisted Bell rerolled a miss into a win!',
    toastBellMiss: 'Twisted Bell triggered a free reroll!',
    toastNoNudge: 'No Nudge charges left!',
    toastNudgeJackpot: 'NUDGE JACKPOT! Prism Unit Summoned!',
    toastPromoted: 'Unit Promoted!',
    toastAbsorbed: (lv: number) => `Absorbed +${lv} LV!`,
    toastNoDonors: 'No unlocked donor units available.',
    toastMassAbsorb: (cnt: number, name: string) => `Mass Absorbed ${cnt} unlocked units into ${name}!`,
    toastSummonFirst: 'Summon at least 1 unit before combat!',
    toastWaveClear: (g: number, e: number) => `Wave Cleared! +${g}g, +${e} Essence`,
    toastEndless: (maxW: number) => `ENDLESS MODE ACTIVATED! Push past Wave ${maxW}!`,
    toastResetSave: 'Save data reset.',
    toastShopUpgraded: (name: string, lv: number) => `${name} upgraded to Lv.${lv}!`,
    toastShopActivated: (name: string) => `Activated ${name}!`,
    toastShopPurchased: (name: string) => `Purchased ${name}!`,
    toastItemUsed: (name: string) => `Used ${name}!`,
    toastLuckUp: (lv: number) => `Slot Luck upgraded to Lv.${lv}!`,
    canvasAbsorb: 'ABSORB!',
    canvasWaveStart: (w: number) => `WAVE ${w} START`,
    canvasJudgmentBanner: (w: number) => `JUDGMENT WAVE ${w}: HORDE RUSH!`,
    canvasBossBanner: (w: number, name: string) => `BOSS WAVE ${w}: ${name.toUpperCase()}!`,
    // Unit Detail & Upgrade Panel
    detailsBtn: 'DETAILS',
    unitPanelTitle: 'UNIT STATS & UPGRADE',
    levelPromoSection: 'LEVEL & PROMOTION',
    statsSection: 'COMBAT STATS',
    nextPromoSection: 'NEXT EVOLUTION',
    maxTierReached: 'Maximum Tier Reached (Tier 5 Prism)',
    skillsImprintsSection: 'SKILLS & IMPRINT SLOTS',
    emptySkillSlot: 'Empty Skill Slot (Gain via Summon or Imprint Absorb)',
    awakeningSection: 'DORMANT AWAKENING (LV 30 / 60 / 100)',
    upgradeFeedSection: 'LEVEL UP & UPGRADE',
    useElixirBtn: (cnt: number) => `Use Absorb Elixir +3 Lv (${cnt})`,
    classManualLabel: (clsName: string, lv: number) => `${clsName} Manual Lv.${lv}`,
    buyManualBtn: (cost: number) => `Upgrade Manual (+1 Lv · ${cost} Ess)`,
    feedUnitHint: 'Feed an unlocked ally to gain levels or graft its Imprint:',
    feedBtn: (lv: number) => `Feed +${lv} Lv`,
    noFeedUnits: 'No unlocked units available to feed.',
    prepOnlyUpgrade: 'Upgrades & feeding are available during Prep Phase.',
    statHp: 'HP',
    statAtk: 'ATK',
    statSpd: 'SPD',
    statCrit: 'CRIT',
    statRng: 'RANGE',
    statKills: 'KILLS',
    statShield: 'Wave Shield',
    statLifesteal: 'Lifesteal',
    statDr: 'Dmg Red.',
    awakeNeedDormant: 'Unlock Dormant Power first',
    awakeNeedTier3: 'Requires Tier 3+ (Rare+)',
    awakeReachLv: (lv: number) => `Reach Absorb Lv.${lv}`,
    graftTag: (impName: string) => `+Skill: ${impName}`,
    titleTagline: 'Slotbound Pixel Roguelike Autobattler',
    playBtn: 'PLAY',
    modeCampaign: 'CAMPAIGN',
    modeCampaignDesc: '20-wave conquest with Judgment & Boss encounters',
    modeEndless: 'ENDLESS',
    modeEndlessDesc: 'Push past wave 20 (unlocks after clearing Campaign)',
    optionBtn: 'OPTION',
    upgradeNav: 'UPGRADE',
    collectionNav: 'COLLECTION',
    achievementsNav: 'ACHIEVEMENTS',
    continueRun: 'CONTINUE',
    newRunBtn: 'NEW RUN',
    backToTitle: 'TITLE',
    rarityRatesTitle: 'Unit Rarity Rates',
    jackpotNote: '2x / 3x / Diagonal paylines boost higher grades!',
    cabinetPullTip: 'Pull Lever [Space] to Spin',
    coreCountdownTip: (spinsLeft: number) => `Next Core in ${spinsLeft} spins (click to open)`,
    coreReadyBadge: 'CORE READY!',
    nextWaveTitle: (wave: number) => `Wave ${wave} Foes`,
    absorbPortalLabel: 'Absorb',
    holdToAbsorbCount: (n: number) => `Hold to Absorb (${n})`,
    holdProgressHint: 'Hold...',
    imprintSlotsHeader: 'Imprint Slots',
    imprintSlotLocked: (reqTier: number) => `Locked (Requires Tier ${reqTier})`,
    imprintSlotEmpty: 'Empty Slot',
    awakeningTabTitle: (roman: string) => `Awakening ${roman}`,
    activeSkillLabel: 'Active Skill',
    cooldownLabel: (sec: number) => `Cooldown ${sec.toFixed(1)}s`,
    statsPopoverTitle: 'Stats & Promotion Path',
    statHpShort: 'HP',
    statAtkShort: 'ATK',
    statSpdShort: 'SPD',
    statRangeShort: 'RNG',
    imprintFoundBanner: 'Imprint Graft Found!',
    imprintSwapBtn: 'Swap',
    imprintAttachBtn: 'Equip',
    imprintConvertLvBtn: (lvGain: number) => `Convert to Absorb LV +${lvGain}`,
    imprintCancelBtn: 'Cancel',
    imprintPickSlotHint: 'Pick a slot on the left: ✓ Equip or ⇄ Swap',
    coreBackBtn: 'Back',
    coreRerollBtn: (cost: number) => `Reroll (${cost} Essence)`,
    promoSubtitle: 'Select Class Promotion',
    awakeScrollTitle: (roman: string) => `Choose Awakening ${roman}`,
    maxTierLabel: 'MAX TIER',
    dpsHeader: 'Last Damage',
    dpsTabDmg: 'DMG',
    dpsTabTaken: 'TANK',
    dpsTabHeal: 'HEAL',
    dpsTabKills: 'KILL',
    dpsEmpty: 'Fight a wave to record combat damage',
    tabDps: 'DPS',
    tabSynergy: 'Factions',
    bestUnitTitle: 'Best Unit',
    totalTimeLabel: 'Clear Time',
    upgradeTreeTitle: 'Upgrade Tree',
    upgradeBeforeAfter: (before: string, after: string) => `${before} -> ${after}`,
    branchSupply: 'Treasury & Supply',
    branchCombat: 'Army Might',
    branchSlot: 'Slot & Core',
    branchAwakening: 'Awakening & Essence',
    achievementsTitle: 'Achievements',
    achievementsProgress: (done: number, total: number) => `Unlocked ${done} / ${total}`,
    shopBuyBtn: (cost: number) => `BUY (${cost} Essence)`,
    shopNeedEssence: 'Need More Essence',
    shopTapHint: 'Tap an item to inspect, then tap BUY to purchase',
    useItemBtn: 'USE ITEM',
    bestWaveLabel: (w: number) => `Best Wave ${w}`,
    endlessScaleTip: 'Endless Mode enemy scaling multiplier'
  };
}
