import { world, system, ItemStack, EnchantmentTypes } from "@minecraft/server"
import { ActionFormData, MessageFormData, ModalFormData } from "./TranslatedForms"
import { ForceOpen } from "./Forms"
import EventEmitter from "./EventEmitter"
import Utility from "./Utility"
import Ranks from "./Ranks"
import Land from "./Land"

const STORAGE_KEY = "mce_quests_v4"
const LEGACY_STORAGE_KEY = "mce_quests_v1"
const CUSTOM_QUESTS_KEY = "mce_quests_custom_v4"
const LEGACY_CUSTOM_QUESTS_KEY = "mce_quests_custom_v2"
const CUSTOM_QUESTS_INDEX_KEY = "mce_quests_custom_index_v6"
const CUSTOM_QUESTS_ENTRY_PREFIX = "mce_quest_custom_v6_"
const CUSTOM_QUESTS_MIGRATION_KEY = "mce_quests_custom_storage_v6"
const CUSTOM_QUEST_ENTRY_MAX_CHARS = 30000
const CUSTOM_QUEST_INDEX_MAX_META_TEXT = 90
const ADMIN_STATE_KEY = "mce_quests_admin_v4"
const LEGACY_ADMIN_STATE_KEY = "mce_quests_admin_v2"
const QUEST_COMPASS_NAME = "§eBrujula de Misiones"
const MAX_ACTIVE_QUESTS = 5
const QUEST_GROUPS_KEY = "mce_quest_groups_v1"
const SPECIAL_PICKAXES_KEY = "mce_special_pickaxes_v1"
const SPECIAL_PICKAXE_MARKER = "§8MCE_SPICK:"
const SPECIAL_PICKAXE_NAME_PREFIX = "§b"
const SPECIAL_PICKAXE_WARN_MS = 2500
const SPECIAL_PICKAXE_MAX_EXTRA_BLOCKS = 8
const SPECIAL_PICKAXE_BREAK_CACHE_TICKS = 8

let ServerRef

const Q = (player, key, replacements = {}) => {
  try { return Utility.getLanguageText(player, key, replacements) } catch { return key }
}

function QF(player, key, fallback, replacements = {}) {
  const text = Q(player, key, replacements)
  return text === key ? fallback : text
}

const DEFAULT_GROUPS = [
  { id: "mining", label: "Mineria", icon: "textures/items/iron_pickaxe", index: 0 },
  { id: "woodcutting", label: "Talador", icon: "textures/items/iron_axe", index: 1 },
  { id: "digging", label: "Excavacion", icon: "textures/items/iron_shovel", index: 2 },
  { id: "commerce", label: "Comercio", icon: "textures/items/emerald", index: 3 },
  { id: "auction", label: "Subastas", icon: "textures/blocks/chest_front", index: 4 },
  { id: "exploration", label: "Exploracion", icon: "textures/items/map_filled", index: 5 },
  { id: "combat", label: "Combate", icon: "textures/items/diamond_sword", index: 6 },
  { id: "special", label: "Especiales", icon: "textures/items/nether_star", index: 7 },
  { id: "timed", label: "Tiempo limitado", icon: "textures/items/clock_item", index: 8 },
  { id: "general", label: "General", icon: "textures/items/book_written", index: 9 }
]

const BRANCHES = DEFAULT_GROUPS


const QUEST_TYPES = [
  { id: "break_block", label: "Romper / recolectar bloques", help: "Cuenta bloques rotos por el jugador. Ejemplo: piedra, tierra, troncos." },
  { id: "sell_item", label: "Venta en tienda / !sell", help: "Cuenta articulos vendidos con !sell." },
  { id: "shop_buy", label: "Comprar en tienda / !shop", help: "Cuenta articulos comprados desde !shop." },
  { id: "auction_create", label: "Publicar subasta", help: "Cuenta articulos publicados en !auctionhouse." },
  { id: "auction_buy", label: "Comprar en subasta", help: "Cuenta articulos comprados en !auctionhouse." },
  { id: "explore", label: "Explorar coordenadas", help: "Cuenta puntos visitados dentro de un radio." },
  { id: "kill_entity", label: "Combate / eliminar mobs", help: "Cuenta mobs eliminados por el jugador." }
]

const ICON_PRESETS = [
  { label: "Automatico por tipo", texture: "auto" },
  { label: "Pico", texture: "textures/items/iron_pickaxe" },
  { label: "Hacha", texture: "textures/items/iron_axe" },
  { label: "Pala", texture: "textures/items/iron_shovel" },
  { label: "Espada", texture: "textures/items/diamond_sword" },
  { label: "Esmeralda / dinero", texture: "textures/items/emerald" },
  { label: "Diamante", texture: "textures/items/diamond" },
  { label: "Cofre / subasta", texture: "textures/blocks/chest_front" },
  { label: "Mapa / exploracion", texture: "textures/items/map_filled" },
  { label: "Reloj / tiempo", texture: "textures/items/clock_item" },
  { label: "Trofeo / estrella", texture: "textures/items/nether_star" },
  { label: "Custom: escribir texture path", texture: "custom" }
]
const PICKAXE_BASES = [
  { id: "minecraft:wooden_pickaxe", label: "Pico de Madera", icon: "textures/items/wood_pickaxe" },
  { id: "minecraft:stone_pickaxe", label: "Pico de Piedra", icon: "textures/items/stone_pickaxe" },
  { id: "minecraft:iron_pickaxe", label: "Pico de Hierro", icon: "textures/items/iron_pickaxe" },
  { id: "minecraft:golden_pickaxe", label: "Pico de Oro", icon: "textures/items/gold_pickaxe" },
  { id: "minecraft:diamond_pickaxe", label: "Pico de Diamante", icon: "textures/items/diamond_pickaxe" },
  { id: "minecraft:netherite_pickaxe", label: "Pico de Netherite", icon: "textures/items/netherite_pickaxe" }
]

const DEFAULT_SPECIAL_PICKAXES = [
  {
    id: "vip_diamond_3x3",
    name: "§bPico Especial 3x3",
    baseItemId: "minecraft:diamond_pickaxe",
    requiredRank: "vip",
    requiredQuest: "",
    enabled: true,
    unbreakable: false,
    enchantments: [
      { id: "efficiency", level: 4 },
      { id: "unbreaking", level: 3 }
    ]
  },
  {
    id: "miner_quest_3x3",
    name: "§6Pico de Minero 3x3",
    baseItemId: "minecraft:iron_pickaxe",
    requiredRank: "",
    requiredQuest: "mine_stone_500",
    enabled: true,
    unbreakable: false,
    enchantments: [
      { id: "efficiency", level: 3 }
    ]
  }
]

const SPECIAL_BLOCK_DENYLIST = new Set([
  "minecraft:air",
  "minecraft:water",
  "minecraft:flowing_water",
  "minecraft:lava",
  "minecraft:flowing_lava",
  "minecraft:bedrock",
  "minecraft:barrier",
  "minecraft:structure_block",
  "minecraft:structure_void",
  "minecraft:command_block",
  "minecraft:chain_command_block",
  "minecraft:repeating_command_block",
  "minecraft:chest",
  "minecraft:trapped_chest",
  "minecraft:barrel",
  "minecraft:ender_chest",
  "minecraft:shulker_box",
  "minecraft:mob_spawner"
])


const TARGET_PRESETS = {
  break_block: [
    { label: "Piedra", targets: "minecraft:stone", goal: 100 },
    { label: "Piedra + deepslate", targets: "minecraft:stone,minecraft:deepslate", goal: 200 },
    { label: "Troncos", targets: "minecraft:oak_log,minecraft:spruce_log,minecraft:birch_log,minecraft:jungle_log,minecraft:acacia_log,minecraft:dark_oak_log,minecraft:mangrove_log,minecraft:cherry_log", goal: 64 },
    { label: "Tierra / pasto / grava", targets: "minecraft:dirt,minecraft:grass_block,minecraft:gravel,minecraft:coarse_dirt,minecraft:rooted_dirt", goal: 128 },
    { label: "Custom", targets: "custom", goal: 100 }
  ],
  sell_item: [
    { label: "Cualquier venta", targets: "any", goal: 20 },
    { label: "Vender diamantes", targets: "minecraft:diamond", goal: 5 },
    { label: "Vender hierro", targets: "minecraft:iron_ingot", goal: 16 },
    { label: "Custom", targets: "custom", goal: 10 }
  ],
  shop_buy: [
    { label: "Cualquier compra", targets: "any", goal: 10 },
    { label: "Comprar diamantes", targets: "minecraft:diamond", goal: 5 },
    { label: "Comprar piedra", targets: "minecraft:stone", goal: 64 },
    { label: "Custom", targets: "custom", goal: 10 }
  ],
  auction_create: [
    { label: "Publicar cualquier articulo", targets: "any", goal: 1 },
    { label: "Publicar diamantes", targets: "minecraft:diamond", goal: 1 },
    { label: "Custom", targets: "custom", goal: 1 }
  ],
  auction_buy: [
    { label: "Comprar cualquier articulo", targets: "any", goal: 1 },
    { label: "Comprar diamantes", targets: "minecraft:diamond", goal: 1 },
    { label: "Custom", targets: "custom", goal: 1 }
  ],
  explore: [
    { label: "Punto actual del admin", targets: "current", goal: 1 },
    { label: "3 puntos cerca del spawn", targets: "Norte,0,64,-150,25,minecraft:overworld;Este,150,64,0,25,minecraft:overworld;Sur,0,64,150,25,minecraft:overworld", goal: 3 },
    { label: "Custom", targets: "custom", goal: 3 }
  ],
  kill_entity: [
    { label: "Zombies", targets: "minecraft:zombie", goal: 10 },
    { label: "Esqueletos", targets: "minecraft:skeleton", goal: 10 },
    { label: "Creepers", targets: "minecraft:creeper", goal: 5 },
    { label: "Cualquier mob", targets: "any", goal: 10 },
    { label: "Custom", targets: "custom", goal: 10 }
  ]
}

const REWARD_PRESETS = [
  { label: "Sin item", value: "" },
  { label: "1 Diamante", value: "minecraft:diamond:1" },
  { label: "2 Diamantes", value: "minecraft:diamond:2" },
  { label: "1 Lingote de Oro", value: "minecraft:gold_ingot:1" },
  { label: "8 Lingotes de Hierro", value: "minecraft:iron_ingot:8" },
  { label: "2 Esmeraldas", value: "minecraft:emerald:2" },
  { label: "1 Manzana Dorada", value: "minecraft:golden_apple:1" },
  { label: "Espada de Diamante Sharpness 5", value: "minecraft:diamond_sword:1|sharpness:5" },
  { label: "Custom: escribir abajo", value: "custom" }
]

const ITEM_NAMES = {
  "minecraft:stone": "Piedra",
  "minecraft:deepslate": "Pizarra profunda",
  "minecraft:dirt": "Tierra",
  "minecraft:grass_block": "Bloque de pasto",
  "minecraft:gravel": "Grava",
  "minecraft:coarse_dirt": "Tierra infertil",
  "minecraft:rooted_dirt": "Tierra con raices",
  "minecraft:oak_log": "Tronco de roble",
  "minecraft:spruce_log": "Tronco de abeto",
  "minecraft:birch_log": "Tronco de abedul",
  "minecraft:jungle_log": "Tronco de jungla",
  "minecraft:acacia_log": "Tronco de acacia",
  "minecraft:dark_oak_log": "Tronco de roble oscuro",
  "minecraft:mangrove_log": "Tronco de manglar",
  "minecraft:cherry_log": "Tronco de cerezo",
  "minecraft:diamond": "Diamante",
  "minecraft:emerald": "Esmeralda",
  "minecraft:gold_ingot": "Lingote de Oro",
  "minecraft:iron_ingot": "Lingote de Hierro",
  "minecraft:netherite_ingot": "Lingote de Netherite",
  "minecraft:golden_apple": "Manzana Dorada",
  "minecraft:diamond_sword": "Espada de Diamante",
  "minecraft:diamond_pickaxe": "Pico de Diamante",
  "minecraft:diamond_axe": "Hacha de Diamante",
  "minecraft:diamond_shovel": "Pala de Diamante",
  "minecraft:iron_pickaxe": "Pico de Hierro",
  "minecraft:iron_axe": "Hacha de Hierro",
  "minecraft:iron_shovel": "Pala de Hierro",
  "minecraft:map": "Mapa",
  "minecraft:compass": "Brujula",
  "minecraft:zombie": "Zombie",
  "minecraft:skeleton": "Esqueleto",
  "minecraft:creeper": "Creeper",
  "any": "Cualquier articulo"
}

const ITEM_ALIASES = {
  "piedra": "minecraft:stone",
  "diamante": "minecraft:diamond",
  "diamantes": "minecraft:diamond",
  "esmeralda": "minecraft:emerald",
  "esmeraldas": "minecraft:emerald",
  "lingote de oro": "minecraft:gold_ingot",
  "oro": "minecraft:gold_ingot",
  "lingote de hierro": "minecraft:iron_ingot",
  "hierro": "minecraft:iron_ingot",
  "espada de diamante": "minecraft:diamond_sword",
  "pico de diamante": "minecraft:diamond_pickaxe",
  "hacha de diamante": "minecraft:diamond_axe",
  "pala de diamante": "minecraft:diamond_shovel",
  "manzana dorada": "minecraft:golden_apple",
  "zombie": "minecraft:zombie",
  "esqueleto": "minecraft:skeleton",
  "creeper": "minecraft:creeper",
  "cualquiera": "any",
  "any": "any"
}

const ENCHANT_NAMES = {
  "sharpness": "Sharpness",
  "minecraft:sharpness": "Sharpness",
  "unbreaking": "Unbreaking",
  "minecraft:unbreaking": "Unbreaking",
  "efficiency": "Efficiency",
  "minecraft:efficiency": "Efficiency",
  "fortune": "Fortune",
  "minecraft:fortune": "Fortune",
  "protection": "Protection",
  "minecraft:protection": "Protection",
  "mending": "Mending",
  "minecraft:mending": "Mending",
  "fire_aspect": "Fire Aspect",
  "minecraft:fire_aspect": "Fire Aspect",
  "looting": "Looting",
  "minecraft:looting": "Looting"
}

const DEFAULT_QUESTS = [
  {
    id: "mine_stone_100",
    branch: "Mineria",
    icon: "textures/items/iron_pickaxe",
    title: "Minero I",
    description: "Rompe 100 bloques de piedra.",
    type: "break_block",
    targets: ["minecraft:stone"],
    goal: 100,
    rewards: { money: 50 }
  },
  {
    id: "mine_stone_200",
    branch: "Mineria",
    icon: "textures/items/iron_pickaxe",
    title: "Minero II",
    description: "Rompe 200 bloques de piedra.",
    type: "break_block",
    targets: ["minecraft:stone"],
    goal: 200,
    requiresQuest: "mine_stone_100",
    rewards: { money: 100 }
  },
  {
    id: "mine_stone_500",
    branch: "Mineria",
    icon: "textures/items/diamond_pickaxe",
    title: "Minero III",
    description: "Rompe 500 bloques de piedra o deepslate.",
    type: "break_block",
    targets: ["minecraft:stone", "minecraft:deepslate"],
    goal: 500,
    requiresQuest: "mine_stone_200",
    rewards: { money: 250, items: [{ typeId: "minecraft:gold_ingot", amount: 1 }] }
  },
  {
    id: "chop_logs_64",
    branch: "Tala",
    icon: "textures/items/iron_axe",
    title: "Lenador I",
    description: "Tala 64 troncos de cualquier tipo.",
    type: "break_block",
    targets: ["minecraft:oak_log", "minecraft:spruce_log", "minecraft:birch_log", "minecraft:jungle_log", "minecraft:acacia_log", "minecraft:dark_oak_log", "minecraft:mangrove_log", "minecraft:cherry_log"],
    goal: 64,
    rewards: { money: 120, items: [{ typeId: "minecraft:iron_axe", amount: 1 }] }
  },
  {
    id: "chop_logs_192",
    branch: "Tala",
    icon: "textures/items/diamond_axe",
    title: "Lenador II",
    description: "Tala 192 troncos de cualquier tipo.",
    type: "break_block",
    targets: ["minecraft:oak_log", "minecraft:spruce_log", "minecraft:birch_log", "minecraft:jungle_log", "minecraft:acacia_log", "minecraft:dark_oak_log", "minecraft:mangrove_log", "minecraft:cherry_log"],
    goal: 192,
    requiresQuest: "chop_logs_64",
    rewards: { money: 350, items: [{ typeId: "minecraft:golden_apple", amount: 1 }] }
  },
  {
    id: "dig_dirt_128",
    branch: "Excavacion",
    icon: "textures/items/iron_shovel",
    title: "Excavador I",
    description: "Quita 128 bloques de tierra, pasto o grava.",
    type: "break_block",
    targets: ["minecraft:dirt", "minecraft:grass_block", "minecraft:gravel", "minecraft:coarse_dirt", "minecraft:rooted_dirt"],
    goal: 128,
    rewards: { money: 140, items: [{ typeId: "minecraft:iron_shovel", amount: 1 }] }
  },
  {
    id: "sell_any_20",
    branch: "Comercio",
    icon: "textures/icons/sell",
    title: "Primer vendedor",
    description: "Vende 20 articulos usando !sell.",
    type: "sell_item",
    targets: ["any"],
    goal: 20,
    rewards: { money: 200 }
  },
  {
    id: "shop_buy_any_10",
    branch: "Comercio",
    icon: "textures/icons/shop",
    title: "Comprador de tienda",
    description: "Compra 10 articulos usando !shop.",
    type: "shop_buy",
    targets: ["any"],
    goal: 10,
    rewards: { money: 120, items: [{ typeId: "minecraft:emerald", amount: 1 }] }
  },
  {
    id: "auction_create_1",
    branch: "Subastas",
    icon: "textures/blocks/chest_front",
    title: "Primera subasta",
    description: "Publica 1 articulo en la casa de subastas.",
    type: "auction_create",
    targets: ["any"],
    goal: 1,
    rewards: { money: 300, items: [{ typeId: "minecraft:emerald", amount: 2 }] }
  },
  {
    id: "auction_buy_1",
    branch: "Subastas",
    icon: "textures/blocks/chest_front",
    title: "Comprador de subastas",
    description: "Compra 1 articulo en la casa de subastas.",
    type: "auction_buy",
    targets: ["any"],
    goal: 1,
    rewards: { money: 150 }
  },
  {
    id: "kill_zombie_10",
    branch: "Combate",
    icon: "textures/items/diamond_sword",
    title: "Cazador I",
    description: "Elimina 10 zombies.",
    type: "kill_entity",
    targets: ["minecraft:zombie"],
    goal: 10,
    rewards: { money: 200, items: [{ typeId: "minecraft:iron_ingot", amount: 4 }] }
  },
  {
    id: "timed_stone_100_24h",
    branch: "Tiempo limitado",
    icon: "textures/items/clock_item",
    title: "Reto rapido de piedra",
    description: "Rompe 100 bloques de piedra antes de que termine el tiempo.",
    type: "break_block",
    targets: ["minecraft:stone"],
    goal: 100,
    timeLimitSeconds: 86400,
    repeatable: true,
    rewards: { money: 250, items: [{ typeId: "minecraft:diamond", amount: 1 }] }
  },
  {
    id: "explore_spawn_ring",
    branch: "Exploracion",
    icon: "textures/items/map_filled",
    title: "Explorador inicial",
    description: "Visita 3 puntos cerca del spawn.",
    type: "explore",
    goal: 3,
    locations: [
      { name: "Norte", dimension: "minecraft:overworld", x: 0, y: 64, z: -150, radius: 25 },
      { name: "Este", dimension: "minecraft:overworld", x: 150, y: 64, z: 0, radius: 25 },
      { name: "Sur", dimension: "minecraft:overworld", x: 0, y: 64, z: 150, radius: 25 }
    ],
    rewards: { money: 500, items: [{ typeId: "minecraft:map", amount: 1 }] }
  }
]

const now = () => Date.now()

function safeParse(json, fallback) {
  try {
    if (!json || typeof json !== "string") return fallback
    const parsed = JSON.parse(json)
    return parsed && typeof parsed === "object" ? parsed : fallback
  } catch {
    return fallback
  }
}

function playSound(player, sounds) {
  const list = Array.isArray(sounds) ? sounds : [sounds]
  for (const sound of list) {
    try {
      player.playSound(sound)
      return true
    } catch {}
  }
  return false
}

function getAdminState() {
  const state = safeParse(world.getDynamicProperty(ADMIN_STATE_KEY), safeParse(world.getDynamicProperty(LEGACY_ADMIN_STATE_KEY), { disabledStatic: [] }))
  if (!Array.isArray(state.disabledStatic)) state.disabledStatic = []
  return state
}

function saveAdminState(state) {
  world.setDynamicProperty(ADMIN_STATE_KEY, JSON.stringify(state))
}

function getLegacyCustomQuestPayload() {
  return safeParse(world.getDynamicProperty(CUSTOM_QUESTS_KEY), safeParse(world.getDynamicProperty(LEGACY_CUSTOM_QUESTS_KEY), { quests: [] }))
}

function getLegacyCustomQuests() {
  const data = getLegacyCustomQuestPayload()
  if (!Array.isArray(data.quests)) data.quests = []
  return data.quests.filter(q => q && typeof q === "object" && q.id)
}

function getCustomQuestIndex() {
  const index = safeParse(world.getDynamicProperty(CUSTOM_QUESTS_INDEX_KEY), null)
  if (!index || typeof index !== "object") return null
  if (!Array.isArray(index.ids)) index.ids = []
  if (!index.keys || typeof index.keys !== "object") index.keys = {}
  if (!index.meta || typeof index.meta !== "object") index.meta = {}
  return index
}

function shortText(value, max = CUSTOM_QUEST_INDEX_MAX_META_TEXT) {
  const text = `${value ?? ""}`
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

function makeQuestStorageSafeId(id) {
  const clean = sanitizeId(id).replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "") || "quest"
  return clean.length > 72 ? clean.slice(0, 72) : clean
}

function makeQuestStorageKey(id, used = new Set()) {
  const base = `${CUSTOM_QUESTS_ENTRY_PREFIX}${makeQuestStorageSafeId(id)}`
  let key = base
  let count = 2
  while (used.has(key)) {
    key = `${base}_${count++}`
  }
  used.add(key)
  return key
}

function buildQuestIndexMeta(quest) {
  return {
    id: quest.id,
    title: shortText(quest.title || quest.id),
    branch: `${quest.branch || "general"}`,
    icon: shortText(quest.icon || getIconForType(quest.type) || getGroupIcon(quest.branch)),
    type: `${quest.type || "break_block"}`,
    enabled: quest.enabled === false ? false : true,
    rankOnly: !!quest.rankOnly || !!quest.requiredRank,
    requiredRank: shortText(quest.requiredRank || "", 40),
    updatedAt: now()
  }
}

function readCustomQuestEntry(id, key) {
  const raw = world.getDynamicProperty(key)
  const data = safeParse(raw, null)
  const quest = data?.quest && typeof data.quest === "object" ? data.quest : data
  if (!quest || typeof quest !== "object") return null
  if (!quest.id) quest.id = id
  return quest.id === id ? quest : null
}

function getSplitCustomQuests() {
  const index = getCustomQuestIndex()
  if (!index) return null
  const quests = []
  const seen = new Set()
  for (const id of index.ids) {
    const cleanId = `${id ?? ""}`.trim()
    if (!cleanId || seen.has(cleanId)) continue
    seen.add(cleanId)
    const key = index.keys?.[cleanId] || makeQuestStorageKey(cleanId)
    const quest = readCustomQuestEntry(cleanId, key)
    if (quest) quests.push(quest)
  }
  return quests
}

function clearDynamicProperty(key) {
  try { world.setDynamicProperty(key, undefined) } catch {
    try { world.setDynamicProperty(key, "") } catch {}
  }
}

function saveCustomQuestsSplit(quests) {
  const oldIndex = getCustomQuestIndex()
  const oldKeys = oldIndex?.keys && typeof oldIndex.keys === "object" ? oldIndex.keys : {}
  const clean = []
  const seenIds = new Set()
  for (const quest of quests) {
    if (!quest || typeof quest !== "object" || !quest.id) continue
    const normalized = normalizeCustomQuest(quest)
    if (!normalized.id || seenIds.has(normalized.id)) continue
    seenIds.add(normalized.id)
    clean.push(normalized)
  }

  const usedKeys = new Set()
  const ids = []
  const keys = {}
  const meta = {}

  for (const quest of clean) {
    const previousKey = oldKeys[quest.id]
    const key = previousKey && !usedKeys.has(previousKey) ? previousKey : makeQuestStorageKey(quest.id, usedKeys)
    usedKeys.add(key)
    const payload = JSON.stringify({ version: 1, id: quest.id, quest })
    if (payload.length > CUSTOM_QUEST_ENTRY_MAX_CHARS) {
      console.warn(`[QuestSystem] La quest ${quest.id} es demasiado grande (${payload.length} chars). Se intentara guardar igual, pero conviene reducir textos/recompensas.`)
    }
    world.setDynamicProperty(key, payload)
    ids.push(quest.id)
    keys[quest.id] = key
    meta[quest.id] = buildQuestIndexMeta(quest)
  }

  for (const [id, key] of Object.entries(oldKeys)) {
    if (!seenIds.has(id) && key) clearDynamicProperty(key)
  }

  world.setDynamicProperty(CUSTOM_QUESTS_INDEX_KEY, JSON.stringify({ version: 1, ids, keys, meta, migratedAt: now() }))
  world.setDynamicProperty(CUSTOM_QUESTS_MIGRATION_KEY, JSON.stringify({ version: 1, status: "split", count: ids.length, updatedAt: now() }))
  return clean
}

function migrateCustomQuestStorageIfNeeded(force = false) {
  const index = getCustomQuestIndex()
  if (index && !force) return { migrated: false, count: index.ids.length, storage: "split" }
  const legacy = getLegacyCustomQuests()
  if (!legacy.length && !force) return { migrated: false, count: 0, storage: "empty" }
  const clean = saveCustomQuestsSplit(legacy)
  return { migrated: true, count: clean.length, storage: "split" }
}

function getCustomQuests() {
  const split = getSplitCustomQuests()
  if (Array.isArray(split)) return split.filter(q => q && typeof q === "object" && q.id)
  return getLegacyCustomQuests()
}

function saveCustomQuests(quests) {
  return saveCustomQuestsSplit(quests)
}

function getQuestStorageStats() {
  const index = getCustomQuestIndex()
  const legacyRaw = `${world.getDynamicProperty(CUSTOM_QUESTS_KEY) ?? ""}`
  const legacyCount = getLegacyCustomQuests().length
  if (!index) {
    return { storage: legacyCount ? "legacy" : "empty", splitCount: 0, legacyCount, indexSize: 0, legacySize: legacyRaw.length, largestEntry: 0 }
  }
  let largestEntry = 0
  for (const id of index.ids) {
    const key = index.keys?.[id]
    if (!key) continue
    const size = `${world.getDynamicProperty(key) ?? ""}`.length
    if (size > largestEntry) largestEntry = size
  }
  return { storage: "split", splitCount: index.ids.length, legacyCount, indexSize: `${world.getDynamicProperty(CUSTOM_QUESTS_INDEX_KEY) ?? ""}`.length, legacySize: legacyRaw.length, largestEntry }
}

function stripColor(value) {
  return `${value ?? ""}`.replace(/§./g, "")
}

function normalizeCompare(value) {
  return stripColor(value).trim().toLowerCase()
}

function normalizeQuestGroup(group, index = 0) {
  const id = sanitizeId(group?.id || group?.label || `grupo_${index}`) || `grupo_${index}`
  return {
    id,
    label: `${group?.label || group?.displayname || id}`.trim(),
    icon: `${group?.icon || "textures/items/book_written"}`.trim(),
    index: Number.isFinite(Number(group?.index)) ? Number(group.index) : index
  }
}

function getQuestGroups() {
  const raw = safeParse(world.getDynamicProperty(QUEST_GROUPS_KEY), { groups: [] })
  const map = new Map(DEFAULT_GROUPS.map((group, index) => [group.id, normalizeQuestGroup(group, index)]))
  if (Array.isArray(raw.groups)) {
    raw.groups.forEach((group, index) => {
      const normalized = normalizeQuestGroup(group, index + DEFAULT_GROUPS.length)
      const previous = map.get(normalized.id)
      map.set(normalized.id, { ...(previous ?? {}), ...normalized })
    })
  }
  return [...map.values()].sort((a, b) => (a.index ?? 0) - (b.index ?? 0) || a.label.localeCompare(b.label))
}

function saveQuestGroups(groups) {
  const clean = groups.map((group, index) => normalizeQuestGroup({ ...group, index }, index))
  world.setDynamicProperty(QUEST_GROUPS_KEY, JSON.stringify({ groups: clean }))
}

function getQuestGroup(value) {
  const raw = `${value ?? ""}`.trim()
  const compare = normalizeCompare(raw)
  return getQuestGroups().find(group => group.id === raw || normalizeCompare(group.id) === compare || normalizeCompare(group.label) === compare)
}

function getGroupLabel(value, player = undefined) {
  const group = getQuestGroup(value)
  if (group && player) return QF(player, `mce.quest.group.${group.id}`, group.label)
  if (group) return group.label
  return player ? QF(player, "mce.quest.group.general", `${value || "General"}`) : `${value || "General"}`
}

function getGroupIcon(value) {
  return getQuestGroup(value)?.icon ?? "textures/items/book_written"
}

function groupIsDefault(id) {
  return DEFAULT_GROUPS.some(group => group.id === id)
}

function rewardsHaveEnchantments(rewards = {}) {
  return (rewards.items ?? []).some(item => Array.isArray(item.enchantments) && item.enchantments.length)
}

function playerHasRankRequirement(player, requiredRank) {
  const raw = `${requiredRank ?? ""}`.trim()
  if (!raw) return true
  const target = normalizeCompare(raw)
  try {
    if (player.hasTag?.(raw)) return true
    if (player.getTags?.().some(tag => normalizeCompare(tag) === target)) return true
  } catch {}
  try {
    const rankTags = Ranks.getRanks(player)
    for (const rankTag of rankTags) {
      if (normalizeCompare(rankTag) === target) return true
      const rankData = Ranks.getRank(rankTag)
      if (rankData && normalizeCompare(rankData.displayName) === target) return true
    }
  } catch {}
  try {
    const rankTags = ServerRef?.Ranks?.getRanks?.(player) ?? []
    for (const rankTag of rankTags) {
      if (normalizeCompare(rankTag) === target) return true
      const rankData = ServerRef?.Ranks?.getRank?.(rankTag)
      if (rankData && normalizeCompare(rankData.displayName) === target) return true
    }
  } catch {}
  return false
}

function getQuestRequiredRank(quest) {
  return `${quest?.requiredRank ?? quest?.rank ?? ""}`.trim()
}

function isRankQuest(quest) {
  return quest?.rankOnly === true || !!getQuestRequiredRank(quest)
}

function playerMeetsQuestRank(player, quest) {
  if (!isRankQuest(quest)) return true
  return playerHasRankRequirement(player, getQuestRequiredRank(quest))
}

const rankWarnCooldown = new Map()
function warnQuestRank(player, quest) {
  if (!player || !quest) return
  const key = `${player.id ?? player.name}:${quest.id}`
  const last = rankWarnCooldown.get(key) ?? 0
  if (Date.now() - last < 4000) return
  rankWarnCooldown.set(key, Date.now())
  const rank = getQuestRequiredRank(quest) || Q(player, "mce.quest.rank.configured")
  player.sendMessage(Q(player, "mce.quest.rank.no_progress", { quest: quest.title, rank }))
  try { player.onScreenDisplay.setActionBar(Q(player, "mce.quest.rank.actionbar", { rank })) } catch {}
  playSound(player, ["note.bass", "random.break"])
}

function isStaticDisabled(id) {
  return getAdminState().disabledStatic.includes(id)
}

function getIconForType(type) {
  if (type === "break_block") return "textures/items/iron_pickaxe"
  if (type === "sell_item") return "textures/icons/sell"
  if (type === "shop_buy") return "textures/icons/shop"
  if (type === "auction_create" || type === "auction_buy") return "textures/blocks/chest_front"
  if (type === "explore") return "textures/items/map_filled"
  if (type === "kill_entity") return "textures/items/diamond_sword"
  return "textures/items/book_written"
}

function normalizeQuestBase(quest) {
  const q = { ...quest }
  if (!q.branch) q.branch = "general"
  if (!q.icon) q.icon = getIconForType(q.type) || getGroupIcon(q.branch)
  if (!q.rewards) q.rewards = {}
  if (q.rankOnly || q.requiredRank) {
    q.rankOnly = true
    q.requiredRank = `${q.requiredRank ?? q.rank ?? ""}`.trim()
  }
  if (Array.isArray(q.rewards.items)) q.rewards.items = q.rewards.items.map(normalizeRewardItem).filter(Boolean)
  q.enabled = q.enabled === false ? false : true
  return q
}

function normalizeStaticQuest(quest) {
  const q = normalizeQuestBase(quest)
  return { ...q, source: "default", enabled: q.enabled === false || isStaticDisabled(q.id) ? false : true }
}

function normalizeCustomQuest(quest) {
  return { ...normalizeQuestBase(quest), source: "custom", enabled: quest.enabled === false ? false : true }
}

function getAllQuests() {
  return [...DEFAULT_QUESTS.map(normalizeStaticQuest), ...getCustomQuests().map(normalizeCustomQuest)]
}

const getQuest = (questId) => getAllQuests().find(q => q.id === questId)

function getRawCustomQuest(id) {
  return getCustomQuests().find(q => q.id === id)
}

function getInitialState() {
  const legacy = safeParse(arguments.length ? arguments[0] : undefined, null)
  return {
    active: legacy?.active && typeof legacy.active === "object" ? legacy.active : {},
    completed: Array.isArray(legacy?.completed) ? legacy.completed : [],
    pendingRewards: Array.isArray(legacy?.pendingRewards) ? legacy.pendingRewards : []
  }
}

function getState(player) {
  const raw = player.getDynamicProperty(STORAGE_KEY)
  const fallbackRaw = player.getDynamicProperty(LEGACY_STORAGE_KEY)
  const state = raw ? safeParse(raw, getInitialState()) : getInitialState(fallbackRaw)
  if (!state.active || typeof state.active !== "object") state.active = {}
  if (!Array.isArray(state.completed)) state.completed = []
  if (!Array.isArray(state.pendingRewards)) state.pendingRewards = []
  return state
}

function saveState(player, state) {
  if (!state.pendingRewards) state.pendingRewards = []
  player.setDynamicProperty(STORAGE_KEY, JSON.stringify(state))
}

function hasCompleted(state, questId) {
  return state.completed.includes(questId)
}

function getRequiredQuests(quest) {
  const list = []
  if (Array.isArray(quest?.requiresQuests)) list.push(...quest.requiresQuests)
  if (quest?.requiresQuest) list.push(quest.requiresQuest)
  return [...new Set(list.map(id => `${id ?? ""}`.trim()).filter(Boolean))]
}

function getRequirementText(quest) {
  const ids = getRequiredQuests(quest)
  if (!ids.length) return "Ninguna"
  return ids.map(id => `${getQuest(id)?.title ?? id} (${id})`).join(" + ")
}

function missingRequirementText(state, quest) {
  const missing = getRequiredQuests(quest).filter(id => !hasCompleted(state, id))
  if (!missing.length) return ""
  return missing.map(id => getQuest(id)?.title ?? id).join(" + ")
}

function parseRequirementIds(value, currentId = "") {
  const raw = `${value ?? ""}`.trim()
  if (!raw) return []
  const quests = getAllQuests().filter(q => q.id !== currentId)
  const byId = new Map(quests.map(q => [q.id, q.id]))
  const byTitle = new Map(quests.map(q => [`${q.title}`.trim().toLowerCase(), q.id]))
  return [...new Set(raw.split(/[;,\n]+/g).map(part => {
    const clean = `${part ?? ""}`.trim()
    if (!clean) return ""
    return byId.get(clean) ?? byTitle.get(clean.toLowerCase()) ?? clean
  }).filter(id => id && id !== currentId))]
}

function requirementIdsToString(quest) {
  return getRequiredQuests(quest).join(",")
}

function activeCount(state) {
  return Object.keys(state.active).length
}

function isExpired(entry) {
  return entry?.expiresAt && now() > entry.expiresAt
}

function cleanExpired(player, state = getState(player), notify = true) {
  let changed = false
  for (const [questId, entry] of Object.entries(state.active)) {
    if (!isExpired(entry)) continue
    delete state.active[questId]
    changed = true
    const quest = getQuest(questId)
    if (notify && quest) {
      player.sendMessage(`§cTiempo agotado: §f${quest.title}§c. Puedes volver a aceptarla si es repetible.`)
      playSound(player, ["note.bass", "random.break"])
    }
  }
  if (changed) saveState(player, state)
  return state
}

function canAcceptQuestIgnoringRank(player, quest, state = getState(player)) {
  cleanExpired(player, state, false)
  if (!quest || quest.enabled === false) return false
  if (state.active[quest.id]) return false
  if (hasCompleted(state, quest.id) && !quest.repeatable) return false
  if (getRequiredQuests(quest).some(id => !hasCompleted(state, id))) return false
  return true
}

function canAcceptQuest(player, quest, state = getState(player)) {
  if (!canAcceptQuestIgnoringRank(player, quest, state)) return false
  if (!playerMeetsQuestRank(player, quest)) return false
  return true
}

function getCannotAcceptReason(player, quest, state = getState(player)) {
  cleanExpired(player, state, false)
  if (!quest || quest.enabled === false) return "Esta mision esta desactivada."
  if (state.active[quest.id]) return "Ya tienes esta mision activa."
  if (hasCompleted(state, quest.id) && !quest.repeatable) return "Ya completaste esta mision."
  const missing = missingRequirementText(state, quest)
  if (missing) return `Primero debes completar: ${missing}.`
  if (!playerMeetsQuestRank(player, quest)) return `Esta mision es de rango. Necesitas: ${getQuestRequiredRank(quest) || "rango requerido"}.`
  return "No puedes aceptar esta mision todavia."
}

function getAvailableQuests(player) {
  const state = cleanExpired(player)
  return getAllQuests().filter(q => canAcceptQuest(player, q, state))
}

function createInitialProgress(quest) {
  if (quest.type === "explore") return { amount: 0, visited: [] }
  return { amount: 0 }
}

function getProgressAmount(entry) {
  if (!entry?.progress) return 0
  if (typeof entry.progress.amount === "number") return entry.progress.amount
  return 0
}

function setProgressAmount(entry, value) {
  if (!entry.progress) entry.progress = { amount: 0 }
  entry.progress.amount = Math.max(0, value)
}

function questMatchesTarget(quest, targetId) {
  const normalized = normalizeItemId(targetId)
  if (!quest.targets || quest.targets.includes("any")) return true
  return quest.targets.map(normalizeItemId).includes(normalized)
}

function formatMoney(amount) {
  try { return Utility.formatMoney(amount) } catch { return `${amount}` }
}

function formatTime(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${minutes}m`
  if (minutes > 0) return `${minutes}m ${seconds}s`
  return `${seconds}s`
}

function toTitleCase(value) {
  return `${value ?? ""}`.split(/[ _-]+/g).filter(Boolean).map(v => v.charAt(0).toUpperCase() + v.slice(1).toLowerCase()).join(" ")
}

function getItemName(typeId, player = undefined) {
  const normalized = normalizeItemId(typeId)
  const fallback = ITEM_NAMES[normalized] ?? toTitleCase(normalized.split(":")[1] ?? normalized)
  return player ? QF(player, `mce.quest.item.${normalized.replace(/[^a-z0-9_]/g, "_")}`, fallback) : fallback
}

function getEnchantName(id, player = undefined) {
  const normalized = normalizeEnchantId(id)
  const fallback = ENCHANT_NAMES[normalized] ?? toTitleCase(normalized.split(":")[1] ?? normalized)
  return player ? QF(player, `mce.quest.enchant.${normalized.replace(/[^a-z0-9_]/g, "_")}`, fallback) : fallback
}

function isSpecialPickaxeReward(item) {
  return !!(item?.specialPickaxeId || `${item?.typeId ?? ""}`.startsWith("special_pickaxe:"))
}

function getSpecialPickaxeRewardId(item) {
  if (item?.specialPickaxeId) return `${item.specialPickaxeId}`.trim()
  const raw = `${item?.typeId ?? ""}`.trim()
  return raw.startsWith("special_pickaxe:") ? raw.slice("special_pickaxe:".length).trim() : ""
}

function formatRewardItem(item, player = undefined) {
  if (!item) return ""
  if (isSpecialPickaxeReward(item)) {
    const pickaxeId = getSpecialPickaxeRewardId(item)
    const config = getSpecialPickaxe(pickaxeId)
    const name = config ? stripColor(config.name) : pickaxeId
    return QF(player, "mce.quest.reward.special_pickaxe", `${item.amount ?? 1}x ${name} §b(Especial 3x3)`, { amount: item.amount ?? 1, name })
  }
  let text = `${item.amount ?? 1}x ${getItemName(item.typeId, player)}`
  if (Array.isArray(item.enchantments) && item.enchantments.length) {
    text += ` §d(${item.enchantments.map(e => `${getEnchantName(e.id, player)} ${e.level}`).join(", ")})`
  }
  return text
}

function getRewardTextFromRewards(rewards = {}, player = undefined) {
  const parts = []
  if (rewards.money) parts.push(QF(player, "mce.quest.reward.money", `§a${formatMoney(rewards.money)} monedas`, { money: formatMoney(rewards.money) }))
  if (rewards.xp) parts.push(QF(player, "mce.quest.reward.xp", `§b${rewards.xp} XP`, { xp: rewards.xp }))
  for (const item of rewards.items ?? []) parts.push(`§e${formatRewardItem(item, player)}`)
  return parts.length ? parts.join("§r, ") : QF(player, "mce.quest.reward.none", "§7Sin recompensa")
}

function getRewardText(quest, player = undefined) {
  return getRewardTextFromRewards(quest.rewards, player)
}

function progressPercent(quest, entry) {
  if (!entry || !quest?.goal) return 0
  return Math.max(0, Math.min(100, Math.floor((getProgressAmount(entry) / quest.goal) * 100)))
}

function progressBar(percent, size = 12) {
  const filled = Math.max(0, Math.min(size, Math.round((percent / 100) * size)))
  return `§a${"|".repeat(filled)}§7${"|".repeat(size - filled)} §f${percent}%`
}

function getProgressText(quest, entry) {
  if (!entry) return "§7No aceptada"
  const amount = getProgressAmount(entry)
  let text = `§e${Math.min(amount, quest.goal)}/${quest.goal} §8(${progressPercent(quest, entry)}%)`
  if (entry.expiresAt) text += ` §7| Tiempo: §c${formatTime(entry.expiresAt - now())}`
  return text
}

function getProgressLong(quest, entry) {
  if (!entry) return "§7Sin aceptar"
  return `${getProgressText(quest, entry)}\n${progressBar(progressPercent(quest, entry))}`
}

function addMoney(player, amount) {
  if (!amount) return true
  try {
    if (typeof player.getMoney === "function" && typeof player.setMoney === "function") {
      player.setMoney(player.getMoney() + amount)
      return true
    }
  } catch {}

  try {
    const objective = world.scoreboard.getObjective("Money") ?? world.scoreboard.addObjective("Money")
    const current = objective.getScore(player) ?? 0
    objective.setScore(player, current + amount)
    return true
  } catch (error) {
    console.warn(`[QuestSystem] No se pudo entregar dinero a ${player.name}: ${error}${error?.stack ?? ""}`)
    return false
  }
}

function normalizeItemId(value) {
  const raw = `${value ?? ""}`.trim().toLowerCase()
  if (!raw) return "any"
  if (ITEM_ALIASES[raw]) return ITEM_ALIASES[raw]
  if (raw === "any") return "any"
  if (raw.includes(":")) return raw
  return `minecraft:${raw.replace(/\s+/g, "_")}`
}

function normalizeEnchantId(value) {
  const raw = `${value ?? ""}`.trim().toLowerCase().replace(/\s+/g, "_")
  if (!raw) return ""
  if (raw.includes(":")) return raw
  return raw
}

function normalizeRewardItem(item) {
  if (!item) return null
  const rawType = `${item.typeId ?? item.id ?? ""}`.trim()
  const amount = Math.max(1, Math.floor(Number(item.amount ?? 1)))
  if (item.specialPickaxeId || rawType.startsWith("special_pickaxe:")) {
    const specialPickaxeId = `${item.specialPickaxeId ?? rawType.slice("special_pickaxe:".length)}`.trim()
    if (!specialPickaxeId) return null
    return { typeId: `special_pickaxe:${specialPickaxeId}`, specialPickaxeId, amount }
  }
  const typeId = normalizeItemId(rawType)
  const enchantments = Array.isArray(item.enchantments)
    ? item.enchantments.map(e => ({ id: normalizeEnchantId(e.id ?? e.type ?? e.name), level: Math.max(1, Math.floor(Number(e.level ?? 1))) })).filter(e => e.id)
    : []
  return enchantments.length ? { typeId, amount, enchantments } : { typeId, amount }
}

function getEnchantmentType(id) {
  try {
    const direct = EnchantmentTypes.get(id)
    if (direct) return direct
  } catch {}
  try {
    const namespaced = EnchantmentTypes.get(id.includes(":") ? id : `minecraft:${id}`)
    if (namespaced) return namespaced
  } catch {}
  return undefined
}

function applyEnchantments(stack, enchantments = []) {
  if (!enchantments.length) return
  try {
    const enchantable = stack.getComponent("minecraft:enchantable") ?? stack.getComponent("enchantable")
    if (!enchantable) return
    for (const enchant of enchantments) {
      const type = getEnchantmentType(enchant.id)
      if (!type) continue
      try { enchantable.addEnchantment({ type, level: enchant.level }) } catch {}
    }
  } catch (error) {
    console.warn(`[QuestSystem] No se pudieron aplicar encantamientos: ${error}${error?.stack ?? ""}`)
  }
}

function giveItem(player, rewardItem) {
  const item = normalizeRewardItem(rewardItem)
  if (!item) return true
  if (isSpecialPickaxeReward(item)) return giveSpecialPickaxeReward(player, item)
  try {
    const inventory = player.getComponent("minecraft:inventory")?.container
    if (!inventory) return false
    let left = Number(item.amount ?? 0)
    const maxStack = item.enchantments?.length ? 1 : 64
    while (left > 0) {
      const stackAmount = Math.min(left, maxStack)
      const stack = new ItemStack(item.typeId, stackAmount)
      applyEnchantments(stack, item.enchantments ?? [])
      const leftover = inventory.addItem(stack)
      if (leftover) {
        try { player.dimension.spawnItem(leftover, player.location) } catch {}
      }
      left -= stackAmount
    }
    return true
  } catch (error) {
    console.warn(`[QuestSystem] No se pudo entregar ${formatRewardItem(item)} a ${player.name}: ${error}${error?.stack ?? ""}`)
    return false
  }
}

function giveRewards(player, rewards = {}) {
  let ok = true
  if (rewards.money) ok = addMoney(player, rewards.money) && ok
  for (const item of rewards.items ?? []) ok = giveItem(player, item) && ok
  if (rewards.xp) {
    try { player.addExperience(rewards.xp) } catch { ok = false }
  }
  return ok
}

function rewardIsEmpty(rewards = {}) {
  return !rewards.money && !rewards.xp && !(rewards.items ?? []).length
}

function completeQuest(player, quest, state) {
  delete state.active[quest.id]
  if (!quest.repeatable && !state.completed.includes(quest.id)) state.completed.push(quest.id)

  if (!rewardIsEmpty(quest.rewards)) {
    state.pendingRewards.push({
      rewardId: `${quest.id}_${now()}_${Math.floor(Math.random() * 9999)}`,
      questId: quest.id,
      title: quest.title,
      icon: quest.icon ?? getIconForType(quest.type),
      rewards: JSON.parse(JSON.stringify(quest.rewards ?? {})),
      completedAt: now()
    })
  }

  saveState(player, state)
  player.sendMessage(Q(player, "mce.quest.completed", { quest: quest.title }))
  try { player.onScreenDisplay.setActionBar(Q(player, "mce.quest.completed_actionbar", { quest: quest.title })) } catch {}
  playSound(player, ["random.levelup", "levelup", "note.pling"])
}

function updateCountQuest(player, type, targetId, amount = 1) {
  const state = cleanExpired(player)
  let changed = false
  for (const [questId, entry] of Object.entries(state.active)) {
    const quest = getQuest(questId)
    if (!quest || quest.enabled === false || quest.type !== type || !questMatchesTarget(quest, targetId)) continue
    if (!playerMeetsQuestRank(player, quest)) {
      warnQuestRank(player, quest)
      continue
    }
    const oldAmount = getProgressAmount(entry)
    const newAmount = Math.min(quest.goal, oldAmount + Math.max(1, Number(amount ?? 1)))
    setProgressAmount(entry, newAmount)
    changed = true
    if (newAmount >= quest.goal) {
      completeQuest(player, quest, state)
    } else {
      try { player.onScreenDisplay.setActionBar(`§e${quest.title}: §f${newAmount}/${quest.goal} §8(${progressPercent(quest, entry)}%)`) } catch {}
    }
  }
  if (changed) saveState(player, state)
}

function distance2D(a, b) {
  const dx = a.x - b.x
  const dz = a.z - b.z
  return Math.sqrt(dx * dx + dz * dz)
}

function updateExploreQuests(player) {
  const state = cleanExpired(player, getState(player), false)
  let changed = false
  for (const [questId, entry] of Object.entries(state.active)) {
    const quest = getQuest(questId)
    if (!quest || quest.enabled === false || quest.type !== "explore") continue
    if (!entry.progress) entry.progress = { amount: 0, visited: [] }
    if (!Array.isArray(entry.progress.visited)) entry.progress.visited = []

    ;(quest.locations ?? []).forEach((loc, index) => {
      if (entry.progress.visited.includes(index)) return
      if (loc.dimension && player.dimension.id !== loc.dimension) return
      if (distance2D(player.location, loc) <= (loc.radius ?? 10)) {
        entry.progress.visited.push(index)
        entry.progress.amount = entry.progress.visited.length
        changed = true
        player.sendMessage(`§aPunto explorado: §f${loc.name} §7(${entry.progress.amount}/${quest.goal})`)
        playSound(player, ["random.orb", "note.pling"])
      }
    })

    if (getProgressAmount(entry) >= quest.goal) completeQuest(player, quest, state)
  }
  if (changed) saveState(player, state)
}

function warnTimedQuests(player) {
  const state = getState(player)
  let changed = false
  for (const [questId, entry] of Object.entries(state.active)) {
    if (!entry.expiresAt) continue
    const left = entry.expiresAt - now()
    if (left <= 0) continue
    if (left > 5 * 60 * 1000) continue
    const currentMinute = Math.ceil(left / 60000)
    if (entry.lastWarningMinute === currentMinute) continue
    entry.lastWarningMinute = currentMinute
    changed = true
    const quest = getQuest(questId)
    if (!quest) continue
    try { player.onScreenDisplay.setActionBar(`§cTiempo limitado: §f${quest.title} §7| §c${formatTime(left)}`) } catch {}
    if (currentMinute <= 1) playSound(player, ["note.bass", "random.click"])
  }
  if (changed) saveState(player, state)
}

function getPlayerByName(name) {
  return world.getAllPlayers().find(p => p.name === name)
}

async function acceptQuest(player, quest) {
  const state = cleanExpired(player)
  if (!canAcceptQuest(player, quest, state)) return player.sendMessage(`§c${getCannotAcceptReason(player, quest, state)}`)
  if (activeCount(state) >= MAX_ACTIVE_QUESTS) return player.sendMessage(Q(player, "mce.quest.error.max_active", { max: MAX_ACTIVE_QUESTS }))

  const startedAt = now()
  state.active[quest.id] = {
    startedAt,
    expiresAt: quest.timeLimitSeconds ? startedAt + quest.timeLimitSeconds * 1000 : undefined,
    progress: createInitialProgress(quest)
  }
  saveState(player, state)
  player.sendMessage(Q(player, "mce.quest.accepted_with_objective", { quest: quest.title, objective: quest.description }))
  try { player.onScreenDisplay.setActionBar(Q(player, "mce.quest.accepted_actionbar", { quest: quest.title })) } catch {}
  playSound(player, ["note.pling", "random.orb"])
}

async function showQuestDetails(player, quest, entry = undefined, mode = "available") {
  const body = [
    `§7Grupo: §f${getGroupLabel(quest.branch, player)}`,
    `§7Tipo: §f${getTypeLabel(quest.type, player)}`,
    `§7Objetivo: §f${quest.description}`,
    `§7Progreso:\n${entry ? getProgressLong(quest, entry) : "§7Sin aceptar"}`,
    `§7Recompensa: §r${getRewardText(quest)}`,
    `§7Quest de rango: ${isRankQuest(quest) ? `§cSi §7| Requiere: §e${getQuestRequiredRank(quest) || "rango configurado"}` : "§aNo"}`,
    `§7Recompensa encantada: ${rewardsHaveEnchantments(quest.rewards) ? "§dSi" : "§7No"}`
  ]
  if (getRequiredQuests(quest).length) body.push(`§7Requiere completar: §f${getRequirementText(quest)}`)
  if (quest.timeLimitSeconds) body.push(`§7Tiempo limite: §c${formatTime(quest.timeLimitSeconds * 1000)}`)
  if (quest.repeatable) body.push("§bEsta mision es repetible.")
  if (quest.enabled === false) body.push("§cEsta mision esta desactivada por administracion.")

  const form = new MessageFormData()
    .title(`§l§e${quest.title}`)
    .body(body.join("\n\n"))
    .button1(mode === "available" ? "§aAceptar" : "§7Volver")
    .button2("§cCerrar")

  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return
  if (mode === "available" && res.selection === 0) await acceptQuest(player, quest)
}

async function openActive(player) {
  const state = cleanExpired(player)
  const active = Object.entries(state.active).map(([questId, entry]) => ({ quest: getQuest(questId), entry })).filter(x => x.quest)
  const form = new ActionFormData()
    .title("§l§eMisiones activas")
    .body(active.length ? "§7Selecciona una mision para ver detalles y progreso." : "§7No tienes misiones activas.")
  active.forEach(({ quest, entry }) => form.button(`§e${quest.title}\n§7${Math.min(getProgressAmount(entry), quest.goal)}/${quest.goal} ${progressPercent(quest, entry)}%`, quest.icon ?? getIconForType(quest.type)))
  form.button("§cVolver", "textures/ui/arrow_left")

  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return
  if (res.selection < active.length) return showQuestDetails(player, active[res.selection].quest, active[res.selection].entry, "active")
  return openMain(player)
}

function getQuestGroupIdForMenu(quest) {
  return getQuestGroup(quest?.branch)?.id ?? `${quest?.branch || "general"}`
}

function getAvailableQuestEntries(player, state = cleanExpired(player), groupId = undefined) {
  return getAllQuests()
    .filter(q => canAcceptQuestIgnoringRank(player, q, state))
    .filter(q => !groupId || getQuestGroupIdForMenu(q) === groupId)
    .map(q => ({ quest: q, lockedByRank: !playerMeetsQuestRank(player, q) }))
    .sort((a, b) => Number(a.lockedByRank) - Number(b.lockedByRank) || a.quest.title.localeCompare(b.quest.title))
}

async function openAvailable(player) {
  const state = cleanExpired(player)
  const entries = getAvailableQuestEntries(player, state)
  const groups = getQuestGroups()
    .map(group => {
      const groupEntries = entries.filter(entry => getQuestGroupIdForMenu(entry.quest) === group.id)
      const unlocked = groupEntries.filter(entry => !entry.lockedByRank).length
      const locked = groupEntries.length - unlocked
      return { group, entries: groupEntries, unlocked, locked }
    })
    .filter(data => data.entries.length > 0)

  const knownIds = new Set(groups.map(data => data.group.id))
  const orphanEntries = entries.filter(entry => !knownIds.has(getQuestGroupIdForMenu(entry.quest)))
  if (orphanEntries.length) {
    groups.push({
      group: { id: "__other", label: Q(player, "mce.quest.group.other"), icon: "textures/items/book_written" },
      entries: orphanEntries,
      unlocked: orphanEntries.filter(entry => !entry.lockedByRank).length,
      locked: orphanEntries.filter(entry => entry.lockedByRank).length
    })
  }

  const form = new ActionFormData()
    .title(Q(player, "mce.quest.available.title"))
    .body(groups.length
      ? Q(player, "mce.quest.available.body")
      : Q(player, "mce.quest.available.empty"))

  groups.forEach(({ group, entries: groupEntries, unlocked, locked }) => {
    const line = locked ? Q(player, "mce.quest.available.count_rank", { unlocked, locked }) : Q(player, "mce.quest.available.count", { unlocked })
    form.button(`§e${group.id === "__other" ? group.label : getGroupLabel(group.id, player)}
${line}`, group.icon ?? "textures/items/book_written")
  })
  if (entries.length) form.button(Q(player, "mce.quest.available.all", { count: entries.length }), "textures/items/compass_item")
  form.button(Q(player, "mce.quest.button.back_red"), "textures/ui/arrow_left")

  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return
  if (res.selection < groups.length) return openAvailableGroup(player, groups[res.selection].group)
  if (entries.length && res.selection === groups.length) return openAvailableGroup(player, undefined)
  return openMain(player)
}

async function openAvailableGroup(player, group = undefined) {
  const state = cleanExpired(player)
  const groupId = group?.id === "__other" ? undefined : group?.id
  const allEntries = getAvailableQuestEntries(player, state)
  const entries = group?.id === "__other"
    ? allEntries.filter(entry => !getQuestGroups().some(g => g.id === getQuestGroupIdForMenu(entry.quest)))
    : getAvailableQuestEntries(player, state, groupId)
  const title = group ? (group.id === "__other" ? group.label : getGroupLabel(group.id, player)) : Q(player, "mce.quest.available.all_title")

  const form = new ActionFormData()
    .title(`§l§a${title}`)
    .body(entries.length
      ? Q(player, "mce.quest.available.group_body")
      : Q(player, "mce.quest.available.group_empty"))

  entries.forEach(({ quest, lockedByRank }) => {
    const subtitle = lockedByRank ? Q(player, "mce.quest.label.requires_rank", { rank: getQuestRequiredRank(quest) }) : getTypeLabel(quest.type, player)
    form.button(`${lockedByRank ? "§c🔒" : "§a"}${quest.title}
§8${subtitle}`, lockedByRank ? "textures/blocks/barrier" : (quest.icon ?? getIconForType(quest.type)))
  })
  form.button(Q(player, "mce.quest.button.back_categories"), "textures/ui/arrow_left")

  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return
  if (res.selection < entries.length) {
    const entry = entries[res.selection]
    if (entry.lockedByRank) {
      player.sendMessage(Q(player, "mce.quest.error.locked_rank", { quest: entry.quest.title, rank: getQuestRequiredRank(entry.quest) }))
      return showQuestDetails(player, entry.quest, undefined, "locked_rank")
    }
    return showQuestDetails(player, entry.quest, undefined, "available")
  }
  return openAvailable(player)
}

async function openCompleted(player) {
  const state = getState(player)
  const completed = state.completed.map(getQuest).filter(Boolean)
  const form = new ActionFormData()
    .title("§l§bMisiones completadas")
    .body(completed.length ? "§7Historial de misiones completadas." : "§7Todavia no has completado misiones.")
  completed.forEach(quest => form.button(`§b${quest.title}\n§8${getGroupLabel(quest.branch, player)}`, quest.icon ?? "textures/items/emerald"))
  form.button("§cVolver", "textures/ui/arrow_left")

  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return
  if (res.selection < completed.length) return showQuestDetails(player, completed[res.selection], undefined, "completed")
  return openMain(player)
}

async function openRewards(player) {
  const state = getState(player)
  const pending = state.pendingRewards ?? []
  const form = new ActionFormData()
    .title("§l§6Recompensas pendientes")
    .body(pending.length ? "§7Selecciona una recompensa para reclamarla manualmente." : "§7No tienes recompensas pendientes.")
  pending.forEach(r => form.button(`§6${r.title}\n§7${getRewardTextFromRewards(r.rewards)}`, r.icon ?? "textures/items/emerald"))
  form.button("§cVolver", "textures/ui/arrow_left")
  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return
  if (res.selection < pending.length) return openRewardDetails(player, pending[res.selection].rewardId)
  return openMain(player)
}

async function openRewardDetails(player, rewardId) {
  const state = getState(player)
  const reward = (state.pendingRewards ?? []).find(r => r.rewardId === rewardId)
  if (!reward) return openRewards(player)
  const form = new MessageFormData()
    .title(`§l§6${reward.title}`)
    .body(`§7Recompensa lista para reclamar:\n§r${getRewardTextFromRewards(reward.rewards)}\n\n§eConsejo: deja espacio en el inventario antes de reclamar items.`)
    .button1("§aReclamar")
    .button2("§cVolver")
  const res = await ForceOpen(player, form)
  if (!res || res.canceled || res.selection !== 0) return openRewards(player)
  const ok = giveRewards(player, reward.rewards)
  state.pendingRewards = (state.pendingRewards ?? []).filter(r => r.rewardId !== reward.rewardId)
  saveState(player, state)
  player.sendMessage(Q(player, "mce.quest.rewards.claimed", { title: reward.title, rewards: getRewardTextFromRewards(reward.rewards, player) }))
  try { player.onScreenDisplay.setActionBar(Q(player, "mce.quest.rewards.claimed_actionbar", { title: reward.title })) } catch {}
  playSound(player, ok ? ["random.orb", "note.pling"] : ["note.bass"])
  return openRewards(player)
}

async function openGuide(player) {
  const form = new MessageFormData()
    .title("§l§eGuia de misiones")
    .body([
      "§fComo funciona:",
      "§7- Abre §e!quests§7 o usa la §eBrujula de Misiones§7.",
      "§7- Acepta misiones disponibles y revisa el porcentaje de avance.",
      "§7- Al completar una mision, la recompensa queda pendiente.",
      "§7- Reclama premios en §e!quest > Recompensas pendientes§7.",
      "§7- Las misiones progresivas se desbloquean al completar la anterior.",
      "§7- Las misiones con tiempo limitado muestran el tiempo restante.",
      "",
      "§fPanel admin:",
      "§7- Usa §e!questadmin§7.",
      "§7- El asistente permite elegir rama, tipo, icono, objetivo, recompensa y uno o multiples requisitos sin leer codigo.",
      "§7- Para imagenes custom usa un texture path existente en el pack, por ejemplo §etextures/items/diamond§7. Minecraft Bedrock no permite subir imagenes nuevas desde una UI en vivo; deben existir en un resource pack."
    ].join("\n"))
    .button1("§aEntendido")
    .button2("§cCerrar")
  await ForceOpen(player, form)
}

async function openMain(player) {
  const state = cleanExpired(player)
  const active = Object.entries(state.active).map(([questId, entry]) => ({ quest: getQuest(questId), entry })).filter(x => x.quest)
  const available = getAvailableQuests(player)
  const pending = state.pendingRewards ?? []
  const body = active.length
    ? active.slice(0, 4).map(({ quest, entry }) => `§e${quest.title}: §f${Math.min(getProgressAmount(entry), quest.goal)}/${quest.goal} §8${progressBar(progressPercent(quest, entry), 8)}`).join("\n")
    : "§7No tienes misiones activas."

  const form = new ActionFormData()
    .title("§l§eSistema de Misiones")
    .body(`${body}\n\n§7Activas: §f${active.length}/${MAX_ACTIVE_QUESTS} §8| §7Disponibles: §f${available.length} §8| §7Completadas: §f${state.completed.length} §8| §6Premios: §f${pending.length}`)
    .button("§eMisiones activas", "textures/items/book_written")
    .button("§aMisiones disponibles", "textures/items/compass_item")
    .button(`§6Recompensas pendientes\n§7${pending.length} por reclamar`, "textures/items/emerald")
    .button("§bMisiones completadas", "textures/items/nether_star")
    .button("§6Recibir brujula de misiones", "textures/items/compass_item")
    .button("§7Guia", "textures/items/paper")

  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return
  if (res.selection === 0) return openActive(player)
  if (res.selection === 1) return openAvailable(player)
  if (res.selection === 2) return openRewards(player)
  if (res.selection === 3) return openCompleted(player)
  if (res.selection === 4) return giveQuestCompass(player)
  if (res.selection === 5) return openGuide(player)
}

function giveQuestCompass(player) {
  try {
    const inventory = player.getComponent("minecraft:inventory")?.container
    if (!inventory) return
    const compass = new ItemStack("minecraft:compass", 1)
    compass.nameTag = QUEST_COMPASS_NAME
    inventory.addItem(compass)
    player.sendMessage(Q(player, "mce.quest.compass.received"))
    playSound(player, ["random.orb", "note.pling"])
  } catch (error) {
    player.sendMessage(Q(player, "mce.quest.compass.failed"))
  }
}

function getTypeLabel(type, player = undefined) {
  const fallback = QUEST_TYPES.find(t => t.id === type)?.label ?? type
  return player ? QF(player, `mce.quest.type.${type}`, fallback) : fallback
}

function getTypeIndex(type) {
  return Math.max(0, QUEST_TYPES.findIndex(t => t.id === type))
}

function getBranchIndex(branch) {
  const normalized = normalizeCompare(branch)
  const groups = getQuestGroups()
  const index = groups.findIndex(b => normalizeCompare(b.id) === normalized || normalizeCompare(b.label) === normalized)
  return Math.max(0, index)
}

function getIconIndex(icon) {
  if (!icon) return 0
  const index = ICON_PRESETS.findIndex(i => i.texture === icon)
  return index >= 0 ? index : ICON_PRESETS.length - 1
}

function sanitizeId(value) {
  return `${value ?? ""}`.toLowerCase().trim().replace(/[^a-z0-9_:-]+/g, "_").replace(/^_+|_+$/g, "")
}

function parseNumber(value, fallback = 0) {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function parseTargets(value) {
  const targets = `${value ?? ""}`.split(/[;,]/g).map(v => normalizeItemId(v)).filter(Boolean)
  return targets.length ? targets : ["any"]
}

function targetsToString(quest) {
  if (quest.type === "explore") return locationsToString(quest.locations ?? [])
  return (quest.targets ?? ["any"]).join(",")
}

function targetNamesToString(quest) {
  if (quest.type === "explore") return `${quest.locations?.length ?? 0} punto(s) de exploracion`
  return (quest.targets ?? ["any"]).map(getItemName).join(", ")
}

function parseEnchantments(value) {
  const raw = `${value ?? ""}`.trim()
  if (!raw) return []
  return raw.split(/[,+]/g).map(part => {
    const p = part.trim()
    if (!p) return null
    const pieces = p.split(":")
    const level = Math.max(1, Math.floor(Number(pieces.pop() ?? 1)))
    const id = normalizeEnchantId(pieces.join(":"))
    if (!id) return null
    return { id, level }
  }).filter(Boolean)
}

function parseRewardItemEntry(entry) {
  const clean = `${entry ?? ""}`.trim()
  if (!clean) return null
  const [leftRaw, enchantRaw] = clean.split("|")
  const left = `${leftRaw ?? ""}`.trim()

  if (left.startsWith("special_pickaxe:")) {
    const pieces = left.split(":")
    const specialPickaxeId = `${pieces[1] ?? ""}`.trim()
    const amount = Math.max(1, Math.floor(Number(pieces[2] ?? 1)))
    return normalizeRewardItem({ typeId: `special_pickaxe:${specialPickaxeId}`, specialPickaxeId, amount })
  }

  let typeRaw = left
  let amount = 1

  const pieces = left.split(":")
  if (pieces.length >= 3 && pieces[0] === "minecraft") {
    amount = Number(pieces.pop() ?? 1)
    typeRaw = pieces.join(":")
  } else if (pieces.length >= 2) {
    amount = Number(pieces.pop() ?? 1)
    typeRaw = pieces.join(":")
  } else {
    const spaced = left.split(/\s+x\s+|\s+/g).filter(Boolean)
    if (spaced.length > 1 && Number.isFinite(Number(spaced[spaced.length - 1]))) {
      amount = Number(spaced.pop())
      typeRaw = spaced.join(" ")
    }
  }

  const item = normalizeRewardItem({ typeId: typeRaw, amount, enchantments: parseEnchantments(enchantRaw) })
  return item
}

function parseRewardItems(value) {
  const raw = `${value ?? ""}`.trim()
  if (!raw) return []
  const entries = raw.includes(";") ? raw.split(";") : raw.split(",")
  return entries.map(parseRewardItemEntry).filter(Boolean)
}

function rewardItemsToString(items = []) {
  return items.map(item => {
    const normalized = normalizeRewardItem(item)
    if (!normalized) return ""
    if (isSpecialPickaxeReward(normalized)) return `special_pickaxe:${getSpecialPickaxeRewardId(normalized)}:${normalized.amount ?? 1}`
    const base = `${normalized.typeId}:${normalized.amount}`
    if (!normalized.enchantments?.length) return base
    return `${base}|${normalized.enchantments.map(e => `${e.id}:${e.level}`).join("+")}`
  }).filter(Boolean).join(";")
}

function parseLocations(value, player) {
  const raw = `${value ?? ""}`.trim()
  if (!raw || raw === "current") {
    const loc = player?.location ?? { x: 0, y: 64, z: 0 }
    return [{ name: "Punto actual", dimension: player?.dimension?.id ?? "minecraft:overworld", x: Math.floor(loc.x), y: Math.floor(loc.y), z: Math.floor(loc.z), radius: 15 }]
  }
  return raw.split(";").map((part, index) => {
    const p = part.split(",").map(v => v.trim())
    if (p.length < 5) return null
    const name = p[0] || `Punto ${index + 1}`
    const x = parseNumber(p[1], 0)
    const y = parseNumber(p[2], 64)
    const z = parseNumber(p[3], 0)
    const radius = Math.max(1, parseNumber(p[4], 15))
    const dimensionRaw = p[5] || player?.dimension?.id || "minecraft:overworld"
    const dimension = dimensionRaw.includes(":") ? dimensionRaw : `minecraft:${dimensionRaw}`
    return { name, dimension, x, y, z, radius }
  }).filter(Boolean)
}

function locationsToString(locations = []) {
  return locations.map(loc => `${loc.name},${Math.floor(loc.x)},${Math.floor(loc.y)},${Math.floor(loc.z)},${loc.radius ?? 15},${loc.dimension ?? "minecraft:overworld"}`).join(";")
}

function getPresetIndexForTargets(type, quest) {
  const presets = TARGET_PRESETS[type] ?? TARGET_PRESETS.break_block
  const raw = targetsToString(quest)
  const index = presets.findIndex(p => p.targets === raw)
  return index >= 0 ? index : presets.length - 1
}

function getPresetIndexForReward(items = []) {
  const raw = rewardItemsToString(items)
  const index = REWARD_PRESETS.findIndex(p => p.value === raw)
  return index >= 0 ? index : REWARD_PRESETS.length - 1
}

function getPrereqOptions(currentId = "") {
  return [{ id: "", label: "Ninguna" }, ...getAllQuests().filter(q => q.id !== currentId).map(q => ({ id: q.id, label: `${q.title} (${q.id})` }))]
}

function getPrereqIndex(requiresQuest, currentId = "") {
  const options = getPrereqOptions(currentId)
  const index = options.findIndex(o => o.id === requiresQuest)
  return Math.max(0, index)
}

function applyRequirementFields(quest, ids = []) {
  const clean = [...new Set(ids.map(id => `${id ?? ""}`.trim()).filter(Boolean).filter(id => id !== quest.id))]
  delete quest.requiresQuest
  delete quest.requiresQuests
  if (clean.length === 1) quest.requiresQuest = clean[0]
  else if (clean.length > 1) {
    quest.requiresQuest = clean[0]
    quest.requiresQuests = clean
  }
  return quest
}

function buildVisualQuestFromForm(values, player, existingId = undefined) {
  const [branchIndex, typeIndex, iconIndex, customIcon, rawId, title, description, targetPresetIndex, customTargets, rawGoal, rawMoney, rewardPresetIndex, customRewardItems, rawXp, rawMinutes, prereqIndex, rawPrereqList, rankOnly, requiredRank, repeatable, enabled] = values
  const groups = getQuestGroups()
  const branch = groups[branchIndex]?.id ?? "general"
  const type = QUEST_TYPES[typeIndex]?.id ?? "break_block"
  const id = existingId ?? sanitizeId(rawId || title)
  const targetPresets = TARGET_PRESETS[type] ?? TARGET_PRESETS.break_block
  const targetPreset = targetPresets[targetPresetIndex] ?? targetPresets[0]
  const rewardPreset = REWARD_PRESETS[rewardPresetIndex] ?? REWARD_PRESETS[0]
  const prereqOptions = getPrereqOptions(existingId ?? id)
  const prereq = prereqOptions[prereqIndex]?.id ?? ""
  const prereqIds = [...new Set([prereq, ...parseRequirementIds(rawPrereqList, existingId ?? id)].filter(Boolean))]
  const selectedIcon = ICON_PRESETS[iconIndex]?.texture ?? "auto"
  const icon = selectedIcon === "custom" ? `${customIcon ?? ""}`.trim() : selectedIcon === "auto" ? getIconForType(type) : selectedIcon
  const targetString = targetPreset.targets === "custom" ? customTargets : targetPreset.targets
  const rewardString = rewardPreset.value === "custom" ? customRewardItems : rewardPreset.value
  const money = Math.max(0, Math.floor(parseNumber(rawMoney, 0)))
  const xp = Math.max(0, Math.floor(parseNumber(rawXp, 0)))
  const minutes = Math.max(0, Math.floor(parseNumber(rawMinutes, 0)))

  const quest = {
    id,
    source: "custom",
    branch,
    icon: icon || getIconForType(type),
    title: `${title || id}`.trim(),
    description: `${description || QUEST_TYPES[typeIndex]?.help || "Sin descripcion."}`.trim(),
    type,
    goal: Math.max(1, Math.floor(parseNumber(rawGoal, targetPreset.goal ?? 1))),
    repeatable: !!repeatable,
    enabled: enabled !== false,
    rankOnly: !!rankOnly || !!`${requiredRank ?? ""}`.trim(),
    requiredRank: `${requiredRank ?? ""}`.trim(),
    rewards: {
      money,
      items: parseRewardItems(rewardString),
      xp
    }
  }
  applyRequirementFields(quest, prereqIds)
  if (minutes > 0) quest.timeLimitSeconds = minutes * 60
  if (type === "explore") {
    quest.locations = parseLocations(targetString, player)
    quest.goal = quest.locations.length || quest.goal
  } else {
    quest.targets = parseTargets(targetString)
  }
  if (!quest.rewards.money) delete quest.rewards.money
  if (!quest.rewards.xp) delete quest.rewards.xp
  if (!quest.rewards.items.length) delete quest.rewards.items
  if (!quest.requiredRank) {
    delete quest.requiredRank
    if (!quest.rankOnly) delete quest.rankOnly
  }
  return quest
}

function questToFormDefaults(quest) {
  return {
    branchIndex: getBranchIndex(quest.branch),
    typeIndex: getTypeIndex(quest.type),
    iconIndex: getIconIndex(quest.icon),
    customIcon: quest.icon ?? "",
    id: quest.id,
    title: quest.title ?? quest.id,
    description: quest.description ?? "",
    targetPresetIndex: getPresetIndexForTargets(quest.type, quest),
    targets: targetsToString(quest),
    goal: `${quest.goal ?? 1}`,
    money: `${quest.rewards?.money ?? 0}`,
    rewardPresetIndex: getPresetIndexForReward(quest.rewards?.items ?? []),
    items: rewardItemsToString(quest.rewards?.items ?? []),
    xp: `${quest.rewards?.xp ?? 0}`,
    minutes: `${quest.timeLimitSeconds ? Math.ceil(quest.timeLimitSeconds / 60) : 0}`,
    prereqIndex: getPrereqIndex(getRequiredQuests(quest)[0] ?? quest.requiresQuest, quest.id),
    prereqList: requirementIdsToString(quest),
    rankOnly: isRankQuest(quest),
    requiredRank: getQuestRequiredRank(quest),
    repeatable: !!quest.repeatable,
    enabled: quest.enabled !== false
  }
}

function buildVisualQuestForm(title, defaults = {}) {
  const d = {
    branchIndex: 0,
    typeIndex: 0,
    iconIndex: 0,
    customIcon: "",
    id: "",
    title: "",
    description: "",
    targetPresetIndex: 0,
    targets: "minecraft:stone",
    goal: "100",
    money: "0",
    rewardPresetIndex: 0,
    items: "",
    xp: "0",
    minutes: "0",
    prereqIndex: 0,
    prereqList: "",
    rankOnly: false,
    requiredRank: "",
    repeatable: false,
    enabled: true,
    ...defaults
  }
  const type = QUEST_TYPES[d.typeIndex]?.id ?? "break_block"
  const targetPresets = TARGET_PRESETS[type] ?? TARGET_PRESETS.break_block
  const groups = getQuestGroups()
  return new ModalFormData()
    .title(title)
    .dropdown("1) Grupo / categoria visual de la mision", groups.map(b => b.label), { defaultValueIndex: Math.min(d.branchIndex, groups.length - 1) })
    .dropdown("2) Tipo de mision", QUEST_TYPES.map(t => t.label), { defaultValueIndex: d.typeIndex })
    .dropdown("3) Imagen / icono de la mision", ICON_PRESETS.map(i => i.label), { defaultValueIndex: d.iconIndex })
    .textField("Texture path custom. Solo si elegiste Custom", "textures/items/diamond", { defaultValue: d.customIcon })
    .textField("ID interno - unico", "comprar_5_diamantes", { defaultValue: d.id })
    .textField("Titulo visible", "Comprador de diamantes", { defaultValue: d.title })
    .textField("Descripcion visible para jugadores", "Compra 5 diamantes usando !shop.", { defaultValue: d.description })
    .dropdown("Objetivo visual", targetPresets.map(p => p.label), { defaultValueIndex: Math.min(d.targetPresetIndex, targetPresets.length - 1) })
    .textField("Objetivo custom. Se usa solo si elegiste Custom", "minecraft:diamond", { defaultValue: d.targets })
    .textField("Cantidad requerida", "5", { defaultValue: d.goal })
    .textField("Recompensa dinero", "100", { defaultValue: d.money })
    .dropdown("Recompensa item rapida", REWARD_PRESETS.map(r => r.label), { defaultValueIndex: d.rewardPresetIndex })
    .textField("Recompensa item custom. Usa ; para varios. Encantado: minecraft:diamond_sword:1|sharpness:5+unbreaking:3", "minecraft:diamond:2", { defaultValue: d.items })
    .textField("Recompensa XP", "0", { defaultValue: d.xp })
    .textField("Tiempo limite en minutos. 0 = ilimitada", "1440", { defaultValue: d.minutes })
    .dropdown("Requisito unico visual", getPrereqOptions(d.id).map(o => o.label), { defaultValueIndex: d.prereqIndex })
    .textField("Requisitos multiples opcionales. IDs separados por coma. Puede quedar vacio si solo usas el requisito unico.", "mine_stone_100,chop_logs_64", { defaultValue: d.prereqList })
    .toggle("Solo para rango", { defaultValue: d.rankOnly })
    .textField("Rango requerido. Usa tag o nombre visible del rango. Ejemplo: vip, admin, helper", "vip", { defaultValue: d.requiredRank })
    .toggle("Repetible", { defaultValue: d.repeatable })
    .toggle("Activada", { defaultValue: d.enabled })
}

async function openAdminMain(player) {
  if (!player.checkPermission?.("adminpanel") && !player.isAdmin?.()) return player.sendMessage("§cNo tienes permiso para administrar misiones.")
  const all = getAllQuests()
  const custom = getCustomQuests()
  const disabled = all.filter(q => q.enabled === false)
  const form = new ActionFormData()
    .title("§l§eQuest Builder Pro")
    .body([
      `§7Misiones totales: §f${all.length}`,
      `§7Creadas desde panel: §f${custom.length}`,
      `§7Desactivadas: §f${disabled.length}`,
      "",
      "§aUsa el asistente visual. No necesitas leer codigo.",
      "§cNo mezcles esto con ChatRanks ni con packs viejos."
    ].join("\n"))
    .button("§aCrear quest con asistente", "textures/items/book_writable")
    .button("§eAdministrar quests", "textures/items/book_written")
    .button("§cAdministrar quests de jugadores", "textures/items/name_tag")
    .button("§dGrupos / categorias", "textures/items/map_filled")
    .button("§bPicos especiales 3x3", "textures/items/diamond_pickaxe")
    .button("§6Plantillas rapidas", "textures/items/nether_star")
    .button("§bVer IDs / prerequisitos", "textures/items/paper")
    .button("§2Estado almacenamiento", "textures/items/chest_minecart")
    .button("§7Guia interactiva", "textures/items/map_filled")

  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return
  if (res.selection === 0) return openAdminCreate(player)
  if (res.selection === 1) return openAdminQuestList(player)
  if (res.selection === 2) return openAdminPlayerQuests(player)
  if (res.selection === 3) return openAdminGroups(player)
  if (res.selection === 4) return openAdminPickaxes(player)
  if (res.selection === 5) return openAdminTemplates(player)
  if (res.selection === 6) return openAdminIds(player)
  if (res.selection === 7) return openAdminStorageStatus(player)
  if (res.selection === 8) return openAdminGuide(player)
}


function getOnlineQuestPlayers() {
  return world.getAllPlayers().filter(p => p && p.isValid).sort((a, b) => a.name.localeCompare(b.name))
}

function getQuestStateSummary(target) {
  const state = cleanExpired(target, getState(target), false)
  return {
    state,
    activeCount: Object.keys(state.active ?? {}).length,
    completedCount: (state.completed ?? []).length,
    pendingCount: (state.pendingRewards ?? []).length
  }
}

function removeQuestFromPlayerState(target, questId, options = {}) {
  const state = getState(target)
  let changed = false
  if (state.active?.[questId]) {
    delete state.active[questId]
    changed = true
  }
  if (Array.isArray(state.completed) && state.completed.includes(questId)) {
    state.completed = state.completed.filter(id => id !== questId)
    changed = true
  }
  if (options.removeRewards !== false && Array.isArray(state.pendingRewards)) {
    const before = state.pendingRewards.length
    state.pendingRewards = state.pendingRewards.filter(r => r.questId !== questId)
    if (state.pendingRewards.length !== before) changed = true
  }
  if (changed) saveState(target, state)
  return changed
}

function resetAllQuestStateForPlayer(target) {
  const state = getState(target)
  const previous = {
    active: Object.keys(state.active ?? {}).length,
    completed: (state.completed ?? []).length,
    pendingRewards: (state.pendingRewards ?? []).length
  }
  saveState(target, { active: {}, completed: [], pendingRewards: [] })
  return previous
}

function getTargetOnlinePlayer(admin, targetName) {
  const target = getPlayerByName(targetName)
  if (!target || !target.isValid) {
    admin.sendMessage(`§cEl jugador §f${targetName}§c ya no esta conectado. Solo puedo editar datos de quests de jugadores online.`)
    return undefined
  }
  return target
}

async function openAdminPlayerQuests(player) {
  if (!player.checkPermission?.("adminpanel") && !player.isAdmin?.()) return player.sendMessage("§cNo tienes permiso para administrar quests de jugadores.")
  const players = getOnlineQuestPlayers()
  const form = new ActionFormData()
    .title("§l§cAdmin MMORPG de Quests")
    .body([
      "§7Selecciona un jugador conectado para revisar o corregir sus quests.",
      "§ePuedes cancelar activas, borrar completadas, quitar premios pendientes y permitir que una quest se repita.",
      "§cNota: por seguridad de Minecraft, este panel administra jugadores online."
    ].join("\n"))
  players.forEach(target => {
    const summary = getQuestStateSummary(target)
    form.button(`§e${target.name}\n§7A:${summary.activeCount} C:${summary.completedCount} R:${summary.pendingCount}`, "textures/items/name_tag")
  })
  form.button("§7Volver", "textures/ui/arrow_left")
  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return
  if (res.selection < players.length) return openAdminPlayerQuestActions(player, players[res.selection].name)
  return openAdminMain(player)
}

async function openAdminPlayerQuestActions(admin, targetName) {
  const target = getTargetOnlinePlayer(admin, targetName)
  if (!target) return openAdminPlayerQuests(admin)
  const { state, activeCount, completedCount, pendingCount } = getQuestStateSummary(target)
  const form = new ActionFormData()
    .title(`§l§cQuests: ${target.name}`)
    .body([
      `§7Jugador: §f${target.name}`,
      `§7Activas: §e${activeCount}`,
      `§7Completadas: §a${completedCount}`,
      `§7Recompensas pendientes: §6${pendingCount}`,
      "",
      "§fAcciones de admin:",
      "§7- Cancelar quest activa.",
      "§7- Reabrir quest completada para que pueda hacerla otra vez.",
      "§7- Eliminar una quest concreta del historial del jugador.",
      "§7- Resetear todas sus quests si hubo error."
    ].join("\n"))
    .button("§eVer / cancelar activas", "textures/items/book_written")
    .button("§aVer / reabrir completadas", "textures/items/emerald")
    .button("§6Ver / eliminar premios pendientes", "textures/items/chest_minecart")
    .button("§bResetear una quest especifica", "textures/items/paper")
    .button("§cResetear TODAS las quests", "textures/blocks/barrier")
    .button("§7Volver", "textures/ui/arrow_left")
  const res = await ForceOpen(admin, form)
  if (!res || res.canceled) return
  if (res.selection === 0) return openAdminPlayerActive(admin, target.name)
  if (res.selection === 1) return openAdminPlayerCompleted(admin, target.name)
  if (res.selection === 2) return openAdminPlayerRewards(admin, target.name)
  if (res.selection === 3) return openAdminPlayerResetOne(admin, target.name)
  if (res.selection === 4) return confirmAdminPlayerResetAll(admin, target.name)
  return openAdminPlayerQuests(admin)
}

async function openAdminPlayerActive(admin, targetName) {
  const target = getTargetOnlinePlayer(admin, targetName)
  if (!target) return openAdminPlayerQuests(admin)
  const state = cleanExpired(target, getState(target), false)
  const active = Object.entries(state.active ?? {}).map(([questId, entry]) => ({ questId, quest: getQuest(questId), entry })).filter(x => x.quest)
  const form = new ActionFormData()
    .title(`§l§eActivas: ${target.name}`)
    .body(active.length ? "§7Selecciona una quest activa para cancelarla o revisar progreso." : "§7Este jugador no tiene quests activas.")
  active.forEach(({ quest, entry }) => form.button(`§e${quest.title}\n§7${Math.min(getProgressAmount(entry), quest.goal)}/${quest.goal} ${progressPercent(quest, entry)}%`, quest.icon ?? getIconForType(quest.type)))
  form.button("§7Volver", "textures/ui/arrow_left")
  const res = await ForceOpen(admin, form)
  if (!res || res.canceled) return
  if (res.selection < active.length) return confirmAdminCancelActiveQuest(admin, target.name, active[res.selection].questId)
  return openAdminPlayerQuestActions(admin, target.name)
}

async function confirmAdminCancelActiveQuest(admin, targetName, questId) {
  const target = getTargetOnlinePlayer(admin, targetName)
  if (!target) return openAdminPlayerQuests(admin)
  const quest = getQuest(questId)
  const state = getState(target)
  const entry = state.active?.[questId]
  const form = new MessageFormData()
    .title("§l§cCancelar quest activa")
    .body([
      `§7Jugador: §f${target.name}`,
      `§7Quest: §e${quest?.title ?? questId}`,
      `§7Progreso actual: §f${quest && entry ? `${Math.min(getProgressAmount(entry), quest.goal)}/${quest.goal}` : "desconocido"}`,
      "",
      "§cEsto borra solo la quest activa. Si no estaba completada antes, el jugador podra aceptarla otra vez."
    ].join("\n"))
    .button1("§cCancelar quest")
    .button2("§aVolver")
  const res = await ForceOpen(admin, form)
  if (!res || res.canceled || res.selection !== 0) return openAdminPlayerActive(admin, target.name)
  const latest = getState(target)
  if (latest.active?.[questId]) {
    delete latest.active[questId]
    saveState(target, latest)
    admin.sendMessage(`§aQuest activa cancelada a §f${target.name}§a: §e${quest?.title ?? questId}`)
    target.sendMessage(`§eUn administrador cancelo tu quest activa: §f${quest?.title ?? questId}§e. Puedes aceptarla de nuevo si cumple requisitos.`)
  } else {
    admin.sendMessage("§cEsa quest ya no estaba activa.")
  }
  return openAdminPlayerActive(admin, target.name)
}

async function openAdminPlayerCompleted(admin, targetName) {
  const target = getTargetOnlinePlayer(admin, targetName)
  if (!target) return openAdminPlayerQuests(admin)
  const state = getState(target)
  const completed = (state.completed ?? []).map(id => ({ questId: id, quest: getQuest(id) })).filter(x => x.quest)
  const form = new ActionFormData()
    .title(`§l§aCompletadas: ${target.name}`)
    .body(completed.length ? "§7Selecciona una completada para reabrirla. Reabrir elimina tambien premios pendientes de esa quest para evitar duplicar recompensas." : "§7Este jugador no tiene quests completadas.")
  completed.forEach(({ quest }) => form.button(`§a${quest.title}\n§8${quest.id}`, quest.icon ?? getIconForType(quest.type)))
  form.button("§7Volver", "textures/ui/arrow_left")
  const res = await ForceOpen(admin, form)
  if (!res || res.canceled) return
  if (res.selection < completed.length) return confirmAdminReopenQuest(admin, target.name, completed[res.selection].questId)
  return openAdminPlayerQuestActions(admin, target.name)
}

async function confirmAdminReopenQuest(admin, targetName, questId) {
  const target = getTargetOnlinePlayer(admin, targetName)
  if (!target) return openAdminPlayerQuests(admin)
  const quest = getQuest(questId)
  const form = new MessageFormData()
    .title("§l§eReabrir quest")
    .body([
      `§7Jugador: §f${target.name}`,
      `§7Quest: §a${quest?.title ?? questId}`,
      "",
      "§eEsto elimina la quest del historial completado del jugador y borra premios pendientes de esa misma quest.",
      "§aResultado: el jugador podra aceptarla y hacerla otra vez si cumple requisitos."
    ].join("\n"))
    .button1("§eReabrir")
    .button2("§aVolver")
  const res = await ForceOpen(admin, form)
  if (!res || res.canceled || res.selection !== 0) return openAdminPlayerCompleted(admin, target.name)
  const changed = removeQuestFromPlayerState(target, questId, { removeRewards: true })
  admin.sendMessage(changed ? `§aQuest reabierta para §f${target.name}§a: §e${quest?.title ?? questId}` : "§cNo habia datos de esa quest para borrar.")
  target.sendMessage(`§eUn administrador reabrio tu quest: §f${quest?.title ?? questId}§e. Ahora puedes hacerla otra vez.`)
  return openAdminPlayerCompleted(admin, target.name)
}

async function openAdminPlayerRewards(admin, targetName) {
  const target = getTargetOnlinePlayer(admin, targetName)
  if (!target) return openAdminPlayerQuests(admin)
  const state = getState(target)
  const rewards = state.pendingRewards ?? []
  const form = new ActionFormData()
    .title(`§l§6Premios: ${target.name}`)
    .body(rewards.length ? "§7Selecciona una recompensa pendiente para eliminarla si fue generada por error." : "§7Este jugador no tiene recompensas pendientes.")
  rewards.forEach(r => form.button(`§6${r.title}\n§7${getRewardTextFromRewards(r.rewards)}`, r.icon ?? "textures/items/emerald"))
  form.button("§7Volver", "textures/ui/arrow_left")
  const res = await ForceOpen(admin, form)
  if (!res || res.canceled) return
  if (res.selection < rewards.length) return confirmAdminDeleteReward(admin, target.name, rewards[res.selection].rewardId)
  return openAdminPlayerQuestActions(admin, target.name)
}

async function confirmAdminDeleteReward(admin, targetName, rewardId) {
  const target = getTargetOnlinePlayer(admin, targetName)
  if (!target) return openAdminPlayerQuests(admin)
  const state = getState(target)
  const reward = (state.pendingRewards ?? []).find(r => r.rewardId === rewardId)
  if (!reward) return openAdminPlayerRewards(admin, target.name)
  const form = new MessageFormData()
    .title("§l§cEliminar recompensa")
    .body(`§7Jugador: §f${target.name}\n§7Recompensa: §6${reward.title}\n§7Contenido: §r${getRewardTextFromRewards(reward.rewards)}\n\n§cEsto solo elimina la recompensa pendiente; no quita items ya reclamados.`)
    .button1("§cEliminar premio")
    .button2("§aVolver")
  const res = await ForceOpen(admin, form)
  if (!res || res.canceled || res.selection !== 0) return openAdminPlayerRewards(admin, target.name)
  state.pendingRewards = (state.pendingRewards ?? []).filter(r => r.rewardId !== rewardId)
  saveState(target, state)
  admin.sendMessage(`§aRecompensa pendiente eliminada a §f${target.name}§a: §6${reward.title}`)
  target.sendMessage(`§eUn administrador elimino una recompensa pendiente de quest: §f${reward.title}`)
  return openAdminPlayerRewards(admin, target.name)
}

async function openAdminPlayerResetOne(admin, targetName) {
  const target = getTargetOnlinePlayer(admin, targetName)
  if (!target) return openAdminPlayerQuests(admin)
  const quests = getAllQuests().sort((a, b) => getGroupLabel(a.branch).localeCompare(getGroupLabel(b.branch)) || a.title.localeCompare(b.title))
  const form = new ActionFormData()
    .title(`§l§bResetear una quest: ${target.name}`)
    .body("§7Selecciona la quest que quieres borrar completamente de este jugador. Esto borra activa, completada y premios pendientes de esa quest.")
  quests.forEach(q => form.button(`§b${q.title}\n§8${q.id}`, q.icon ?? getIconForType(q.type)))
  form.button("§7Volver", "textures/ui/arrow_left")
  const res = await ForceOpen(admin, form)
  if (!res || res.canceled) return
  if (res.selection < quests.length) return confirmAdminResetOneQuest(admin, target.name, quests[res.selection].id)
  return openAdminPlayerQuestActions(admin, target.name)
}

async function confirmAdminResetOneQuest(admin, targetName, questId) {
  const target = getTargetOnlinePlayer(admin, targetName)
  if (!target) return openAdminPlayerQuests(admin)
  const quest = getQuest(questId)
  const form = new MessageFormData()
    .title("§l§cResetear quest del jugador")
    .body([
      `§7Jugador: §f${target.name}`,
      `§7Quest: §b${quest?.title ?? questId}`,
      "",
      "§cEsto elimina active/completed/pendingRewards de esta quest para este jugador.",
      "§aDespues podra hacerla otra vez si cumple requisitos."
    ].join("\n"))
    .button1("§cResetear")
    .button2("§aCancelar")
  const res = await ForceOpen(admin, form)
  if (!res || res.canceled || res.selection !== 0) return openAdminPlayerResetOne(admin, target.name)
  const changed = removeQuestFromPlayerState(target, questId, { removeRewards: true })
  admin.sendMessage(changed ? `§aQuest reseteada para §f${target.name}§a: §b${quest?.title ?? questId}` : "§eNo habia datos de esa quest, pero ya queda limpia.")
  target.sendMessage(`§eUn administrador reseteo tu quest: §f${quest?.title ?? questId}§e. Puedes hacerla otra vez si cumple requisitos.`)
  return openAdminPlayerResetOne(admin, target.name)
}

async function confirmAdminPlayerResetAll(admin, targetName) {
  const target = getTargetOnlinePlayer(admin, targetName)
  if (!target) return openAdminPlayerQuests(admin)
  const summary = getQuestStateSummary(target)
  const form = new MessageFormData()
    .title("§l§cReset total de quests")
    .body([
      `§7Jugador: §f${target.name}`,
      `§7Activas: §e${summary.activeCount}`,
      `§7Completadas: §a${summary.completedCount}`,
      `§7Premios pendientes: §6${summary.pendingCount}`,
      "",
      "§4Peligro: esto borra TODO el progreso de quests de este jugador.",
      "§eUsalo solo si hubo bug, rollback o quieres reiniciarle completamente el progreso."
    ].join("\n"))
    .button1("§cResetear todo")
    .button2("§aCancelar")
  const res = await ForceOpen(admin, form)
  if (!res || res.canceled || res.selection !== 0) return openAdminPlayerQuestActions(admin, target.name)
  const previous = resetAllQuestStateForPlayer(target)
  admin.sendMessage(`§aQuests reseteadas a §f${target.name}§a. Antes tenia A:${previous.active} C:${previous.completed} R:${previous.pendingRewards}.`)
  target.sendMessage("§eUn administrador reinicio tu progreso completo de quests.")
  return openAdminPlayerQuestActions(admin, target.name)
}

async function openAdminStorageStatus(player) {
  const migration = migrateCustomQuestStorageIfNeeded()
  const stats = getQuestStorageStats()
  const form = new MessageFormData()
    .title("§2Almacenamiento de Quests")
    .body([
      "§aEstado del almacenamiento custom",
      "",
      `§7Modo actual: §f${stats.storage}`,
      `§7Quests custom en formato dividido: §f${stats.splitCount}`,
      `§7Quests custom legacy detectadas: §f${stats.legacyCount}`,
      `§7Tamano del indice: §f${stats.indexSize} caracteres`,
      `§7Entrada individual mas grande: §f${stats.largestEntry} caracteres`,
      `§7Tamano legacy anterior: §f${stats.legacySize} caracteres`,
      "",
      migration.migrated ? `§aMigradas ${migration.count} quests al formato dividido.` : "§eNo fue necesario migrar en este momento.",
      "",
      "§fEste sistema conserva los IDs de las quests. El progreso ya hecho por los jugadores no se borra."
    ].join("\n"))
    .button1("§aActualizar / migrar")
    .button2("§7Volver")
  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return
  if (res.selection === 0) {
    migrateCustomQuestStorageIfNeeded(true)
    return openAdminStorageStatus(player)
  }
  return openAdminMain(player)
}

async function openAdminGuide(player) {
  const form = new MessageFormData()
    .title("§l§eGuia Quest Builder Pro")
    .body([
      "§fCreacion sin codigo:",
      "§7- Elige rama: Mineria, Comercio, Subasta, Combate, Exploracion, etc.",
      "§7- Elige tipo: romper bloques, comprar en !shop, vender en !sell, subastar, explorar o eliminar mobs.",
      "§7- Elige objetivo desde presets. Solo usa custom cuando necesitas algo muy especifico.",
      "§7- Elige icono. Para imagen custom escribe un texture path existente en el resource pack.",
      "§7- Requisitos: puedes usar uno solo o varios. En quests custom tambien tienes el boton §bRequisitos multiples§7 con selector visual.",
      "§7- Quests de rango: activa Solo para rango y escribe tag/nombre del rango requerido.",
      "§7- Picos 3x3: se administran desde el panel de Picos especiales. El uso exige rango o quest completada.",
      "",
      "§fRecompensas claras:",
      "§7- Los jugadores veran nombres como Lingote de Oro, no minecraft:gold_ingot.",
      "§7- Las recompensas ya no se entregan de golpe al completar; quedan para reclamar en !quest.",
      "",
      "§fItems encantados:",
      "§7- Formato custom: §eminecraft:diamond_sword:1|sharpness:5+unbreaking:3",
      "§7- Ejemplo visible: Espada de Diamante (Sharpness 5, Unbreaking 3).",
      "",
      "§cLimitacion real: Minecraft Bedrock no permite subir imagenes nuevas desde una UI. Si quieres imagenes personalizadas de verdad, deben estar dentro de un resource pack y aqui solo escribes su texture path."
    ].join("\n"))
    .button1("§aVolver")
    .button2("§cCerrar")
  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return
  if (res.selection === 0) return openAdminMain(player)
}

async function openAdminIds(player) {
  const quests = getAllQuests()
  const body = quests.map(q => `${q.enabled === false ? "§cOFF" : "§aON"} §8${q.id}§7 -> §f${q.title} §8[${getGroupLabel(q.branch)}]`).join("\n") || "§7No hay quests."
  const form = new MessageFormData()
    .title("§l§bIDs / prerequisitos")
    .body(`${body}\n\n§7Puedes usar un solo prerequisito o multiples. En el campo multiple escribe IDs separados por coma, o usa el boton Requisitos multiples en quests custom.`)
    .button1("§aVolver")
    .button2("§cCerrar")
  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return
  if (res.selection === 0) return openAdminMain(player)
}


async function openAdminGroups(player) {
  const groups = getQuestGroups()
  const form = new ActionFormData()
    .title("§l§dGrupos de quests")
    .body("§7Edita categorias visuales. Las quests guardan el ID del grupo, por eso puedes cambiar nombre/icono sin romperlas.")
    .button("§aCrear grupo", "textures/items/book_writable")
  groups.forEach(group => form.button(`§e${group.label}\n§8${group.id}${groupIsDefault(group.id) ? " | Base" : " | Custom"}`, group.icon))
  form.button("§cVolver", "textures/ui/arrow_left")
  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return
  if (res.selection === 0) return openAdminGroupEdit(player)
  const index = res.selection - 1
  if (index >= 0 && index < groups.length) return openAdminGroupActions(player, groups[index])
  return openAdminMain(player)
}

async function openAdminGroupActions(player, group) {
  const questsUsing = getAllQuests().filter(q => (getQuestGroup(q.branch)?.id ?? q.branch) === group.id)
  const form = new ActionFormData()
    .title(`§l§d${group.label}`)
    .body([
      `§7ID: §8${group.id}`,
      `§7Icono: §f${group.icon}`,
      `§7Tipo: §f${groupIsDefault(group.id) ? "Grupo base editable" : "Grupo custom"}`,
      `§7Quests usando este grupo: §f${questsUsing.length}`
    ].join("\n"))
    .button("§eEditar nombre/icono", "textures/items/name_tag")
  if (!groupIsDefault(group.id)) form.button("§cEliminar grupo", "textures/items/lava_bucket")
  form.button("§7Volver", "textures/ui/arrow_left")
  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return
  if (res.selection === 0) return openAdminGroupEdit(player, group)
  if (!groupIsDefault(group.id) && res.selection === 1) return deleteQuestGroup(player, group)
  return openAdminGroups(player)
}

async function openAdminGroupEdit(player, group = undefined) {
  const isEdit = !!group
  const form = new ModalFormData()
    .title(isEdit ? "§l§eEditar grupo" : "§l§aCrear grupo")
  if (!isEdit) form.textField("ID interno del grupo", "especiales", { defaultValue: "" })
  form.textField("Nombre visible", "Especiales", { defaultValue: group?.label ?? "" })
    .textField("Icono / texture path", "textures/items/nether_star", { defaultValue: group?.icon ?? "textures/items/nether_star" })
  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return openAdminGroups(player)
  const values = res.formValues
  const id = isEdit ? group.id : sanitizeId(values[0])
  const label = `${isEdit ? values[0] : values[1]}`.trim()
  const icon = `${isEdit ? values[1] : values[2]}`.trim() || "textures/items/book_written"
  if (!id || !label) return player.sendMessage("§cEl grupo necesita ID y nombre valido.")
  const groups = getQuestGroups()
  if (!isEdit && groups.some(g => g.id === id)) return player.sendMessage("§cYa existe un grupo con ese ID.")
  const index = groups.findIndex(g => g.id === id)
  if (index >= 0) groups[index] = { ...groups[index], label, icon }
  else groups.push({ id, label, icon, index: groups.length })
  saveQuestGroups(groups)
  player.sendMessage(`§aGrupo guardado: §f${label} §8(${id})`)
  return openAdminGroups(player)
}

async function deleteQuestGroup(player, group) {
  const questsUsing = getAllQuests().filter(q => (getQuestGroup(q.branch)?.id ?? q.branch) === group.id)
  if (questsUsing.length) return player.sendMessage("§cNo puedes eliminar este grupo porque hay quests usandolo. Mueve o edita esas quests primero.")
  const form = new MessageFormData()
    .title("§l§cEliminar grupo")
    .body(`§cEliminar grupo custom: §f${group.label}\n§8${group.id}`)
    .button1("§cEliminar")
    .button2("§aCancelar")
  const res = await ForceOpen(player, form)
  if (!res || res.canceled || res.selection !== 0) return openAdminGroups(player)
  saveQuestGroups(getQuestGroups().filter(g => g.id !== group.id))
  player.sendMessage(`§cGrupo eliminado: §f${group.label}`)
  return openAdminGroups(player)
}

function normalizeSpecialPickaxeConfig(config, index = 0) {
  const base = PICKAXE_BASES.some(p => p.id === config?.baseItemId) ? config.baseItemId : "minecraft:diamond_pickaxe"
  const id = sanitizeId(config?.id || config?.name || `pico_3x3_${index}`) || `pico_3x3_${index}`
  return {
    id,
    name: `${config?.name || `${SPECIAL_PICKAXE_NAME_PREFIX}Pico Especial 3x3`}`,
    baseItemId: base,
    requiredRank: `${config?.requiredRank ?? ""}`.trim(),
    requiredQuest: `${config?.requiredQuest ?? ""}`.trim(),
    enabled: config?.enabled === false ? false : true,
    unbreakable: config?.unbreakable === true,
    enchantments: Array.isArray(config?.enchantments) ? config.enchantments.map(e => ({ id: normalizeEnchantId(e.id), level: Math.max(1, Math.floor(Number(e.level ?? 1))) })).filter(e => e.id) : []
  }
}

function getSpecialPickaxes() {
  const raw = safeParse(world.getDynamicProperty(SPECIAL_PICKAXES_KEY), null)
  const source = Array.isArray(raw?.pickaxes) ? raw.pickaxes : DEFAULT_SPECIAL_PICKAXES
  return source.map(normalizeSpecialPickaxeConfig)
}

function saveSpecialPickaxes(pickaxes) {
  world.setDynamicProperty(SPECIAL_PICKAXES_KEY, JSON.stringify({ pickaxes: pickaxes.map(normalizeSpecialPickaxeConfig) }))
}

function getSpecialPickaxe(id) {
  return getSpecialPickaxes().find(p => p.id === id)
}

function getSpecialPickaxeLore(config) {
  const access = []
  if (config.requiredRank) access.push(`Rango: ${config.requiredRank}`)
  if (config.requiredQuest) access.push(`Quest: ${getQuest(config.requiredQuest)?.title ?? config.requiredQuest}`)
  if (!access.length) access.push("Libre")
  const lore = [
    `${SPECIAL_PICKAXE_MARKER}${config.id}`,
    "§7Habilidad: §brompe 3x3",
    `§7Acceso: §e${access.join(" §7o §e")}`
  ]
  if (config.unbreakable) lore.push("§dIrrompible")
  lore.push("§8No borres esta descripcion.")
  return lore
}

function setItemLore(stack, lore) {
  try { stack.setLore(lore); return true } catch {}
  try { stack.setLore?.(lore); return true } catch {}
  return false
}

function getItemLore(stack) {
  try { return stack.getLore?.() ?? [] } catch { return [] }
}

function getSpecialPickaxeIdFromItem(stack) {
  if (!stack || !PICKAXE_BASES.some(p => p.id === stack.typeId)) return ""
  const lore = getItemLore(stack)
  const markerLine = lore.find(line => `${line}`.startsWith(SPECIAL_PICKAXE_MARKER))
  if (!markerLine) return ""
  return markerLine.slice(SPECIAL_PICKAXE_MARKER.length).trim()
}

function createSpecialPickaxeItem(config) {
  const clean = normalizeSpecialPickaxeConfig(config)
  const stack = new ItemStack(clean.baseItemId, 1)
  stack.nameTag = clean.name
  setItemLore(stack, getSpecialPickaxeLore(clean))
  applyEnchantments(stack, clean.enchantments)
  return stack
}

function playerCompletedQuest(player, questId) {
  if (!questId) return true
  try { return getState(player).completed.includes(questId) } catch { return false }
}

function playerCanUseSpecialPickaxe(player, config) {
  if (!config || config.enabled === false) return false
  if (!config.requiredRank && !config.requiredQuest) return true
  if (config.requiredRank && playerHasRankRequirement(player, config.requiredRank)) return true
  if (config.requiredQuest && playerCompletedQuest(player, config.requiredQuest)) return true
  return false
}

function getSpecialPickaxeAccessText(config) {
  const parts = []
  if (config.requiredRank) parts.push(`rango §e${config.requiredRank}§7`)
  if (config.requiredQuest) parts.push(`quest §e${getQuest(config.requiredQuest)?.title ?? config.requiredQuest}§7`)
  return parts.length ? parts.join(" o ") : "sin restriccion"
}

async function openAdminPickaxes(player) {
  const pickaxes = getSpecialPickaxes()
  const form = new ActionFormData()
    .title("§l§bPicos especiales 3x3")
    .body("§7Crea picos basados en picos normales. Uso permitido por rango o por quest completada. Rompen maximo 8 bloques extra por accion.")
    .button("§aCrear pico 3x3", "textures/items/book_writable")
    .button("§6Dar pico a jugador", "textures/items/diamond_pickaxe")
  pickaxes.forEach(p => form.button(`${p.enabled ? "§aON" : "§cOFF"} §e${stripColor(p.name)}\n§8${p.baseItemId} | ${getSpecialPickaxeAccessText(p)}`, PICKAXE_BASES.find(b => b.id === p.baseItemId)?.icon ?? "textures/items/diamond_pickaxe"))
  form.button("§cVolver", "textures/ui/arrow_left")
  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return
  if (res.selection === 0) return openAdminPickaxeEdit(player)
  if (res.selection === 1) return openAdminGivePickaxe(player)
  const index = res.selection - 2
  if (index >= 0 && index < pickaxes.length) return openAdminPickaxeActions(player, pickaxes[index])
  return openAdminMain(player)
}

async function openAdminPickaxeActions(player, config) {
  const form = new ActionFormData()
    .title(`§l§b${stripColor(config.name)}`)
    .body([
      `§7ID: §8${config.id}`,
      `§7Base: §f${config.baseItemId}`,
      `§7Estado: ${config.enabled ? "§aActivo" : "§cDesactivado"}`,
      `§7Irrompible: ${config.unbreakable ? "§a§lSI" : "§cNO"}`,
      `§7Acceso: §f${stripColor(getSpecialPickaxeAccessText(config))}`,
      `§7Encantos: §d${config.enchantments.length ? config.enchantments.map(e => `${getEnchantName(e.id)} ${e.level}`).join(", ") : "Ninguno"}`
    ].join("\n"))
    .button("§eEditar", "textures/items/name_tag")
    .button(config.enabled ? "§cDesactivar" : "§aActivar", config.enabled ? "textures/blocks/barrier" : "textures/ui/check")
    .button(config.unbreakable ? "§c§lQuitar Irrompible" : "§d§lHacer Irrompible", config.unbreakable ? "textures/items/lava_bucket" : "textures/items/nether_star")
    .button("§6Dar este pico", PICKAXE_BASES.find(b => b.id === config.baseItemId)?.icon ?? "textures/items/diamond_pickaxe")
    .button("§cEliminar", "textures/items/lava_bucket")
    .button("§7Volver", "textures/ui/arrow_left")
  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return
  if (res.selection === 0) return openAdminPickaxeEdit(player, config)
  if (res.selection === 1) {
    const list = getSpecialPickaxes()
    const i = list.findIndex(p => p.id === config.id)
    if (i >= 0) {
      list[i].enabled = !config.enabled
      saveSpecialPickaxes(list)
    }
    return openAdminPickaxes(player)
  }
  if (res.selection === 2) {
    const list = getSpecialPickaxes()
    const i = list.findIndex(p => p.id === config.id)
    if (i >= 0) {
      list[i].unbreakable = !config.unbreakable
      saveSpecialPickaxes(list)
      player.sendMessage(`§dIrrompible §f${list[i].unbreakable ? "§aACTIVADO" : "§cDESACTIVADO"}§f para §b${stripColor(list[i].name)}`)
      return openAdminPickaxeActions(player, list[i])
    }
    return openAdminPickaxes(player)
  }
  if (res.selection === 3) return openAdminGivePickaxe(player, config.id)
  if (res.selection === 4) return deleteSpecialPickaxe(player, config)
  return openAdminPickaxes(player)
}

function pickaxeToFormDefaults(config = {}) {
  return {
    id: config.id ?? "",
    name: config.name ?? "§bPico Especial 3x3",
    baseIndex: Math.max(0, PICKAXE_BASES.findIndex(p => p.id === config.baseItemId)),
    requiredRank: config.requiredRank ?? "",
    requiredQuest: config.requiredQuest ?? "",
    enchantments: config.enchantments?.map(e => `${e.id}:${e.level}`).join("+") ?? "efficiency:4+unbreaking:3",
    enabled: config.enabled !== false,
    unbreakable: config.unbreakable === true
  }
}

async function openAdminPickaxeEdit(player, config = undefined) {
  const d = pickaxeToFormDefaults(config)
  const questOptions = [{ id: "", label: "Ninguna" }, ...getAllQuests().map(q => ({ id: q.id, label: `${q.title} (${q.id})` }))]
  const questIndex = Math.max(0, questOptions.findIndex(q => q.id === d.requiredQuest))
  const form = new ModalFormData()
    .title(config ? "§l§eEditar pico 3x3" : "§l§aCrear pico 3x3")
    .textField("ID interno", "vip_diamond_3x3", { defaultValue: d.id })
    .textField("Nombre visible del pico", "§bPico Especial 3x3", { defaultValue: d.name })
    .dropdown("Pico base", PICKAXE_BASES.map(p => p.label), { defaultValueIndex: d.baseIndex })
    .textField("Rango requerido opcional. Si lo dejas vacio, se validara por quest si hay quest.", "vip", { defaultValue: d.requiredRank })
    .dropdown("Quest alternativa requerida", questOptions.map(q => q.label), { defaultValueIndex: questIndex })
    .textField("Encantamientos opcionales", "efficiency:4+unbreaking:3", { defaultValue: d.enchantments })
    .toggle("Activado", { defaultValue: d.enabled })
    .toggle("§dIrrompible (no pierde durabilidad)", { defaultValue: d.unbreakable })
  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return openAdminPickaxes(player)
  const [rawId, name, baseIndex, requiredRank, questIndexValue, enchantmentsRaw, enabled, unbreakable] = res.formValues
  const id = config?.id ?? sanitizeId(rawId)
  if (!id) return player.sendMessage("§cEl pico necesita un ID valido.")
  const list = getSpecialPickaxes()
  if (!config && list.some(p => p.id === id)) return player.sendMessage("§cYa existe un pico con ese ID.")
  const edited = normalizeSpecialPickaxeConfig({
    id,
    name,
    baseItemId: PICKAXE_BASES[baseIndex]?.id ?? "minecraft:diamond_pickaxe",
    requiredRank,
    requiredQuest: questOptions[questIndexValue]?.id ?? "",
    enchantments: parseEnchantments(enchantmentsRaw),
    enabled,
    unbreakable
  })
  const index = list.findIndex(p => p.id === id)
  if (index >= 0) list[index] = edited
  else list.push(edited)
  saveSpecialPickaxes(list)
  player.sendMessage(`§aPico especial guardado: §f${stripColor(edited.name)}`)
  return openAdminPickaxeActions(player, edited)
}

async function openAdminGivePickaxe(player, forcedId = "") {
  const pickaxes = getSpecialPickaxes().filter(p => p.enabled !== false)
  if (!pickaxes.length) return player.sendMessage("§cNo hay picos especiales activos.")
  const players = world.getAllPlayers().filter(p => p && p.isValid)
  const forcedIndex = Math.max(0, pickaxes.findIndex(p => p.id === forcedId))
  const form = new ModalFormData()
    .title("§l§6Dar pico especial")
    .dropdown("Pico", pickaxes.map(p => `${stripColor(p.name)} (${p.id})`), { defaultValueIndex: forcedIndex })
    .dropdown("Jugador", players.map(p => p.name), { defaultValueIndex: Math.max(0, players.findIndex(p => p.name === player.name)) })
  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return openAdminPickaxes(player)
  const config = pickaxes[res.formValues[0]]
  const target = players[res.formValues[1]]
  if (!config || !target) return player.sendMessage("§cSeleccion invalida.")
  giveSpecialPickaxe(target, config)
  player.sendMessage(`§aEntregaste §f${stripColor(config.name)} §aa §e${target.name}§a.`)
  if (target.name !== player.name) target.sendMessage(`§aRecibiste un pico especial: §f${stripColor(config.name)}§a.`)
  return openAdminPickaxes(player)
}

function giveSpecialPickaxeReward(player, rewardItem) {
  const pickaxeId = getSpecialPickaxeRewardId(rewardItem)
  const config = getSpecialPickaxe(pickaxeId)
  if (!config) {
    player.sendMessage(`§cNo se pudo entregar el pico especial. No existe el ID: §f${pickaxeId}§c.`)
    console.warn(`[QuestSystem] Recompensa de pico especial inexistente: ${pickaxeId}`)
    return false
  }
  if (config.enabled === false) {
    player.sendMessage(`§cNo se pudo entregar el pico especial §f${stripColor(config.name)}§c porque esta desactivado.`)
    return false
  }
  let ok = true
  const amount = Math.max(1, Math.floor(Number(rewardItem?.amount ?? 1)))
  for (let i = 0; i < amount; i++) ok = giveSpecialPickaxe(player, config) && ok
  return ok
}

function giveSpecialPickaxe(player, config) {
  const stack = createSpecialPickaxeItem(config)
  const inv = player.getComponent("minecraft:inventory")?.container
  if (!inv) return false
  const leftover = inv.addItem(stack)
  if (leftover) player.dimension.spawnItem(leftover, player.location)
  playSound(player, ["random.orb", "note.pling"])
  return true
}

async function deleteSpecialPickaxe(player, config) {
  const form = new MessageFormData()
    .title("§l§cEliminar pico especial")
    .body(`§cEliminar configuracion:\n§f${stripColor(config.name)}\n§8${config.id}\n\n§eLos picos ya entregados dejaran de funcionar si se elimina esta configuracion.`)
    .button1("§cEliminar")
    .button2("§aCancelar")
  const res = await ForceOpen(player, form)
  if (!res || res.canceled || res.selection !== 0) return openAdminPickaxeActions(player, config)
  saveSpecialPickaxes(getSpecialPickaxes().filter(p => p.id !== config.id))
  player.sendMessage(`§cPico especial eliminado: §f${stripColor(config.name)}`)
  return openAdminPickaxes(player)
}

const specialBreakCache = new Map()
const specialWarnCooldown = new Map()

function getCurrentTick() {
  try { return typeof system.currentTick === "number" ? system.currentTick : Math.floor(Date.now() / 50) } catch { return Math.floor(Date.now() / 50) }
}

function warnSpecialPickaxe(player, message) {
  const key = player.id ?? player.name
  const last = specialWarnCooldown.get(key) ?? 0
  if (Date.now() - last < SPECIAL_PICKAXE_WARN_MS) return
  specialWarnCooldown.set(key, Date.now())
  player.sendMessage(message)
  try { player.onScreenDisplay.setActionBar(stripColor(message)) } catch {}
  playSound(player, ["note.bass", "random.break"])
}

function getMinePlaneOffsets(player) {
  let dir = { x: 0, y: 0, z: 1 }
  try { dir = player.getViewDirection() } catch {}
  const ax = Math.abs(dir.x), ay = Math.abs(dir.y), az = Math.abs(dir.z)
  const offsets = []
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    if (a === 0 && b === 0) continue
    if (ay >= ax && ay >= az) offsets.push({ x: a, y: 0, z: b })
    else if (ax >= az) offsets.push({ x: 0, y: a, z: b })
    else offsets.push({ x: a, y: b, z: 0 })
  }
  return offsets
}

function canBreakExtraBlock(player, block) {
  if (!block) return false
  const typeId = block.typeId
  if (!typeId || SPECIAL_BLOCK_DENYLIST.has(typeId)) return false
  if (typeId.includes("shulker_box") || typeId.includes("command_block")) return false
  try {
    const land = Land.testLand(block.location, block.dimension ?? player.dimension)
    if (land.isInside && !player.isAdmin?.()) {
      if (land.owner === player.name || land.invites?.includes(player.name)) return true
      if (land.setting?.breaking === true) return true
      return false
    }
  } catch {}
  return true
}

function sameLocation(a, b) {
  return a && b && Math.floor(a.x) === Math.floor(b.x) && Math.floor(a.y) === Math.floor(b.y) && Math.floor(a.z) === Math.floor(b.z)
}

function damageHeldSpecialPickaxe(player, damage, config) {
  try {
    const inv = player.getComponent("minecraft:inventory")?.container
    const slot = player.selectedSlotIndex ?? player.selectedSlot ?? 0
    const stack = inv?.getItem(slot)
    if (!stack || !getSpecialPickaxeIdFromItem(stack)) return
    const durability = stack.getComponent("minecraft:durability") ?? stack.getComponent("durability")
    if (!durability || typeof durability.damage !== "number") return
    if (config?.unbreakable) {
      // Reparar completamente: el pico nunca pierde durabilidad
      if (durability.damage !== 0) {
        durability.damage = 0
        inv.setItem(slot, stack)
      }
      return
    }
    if (!damage) return
    durability.damage += damage
    if (durability.damage >= durability.maxDurability) {
      inv.setItem(slot, undefined)
      playSound(player, ["random.break"])
    } else {
      inv.setItem(slot, stack)
    }
  } catch {}
}

function getHeldStack(player) {
  try {
    const inv = player.getComponent("minecraft:inventory")?.container
    const slot = player.selectedSlotIndex ?? player.selectedSlot ?? 0
    return inv?.getItem(slot)
  } catch {
    return undefined
  }
}

function getToolEnchantLevel(stack, enchantId, config = undefined) {
  const cleanId = normalizeEnchantId(enchantId)

  try {
    const enchantable = stack?.getComponent("minecraft:enchantable") ?? stack?.getComponent("enchantable")
    const type = getEnchantmentType(cleanId)
    const enchant = type ? enchantable?.getEnchantment?.(type) : undefined
    if (enchant?.level) return Number(enchant.level)

    const all = enchantable?.getEnchantments?.() ?? []
    for (const e of all) {
      const id = normalizeEnchantId(e.type?.id ?? e.id ?? e.type)
      if (id === cleanId || id === `minecraft:${cleanId}`) return Number(e.level ?? 0)
    }
  } catch {}

  // Fallback: si la API no permite leer encantamientos del ItemStack,
  // usa los encantamientos guardados en la configuración del pico especial.
  const fromConfig = config?.enchantments?.find(e => {
    const id = normalizeEnchantId(e.id)
    return id === cleanId || id === `minecraft:${cleanId}`
  })

  return Number(fromConfig?.level ?? 0)
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

function getFortuneMultiplier(level) {
  const fortune = Math.max(0, Math.floor(Number(level ?? 0)))
  if (fortune <= 0) return 1

  // Aproximación vanilla: para Fortune, el multiplicador mínimo sigue siendo x1.
  return Math.max(1, randomInt(0, fortune + 1))
}

const SPECIAL_PICKAXE_ORE_DROPS = {
  "minecraft:coal_ore": { item: "minecraft:coal", min: 1, max: 1, fortune: true },
  "minecraft:deepslate_coal_ore": { item: "minecraft:coal", min: 1, max: 1, fortune: true },

  "minecraft:diamond_ore": { item: "minecraft:diamond", min: 1, max: 1, fortune: true },
  "minecraft:deepslate_diamond_ore": { item: "minecraft:diamond", min: 1, max: 1, fortune: true },

  "minecraft:emerald_ore": { item: "minecraft:emerald", min: 1, max: 1, fortune: true },
  "minecraft:deepslate_emerald_ore": { item: "minecraft:emerald", min: 1, max: 1, fortune: true },

  "minecraft:lapis_ore": { item: "minecraft:lapis_lazuli", min: 4, max: 9, fortune: true },
  "minecraft:deepslate_lapis_ore": { item: "minecraft:lapis_lazuli", min: 4, max: 9, fortune: true },

  "minecraft:redstone_ore": { item: "minecraft:redstone", min: 4, max: 5, fortune: true },
  "minecraft:deepslate_redstone_ore": { item: "minecraft:redstone", min: 4, max: 5, fortune: true },

  "minecraft:iron_ore": { item: "minecraft:raw_iron", min: 1, max: 1, fortune: true },
  "minecraft:deepslate_iron_ore": { item: "minecraft:raw_iron", min: 1, max: 1, fortune: true },

  "minecraft:gold_ore": { item: "minecraft:raw_gold", min: 1, max: 1, fortune: true },
  "minecraft:deepslate_gold_ore": { item: "minecraft:raw_gold", min: 1, max: 1, fortune: true },

  "minecraft:copper_ore": { item: "minecraft:raw_copper", min: 2, max: 5, fortune: true },
  "minecraft:deepslate_copper_ore": { item: "minecraft:raw_copper", min: 2, max: 5, fortune: true },

  "minecraft:nether_quartz_ore": { item: "minecraft:quartz", min: 1, max: 1, fortune: true },
  "minecraft:nether_gold_ore": { item: "minecraft:gold_nugget", min: 2, max: 6, fortune: true }
}

function spawnItemAmount(dimension, typeId, amount, location) {
  let left = Math.max(1, Math.floor(Number(amount ?? 1)))

  while (left > 0) {
    const stackAmount = Math.min(left, 64)
    const stack = new ItemStack(typeId, stackAmount)
    dimension.spawnItem(stack, {
      x: location.x + 0.5,
      y: location.y + 0.5,
      z: location.z + 0.5
    })
    left -= stackAmount
  }
}

function setExtraBlockToAir(dimension, loc) {
  const x = Math.floor(loc.x)
  const y = Math.floor(loc.y)
  const z = Math.floor(loc.z)
  const command = `setblock ${x} ${y} ${z} minecraft:air`

  try {
    if (typeof dimension.runCommandAsync === "function") dimension.runCommandAsync(command).catch(() => {})
    else dimension.runCommand(command)
  } catch {}
}

function breakExtraBlockWithFortune(player, block, loc, heldStack, config) {
  const typeId = block.typeId
  const silkTouch = getToolEnchantLevel(heldStack, "silk_touch", config)
  const fortune = getToolEnchantLevel(heldStack, "fortune", config)
  const oreDrop = SPECIAL_PICKAXE_ORE_DROPS[typeId]

  // Silk Touch tiene prioridad sobre Fortune.
  if (silkTouch > 0 && oreDrop) {
    setExtraBlockToAir(player.dimension, loc)
    spawnItemAmount(player.dimension, typeId, 1, loc)
    return true
  }

  // Si es mineral conocido y el pico tiene Fortune, calculamos los drops aquí.
  // Así los bloques extra del 3x3 también respetan el encantamiento.
  if (oreDrop && fortune > 0) {
    const baseAmount = randomInt(oreDrop.min, oreDrop.max)
    const multiplier = oreDrop.fortune ? getFortuneMultiplier(fortune) : 1
    const finalAmount = baseAmount * multiplier

    setExtraBlockToAir(player.dimension, loc)
    spawnItemAmount(player.dimension, oreDrop.item, finalAmount, loc)
    return true
  }

  // Para bloques normales mantenemos el comportamiento original.
  try {
    const x = Math.floor(loc.x)
    const y = Math.floor(loc.y)
    const z = Math.floor(loc.z)
    const command = `setblock ${x} ${y} ${z} minecraft:air destroy`
    if (typeof player.dimension.runCommandAsync === "function") player.dimension.runCommandAsync(command).catch(() => {})
    else player.dimension.runCommand(command)
    return true
  } catch {
    return false
  }
}

function breakSpecial3x3(player, cache) {
  if (!cache || !player?.isValid) return

  const config = getSpecialPickaxe(cache.pickaxeId)
  if (!playerCanUseSpecialPickaxe(player, config)) return

  const heldStack = getHeldStack(player)
  const offsets = cache.offsets ?? []
  let broken = 0

  for (const offset of offsets) {
    if (broken >= SPECIAL_PICKAXE_MAX_EXTRA_BLOCKS) break

    const loc = {
      x: cache.location.x + offset.x,
      y: cache.location.y + offset.y,
      z: cache.location.z + offset.z
    }

    let block
    try {
      block = player.dimension.getBlock(loc)
    } catch {
      continue
    }

    if (!canBreakExtraBlock(player, block)) continue

    const typeId = block.typeId

    try {
      const ok = breakExtraBlockWithFortune(player, block, loc, heldStack, config)
      if (!ok) continue

      updateCountQuest(player, "break_block", typeId, 1)
      broken++
    } catch {}
  }

  // Si es irrompible, repara por completo (incluido el daño del bloque central);
  // si no, aplica el daño extra por los bloques rotos en 3x3.
  damageHeldSpecialPickaxe(player, broken, config)

  if (broken > 0) {
    try { player.onScreenDisplay.setActionBar(`§bPico 3x3: §f${broken + 1} bloques`) } catch {}
  }
}

function initSpecialPickaxes() {
  world.beforeEvents.playerBreakBlock.subscribe((event) => {
    if (event.cancel) return
    const player = event.player
    const item = event.itemStack ?? (() => {
      try {
        const inv = player?.getComponent("minecraft:inventory")?.container
        const slot = player?.selectedSlotIndex ?? player?.selectedSlot ?? 0
        return inv?.getItem(slot)
      } catch { return undefined }
    })()
    if (!player || !item) return
    const pickaxeId = getSpecialPickaxeIdFromItem(item)
    if (!pickaxeId) return
    const config = getSpecialPickaxe(pickaxeId)
    if (!config || config.enabled === false) {
      event.cancel = true
      return warnSpecialPickaxe(player, "§cEste pico especial ya no esta activo.")
    }
    if (!playerCanUseSpecialPickaxe(player, config)) {
      event.cancel = true
      return warnSpecialPickaxe(player, `§cNo puedes usar este pico 3x3. Necesitas ${getSpecialPickaxeAccessText(config)}.`)
    }
    const location = { ...event.block.location }
    specialBreakCache.set(player.id ?? player.name, {
      pickaxeId,
      tick: getCurrentTick(),
      dimensionId: player.dimension.id,
      location,
      offsets: getMinePlaneOffsets(player)
    })
  })

  world.afterEvents.playerBreakBlock.subscribe((event) => {
    const player = event.player
    if (!player) return
    const key = player.id ?? player.name
    const cache = specialBreakCache.get(key)
    if (!cache) return
    if (cache.dimensionId !== player.dimension.id || getCurrentTick() - cache.tick > SPECIAL_PICKAXE_BREAK_CACHE_TICKS) {
      specialBreakCache.delete(key)
      return
    }
    const loc = event.block?.location ?? cache.location
    if (!sameLocation(cache.location, loc)) return
    specialBreakCache.delete(key)
    system.run(() => breakSpecial3x3(player, cache))
  })
}

async function openAdminTemplates(player) {
  const templates = [
    {
      id: "shop_diamonds_5",
      title: "Comprar 5 diamantes",
      description: "Compra 5 diamantes usando !shop.",
      branch: "Comercio",
      icon: "textures/items/diamond",
      type: "shop_buy",
      targets: ["minecraft:diamond"],
      goal: 5,
      rewards: { money: 250, items: [{ typeId: "minecraft:emerald", amount: 2 }] }
    },
    {
      id: "combat_sword_reward",
      title: "Cazador con recompensa encantada",
      description: "Elimina 10 zombies y reclama una espada encantada.",
      branch: "Combate",
      icon: "textures/items/diamond_sword",
      type: "kill_entity",
      targets: ["minecraft:zombie"],
      goal: 10,
      rewards: { money: 300, items: [{ typeId: "minecraft:diamond_sword", amount: 1, enchantments: [{ id: "sharpness", level: 5 }] }] }
    },
    {
      id: "mine_progressive_100",
      title: "Minero progresivo 100",
      description: "Rompe 100 bloques de piedra.",
      branch: "Mineria",
      icon: "textures/items/iron_pickaxe",
      type: "break_block",
      targets: ["minecraft:stone"],
      goal: 100,
      rewards: { money: 50 }
    }
  ]

  const form = new ActionFormData()
    .title("§l§6Plantillas rapidas")
    .body("§7Elige una plantilla. Se abrira el editor para que cambies nombre, premio, tiempo o requisito antes de guardarla.")
  templates.forEach(t => form.button(`§e${t.title}\n§8${t.branch}`, t.icon ?? getIconForType(t.type)))
  form.button("§cVolver", "textures/ui/arrow_left")
  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return
  if (res.selection >= templates.length) return openAdminMain(player)
  const copy = JSON.parse(JSON.stringify(templates[res.selection]))
  copy.id = sanitizeId(`${copy.id}_${Date.now() % 100000}`)
  return openAdminCreate(player, questToFormDefaults(copy))
}

async function openAdminCreate(player, defaults = undefined) {
  const form = buildVisualQuestForm("§l§aCrear quest", defaults)
  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return openAdminMain(player)
  const quest = buildVisualQuestFromForm(res.formValues, player)
  if (!quest.id) return player.sendMessage("§cLa quest necesita un ID valido.")
  if (getQuest(quest.id)) return player.sendMessage("§cYa existe una quest con ese ID. Usa otro ID.")
  const quests = getCustomQuests()
  quests.push(quest)
  saveCustomQuests(quests)
  player.sendMessage(`§aQuest creada: §f${quest.title} §8(${quest.id})`)
  playSound(player, ["random.orb", "note.pling"])
  return openAdminQuestActions(player, getQuest(quest.id))
}

async function openAdminQuestList(player) {
  const quests = getAllQuests().sort((a, b) => `${a.branch}${a.title}`.localeCompare(`${b.branch}${b.title}`))
  const form = new ActionFormData()
    .title("§l§eAdministrar quests")
    .body("§7Selecciona una quest. Las quests base se pueden activar/desactivar y duplicar. Las custom se pueden editar y borrar.")
  quests.forEach(q => form.button(`${q.enabled === false ? "§cOFF" : "§aON"} §e${q.title}\n§8${q.branch} | ${q.source === "custom" ? "Custom" : "Base"}`, q.enabled === false ? "textures/blocks/barrier" : (q.icon ?? getIconForType(q.type))))
  form.button("§cVolver", "textures/ui/arrow_left")
  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return
  if (res.selection < quests.length) return openAdminQuestActions(player, quests[res.selection])
  return openAdminMain(player)
}

async function openAdminQuestActions(player, quest) {
  if (!quest) return openAdminQuestList(player)
  const form = new ActionFormData()
    .title(`§l§e${quest.title}`)
    .body([
      `§7ID: §8${quest.id}`,
      `§7Origen: §f${quest.source === "custom" ? "Creada desde panel" : "Quest base"}`,
      `§7Estado: ${quest.enabled === false ? "§cDesactivada" : "§aActivada"}`,
      `§7Grupo: §f${getGroupLabel(quest.branch, player)}`,
      `§7Tipo: §f${getTypeLabel(quest.type, player)}`,
      `§7Objetivo: §f${targetNamesToString(quest)} §8x${quest.goal}`,
      `§7Recompensa: §r${getRewardText(quest)}`,
      `§7Requisitos: §f${getRequirementText(quest)}`,
      `§7Solo rango: ${isRankQuest(quest) ? `§cSi §8(${getQuestRequiredRank(quest)})` : "§aNo"}`,
      `§7Tiene encantados: ${rewardsHaveEnchantments(quest.rewards) ? "§dSi" : "§7No"}`
    ].join("\n"))
    .button("§bVer detalles", "textures/items/paper")
    .button(quest.enabled === false ? "§aActivar" : "§cDesactivar", quest.enabled === false ? "textures/ui/check" : "textures/blocks/barrier")
    .button("§dDuplicar como custom", "textures/items/book_writable")
  if (quest.source === "custom") {
    form.button("§eEditar", "textures/items/name_tag")
    form.button("§bRequisitos multiples", "textures/items/paper")
    form.button("§cEliminar", "textures/items/lava_bucket")
  }
  form.button("§7Volver", "textures/ui/arrow_left")

  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return
  if (res.selection === 0) return openAdminQuestDetails(player, quest)
  if (res.selection === 1) return toggleQuest(player, quest)
  if (res.selection === 2) return duplicateQuest(player, quest)
  if (quest.source === "custom" && res.selection === 3) return openAdminEdit(player, quest)
  if (quest.source === "custom" && res.selection === 4) return openAdminRequirements(player, quest)
  if (quest.source === "custom" && res.selection === 5) return confirmDeleteQuest(player, quest)
  return openAdminQuestList(player)
}

async function openAdminRequirements(player, quest) {
  const raw = getRawCustomQuest(quest.id)
  if (!raw) return player.sendMessage("§cSolo puedes cambiar requisitos multiples en quests custom. Duplica esta quest primero.")
  const options = getAllQuests().filter(q => q.id !== quest.id)
  if (!options.length) return player.sendMessage("§cNo hay otras quests disponibles para usar como requisito.")
  const current = new Set(getRequiredQuests(raw))
  const form = new ModalFormData()
    .title("§l§bRequisitos multiples")
  options.forEach(q => form.toggle(`${q.title} (${q.id})`, { defaultValue: current.has(q.id) }))
  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return openAdminQuestActions(player, quest)
  const selected = options.filter((_, index) => !!res.formValues[index]).map(q => q.id)
  const quests = getCustomQuests()
  const idx = quests.findIndex(q => q.id === quest.id)
  if (idx < 0) return player.sendMessage("§cNo encontre esa quest custom.")
  applyRequirementFields(quests[idx], selected)
  saveCustomQuests(quests)
  const updated = getQuest(quest.id)
  player.sendMessage(`§aRequisitos actualizados: §f${getRequirementText(updated)}`)
  return openAdminQuestActions(player, updated)
}

async function openAdminQuestDetails(player, quest) {
  const body = [
    `§7ID: §8${quest.id}`,
    `§7Titulo: §f${quest.title}`,
    `§7Grupo: §f${getGroupLabel(quest.branch, player)}`,
    `§7Icono: §f${quest.icon ?? getIconForType(quest.type)}`,
    `§7Tipo: §f${getTypeLabel(quest.type, player)}`,
    `§7Descripcion: §f${quest.description}`,
    `§7Objetivo visible: §f${targetNamesToString(quest)}`,
    `§7Objetivo tecnico: §8${targetsToString(quest)}`,
    `§7Cantidad: §f${quest.goal}`,
    `§7Recompensa: §r${getRewardText(quest)}`,
    `§7Tiempo: §f${quest.timeLimitSeconds ? formatTime(quest.timeLimitSeconds * 1000) : "Ilimitada"}`,
    `§7Requiere quests: §f${getRequirementText(quest)}`,
    `§7Quest de rango: ${isRankQuest(quest) ? `§cSi §7| §e${getQuestRequiredRank(quest)}` : "§aNo"}`,
    `§7Recompensas encantadas: ${rewardsHaveEnchantments(quest.rewards) ? "§dSi" : "§7No"}`,
    `§7Repetible: §f${quest.repeatable ? "Si" : "No"}`
  ].join("\n")
  const form = new MessageFormData()
    .title("§l§bDetalles quest")
    .body(body)
    .button1("§aVolver")
    .button2("§cCerrar")
  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return
  if (res.selection === 0) return openAdminQuestActions(player, quest)
}

async function toggleQuest(player, quest) {
  if (quest.source === "custom") {
    const quests = getCustomQuests()
    const index = quests.findIndex(q => q.id === quest.id)
    if (index >= 0) {
      quests[index].enabled = quest.enabled === false
      saveCustomQuests(quests)
    }
  } else {
    const state = getAdminState()
    const disabled = state.disabledStatic.includes(quest.id)
    if (disabled) state.disabledStatic = state.disabledStatic.filter(id => id !== quest.id)
    else state.disabledStatic.push(quest.id)
    saveAdminState(state)
  }
  const updated = getQuest(quest.id)
  player.sendMessage(`${updated.enabled === false ? "§cDesactivada" : "§aActivada"}: §f${updated.title}`)
  return openAdminQuestActions(player, updated)
}

async function duplicateQuest(player, quest) {
  const copy = JSON.parse(JSON.stringify(quest))
  delete copy.source
  copy.id = sanitizeId(`${quest.id}_copy_${Date.now() % 100000}`)
  copy.title = `${quest.title} Copia`
  copy.enabled = true
  const quests = getCustomQuests()
  quests.push(copy)
  saveCustomQuests(quests)
  player.sendMessage(`§aQuest duplicada como custom: §f${copy.id}`)
  return openAdminEdit(player, getQuest(copy.id))
}

async function openAdminEdit(player, quest) {
  const raw = getRawCustomQuest(quest.id)
  if (!raw) return player.sendMessage("§cSolo puedes editar quests creadas desde el panel. Duplica esta quest primero.")
  const form = buildVisualQuestForm(`§l§eEditar: ${quest.title}`, questToFormDefaults(quest))
  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return openAdminQuestActions(player, quest)
  const edited = buildVisualQuestFromForm(res.formValues, player, quest.id)
  const quests = getCustomQuests()
  const index = quests.findIndex(q => q.id === quest.id)
  if (index < 0) return player.sendMessage("§cNo encontre esa quest custom.")
  quests[index] = edited
  saveCustomQuests(quests)
  player.sendMessage(`§aQuest actualizada: §f${edited.title}`)
  return openAdminQuestActions(player, getQuest(edited.id))
}

async function confirmDeleteQuest(player, quest) {
  const form = new MessageFormData()
    .title("§l§cEliminar quest")
    .body(`§cVas a eliminar la quest custom:\n§f${quest.title}\n§8${quest.id}\n\n§eEsto no borra datos de jugadores offline. Si ya la completaron, su ID quedara en historial, pero no aparecera.`)
    .button1("§cEliminar")
    .button2("§aCancelar")
  const res = await ForceOpen(player, form)
  if (!res || res.canceled || res.selection !== 0) return openAdminQuestActions(player, quest)
  const quests = getCustomQuests().filter(q => q.id !== quest.id)
  saveCustomQuests(quests)
  player.sendMessage(`§cQuest eliminada: §f${quest.title}`)
  return openAdminQuestList(player)
}

function init(Server) {
  ServerRef = Server
  const migration = migrateCustomQuestStorageIfNeeded()
  if (migration.migrated) console.log(`[QuestSystem] Migradas ${migration.count} quests custom al almacenamiento dividido v6.`)
  initSpecialPickaxes()
  world.afterEvents.playerBreakBlock.subscribe((event) => {
    const player = event.player
    if (!player || !player.isValid) return
    const blockId = event.brokenBlockPermutation?.type?.id ?? event.brokenBlockPermutation?.typeId
    if (!blockId) return
    updateCountQuest(player, "break_block", blockId, 1)
  })

  try {
    world.afterEvents.entityDie.subscribe((event) => {
      const killer = event.damageSource?.damagingEntity
      if (!killer || killer.typeId !== "minecraft:player") return
      const entityId = event.deadEntity?.typeId
      if (!entityId) return
      updateCountQuest(killer, "kill_entity", entityId, 1)
    })
  } catch {}

  EventEmitter.on("mce-quest-sale", ({ playerName, itemId, amount }) => {
    const player = getPlayerByName(playerName)
    if (!player) return
    updateCountQuest(player, "sell_item", itemId ?? "any", Number(amount ?? 1))
  })

  EventEmitter.on("mce-quest-shop-buy", ({ playerName, itemId, amount }) => {
    const player = getPlayerByName(playerName)
    if (!player) return
    updateCountQuest(player, "shop_buy", itemId ?? "any", Number(amount ?? 1))
  })

  EventEmitter.on("mce-quest-auction-create", ({ playerName, itemId, amount }) => {
    const player = getPlayerByName(playerName)
    if (!player) return
    updateCountQuest(player, "auction_create", itemId ?? "any", Number(amount ?? 1))
  })

  EventEmitter.on("mce-quest-auction-buy", ({ playerName, itemId, amount }) => {
    const player = getPlayerByName(playerName)
    if (!player) return
    updateCountQuest(player, "auction_buy", itemId ?? "any", Number(amount ?? 1))
  })

  world.beforeEvents.itemUse.subscribe((event) => {
    const player = event.source
    const item = event.itemStack
    if (!player || !item || item.typeId !== "minecraft:compass") return
    if (item.nameTag !== QUEST_COMPASS_NAME) return
    event.cancel = true
    system.run(() => openMain(player))
  })

  system.afterEvents.scriptEventReceive.subscribe((event) => {
    if (event.id !== "mcequests:open") return
    const player = event.sourceEntity
    if (!player || player.typeId !== "minecraft:player") return
    system.run(() => openMain(player))
  })

  system.runInterval(() => {
    for (const player of world.getAllPlayers()) {
      if (!player || !player.isValid) continue
      updateExploreQuests(player)
      cleanExpired(player)
      warnTimedQuests(player)
    }
  }, 100)

  console.log("[QuestSystem] Sistema de misiones cargado con Quest Builder Pro v6 Storage Split.")
}

const QuestSystem = {
  init,
  openMain,
  openAdminMain,
  openAdminPlayerQuests,
  openRewards,
  openActive,
  openAvailable,
  giveQuestCompass,
  openAdminPickaxes,
  getAllQuests,
  getCustomQuests,
  getQuestStorageStats,
  migrateCustomQuestStorageIfNeeded,
  getQuestGroups,
  getSpecialPickaxes,
  giveSpecialPickaxe,
  playerCompletedQuest,
  quests: DEFAULT_QUESTS,
  questCompassName: QUEST_COMPASS_NAME
}

export default QuestSystem