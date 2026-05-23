import { world, system } from "@minecraft/server"
import { Database } from "../Modules/Database"
import Placeholder from "../Modules/Placeholder"
import Config from "../Configuration"

const AnnouncementDB = new Database("announcementDB")

/**
 * Initialize default announcements if DB is empty
 */
const initDefaults = () => {
  if (AnnouncementDB.length === 0 && Config.Announcements?.defaultMessages?.length > 0) {
    Config.Announcements.defaultMessages.forEach((msg, i) => {
      AnnouncementDB.set(`ann_${i}`, msg)
    })
  }
}

/**
 * @param {import("../main").default} Server
 */
const announcements = (Server) => {
  initDefaults()

  let currentIndex = 0
  let intervalId = null

  const getIntervalTicks = () => {
    const minutes = Server.Setting.get("announcementInterval") ?? Config.Announcements.interval
    return Math.max(minutes, 1) * 60 * 20 // minutes -> ticks (min 1 min)
  }

  const broadcastAnnouncement = () => {
    const entries = []
    AnnouncementDB.forEach((key, value) => {
      entries.push({ key, ...value })
    })

    if (entries.length === 0) return

    const players = world.getAllPlayers()
    if (players.length === 0) return

    // Rotate through announcements sequentially
    if (currentIndex >= entries.length) currentIndex = 0
    const announcement = entries[currentIndex]
    currentIndex++

    const prefix = Server.Setting.get("announcementPrefix") ?? Config.Announcements.prefix
    const separator = "§8§m                                        §r"

    players.forEach(player => {
      if (!player?.isValid) return

      // Process placeholders in the message text
      let text = Placeholder.Place(announcement.message, world, player)

      // Build the full announcement message
      let fullMessage = `\n${separator}\n${prefix}${text}`

      // If it has a URL, append it on a new line (Bedrock auto-links URLs in chat)
      if (announcement.url) {
        const label = announcement.urlLabel ? `§b§l> §a${announcement.urlLabel}: ` : "§b§l> "
        fullMessage += `\n${label}§9§n${announcement.url}`
      }

      fullMessage += `\n${separator}`

      player.sendMessage(fullMessage)
    })
  }

  const startLoop = () => {
    if (intervalId !== null) {
      system.clearRun(intervalId)
    }
    const ticks = getIntervalTicks()
    intervalId = system.runInterval(() => {
      broadcastAnnouncement()
    }, ticks)
  }

  // Wait for at least one player to be online
  Server.waitLoaded().then(() => {
    startLoop()
  })

  // Expose to Server for command access
  Server.AnnouncementDB = AnnouncementDB
  Server.restartAnnouncementLoop = startLoop
}

export { AnnouncementDB }
export default announcements
