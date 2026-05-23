/**
 * @param {import("../main").default} Server
 */
const playerlist = (Server) => {
  const formatOnlineTime = (totalSeconds) => {
    const safeSeconds = Math.max(0, Number.isFinite(totalSeconds) ? totalSeconds : 0)
    const days = Math.floor(safeSeconds / 86400)
    const hours = Math.floor((safeSeconds % 86400) / 3600)
    const minutes = Math.floor((safeSeconds % 3600) / 60)
    const seconds = safeSeconds % 60

    const parts = []
    if (days > 0) parts.push(`${days} dia${days === 1 ? "" : "s"}`)
    if (hours > 0) parts.push(`${hours} hora${hours === 1 ? "" : "s"}`)
    if (minutes > 0) parts.push(`${minutes} minuto${minutes === 1 ? "" : "s"}`)
    parts.push(`${seconds} segundo${seconds === 1 ? "" : "s"}`)

    return parts.join(", ")
  }

  Server.Commands.register({
    name: "playerlist",
    description: "mce.command.playerlist.description",
    usage: "playerlist",
    category: "General"
  }, async (data, player, args) => {
    const now = Date.now()
    const players = Server.world.getAllPlayers().sort((a, b) => {
      const aLogin = Server.PlayerOnline[a.name] ?? now
      const bLogin = Server.PlayerOnline[b.name] ?? now
      return aLogin - bLogin
    })

    let message = `§e=== Jugadores conectados (${players.length}) ===§r`

    if (players.length === 0) {
      player.sendMessage(`${message}\n§7No hay jugadores conectados.`)
      return
    }

    for (const plr of players) {
      const loginTime = Server.PlayerOnline[plr.name] ?? now
      const secondsPlayed = Math.floor((now - loginTime) / 1000)
      message += `\n§f${plr.name} §7- Tiempo conectado: §a${formatOnlineTime(secondsPlayed)}§r`
    }

    player.sendMessage(message)
  })
}

export default playerlist
