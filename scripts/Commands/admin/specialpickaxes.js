import QuestSystem from "../../Modules/QuestSystem"

/**
 * @param {import("../../main").default} Server
 */
const specialpickaxes = (Server) => {
  Server.Commands.register({
    name: "specialpickaxes",
    description: "Abrir panel de picos especiales 3x3",
    usage: "specialpickaxes",
    aliases: ["picosespeciales", "picos3x3", "pickaxes3x3", "spickaxes"],
    permission: "adminpanel",
    category: "Admin"
  }, async (data, player, args) => {
    player.sendMessage({ translate: "mce.ui.closechat" })
    return QuestSystem.openAdminPickaxes(player)
  })
}

export default specialpickaxes
