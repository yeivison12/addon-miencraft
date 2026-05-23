import * as mc from "@minecraft/server"
import Config from "../Configuration"

/**
 * Entity Limiter per Chunk
 * Periodically scans loaded chunks and removes excess entities to reduce TPS lag.
 * 
 * @param {import("../main").default} Server
 */
const entityLimiter = (Server) => {
  const Setting = Server.Setting

  /**
   * Get chunk key from entity position
   * Chunks in Minecraft are 16x16 blocks
   */
  const getChunkKey = (location, dimensionId) => {
    const cx = Math.floor(location.x / 16)
    const cz = Math.floor(location.z / 16)
    return `${dimensionId}:${cx}:${cz}`
  }

  /**
   * Check if an entity type is excluded from the limiter
   */
  const isExcluded = (typeId) => {
    const excluded = Config.entityLimiterExcluded ?? []
    return excluded.includes(typeId)
  }

  /**
   * Check if an entity has any tags and should be excluded from removal
   */
  const isTaggedEntityExcluded = (entity) => {
    // Verifica si la entidad tiene alguna etiqueta (tag)
    const tags = entity.getTags()
    if (tags.length > 0) {
      return true  // Excluir si tiene etiquetas
    }
    return false  // No excluir si no tiene etiquetas
  }

  /**
   * Priority value for entity removal (lower = removed first)
   * Items and projectiles are removed first, passive mobs last.
   */
  const getRemovalPriority = (entity) => {
    const typeId = entity.typeId
    // Items on the ground — remove first
    if (typeId === "minecraft:item") return 0
    // XP orbs
    if (typeId === "minecraft:xp_orb") return 1
    // Projectiles (arrows, tridents, etc.)
    if (
      typeId.includes("arrow") ||
      typeId.includes("fireball") ||
      typeId.includes("snowball") ||
      typeId.includes("egg") ||
      typeId.includes("ender_pearl") ||
      typeId.includes("trident") ||
      typeId.includes("potion") ||
      typeId === "minecraft:thrown_trident"
    ) return 2
    // Hostile mobs
    const hostiles = [
      "zombie", "skeleton", "creeper", "spider", "enderman",
      "witch", "slime", "phantom", "drowned", "husk", "stray",
      "blaze", "ghast", "magma_cube", "pillager", "vindicator",
      "ravager", "vex", "warden", "piglin", "hoglin", "zoglin",
      "piglin_brute", "wither_skeleton", "cave_spider", "silverfish",
      "endermite", "guardian", "elder_guardian", "shulker", "breeze",
      "bogged"
    ]
    if (hostiles.some(h => typeId.includes(h))) return 3
    // Passive/neutral mobs
    return 4
  }

  /**
   * Main limiter loop
   */
  const startLimiter = () => {
    let runId = null

    const runCheck = () => {
      const interval = Setting.get("entityLimiterInterval") ?? Config.entityLimiterInterval
      
      if (runId !== null) {
        mc.system.clearRun(runId)
      }

      runId = mc.system.runInterval(() => {
        try {
          if (!(Setting.get("entityLimiterSystem") ?? Config.entityLimiterSystem)) return

          const limit = Setting.get("entityLimitPerChunk") ?? Config.entityLimitPerChunk
          if (limit <= 0) return

          // OPTIMIZED: Only scan dimensions that have players in them
          const activeDimensions = new Set()
          for (const player of mc.world.getAllPlayers()) {
            try { if (player?.isValid) activeDimensions.add(player.dimension.id) } catch(e) {}
          }
          if (activeDimensions.size === 0) return

          const dimensions = [...activeDimensions]

          /** @type {Map<string, mc.Entity[]>} */
          const chunkMap = new Map()

          for (const dimId of dimensions) {
            try {
              const dimension = mc.world.getDimension(dimId)
              const entities = dimension.getEntities()

              for (const entity of entities) {
                try {
                  if (!entity?.isValid) continue
                  if (isExcluded(entity.typeId)) continue
                  if (isTaggedEntityExcluded(entity)) continue  // Excluir entidades con etiquetas

                  const key = getChunkKey(entity.location, dimId)
                  if (!chunkMap.has(key)) chunkMap.set(key, [])
                  chunkMap.get(key).push(entity)
                } catch (e) {
                  // Entity might become invalid during iteration
                }
              }
            } catch (e) {
              // Dimension might not be loaded
            }
          }

          let totalRemoved = 0
          const notifyAdmins = Setting.get("entityLimiterNotifyAdmins") ?? Config.entityLimiterNotifyAdmins

          for (const [chunkKey, entities] of chunkMap) {
            if (entities.length <= limit) continue

            // Sort by removal priority (lower = removed first)
            entities.sort((a, b) => getRemovalPriority(a) - getRemovalPriority(b))

            const excess = entities.length - limit
            let removedInChunk = 0

            for (let i = 0; i < excess; i++) {
              const entity = entities[i]
              try {
                if (entity?.isValid) {
                  entity.remove()
                  removedInChunk++
                }
              } catch (e) {
                // Entity already removed or invalid
              }
            }

            totalRemoved += removedInChunk

            if (removedInChunk > 0 && notifyAdmins) {
              const [dimId, cx, cz] = chunkKey.split(":")
              const dimName = dimId.replace("minecraft:", "")
              const msg = `§e[Entity Limiter] §fRemoved §c${removedInChunk}§f entities in chunk §a[${cx}, ${cz}]§f (${dimName}) — §7${entities.length} found, limit: ${limit}`

              // Notify admin players
              for (const player of mc.world.getAllPlayers()) {
                try {
                  if (player?.isValid && Config.AdminList.includes(player.name)) {
                    player.sendMessage(msg)
                  }
                } catch (e) {}
              }
            }
          }

          if (totalRemoved > 0) {
            Server.Log(`[Entity Limiter] Removed ${totalRemoved} entities exceeding chunk limit of ${limit}`)
          }
        } catch (e) {
          console.error(`[Entity Limiter] Error: ${e}${e?.stack ?? ""}`)
        }
      }, interval)
    }

    runCheck()

    // Re-create interval if the interval setting changes
    mc.system.afterEvents.scriptEventReceive.subscribe(({ id, message }) => {
      if (id === "mce:entitylimiter_reload") {
        runCheck()
      }
    })
  }

  startLimiter()
}

export default entityLimiter