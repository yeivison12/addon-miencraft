import QuestSystem from "../../Modules/QuestSystem"

/**
 * @param {import("../../main").default} Server
 */
const quests = (Server) => {
  Server.Commands.register({
    name: "quests",
    description: "Abrir el sistema de misiones",
    usage: "quests <compass?>",
    aliases: ["quest", "misiones", "mision", "missions"],
    category: "General"
  }, async (data, player, args) => {
    const action = args[0]?.toLowerCase()
    if (action === "compass" || action === "brujula") {
      return QuestSystem.giveQuestCompass(player)
    }
    if (action === "rewards" || action === "reward" || action === "premios" || action === "recompensas") {
      return QuestSystem.openRewards(player)
    }
    if (action === "active" || action === "activas") {
      return QuestSystem.openActive(player)
    }
    if (action === "available" || action === "disponibles") {
      return QuestSystem.openAvailable(player)
    }
    player.sendMessage({ translate: "mce.ui.closechat" })
    return QuestSystem.openMain(player)
  })
}

export default quests
