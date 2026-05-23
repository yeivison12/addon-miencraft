import QuestSystem from "../../Modules/QuestSystem"

/**
 * @param {import("../../main").default} Server
 */
const questadmin = (Server) => {
  Server.Commands.register({
    name: "questadmin",
    description: "Abrir el panel admin para crear y editar misiones",
    usage: "questadmin",
    aliases: ["qadmin", "questbuilder", "questsadmin", "misionadmin"],
    permission: "adminpanel",
    category: "Admin"
  }, async (data, player, args) => {
    player.sendMessage({ translate: "mce.ui.closechat" })
    const action = args[0]?.toLowerCase?.()
    if (["player", "players", "jugador", "jugadores", "usuarios", "user"].includes(action)) {
      return QuestSystem.openAdminPlayerQuests(player)
    }
    if (["storage", "almacenamiento", "migrate", "migrar"].includes(action)) {
      const result = QuestSystem.migrateCustomQuestStorageIfNeeded(true)
      const stats = QuestSystem.getQuestStorageStats()
      player.sendMessage([
        "§a[Quests] Almacenamiento revisado.",
        `§7Modo: §f${stats.storage}`,
        `§7Quests custom divididas: §f${stats.splitCount}`,
        `§7Quests legacy detectadas: §f${stats.legacyCount}`,
        `§7Tamano indice: §f${stats.indexSize} chars`,
        `§7Entrada mas grande: §f${stats.largestEntry} chars`,
        result.migrated ? `§aMigracion ejecutada: ${result.count} quests.` : "§eNo habia nada nuevo que migrar."
      ].join("\n"))
      return
    }
    return QuestSystem.openAdminMain(player)
  })
}

export default questadmin
