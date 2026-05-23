import { world, system } from "@minecraft/server"
import Casino from "../Modules/Casino"

/**
 * @param {import("../main").default} Server
 */
const casino = (Server) => {
  world.beforeEvents.playerInteractWithEntity.subscribe((data) => {
    if (data.cancel) return
    const { player, target } = data
    if (!player || !target) return

    let tags = []
    try { tags = target.getTags() } catch (e) { return }
    if (!tags.includes("casino_npc")) return

    data.cancel = true
    system.run(() => Casino.openMenu(player))
  })
}

export default casino
