import * as mc from "@minecraft/server"
import { Database } from "../Database"
import ItemDatabase from "../ItemDatabase"

const KitDB = new ItemDatabase("KitItems1.0")
const KitDataDB = new Database("KitDataDB")

const Kit = {}

/**
 * Estructura de datos del kit
 * @typedef {{ name: string, ranks: string[], cooldown: number }} KitData
 */

// ── Kit Data (nombre, rangos, cooldown) ──────────────────────────────────────

/**
 * Crear o sobreescribir un kit
 * @param {string} kitName
 * @param {KitData} data
 */
Kit.setKit = (kitName, data) => {
  KitDataDB.set(kitName, data)
}

/**
 * Obtener datos de un kit
 * @param {string} kitName
 * @returns {KitData | undefined}
 */
Kit.getKit = (kitName) => {
  return KitDataDB.get(kitName)
}

/**
 * Verificar si existe un kit
 * @param {string} kitName
 * @returns {boolean}
 */
Kit.hasKit = (kitName) => {
  return KitDataDB.has(kitName)
}

/**
 * Eliminar un kit y todos sus items
 * @param {string} kitName
 */
Kit.removeKit = async (kitName) => {
  // Eliminar todos los items del kit
  const items = Kit.getKitItems(kitName)
  for (const item of items) {
    await item.itemDB.delete()
  }
  KitDataDB.delete(kitName)
}

/**
 * Obtener todos los kits
 * @returns {{ name: string, data: KitData }[]}
 */
Kit.getKits = () => {
  const kits = []
  KitDataDB.forEach((name, data) => {
    kits.push({ name, data })
  })
  return kits
}

// ── Kit Items ────────────────────────────────────────────────────────────────

/**
 * Agregar un item al kit
 * @param {mc.ItemStack} item
 * @param {string} kitName
 * @param {number} slot
 */
Kit.addItem = (item, kitName, slot) => {
  return KitDB.add(item, { kitName, slot })
}

/**
 * Obtener todos los items de un kit
 * @param {string} kitName
 * @returns {{ item: mc.ItemStack, itemDB: any, slot: number }[]}
 */
Kit.getKitItems = (kitName) => {
  const items = []
  KitDB.forEach((data) => {
    if (data.data?.kitName !== kitName) return
    items.push({
      item: data.item,
      itemDB: data,
      slot: data.data.slot
    })
  })
  return items.sort((a, b) => a.slot - b.slot)
}

/**
 * Guardar inventario completo como kit
 * @param {mc.Player} player
 * @param {string} kitName
 */
Kit.saveInventory = async (player, kitName) => {
  const inventory = player.getComponent("minecraft:inventory").container
  for (let i = 0; i < inventory.size; i++) {
    const item = inventory.getItem(i)
    if (!item) continue
    await Kit.addItem(item.clone(), kitName, i)
  }
}

/**
 * Dar el kit a un jugador
 * @param {mc.Player} player
 * @param {string} kitName
 */
Kit.giveKit = async (player, kitName) => {
  const items = Kit.getKitItems(kitName)
  const inventory = player.getComponent("minecraft:inventory").container
  for (const entry of items) {
    const clone = entry.itemDB.unStore(true)
    inventory.addItem(clone)
  }
}

// ── Cooldowns ────────────────────────────────────────────────────────────────

const CooldownDB = new Database("KitCooldownDB")

/**
 * Verificar si el jugador está en cooldown
 * @param {string} playerName
 * @param {string} kitName
 * @returns {number} segundos restantes, 0 si no hay cooldown
 */
Kit.getCooldown = (playerName, kitName) => {
  const key = `${playerName}_${kitName}`
  const lastUsed = CooldownDB.get(key)
  if (!lastUsed) return 0
  const kitData = Kit.getKit(kitName)
  if (!kitData?.cooldown) return 0
  const elapsed = Math.floor((Date.now() - lastUsed) / 1000)
  const remaining = kitData.cooldown - elapsed
  return remaining > 0 ? remaining : 0
}

/**
 * Establecer cooldown para un jugador
 * @param {string} playerName
 * @param {string} kitName
 */
Kit.setCooldown = (playerName, kitName) => {
  CooldownDB.set(`${playerName}_${kitName}`, Date.now())
}

export default Kit