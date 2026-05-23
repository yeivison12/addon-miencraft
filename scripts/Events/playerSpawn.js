import Config from "../Configuration"
import Utility from "../Modules/Utility"
import Auction from "../Modules/Data/Auction"

/**
 * @param {import("../main").default} Server
 */
const playerSpawn = (Server) => {
  const BanDB = Server.BanDB

  Server.Minecraft.world.afterEvents.playerSpawn.subscribe((data) => {
    let player = data.player
    if (!player || !player.isValid) return
    if (data.initialSpawn) {
      if (BanDB.has(player.name) || Config.BanPlayer.find(p => p.name == player.name)) {
        let banData = BanDB.get(player.name) ?? Config.BanPlayer.find(p => p.name == player.name)
        if (!banData.duration) return player.kick(`\n§c§lHas sido baneado\nRazón: §e${banData.reason} \n§cPor: §e${banData.by ?? "Sistema"}`)
        if (Date.now() > banData.duration) {
          BanDB.delete(player.name)
        } else {
          return player.kick(`\n§c§lHas sido baneado\nRazón: §e${banData.reason} \n§cPor: §e${banData.by ?? "Sistema"} \n§cDuración: §e${Utility.formatTextFutureDate(banData.duration)}`)
        }
      }
      const pendingPayout = Auction.getPendingPayout(player.name)
      const pendingAmount = Number(pendingPayout.amount ?? 0)
      if (pendingAmount > 0) {
        const maxMoney = Server.Money.getMaxMoney()
        const playerMoney = player.getMoney()
        const availableSpace = Math.max(0, maxMoney - playerMoney)
        const paidNow = Math.min(availableSpace, pendingAmount)
        const remaining = pendingAmount - paidNow

        if (paidNow > 0) {
          player.setMoney(playerMoney + paidNow)
        }

        if (remaining > 0) {
          Auction.setPendingPayout(player.name, {
            amount: remaining,
            sales: Number(pendingPayout.sales ?? 0),
            items: Array.isArray(pendingPayout.items) ? pendingPayout.items : []
          })
        } else {
          Auction.clearPendingPayout(player.name)
        }

        if (paidNow > 0) {
          player.sendMessage(`§6[Subasta] §eRecibiste §a$${Utility.formatMoney(paidNow)}§e por ${pendingPayout.sales ?? 1} venta(s) offline.`)
        }

        if (remaining > 0) {
          player.sendMessage(`§6[Subasta] §cAún tienes §a$${Utility.formatMoney(remaining)}§c pendientes porque tu balance llegó al máximo.`)
        }
      }

      Server.PlayerOnline[player.name] = Date.now()
    } else {
      if ((Server.Setting.get("backSystem") ?? true) == false) return
      player.sendMessage({ translate: "mce.player.justdied", with: [Server.getPrefix()] })
    }
  })
}

export default playerSpawn