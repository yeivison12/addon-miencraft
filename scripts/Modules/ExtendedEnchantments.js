import { world, system, EnchantmentTypes } from "@minecraft/server"

/**
 * Sistema de encantamientos extendidos.
 *
 * Permite a admins poner encantamientos por encima del limite vanilla
 * (ej: protection 7, sharpness 8, feather_falling 5, respiration 6).
 *
 * Estrategia:
 *  - Si nivel <= max vanilla: encantamiento normal nativo, sin marca.
 *  - Si nivel > max vanilla: el encantamiento nativo se ELIMINA del item
 *    (asi vanilla NO muestra "Afilado V") y en su lugar se pinta una linea
 *    de lore con el mismo estilo gris-cursiva nativo: "Afilado VIII".
 *    El efecto del encantamiento se aplica enteramente en runtime con el
 *    nivel real (sharpness, smite, knockback, fire aspect, power, punch,
 *    protection y variantes, feather falling, respiration, efficiency,
 *    thorns, depth strider, soul speed...).
 *
 * Formato de almacenamiento (linea oculta al final de la lore):
 *   §8MCE_EXT:protection=7,sharpness=8
 *
 * NOTA TECNICA: Bedrock no permite mostrar +X de daño superior al maximo
 * que vanilla calcula. El numero "+X de daño de ataque" en el tooltip
 * mostrara el daño base del arma (sin encantamiento nativo) porque hemos
 * borrado el encantamiento; el daño REAL al golpear es mayor porque lo
 * aplicamos por evento. Es la unica forma de mostrar "Afilado VIII"
 * limpio en el tooltip.
 */

const EXT_MARKER = "§8MCE_EXT:"
// Estilo de las lineas decorativas (gris cursiva, igual que los
// encantamientos nativos en Bedrock). Sin estrella, sin emoji.
const VISUAL_PREFIX = "§r§7§o"

const ENCHANT_DISPLAY_ES = {
  protection: "Protección",
  fire_protection: "Protección contra el fuego",
  blast_protection: "Protección contra explosiones",
  projectile_protection: "Protección contra proyectiles",
  feather_falling: "Caída de pluma",
  respiration: "Respiración",
  aqua_affinity: "Afinidad acuática",
  thorns: "Espinas",
  depth_strider: "Paso largo",
  frost_walker: "Paso gélido",
  binding_curse: "Maldición de vinculación",
  soul_speed: "Caminante de almas",
  swift_sneak: "Sigilo veloz",
  sharpness: "Afilado",
  smite: "Castigo",
  bane_of_arthropods: "Perdición de los artrópodos",
  knockback: "Empuje",
  fire_aspect: "Aspecto ígneo",
  looting: "Saqueo",
  sweeping: "Filo de barrido",
  efficiency: "Eficiencia",
  silk_touch: "Toque de seda",
  unbreaking: "Irrompibilidad",
  fortune: "Fortuna",
  power: "Poder",
  punch: "Golpe",
  flame: "Llama",
  infinity: "Infinidad",
  luck_of_the_sea: "Suerte del mar",
  lure: "Atracción",
  loyalty: "Lealtad",
  impaling: "Empalamiento",
  riptide: "Aguas agitadas",
  channeling: "Canalización",
  multishot: "Disparo múltiple",
  piercing: "Penetración",
  quick_charge: "Carga rápida",
  mending: "Reparación",
  vanishing_curse: "Maldición del desvanecimiento"
}

const ROMAN_TABLE = [
  [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"],
  [100, "C"], [90, "XC"], [50, "L"], [40, "XL"],
  [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]
]

function toRoman(num) {
  num = Math.floor(Number(num) || 0)
  if (num <= 0) return `${num}`
  if (num > 3999) return `${num}` // demasiado grande para romano
  let s = ""
  for (const [v, r] of ROMAN_TABLE) {
    while (num >= v) { s += r; num -= v }
  }
  return s
}

function normalizeEnchantId(value) {
  return `${value ?? ""}`.trim().toLowerCase()
    .replace(/^minecraft:/, "")
    .replace(/[\s\-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
}

function getEnchantDisplayName(id) {
  const normalized = normalizeEnchantId(id)
  if (ENCHANT_DISPLAY_ES[normalized]) return ENCHANT_DISPLAY_ES[normalized]
  return normalized.split("_").filter(Boolean).map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(" ")
}

function getEnchantmentType(id) {
  const normalized = normalizeEnchantId(id)
  try {
    const t = EnchantmentTypes.get(`minecraft:${normalized}`)
    if (t) return t
  } catch {}
  try {
    const t = EnchantmentTypes.get(normalized)
    if (t) return t
  } catch {}
  return undefined
}

function getNativeMaxLevel(id) {
  const t = getEnchantmentType(id)
  return t?.maxLevel ?? 0
}

function readLore(stack) {
  try { return stack.getLore?.() ?? [] } catch { return [] }
}

function writeLore(stack, lore) {
  try { stack.setLore(lore); return true } catch { return false }
}

function parseExtendedFromMarker(line) {
  const data = `${line}`.slice(EXT_MARKER.length)
  const map = {}
  if (!data) return map
  for (const piece of data.split(",")) {
    const [k, v] = piece.split("=")
    if (!k || v === undefined) continue
    const id = normalizeEnchantId(k)
    const lvl = parseInt(v, 10)
    if (id && Number.isFinite(lvl) && lvl > 0) map[id] = lvl
  }
  return map
}

function buildMarker(map) {
  const pairs = Object.entries(map)
    .filter(([, lvl]) => Number.isFinite(lvl) && lvl > 0)
    .map(([id, lvl]) => `${id}=${lvl}`)
  if (!pairs.length) return ""
  return `${EXT_MARKER}${pairs.join(",")}`
}

function getExtendedMap(stack) {
  if (!stack) return {}
  const lore = readLore(stack)
  const markerLine = lore.find(l => `${l}`.startsWith(EXT_MARKER))
  if (!markerLine) return {}
  return parseExtendedFromMarker(markerLine)
}

function getExtendedLevel(stack, id) {
  const map = getExtendedMap(stack)
  return map[normalizeEnchantId(id)] ?? 0
}

/**
 * Reconstruye la lore del item.
 *  - Lee la lore vieja, parsea la marca anterior para saber EXACTAMENTE
 *    que lineas decorativas habiamos pintado nosotros y las quita.
 *  - NO toca el resto de la lore (asi convive con la del pico 3x3 etc).
 *  - Inserta las nuevas lineas decorativas al inicio (estilo nativo).
 *  - Pone la marca de datos al final.
 */
function rebuildLore(stack, newMap) {
  const oldLore = readLore(stack)

  // Encuentra la marca vieja (si la hay) para deducir las lineas que
  // habiamos pintado y poder retirarlas con cirugia, sin tocar otras.
  const oldMarkerLine = oldLore.find(l => `${l}`.startsWith(EXT_MARKER))
  const oldMap = oldMarkerLine ? parseExtendedFromMarker(oldMarkerLine) : {}

  // Calcula el set de lineas decorativas que generamos previamente
  const oldVisualSet = new Set()
  for (const id of Object.keys(oldMap)) {
    const lvl = oldMap[id]
    if (!Number.isFinite(lvl) || lvl <= 0) continue
    oldVisualSet.add(`${VISUAL_PREFIX}${getEnchantDisplayName(id)} ${toRoman(lvl)}`)
  }

  // Retira la marca vieja y las lineas decorativas viejas
  const cleanLore = oldLore.filter(l => {
    const s = `${l}`
    if (s.startsWith(EXT_MARKER)) return false
    if (oldVisualSet.has(s)) return false
    return true
  })

  // Nuevas lineas decorativas (al INICIO para que aparezcan justo donde
  // saldria el encantamiento nativo)
  const newVisual = []
  for (const id of Object.keys(newMap).sort()) {
    const lvl = newMap[id]
    if (!Number.isFinite(lvl) || lvl <= 0) continue
    newVisual.push(`${VISUAL_PREFIX}${getEnchantDisplayName(id)} ${toRoman(lvl)}`)
  }

  const newLore = [...newVisual, ...cleanLore]
  const marker = buildMarker(newMap)
  if (marker) newLore.push(marker)
  writeLore(stack, newLore)
}

function applyNativeEnchant(stack, id, level) {
  try {
    const enchantable = stack.getComponent("minecraft:enchantable") ?? stack.getComponent("enchantable")
    if (!enchantable) return false
    const type = getEnchantmentType(id)
    if (!type) return false
    try { enchantable.removeEnchantment(type) } catch {}
    const max = type.maxLevel ?? 1
    const safeLevel = Math.min(Math.max(1, level), max)
    enchantable.addEnchantment({ type, level: safeLevel })
    return true
  } catch {
    return false
  }
}

function removeNativeEnchant(stack, id) {
  try {
    const enchantable = stack.getComponent("minecraft:enchantable") ?? stack.getComponent("enchantable")
    if (!enchantable) return false
    const type = getEnchantmentType(id)
    if (!type) return false
    try { enchantable.removeEnchantment(type) } catch {}
    return true
  } catch { return false }
}

/**
 * Aplica un encantamiento al item:
 *   level == 0          -> elimina el encantamiento (nativo y/o extendido)
 *   level <= maxVanilla -> encantamiento NATIVO normal, sin marca
 *   level >  maxVanilla -> RETIRA el nativo y guarda marca extendida
 *                          (linea decorativa estilo nativo + efecto en runtime)
 */
function setExtended(stack, id, level) {
  if (!stack) return false
  const normId = normalizeEnchantId(id)
  if (!normId) return false
  level = Math.floor(Number(level) || 0)

  const map = getExtendedMap(stack)
  const nativeMax = getNativeMaxLevel(normId)

  if (level <= 0) {
    delete map[normId]
    if (nativeMax > 0) removeNativeEnchant(stack, normId)
  } else if (nativeMax > 0 && level <= nativeMax) {
    // dentro del rango vanilla: nativo limpio, sin marca extendida
    delete map[normId]
    applyNativeEnchant(stack, normId, level)
  } else {
    // extendido: BORRA el nativo (para que no aparezca "Afilado V" auto)
    // y guarda la marca con el nivel real. La linea decorativa lo muestra.
    map[normId] = level
    if (nativeMax > 0) removeNativeEnchant(stack, normId)
  }

  rebuildLore(stack, map)
  return true
}

function clearAllExtended(stack) {
  // Para cada id en la marca, ademas de quitar la marca/lineas decorativas
  // tambien quitamos cualquier encantamiento nativo previo de esos ids.
  const map = getExtendedMap(stack)
  for (const id of Object.keys(map)) {
    if (getNativeMaxLevel(id) > 0) removeNativeEnchant(stack, id)
  }
  rebuildLore(stack, {})
  return true
}

// ============================================================
// HANDLERS DE EFECTOS EN RUNTIME
// ============================================================
//
// Cuando hay marca extendida para un id, aplicamos el efecto COMPLETO
// (no solo el extra), porque el nativo ha sido retirado.
//
// Cuando NO hay marca, no hacemos nada: el vanilla maneja el nativo.

const ARMOR_SLOTS = ["Head", "Chest", "Legs", "Feet"]

const UNDEAD_TYPES = new Set([
  "zombie", "zombie_villager", "skeleton", "wither_skeleton", "stray",
  "husk", "drowned", "phantom", "wither", "zoglin", "zombified_piglin"
])
const ARTHROPOD_TYPES = new Set([
  "spider", "cave_spider", "silverfish", "endermite", "bee"
])

function plainTypeId(typeId) {
  return `${typeId ?? ""}`.replace(/^minecraft:/, "")
}
function isUndead(typeId) { return UNDEAD_TYPES.has(plainTypeId(typeId)) }
function isArthropod(typeId) { return ARTHROPOD_TYPES.has(plainTypeId(typeId)) }

function getEquippable(entity) {
  if (!entity?.isValid) return null
  try { return entity.getComponent("minecraft:equippable") ?? entity.getComponent("equippable") } catch { return null }
}

function getArmorExtendedSum(player, id) {
  const eq = getEquippable(player)
  if (!eq) return 0
  let total = 0
  for (const s of ARMOR_SLOTS) {
    let item
    try { item = eq.getEquipment(s) } catch {}
    if (!item) continue
    total += getExtendedLevel(item, id)
  }
  return total
}

/**
 * Calcula la fraccion de reduccion de daño (0..0.8) basada en la suma
 * de niveles extendidos de proteccion + variantes especificas segun la
 * causa de daño. Usa formula tipo EPF: 4% por punto, capada al 80%.
 */
function computeProtectionReduction(player, damageSource) {
  const cause = `${damageSource?.cause ?? ""}`
  let epf = 0

  // Proteccion general (cualquier daño)
  epf += getArmorExtendedSum(player, "protection") * 1

  if (cause === "fire" || cause === "lava" || cause === "fireTick" || cause === "magma" || cause === "onFire") {
    epf += getArmorExtendedSum(player, "fire_protection") * 2
  }
  if (cause === "blockExplosion" || cause === "entityExplosion") {
    epf += getArmorExtendedSum(player, "blast_protection") * 2
  }
  if (cause === "projectile") {
    epf += getArmorExtendedSum(player, "projectile_protection") * 2
  }
  if (cause === "fall") {
    epf += getArmorExtendedSum(player, "feather_falling") * 3
  }

  return Math.min(0.8, epf * 0.04)
}

function healPlayer(player, amount) {
  if (!player?.isValid || !Number.isFinite(amount) || amount <= 0) return
  try {
    const health = player.getComponent("minecraft:health")
    if (!health) return
    const cur = typeof health.currentValue === "number" ? health.currentValue : (health.current ?? 0)
    const max = typeof health.effectiveMax === "number"
      ? health.effectiveMax
      : (typeof health.defaultValue === "number" ? health.defaultValue : 20)
    const next = Math.min(max, cur + amount)
    if (typeof health.setCurrentValue === "function") health.setCurrentValue(next)
    else health.currentValue = next
  } catch {}
}

function applyExtraKnockback(victim, attacker, strength) {
  if (!victim?.isValid || !attacker?.isValid || !Number.isFinite(strength) || strength <= 0) return
  try {
    const a = attacker.location, b = victim.location
    let dx = b.x - a.x, dz = b.z - a.z
    const len = Math.hypot(dx, dz) || 1
    dx /= len; dz /= len
    // API actual (1.21.x) usa VectorXZ + verticalStrength
    try {
      victim.applyKnockback({ x: dx * strength, z: dz * strength }, 0.3 + Math.min(0.5, strength * 0.05))
      return
    } catch {}
    // Fallback API antigua
    try {
      victim.applyKnockback(dx, dz, strength, 0.3 + Math.min(0.5, strength * 0.05))
    } catch {}
  } catch {}
}

function initHandlers() {
  // ------------------------------------------------------------
  // Reduccion de daño extendida (Protection, Fire/Blast/Projectile,
  // Feather Falling) — cura al jugador equivalente a la reduccion.
  // ------------------------------------------------------------
  world.afterEvents.entityHurt.subscribe((event) => {
    try {
      const { hurtEntity, damage, damageSource } = event
      if (!hurtEntity?.isValid || hurtEntity.typeId !== "minecraft:player") return
      if (!Number.isFinite(damage) || damage <= 0) return
      const cause = `${damageSource?.cause ?? ""}`
      // No reducir reflejos de espinas para evitar loops y respetar mecanica vanilla
      if (cause === "thorns") return
      const fraction = computeProtectionReduction(hurtEntity, damageSource)
      if (fraction <= 0) return
      healPlayer(hurtEntity, damage * fraction)
    } catch {}
  })

  // ------------------------------------------------------------
  // Espinas extendidas — refleja daño extra al atacante en cuerpo a cuerpo.
  // ------------------------------------------------------------
  world.afterEvents.entityHurt.subscribe((event) => {
    try {
      const { hurtEntity, damage, damageSource } = event
      if (!hurtEntity?.isValid || hurtEntity.typeId !== "minecraft:player") return
      if (!Number.isFinite(damage) || damage <= 0) return
      const cause = `${damageSource?.cause ?? ""}`
      if (cause !== "entityAttack") return
      const attacker = damageSource?.damagingEntity
      if (!attacker?.isValid || attacker === hurtEntity) return
      const totalThorns = getArmorExtendedSum(hurtEntity, "thorns")
      if (totalThorns <= 0) return
      // ~1 daño por nivel extendido
      try { attacker.applyDamage(totalThorns, { cause: "thorns", damagingEntity: hurtEntity }) } catch {}
    } catch {}
  })

  // ------------------------------------------------------------
  // Daño cuerpo a cuerpo extendido: Sharpness, Smite, Bane,
  // Knockback, Fire Aspect.
  // ------------------------------------------------------------
  world.afterEvents.entityHitEntity.subscribe((event) => {
    try {
      const { damagingEntity, hitEntity } = event
      if (!damagingEntity?.isValid || damagingEntity.typeId !== "minecraft:player") return
      if (!hitEntity?.isValid) return
      const eq = getEquippable(damagingEntity)
      if (!eq) return
      let mainhand
      try { mainhand = eq.getEquipment("Mainhand") } catch {}
      if (!mainhand) return
      const map = getExtendedMap(mainhand)
      if (!Object.keys(map).length) return

      const sharpExt = map.sharpness ?? 0
      const smiteExt = map.smite ?? 0
      const baneExt = map.bane_of_arthropods ?? 0
      const kbExt = map.knockback ?? 0
      const fireExt = map.fire_aspect ?? 0

      let bonus = 0
      // Formulas vanilla (level completo, ya que retiramos el nativo)
      if (sharpExt > 0) bonus += sharpExt * 0.5 + 0.5
      if (smiteExt > 0 && isUndead(hitEntity.typeId)) bonus += smiteExt * 2.5
      if (baneExt > 0 && isArthropod(hitEntity.typeId)) bonus += baneExt * 2.5
      if (bonus > 0) {
        try { hitEntity.applyDamage(bonus, { cause: "entityAttack", damagingEntity }) } catch {}
      }
      if (kbExt > 0) applyExtraKnockback(hitEntity, damagingEntity, kbExt * 0.55)
      if (fireExt > 0) {
        try { hitEntity.setOnFire(4 * fireExt, true) } catch {}
      }
    } catch {}
  })

  // ------------------------------------------------------------
  // Power / Punch extendidos (arcos y arrojadizos):
  // dispara al detectar daño con cause "projectile".
  // ------------------------------------------------------------
  world.afterEvents.entityHurt.subscribe((event) => {
    try {
      const { hurtEntity, damageSource } = event
      if (!hurtEntity?.isValid) return
      const cause = `${damageSource?.cause ?? ""}`
      if (cause !== "projectile") return
      const shooter = damageSource?.damagingEntity
      if (!shooter?.isValid || shooter.typeId !== "minecraft:player") return
      const eq = getEquippable(shooter)
      if (!eq) return
      let mainhand
      try { mainhand = eq.getEquipment("Mainhand") } catch {}
      if (!mainhand) return
      const map = getExtendedMap(mainhand)
      if (!Object.keys(map).length) return

      const powExt = map.power ?? 0
      const punExt = map.punch ?? 0

      if (powExt > 0) {
        // Formula vanilla: 0.5 + 0.5 * level extra de daño
        const bonus = powExt * 0.5 + 0.5
        try { hurtEntity.applyDamage(bonus, { cause: "projectile", damagingEntity: shooter }) } catch {}
      }
      if (punExt > 0) applyExtraKnockback(hurtEntity, shooter, punExt * 0.6)
    } catch {}
  })

  // ------------------------------------------------------------
  // Eficiencia (Haste) y Respiracion (Water Breathing) extendidas:
  // tick periodico aplicando efectos de estado.
  // ------------------------------------------------------------
  system.runInterval(() => {
    try {
      for (const player of world.getAllPlayers()) {
        if (!player?.isValid) continue
        const eq = getEquippable(player)
        if (!eq) continue

        // Efficiency en mainhand: Haste con amplifier proporcional al nivel
        let mainhand
        try { mainhand = eq.getEquipment("Mainhand") } catch {}
        if (mainhand) {
          const effExt = getExtendedLevel(mainhand, "efficiency")
          if (effExt > 0) {
            try {
              player.addEffect("haste", 60, {
                amplifier: Math.min(9, Math.max(0, effExt - 1)),
                showParticles: false
              })
            } catch {}
          }
        }

        // Respiration en armadura (cualquier slot) -> Water Breathing
        const respExt = getArmorExtendedSum(player, "respiration")
        if (respExt > 0) {
          try {
            player.addEffect("water_breathing", 60, {
              amplifier: 0,
              showParticles: false
            })
          } catch {}
        }

        // Depth Strider extendido: Speed cuando esta en agua
        const depthExt = getArmorExtendedSum(player, "depth_strider")
        if (depthExt > 0) {
          try {
            if (player.isInWater) {
              player.addEffect("speed", 40, {
                amplifier: Math.min(4, Math.max(0, depthExt - 1)),
                showParticles: false
              })
            }
          } catch {}
        }

        // Soul Speed extendido: Speed cuando esta en bloques de soul
        const soulExt = getArmorExtendedSum(player, "soul_speed")
        if (soulExt > 0) {
          try {
            const below = player.dimension.getBlock({
              x: Math.floor(player.location.x),
              y: Math.floor(player.location.y) - 1,
              z: Math.floor(player.location.z)
            })
            const id = `${below?.typeId ?? ""}`
            if (id.includes("soul_sand") || id.includes("soul_soil")) {
              player.addEffect("speed", 40, {
                amplifier: Math.min(4, Math.max(0, soulExt - 1)),
                showParticles: false
              })
            }
          } catch {}
        }
      }
    } catch {}
  }, 20)
}

const ExtendedEnchantments = {
  init() { initHandlers() },
  setExtended,
  clearAllExtended,
  getExtendedMap,
  getExtendedLevel,
  getNativeMaxLevel,
  getEnchantDisplayName,
  getEnchantmentType,
  normalizeEnchantId,
  toRoman,
  EXT_MARKER,
  VISUAL_PREFIX
}

export default ExtendedEnchantments
