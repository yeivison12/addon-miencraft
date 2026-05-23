import {
  ActionFormData,
  ModalFormData,
  MessageFormData
} from "../../Modules/TranslatedForms"
import { ForceOpen } from "../../Modules/Forms"
import { AnnouncementDB } from "../../Events/announcements"
import Config from "../../Configuration"

/**
 * @param {import("../../main").default} Server
 */
const announcement = (Server) => {
  Server.Commands.register({
    name: "announcement",
    description: "Gestionar anuncios automáticos (GUI sin argumentos)",
    usage: "announcement [add|remove|list|edit|interval|clear]",
    aliases: ["ann", "anuncio"],
    permission: "announcement",
    category: "Admin"
  }, async (data, player, args) => {
    const subcommand = args[0]?.toLowerCase()

    // No subcommand = open GUI panel
    if (!subcommand) {
      player.sendMessage({ translate: "mce.ui.closechat" })
      return panel_Main(player)
    }

    // Text-based subcommands
    switch (subcommand) {
      case "add": {
        if (!args[1]) return player.sendMessage("§cUso: !ann add <mensaje> [|url:<link>] [|label:<texto>]")
        const fullText = args.slice(1).join(" ")
        const parsed = parseAnnouncementText(fullText)
        if (!parsed.message) return player.sendMessage("§cEl mensaje no puede estar vacío.")

        const id = `ann_${Date.now()}`
        AnnouncementDB.set(id, parsed)

        let msg = `§a¡Anuncio agregado! §7(#${getAnnouncementIndex(id) + 1})\n§eMensaje: §r${parsed.message}`
        if (parsed.url) msg += `\n§eURL: §9${parsed.url}`
        if (parsed.urlLabel) msg += `\n§eLabel: §b${parsed.urlLabel}`
        player.sendMessage(msg)
        break
      }

      case "remove":
      case "delete": {
        if (!args[1]) return player.sendMessage("§cUso: !ann remove <número>\n§7Usa §f!ann list §7para ver la lista.")
        const entry = getEntryByInput(args[1])
        if (!entry) return player.sendMessage(`§cAnuncio no encontrado: §f${args[1]}`)
        AnnouncementDB.delete(entry.key)
        player.sendMessage(`§a¡Anuncio eliminado!`)
        break
      }

      case "list": {
        const entries = getAllEntries()
        if (entries.length === 0) return player.sendMessage("§eNo hay anuncios. Usa §a!ann add§e o §a!ann§e para abrir el panel.")

        let msg = `§e§l--- Anuncios (${entries.length}) ---§r\n`
        entries.forEach((entry, i) => {
          msg += `\n§6#${i + 1}§r §fMensaje: §r${entry.message}`
          if (entry.url) msg += `\n   §fURL: §9${entry.url}`
          if (entry.urlLabel) msg += ` §7(${entry.urlLabel})`
        })
        const interval = Server.Setting.get("announcementInterval") ?? Config.Announcements.interval
        msg += `\n\n§7Intervalo: §f${interval} minutos`
        player.sendMessage(msg)
        break
      }

      case "edit": {
        if (!args[1] || !args[2]) return player.sendMessage("§cUso: !ann edit <número> <nuevo mensaje> [|url:<link>] [|label:<texto>]")
        const entry = getEntryByInput(args[1])
        if (!entry) return player.sendMessage(`§cAnuncio no encontrado: §f${args[1]}`)
        const fullText = args.slice(2).join(" ")
        const parsed = parseAnnouncementText(fullText)
        AnnouncementDB.set(entry.key, parsed)
        player.sendMessage(`§a¡Anuncio #${args[1]} actualizado!`)
        break
      }

      case "interval": {
        if (!args[1]) {
          const current = Server.Setting.get("announcementInterval") ?? Config.Announcements.interval
          return player.sendMessage(`§eIntervalo actual: §f${current} minutos§e. Usa §a!ann interval <minutos>§e para cambiar.`)
        }
        const minutes = parseInt(args[1])
        if (isNaN(minutes) || minutes < 1) return player.sendMessage("§cEl intervalo debe ser >= 1 minuto.")
        Server.Setting.set("announcementInterval", minutes)
        if (Server.restartAnnouncementLoop) Server.restartAnnouncementLoop()
        player.sendMessage(`§aIntervalo cambiado a §f${minutes} §aminutos.`)
        break
      }

      case "clear": {
        const count = AnnouncementDB.length
        AnnouncementDB.clear()
        player.sendMessage(`§aSe eliminaron §f${count}§a anuncios.`)
        break
      }

      default:
        player.sendMessage(`§cSubcomando desconocido. Usa §a!ann§c para abrir el panel o §a!ann add/remove/list/edit/interval/clear`)
        break
    }
  })

  // ============================
  //  HELPER FUNCTIONS
  // ============================

  /**
   * Parse "message text |url:https://... |label:Click" format
   */
  const parseAnnouncementText = (fullText) => {
    const parts = fullText.split("|").map(p => p.trim())
    const result = { message: parts[0] }
    for (let i = 1; i < parts.length; i++) {
      const part = parts[i]
      if (part.toLowerCase().startsWith("url:")) result.url = part.substring(4).trim()
      else if (part.toLowerCase().startsWith("label:")) result.urlLabel = part.substring(6).trim()
    }
    return result
  }

  const getAllEntries = () => {
    const entries = []
    AnnouncementDB.forEach((key, value) => {
      entries.push({ key, ...value })
    })
    return entries
  }

  const getAnnouncementIndex = (key) => {
    const entries = getAllEntries()
    return entries.findIndex(e => e.key === key)
  }

  const getEntryByInput = (input) => {
    const entries = getAllEntries()
    const num = parseInt(input)
    if (!isNaN(num) && num >= 1 && num <= entries.length) return entries[num - 1]
    return entries.find(e => e.key === input) ?? null
  }

  // ============================
  //  GUI PANELS
  // ============================

  /**
   * Main Announcement Panel
   * @param {import("@minecraft/server").Player} player
   */
  const panel_Main = async (player) => {
    const entries = getAllEntries()
    const interval = Server.Setting.get("announcementInterval") ?? Config.Announcements.interval
    const prefix = Server.Setting.get("announcementPrefix") ?? Config.Announcements.prefix

    const form = new ActionFormData()
      .title("§l§6Panel de Anuncios")
      .body(
        `§aTotal de anuncios: §e${entries.length}\n` +
        `§aIntervalo: §e${interval} minutos\n` +
        `§aPrefijo: §r${prefix}§eMuestra§r\n\n` +
        `§7Selecciona una opción:`
      )
      .button("§l§aAgregar Anuncio\n§8Crear uno nuevo")
      .button("§l§eVer / Editar Anuncios\n§8Lista completa")
      .button("§l§bConfiguración\n§8Intervalo y prefijo")
      .button("§l§cEliminar Todos\n§8Limpiar la lista")

    const res = await ForceOpen(player, form)
    if (res?.canceled) return

    switch (res.selection) {
      case 0: return panel_Add(player)
      case 1: return panel_List(player)
      case 2: return panel_Config(player)
      case 3: return panel_ClearConfirm(player)
    }
  }

  /**
   * Add Announcement Panel
   * @param {import("@minecraft/server").Player} player
   */
  const panel_Add = async (player) => {
    const form = new ModalFormData()
      .title("§l§aAgregar Anuncio")
      .textField("§eMensaje del anuncio:\n§7Puedes usar placeholders como {PlayerName}, {Prefix}, {TotalPlayer}", "Escribe el mensaje aquí...")
      .textField("§eURL (opcional):\n§7Deja vacío si no necesitas link", "https://ejemplo.com")
      .textField("§eTexto del link (opcional):\n§7Nombre que se muestra junto a la URL", "Ej: Discord, Tienda, Web")

    const res = await ForceOpen(player, form)
    if (res?.canceled) return panel_Main(player)

    const message = res.formValues[0]?.trim()
    const url = res.formValues[1]?.trim() || null
    const urlLabel = res.formValues[2]?.trim() || null

    if (!message) {
      player.sendMessage("§cEl mensaje no puede estar vacío.")
      return panel_Add(player)
    }

    const id = `ann_${Date.now()}`
    const entry = { message }
    if (url) entry.url = url
    if (urlLabel) entry.urlLabel = urlLabel

    AnnouncementDB.set(id, entry)

    // Show preview
    const previewPrefix = Server.Setting.get("announcementPrefix") ?? Config.Announcements.prefix
    let preview = `${previewPrefix}${message}`
    if (url) {
      const label = urlLabel ? `§b§l> §a${urlLabel}: ` : "§b§l> "
      preview += `\n${label}§9§n${url}`
    }

    const confirmForm = new MessageFormData()
      .title("§l§a¡Anuncio Creado!")
      .body(
        `§aAnuncio agregado exitosamente.\n\n` +
        `§eVista previa:\n${preview}\n\n` +
        `§7¿Qué deseas hacer ahora?`
      )
      .button1("§l§7Volver al Panel")
      .button2("§l§aAgregar Otro")

    const confirmRes = await ForceOpen(player, confirmForm)
    if (confirmRes?.canceled) return
    if (confirmRes.selection === 1) return panel_Add(player)
    return panel_Main(player)
  }

  /**
   * List Announcements Panel
   * @param {import("@minecraft/server").Player} player
   */
  const panel_List = async (player) => {
    const entries = getAllEntries()

    if (entries.length === 0) {
      const emptyForm = new MessageFormData()
        .title("§l§eAnuncios")
        .body("§cNo hay anuncios configurados.\n\n§7Agrega uno desde el panel principal.")
        .button1("§l§c<== Volver")
        .button2("§l§aAgregar Anuncio")

      const emptyRes = await ForceOpen(player, emptyForm)
      if (emptyRes?.canceled) return
      if (emptyRes.selection === 1) return panel_Add(player)
      return panel_Main(player)
    }

    const form = new ActionFormData()
      .title("§l§eAnuncios")
      .body(`§aTotal: §e${entries.length}\n§7Selecciona un anuncio para ver opciones:`)

    entries.forEach((entry, i) => {
      let btnText = `§l§e#${i + 1}§r §f${entry.message}`
      if (btnText.length > 60) btnText = btnText.substring(0, 57) + "..."
      let subtitle = ""
      if (entry.url) subtitle = `§9${entry.urlLabel || "Con link"}`
      else subtitle = "§7Sin link"
      form.button(`${btnText}\n${subtitle}`)
    })

    form.button("§l§c<== Volver")

    const res = await ForceOpen(player, form)
    if (res?.canceled) return

    // Back button
    if (res.selection === entries.length) return panel_Main(player)

    // Selected an announcement
    const selected = entries[res.selection]
    if (selected) return panel_Detail(player, selected, res.selection)
    return panel_Main(player)
  }

  /**
   * Announcement Detail Panel
   * @param {import("@minecraft/server").Player} player
   * @param {object} entry
   * @param {number} index
   */
  const panel_Detail = async (player, entry, index) => {
    const previewPrefix = Server.Setting.get("announcementPrefix") ?? Config.Announcements.prefix

    let body = `§eAnuncio #${index + 1}\n\n`
    body += `§aMensaje:\n§r${entry.message}\n\n`
    if (entry.url) body += `§aURL: §9${entry.url}\n`
    if (entry.urlLabel) body += `§aLabel: §b${entry.urlLabel}\n`
    body += `\n§eVista previa en chat:\n`
    body += `${previewPrefix}${entry.message}`
    if (entry.url) {
      const label = entry.urlLabel ? `§b§l> §a${entry.urlLabel}: ` : "§b§l> "
      body += `\n${label}§9§n${entry.url}`
    }

    const form = new ActionFormData()
      .title(`§l§eAnuncio #${index + 1}`)
      .body(body)
      .button("§l§bEditar Mensaje\n§8Cambiar texto")
      .button("§l§9Editar URL\n§8Cambiar link")
      .button("§l§5Enviar Ahora\n§8Broadcast manual")
      .button("§l§4Eliminar\n§8Borrar este anuncio")
      .button("§l§c<== Volver a Lista")

    const res = await ForceOpen(player, form)
    if (res?.canceled) return

    switch (res.selection) {
      case 0: return panel_EditMessage(player, entry, index)
      case 1: return panel_EditURL(player, entry, index)
      case 2: return panel_SendNow(player, entry, index)
      case 3: return panel_DeleteConfirm(player, entry, index)
      case 4: return panel_List(player)
    }
  }

  /**
   * Edit Message Panel
   * @param {import("@minecraft/server").Player} player
   * @param {object} entry
   * @param {number} index
   */
  const panel_EditMessage = async (player, entry, index) => {
    const form = new ModalFormData()
      .title(`§l§bEditar Anuncio #${index + 1}`)
      .textField("§eNuevo mensaje:", "Escribe el nuevo mensaje...", { defaultValue: entry.message })

    const res = await ForceOpen(player, form)
    if (res?.canceled) return panel_Detail(player, entry, index)

    const newMessage = res.formValues[0]?.trim()
    if (!newMessage) {
      player.sendMessage("§cEl mensaje no puede estar vacío.")
      return panel_EditMessage(player, entry, index)
    }

    const updated = { message: newMessage }
    if (entry.url) updated.url = entry.url
    if (entry.urlLabel) updated.urlLabel = entry.urlLabel
    AnnouncementDB.set(entry.key, updated)

    player.sendMessage(`§a¡Mensaje del anuncio #${index + 1} actualizado!`)
    return panel_Detail(player, { key: entry.key, ...updated }, index)
  }

  /**
   * Edit URL Panel
   * @param {import("@minecraft/server").Player} player
   * @param {object} entry
   * @param {number} index
   */
  const panel_EditURL = async (player, entry, index) => {
    const form = new ModalFormData()
      .title(`§l§9Editar URL - Anuncio #${index + 1}`)
      .textField("§eURL:\n§7Deja vacío para quitar el link", "https://ejemplo.com", { defaultValue: entry.url ?? "" })
      .textField("§eTexto del link:\n§7Nombre visible junto a la URL", "Ej: Discord, Tienda", { defaultValue: entry.urlLabel ?? "" })

    const res = await ForceOpen(player, form)
    if (res?.canceled) return panel_Detail(player, entry, index)

    const url = res.formValues[0]?.trim() || null
    const urlLabel = res.formValues[1]?.trim() || null

    const updated = { message: entry.message }
    if (url) updated.url = url
    if (urlLabel) updated.urlLabel = urlLabel
    AnnouncementDB.set(entry.key, updated)

    player.sendMessage(`§a¡URL del anuncio #${index + 1} actualizada!`)
    return panel_Detail(player, { key: entry.key, ...updated }, index)
  }

  /**
   * Send Now - Broadcast one announcement manually
   * @param {import("@minecraft/server").Player} player
   * @param {object} entry
   * @param {number} index
   */
  const panel_SendNow = async (player, entry, index) => {
    const prefix = Server.Setting.get("announcementPrefix") ?? Config.Announcements.prefix
    const separator = "§8§m                                        §r"
    const { world } = Server.Minecraft

    const players = world.getAllPlayers()
    players.forEach(p => {
      if (!p?.isValid) return
      let fullMessage = `\n${separator}\n${prefix}${entry.message}`
      if (entry.url) {
        const label = entry.urlLabel ? `§b§l> §a${entry.urlLabel}: ` : "§b§l> "
        fullMessage += `\n${label}§9§n${entry.url}`
      }
      fullMessage += `\n${separator}`
      p.sendMessage(fullMessage)
    })

    player.sendMessage(`§a¡Anuncio #${index + 1} enviado a ${players.length} jugadores!`)
    return panel_Detail(player, entry, index)
  }

  /**
   * Delete Confirmation Panel
   * @param {import("@minecraft/server").Player} player
   * @param {object} entry
   * @param {number} index
   */
  const panel_DeleteConfirm = async (player, entry, index) => {
    const form = new MessageFormData()
      .title("§l§4Confirmar Eliminación")
      .body(
        `§c¿Estás seguro de que quieres eliminar este anuncio?\n\n` +
        `§eAnuncio #${index + 1}:\n§r${entry.message}\n\n` +
        `§c§lEsta acción no se puede deshacer.`
      )
      .button1("§l§aCancelar")
      .button2("§l§4Eliminar")

    const res = await ForceOpen(player, form)
    if (res?.canceled) return panel_Detail(player, entry, index)

    if (res.selection === 1) {
      AnnouncementDB.delete(entry.key)
      player.sendMessage(`§a¡Anuncio #${index + 1} eliminado!`)
      return panel_List(player)
    }
    return panel_Detail(player, entry, index)
  }

  /**
   * Configuration Panel
   * @param {import("@minecraft/server").Player} player
   */
  const panel_Config = async (player) => {
    const currentInterval = Server.Setting.get("announcementInterval") ?? Config.Announcements.interval
    const currentPrefix = Server.Setting.get("announcementPrefix") ?? Config.Announcements.prefix

    const form = new ModalFormData()
      .title("§l§bConfiguración de Anuncios")
      .textField(
        "§eIntervalo entre anuncios (minutos):\n§7Mínimo 1 minuto",
        "5",
        { defaultValue: `${currentInterval}` }
      )
      .textField(
        "§ePrefijo de los anuncios:\n§7Se muestra antes del mensaje. Usa § para colores.",
        "§6§l[Anuncio] §r§e",
        { defaultValue: currentPrefix }
      )

    const res = await ForceOpen(player, form)
    if (res?.canceled) return panel_Main(player)

    // Interval
    const newInterval = parseInt(res.formValues[0])
    if (!isNaN(newInterval) && newInterval >= 1) {
      Server.Setting.set("announcementInterval", newInterval)
      if (Server.restartAnnouncementLoop) Server.restartAnnouncementLoop()
    } else {
      player.sendMessage("§cIntervalo inválido, se mantuvo el anterior.")
    }

    // Prefix
    const newPrefix = res.formValues[1]?.trim()
    if (newPrefix) {
      Server.Setting.set("announcementPrefix", newPrefix)
    }

    const savedInterval = Server.Setting.get("announcementInterval") ?? Config.Announcements.interval
    const savedPrefix = Server.Setting.get("announcementPrefix") ?? Config.Announcements.prefix
    player.sendMessage(`§a¡Configuración guardada!\n§eIntervalo: §f${savedInterval} min\n§ePrefijo: §r${savedPrefix}§eMuestra`)
    return panel_Main(player)
  }

  /**
   * Clear All Confirmation Panel
   * @param {import("@minecraft/server").Player} player
   */
  const panel_ClearConfirm = async (player) => {
    const count = AnnouncementDB.length

    if (count === 0) {
      player.sendMessage("§eNo hay anuncios para eliminar.")
      return panel_Main(player)
    }

    const form = new MessageFormData()
      .title("§l§4Eliminar Todos los Anuncios")
      .body(
        `§c¿Estás seguro de que quieres eliminar TODOS los anuncios?\n\n` +
        `§eTotal: §f${count} anuncio(s)\n\n` +
        `§c§lEsta acción no se puede deshacer.`
      )
      .button1("§l§aCancelar")
      .button2("§l§4Eliminar Todos")

    const res = await ForceOpen(player, form)
    if (res?.canceled) return panel_Main(player)

    if (res.selection === 1) {
      AnnouncementDB.clear()
      player.sendMessage(`§aSe eliminaron §f${count}§a anuncios.`)
    }
    return panel_Main(player)
  }
}

export default announcement
