import * as mc from "@minecraft/server"
import Config from "../../Configuration"

/**
 * Entity Limiter Command
 * Allows admins to manage the entity limiter system in-game.
 * 
 * @param {import("../../main").default} Server
 */
const entitylimiter = (Server) => {
  const Setting = Server.Setting

  Server.Commands.register({
    name: "entitylimiter",
    description: "Manage the entity limiter system",
    usage: "entitylimiter <on|off|limit|interval|status|scan>",
    permission: "setting",
    category: "Admin",
    aliases: ["el"]
  }, async (data, player, args) => {
    const subcommand = (args[0] ?? "").toLowerCase()
    const prefix = Server.getPrefix()

    if (!subcommand) {
      player.sendMessage([
        { text: "§e=== Entity Limiter Commands ===\n" },
        { text: `§a${prefix}entitylimiter on§f - Enable entity limiter\n` },
        { text: `§a${prefix}entitylimiter off§f - Disable entity limiter\n` },
        { text: `§a${prefix}entitylimiter limit <number>§f - Set max entities per chunk\n` },
        { text: `§a${prefix}entitylimiter interval <ticks>§f - Set check interval\n` },
        { text: `§a${prefix}entitylimiter notify <on|off>§f - Toggle admin notifications\n` },
        { text: `§a${prefix}entitylimiter status§f - View current settings\n` },
        { text: `§a${prefix}entitylimiter scan§f - Run a one-time scan now\n` },
      ])
      return
    }

    switch (subcommand) {
      case "on": {
        Setting.set("entityLimiterSystem", true)
        Server.Log(`[Entity Limiter] ${player.name} enabled the entity limiter`)
        player.sendMessage("§a[Limitador de Entidades] §fEl limitador de entidades fue §aactivado§f.")
        break
      }

      case "off": {
        Setting.set("entityLimiterSystem", false)
        Server.Log(`[Entity Limiter] ${player.name} disabled the entity limiter`)
        player.sendMessage("§a[Limitador de Entidades] §fEl limitador de entidades fue §cdesactivado§f.")
        break
      }

      case "limit": {
        const value = parseInt(args[1])
        if (isNaN(value) || value < 1) {
          player.sendMessage("§c[Limitador de Entidades] §fEspecifica un número válido mayor que 0.")
          return
        }
        Setting.set("entityLimitPerChunk", value)
        Server.Log(`[Entity Limiter] ${player.name} set entity limit per chunk to ${value}`)
        player.sendMessage(`§a[Limitador de Entidades] §fMáximo de entidades por chunk cambiado a §e${value}§f.`)
        break
      }

      case "interval": {
        const value = parseInt(args[1])
        if (isNaN(value) || value < 20) {
          player.sendMessage("§c[Limitador de Entidades] §fEspecifica un número válido (mín: 20 ticks = 1 segundo).")
          return
        }
        Setting.set("entityLimiterInterval", value)
        Server.Log(`[Entity Limiter] ${player.name} set check interval to ${value} ticks`)
        player.sendMessage(`§a[Limitador de Entidades] §fIntervalo de revisión cambiado a §e${value}§f ticks (${(value / 20).toFixed(1)}s). §7Reinicia o usa /scriptevent mce:entitylimiter_reload para aplicar.`)
        break
      }

      case "notify": {
        const val = (args[1] ?? "").toLowerCase()
        if (val !== "on" && val !== "off") {
          player.sendMessage("§c[Limitador de Entidades] §fUso: entitylimiter notify <on|off>")
          return
        }
        const enabled = val === "on"
        Setting.set("entityLimiterNotifyAdmins", enabled)
        Server.Log(`[Entity Limiter] ${player.name} ${enabled ? "enabled" : "disabled"} admin notifications`)
        player.sendMessage(`§a[Limitador de Entidades] §fNotificaciones de admin ${enabled ? "§aactivadas" : "§cdesactivadas"}§f.`)
        break
      }

      case "status": {
        const isEnabled = Setting.get("entityLimiterSystem") ?? Config.entityLimiterSystem
        const limit = Setting.get("entityLimitPerChunk") ?? Config.entityLimitPerChunk
        const interval = Setting.get("entityLimiterInterval") ?? Config.entityLimiterInterval
        const notify = Setting.get("entityLimiterNotifyAdmins") ?? Config.entityLimiterNotifyAdmins
        const excluded = Config.entityLimiterExcluded ?? []

        player.sendMessage([
          { text: "§e=== Entity Limiter Status ===\n" },
          { text: `§7System: ${isEnabled ? "§aON" : "§cOFF"}\n` },
          { text: `§7Limit per chunk: §e${limit}\n` },
          { text: `§7Check interval: §e${interval} ticks §7(${(interval / 20).toFixed(1)}s)\n` },
          { text: `§7Admin notify: ${notify ? "§aON" : "§cOFF"}\n` },
          { text: `§7Excluded types: §f${excluded.length > 0 ? excluded.map(e => e.replace("minecraft:", "")).join(", ") : "none"}` },
        ])
        break
      }

      case "scan": {
        player.sendMessage("§a[Limitador de Entidades] §fEscaneando chunks cargados...")

        const dimensions = ["minecraft:overworld", "minecraft:nether", "minecraft:the_end"]
        const limit = Setting.get("entityLimitPerChunk") ?? Config.entityLimitPerChunk
        const excluded = Config.entityLimiterExcluded ?? []

        const chunkMap = new Map()
        let totalEntities = 0

        for (const dimId of dimensions) {
          try {
            const dimension = mc.world.getDimension(dimId)
            const entities = dimension.getEntities()

            for (const entity of entities) {
              try {
                if (!entity?.isValid) continue
                if (excluded.includes(entity.typeId)) continue
                totalEntities++

                const cx = Math.floor(entity.location.x / 16)
                const cz = Math.floor(entity.location.z / 16)
                const key = `${dimId}:${cx}:${cz}`

                if (!chunkMap.has(key)) chunkMap.set(key, 0)
                chunkMap.set(key, chunkMap.get(key) + 1)
              } catch (e) {}
            }
          } catch (e) {}
        }

        let overLimitChunks = 0
        let worstChunk = { key: "", count: 0 }

        for (const [key, count] of chunkMap) {
          if (count > limit) overLimitChunks++
          if (count > worstChunk.count) worstChunk = { key, count }
        }

        const msgs = [
          { text: "§e=== Entity Limiter Scan Results ===\n" },
          { text: `§7Total entities (non-excluded): §e${totalEntities}\n` },
          { text: `§7Loaded chunks with entities: §e${chunkMap.size}\n` },
          { text: `§7Chunks over limit (${limit}): §c${overLimitChunks}\n` },
        ]

        if (worstChunk.key) {
          const [dimId, cx, cz] = worstChunk.key.split(":")
          const dimName = dimId.replace("minecraft:", "")
          msgs.push({ text: `§7Peor chunk: §c${worstChunk.count} entidades §7en [${cx}, ${cz}] (${dimName})` })
        }

        player.sendMessage(msgs)
        break
      }

      default: {
        player.sendMessage(`§c[Limitador de Entidades] §fSubcomando desconocido. Usa §a${prefix}entitylimiter§f para ayuda.`)
      }
    }
  })
}

export default entitylimiter
