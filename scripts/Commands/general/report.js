import { world, Player } from '@minecraft/server'
import { ActionFormData, ModalFormData, MessageFormData } from "../../Modules/TranslatedForms"
import { ForceOpen } from '../../Modules/Forms'

// CREDIT: @kuystmark

/**
 * @param {import("../../main").default} Server 
 */
const report = (Server) => {
  const reportDB = Server.ReportDB

  const canViewReports = (player) => {
    return player.isAdmin() || player.checkPermission("report") || player.checkPermission("adminpanel")
  }

  Server.Commands.register({
    name: "report",
    description: "mce.command.report.description",
    usage: "report",
    category: "General"
  }, async (data, player, args) => {
    const ui = new ActionFormData()
      .title("§eMenú de Reportes")
      .body("§7Selecciona una acción.")
      .button("§bCrear Reporte\n§fClick para crear", "textures/items/ender_pearl")
    if (canViewReports(player)) ui.button("§bVer Reportes\n§fClick para revisar", "textures/ui/Friend2")

    player.sendMessage("§eCierra el chat para mostrar el menú.")
    ForceOpen(player, ui).then(res => {
      if (!res.canceled) {
        if (res.selection === 0) makeReport(player)
        if (res.selection === 1 && canViewReports(player)) viewReports(player)
      }
    })
  })

  /**
   * @param {Player} player 
   */
  const makeReport = (player) => {
    const typeOptions = ["Reporte de jugador", "Reporte del servidor"]
    const playersList = world.getAllPlayers().map(p => p.name)
    let create = new ModalFormData()
      .title("§eFormulario de Reporte")
      .textField("§7Motivo del reporte:", "Ej: uso de hacks, insultos, bug, griefing§r")
      .dropdown("\n§7Jugador reportado - solo aplica si es reporte de jugador:", playersList)
      .dropdown("\n§7Tipo de reporte:", typeOptions)

    ForceOpen(player, create).then((res) => {
      if (!res.canceled) {
        const reporter = player.name
        const reportField = String(res.formValues[0] ?? "").trim()
        const playerTarget = res.formValues[1]
        const typeIndex = res.formValues[2]
        const createdAt = new Date().toLocaleString()
        const type = typeOptions[typeIndex] ?? typeOptions[0]
        const target = playersList[playerTarget] ?? "Sin jugador seleccionado"
        if (!reportField) return player.sendMessage("§cDebes escribir el motivo del reporte.")

        const fullReport = {
          reportData: {
            reporter,
            target,
            reportText: reportField,
            type,
            createdAt
          }
        }

        reportDB.set(`${player.name}-${Date.now()}`, fullReport)
        Server.world.getAllPlayers()
          .filter(p => p && canViewReports(p))
          .forEach(p => {
            p.sendMessage(`§6[Reportes] §e${player.name} creó un reporte${isPlayerReport(type) ? ` contra §c${target}` : " del servidor"}.`)
          })
        player.sendMessage("§aReporte enviado correctamente.")
      }
    })
  }

  const viewReports = (player) => {
    if (!canViewReports(player)) return player.sendMessage("§cNo tienes permiso para ver reportes.")
    if (!reportDB.length) return player.sendMessage("§cNo hay reportes por el momento.")

    const reportList = reportDB.keys()
    let reportsForm = new ActionFormData()
      .title("§eReportes")
      .body("§7Selecciona un reporte para ver el detalle:")

    let number = 1
    for (const id of [...reportList]) {
      const data = reportDB.get(id)?.reportData
      if (!data) {
        reportList.splice(reportList.indexOf(id), 1)
        continue
      }
      const targetText = isPlayerReport(data.type) ? `§c${data.target ?? "Sin objetivo"}` : "§6Servidor"
      const buttonLabel = `§f#${number} §e${data.reporter}\n§7Reportó a: ${targetText}`
      reportsForm.button(buttonLabel)
      number++
    }

    ForceOpen(player, reportsForm).then(res => {
      if (!res.canceled && canViewReports(player)) {
        let reportId = reportList[res.selection]
        const data = reportDB.get(reportId)?.reportData
        if (!data) return player.sendMessage("§cEse reporte ya no existe.")
        showReport(player, reportId, data)
      }
    })
  }

  const showReport = (player, reportId, reportData) => {
    let ui = new ActionFormData()
      .title("§eDetalle del Reporte")
      .body(formatFullReport(reportData))
      .button("§4Eliminar Reporte")
      .button("§cCerrar")

    ForceOpen(player, ui).then(res => {
      if (!res.canceled) {
        if (res.selection == 0) {
          let delConfirmation = new MessageFormData()
            .title("§cEliminar Reporte")
            .body("¿Seguro que deseas eliminar este reporte?")
            .button1("§cEliminar")
            .button2("§aCancelar")
          ForceOpen(player, delConfirmation).then(result => {
            if (result.selection === 0) {
              if (reportDB.has(reportId)) reportDB.delete(reportId)
              player.sendMessage("§aReporte eliminado.")
            }
          })
        }
      }
    })
  }

  const isPlayerReport = (type) => {
    return type === "Player Report" || type === "Reporte de jugador"
  }

  const formatFullReport = (data) => {
    const targetLine = isPlayerReport(data.type)
      ? `§7Jugador reportado: §c${data.target ?? "Sin objetivo"}§r\n`
      : "§7Objetivo: §6Servidor§r\n"

    return `§7Reportó: §e${data.reporter ?? "Desconocido"}§r\n${targetLine}§7Motivo: §f${data.reportText ?? "Sin motivo"}§r\n\n§7Tipo: §b${data.type ?? "Reporte"}§r\n§7Fecha: §b${data.createdAt ?? "Sin fecha"}§r\n`
  }
}

export default report
