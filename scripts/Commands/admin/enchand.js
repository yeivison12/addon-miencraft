import ExtendedEnchantments from "../../Modules/ExtendedEnchantments"

/**
 * Comando admin para aplicar encantamientos extendidos sobre el limite vanilla.
 *
 * Uso:
 *   !enchand <jugador> <encantamiento> <nivel> [slot]
 *   !enchand <jugador> clear [slot]              -> limpia todos los extendidos
 *   !enchand <jugador> remove <encantamiento> [slot]
 *
 * Slots validos (opcional, default mainhand):
 *   mainhand | offhand | head | chest | legs | feet
 *
 * Ejemplos:
 *   !enchand @s protection 7 head        (casco del propio admin)
 *   !enchand Steve sharpness 8           (espada en mano principal)
 *   !enchand Alex feather_falling 5 feet
 *   !enchand Notch respiration 6 head
 *
 * Solo admins (o jugadores con permission "enchand") pueden usarlo.
 */

const SLOT_ALIASES = {
  mainhand: "Mainhand", main: "Mainhand", hand: "Mainhand",
  offhand: "Offhand", off: "Offhand",
  head: "Head", helmet: "Head", casco: "Head", cabeza: "Head",
  chest: "Chest", chestplate: "Chest", peto: "Chest", pecho: "Chest",
  legs: "Legs", leggings: "Legs", pantalones: "Legs", piernas: "Legs",
  feet: "Feet", boots: "Feet", botas: "Feet", pies: "Feet"
}

function resolveSlot(input) {
  const key = `${input ?? ""}`.trim().toLowerCase()
  if (!key) return "Mainhand"
  return SLOT_ALIASES[key] ?? "Mainhand"
}

/**
 * Devuelve { stack, save() } para el slot pedido del jugador.
 * El save() escribe el stack modificado de vuelta a su sitio.
 */
function getSlotAccessor(target, slot) {
  if (slot === "Mainhand" || slot === "Offhand") {
    // Mainhand y Offhand desde inventory + equippable
    if (slot === "Mainhand") {
      try {
        const inv = target.getComponent("minecraft:inventory")?.container
        const idx = target.selectedSlotIndex ?? target.selectedSlot ?? 0
        const stack = inv?.getItem(idx)
        return {
          stack,
          save: () => { try { inv.setItem(idx, stack) } catch {} }
        }
      } catch { return { stack: undefined, save: () => {} } }
    }
    // Offhand via equippable
    try {
      const eq = target.getComponent("minecraft:equippable") ?? target.getComponent("equippable")
      const stack = eq?.getEquipment("Offhand")
      return {
        stack,
        save: () => { try { eq.setEquipment("Offhand", stack) } catch {} }
      }
    } catch { return { stack: undefined, save: () => {} } }
  }
  // Armor slots
  try {
    const eq = target.getComponent("minecraft:equippable") ?? target.getComponent("equippable")
    const stack = eq?.getEquipment(slot)
    return {
      stack,
      save: () => { try { eq.setEquipment(slot, stack) } catch {} }
    }
  } catch { return { stack: undefined, save: () => {} } }
}

/**
 * @param {import("../../main").default} Server
 */
const enchand = (Server) => {
  Server.Commands.register({
    name: "enchand",
    description: "Aplica encantamientos extendidos por encima del limite vanilla al item del jugador.",
    usage: "enchand <player> <enchant|clear|remove> <level|enchant?> [slot]",
    permission: "enchand",
    aliases: ["enchadmin", "encha"],
    category: "Admin"
  }, async (data, player, args) => {
    if (!args[0]) {
      player.sendMessage("§d§lEnchand§r §7- encantamientos extendidos")
      player.sendMessage("§7Uso: §f!enchand <jugador> <encantamiento> <nivel> [slot]")
      player.sendMessage("§7Slots: §fmainhand §7| §foffhand §7| §fhead §7| §fchest §7| §flegs §7| §ffeet")
      player.sendMessage("§7Ejemplos:")
      player.sendMessage("§7  §f!enchand @s protection 7 head")
      player.sendMessage("§7  §f!enchand Steve sharpness 8")
      player.sendMessage("§7  §f!enchand @s feather_falling 5 feet")
      player.sendMessage("§7  §f!enchand @s respiration 6 head")
      player.sendMessage("§7  §f!enchand @s clear §8(limpia mainhand)")
      player.sendMessage("§7  §f!enchand @s remove protection head")
      return
    }

    // Resolver objetivo
    const targetName = args[0]
    let target
    if (targetName === "@s") {
      target = player
    } else {
      target = Server.getPlayer(targetName)
    }
    if (!target) {
      return player.sendMessage({ translate: "mce.command.target.unknown" })
    }

    const action = `${args[1] ?? ""}`.toLowerCase()

    // ---------- LIMPIAR TODO ----------
    if (action === "clear" || action === "limpiar") {
      const slot = resolveSlot(args[2])
      const acc = getSlotAccessor(target, slot)
      if (!acc.stack) return player.sendMessage(`§c${target.name} no tiene item en el slot §e${slot}§c.`)
      ExtendedEnchantments.clearAllExtended(acc.stack)
      acc.save()
      player.sendMessage(`§aSe limpiaron todos los encantamientos extendidos del item §e${slot}§a de §e${target.name}§a.`)
      try { if (target !== player) target.sendMessage("§7Un admin limpio los encantamientos extendidos de tu item.") } catch {}
      return
    }

    // ---------- ELIMINAR UNO ----------
    if (action === "remove" || action === "quitar" || action === "del") {
      const enchantId = ExtendedEnchantments.normalizeEnchantId(args[2] ?? "")
      if (!enchantId) {
        return player.sendMessage("§cIndica el encantamiento a quitar. Ej: §f!enchand @s remove protection head")
      }
      const slot = resolveSlot(args[3])
      const acc = getSlotAccessor(target, slot)
      if (!acc.stack) return player.sendMessage(`§c${target.name} no tiene item en el slot §e${slot}§c.`)
      ExtendedEnchantments.setExtended(acc.stack, enchantId, 0)
      acc.save()
      const display = ExtendedEnchantments.getEnchantDisplayName(enchantId)
      player.sendMessage(`§aQuitado §e${display}§a del item §e${slot}§a de §e${target.name}§a.`)
      return
    }

    // ---------- APLICAR ENCANTAMIENTO ----------
    const enchantId = ExtendedEnchantments.normalizeEnchantId(args[1] ?? "")
    if (!enchantId) {
      return player.sendMessage("§cIndica un encantamiento valido. Ej: §fprotection, sharpness, feather_falling, respiration...")
    }
    if (args[2] === undefined || args[2] === null || args[2] === "") {
      return player.sendMessage("§cIndica un nivel. Ej: §f!enchand @s protection 7")
    }
    const level = Math.floor(Number(args[2]))
    if (!Number.isFinite(level) || level < 0 || level > 255) {
      return player.sendMessage("§cEl nivel debe ser un numero entero entre 0 y 255. (0 = quitar)")
    }
    const slot = resolveSlot(args[3])
    const acc = getSlotAccessor(target, slot)
    if (!acc.stack) {
      return player.sendMessage(`§c${target.name} no tiene ningun item en el slot §e${slot}§c.`)
    }

    const ok = ExtendedEnchantments.setExtended(acc.stack, enchantId, level)
    if (!ok) {
      return player.sendMessage(`§cNo se pudo aplicar §e${enchantId}§c al item.`)
    }
    acc.save()

    const display = ExtendedEnchantments.getEnchantDisplayName(enchantId)
    const nativeMax = ExtendedEnchantments.getNativeMaxLevel(enchantId)
    const roman = ExtendedEnchantments.toRoman(level)

    if (level === 0) {
      player.sendMessage(`§aEliminado §e${display}§a del item §e${slot}§a de §e${target.name}§a.`)
    } else if (nativeMax > 0 && level <= nativeMax) {
      player.sendMessage(`§aAplicado §e${display} ${roman}§a (nivel vanilla, max §f${nativeMax}§a) al item §e${slot}§a de §e${target.name}§a.`)
    } else {
      player.sendMessage(`§aAplicado §d${display} ${roman}§a (§dextendido§a, max vanilla §f${nativeMax || "?"}§a) al item §e${slot}§a de §e${target.name}§a.`)
    }

    if (target !== player) {
      try {
        target.sendMessage(`§7Un admin encanto tu item §7(${slot}) §7con §d${display} ${roman}§7.`)
      } catch {}
    }
  })
}

export default enchand

