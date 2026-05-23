import * as mc from "@minecraft/server"
import * as ui from "../../Modules/TranslatedForms"
import { ActionFormData, ModalFormData } from "../../Modules/TranslatedForms"
import { ForceOpen } from "../../Modules/Forms"
import ChestFormData from "../../Modules/ChestForms"
import Kit from "../../Modules/Data/Kit"
import Utility from "../../Modules/Utility"
import { Database } from "../../Modules/Database"

const CategoryDB = new Database("KitCategoryConfig")

/**
 * @param {import("../../main").default} Server
 */
const kitCommand = (Server) => {

  const formatCooldown = (seconds) => {
    if (seconds < 60) return `${seconds}s`
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`
    return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`
  }

  const getRanks = () => {
    return Server.Ranks.getRanks().filter(r => r !== "mce:default_rank")
  }

  const parseDesc = (desc) => (desc || "").replace(/\\n/g, "\n")

  const descTooltip = "Usa \\n para saltar línea\nEjemplo: Linea 1\\nLinea 2\n\nUsa § para colores:\n§a = verde\n§c = rojo\n§e = amarillo\n§f = blanco\n§7 = gris\n§l = negrita\n§r = reset"

  // ── Helpers de categoría ────────────────────────────────────────────────────

  const getCategory = (key) => {
    const defaults = {
      rank: { name: "§dKits de Rango", icon: "minecraft:book_written",  slot: 11 },
      free: { name: "§aKits Gratis",   icon: "minecraft:chest",         slot: 13 }
    }
    return CategoryDB.get(key) ?? defaults[key]
  }

  // ── UI Admin ────────────────────────────────────────────────────────────────

  const AdminUI = {}

  AdminUI.mainMenu = async (player) => {
    const kits = Kit.getKits()

    const menu = new ActionFormData()
      .title("§6Admin — Kits")
      .body(`§aKits registrados: §f${kits.length}`)
      .button("Crear Kit",          "textures/items/book_written")
      .button("Editar Kit",         "textures/items/book_writable")
      .button("Eliminar Kit",       "textures/blocks/barrier")
      .button("Editar Categorías",  "textures/ui/settings_glyph_color_2x")
      .button("Cerrar",             "textures/blocks/door_wood_upper")

    const res = await ForceOpen(player, menu)
    if (res.canceled || res.selection === 4) return

    if (res.selection === 0) return AdminUI.createKit(player)
    if (res.selection === 1) return AdminUI.selectKit(player, "edit")
    if (res.selection === 2) return AdminUI.selectKit(player, "delete")
    if (res.selection === 3) return AdminUI.editCategories(player)
  }

  AdminUI.createKit = async (player) => {
    const inventory = player.getComponent("minecraft:inventory").container

    let itemCount = 0
    let itemList = ""
    for (let i = 0; i < inventory.size; i++) {
      const item = inventory.getItem(i)
      if (!item) continue
      itemCount++
      itemList += `§7- §f${item.amount}x §e${Utility.getItemname(item)}\n`
    }

    if (itemCount === 0) {
      return player.sendMessage("§cNo tienes items en el inventario para crear un kit.")
    }

    const confirm = new ActionFormData()
      .title("§6Crear Kit")
      .body(
        `§aSe creará un kit con §f${itemCount} §atipo(s) de items:\n\n` +
        itemList +
        `\n§7¿Deseas continuar?`
      )
      .button("§aContinuar", "textures/items/book_written")
      .button("§cCancelar",  "textures/blocks/barrier")

    const confirmRes = await ForceOpen(player, confirm)
    if (confirmRes.canceled || confirmRes.selection === 1) return AdminUI.mainMenu(player)

    const ranks = getRanks()
    const rankOptions = ["Todos (sin restricción)", ...ranks]

    const form = new ModalFormData()
      .title("§6Crear Kit — Configuración")
      .textField(
        "Nombre del kit:",
        "ej: Starter, VIP, etc."
      )
      .textField(
        "Icono (minecraft:nombre):",
        "ej: minecraft:diamond",
        { defaultValue: "minecraft:book_written" }
      )
      .textField(
        "Descripción:",
        "ej: §aKit inicial§r\\nBuena suerte",
        { tooltip: descTooltip }
      )
      .textField(
        "Precio (0 = gratis):",
        "ej: 500",
        { defaultValue: "0" }
      )
      .dropdown("Rango requerido:", rankOptions)
      .textField(
        "Cooldown en segundos (0 = sin cooldown):",
        "ej: 3600",
        { defaultValue: "0" }
      )

    const res = await ForceOpen(player, form)
    if (res.canceled) return AdminUI.mainMenu(player)

    const [kitName, icon, description, priceStr, rankIndex, cooldownStr] = res.formValues
    const cooldown = Math.max(0, parseInt(cooldownStr) || 0)
    const price = Math.max(0, parseInt(priceStr) || 0)

    if (!kitName || kitName.trim() === "") {
      player.sendMessage("§cEl nombre del kit no puede estar vacío.")
      return AdminUI.mainMenu(player)
    }

    if (Kit.hasKit(kitName.trim())) {
      player.sendMessage(`§cYa existe un kit con el nombre "§e${kitName}§c".`)
      return AdminUI.mainMenu(player)
    }

    const requiredRank = rankIndex === 0 ? null : ranks[rankIndex - 1]

    Kit.setKit(kitName.trim(), {
      name:         kitName.trim(),
      icon:         icon?.trim() || "minecraft:book_written",
      description:  description?.trim() || "",
      price:        price,
      requiredRank: requiredRank,
      cooldown:     cooldown
    })

    await Kit.saveInventory(player, kitName.trim())

    player.sendMessage(`§aKit "§e${kitName.trim()}§a" creado con §f${itemCount} §atipo(s) de items.`)
    return AdminUI.mainMenu(player)
  }


  AdminUI.editCategories = async (player) => {
    const rank = getCategory("rank")
    const free = getCategory("free")

    // Vista previa en cofre
    const preview = new ChestFormData("small")
      .title("§6Editar Categorías")

    preview.button(
      rank.slot,
      rank.name,
      [`§7Icono: §f${rank.icon}`, `§7Slot: §f${rank.slot}`, ``, `§eClick para editar`],
      rank.icon, 1, false
    )
    preview.button(
      free.slot,
      free.name,
      [`§7Icono: §f${free.icon}`, `§7Slot: §f${free.slot}`, ``, `§eClick para editar`],
      free.icon, 1, false
    )
    // Volver
    preview.button(26, `§7Volver`, [`§7Regresa al menú admin`], "minecraft:oak_door", 1, false)

    const res = await ForceOpen(player, preview)
    if (res.canceled) return AdminUI.mainMenu(player)
    if (res.selection === 26) return AdminUI.mainMenu(player)

    const editingKey  = res.selection === rank.slot ? "rank" : res.selection === free.slot ? "free" : null
    if (!editingKey) return AdminUI.editCategories(player)

    const current = getCategory(editingKey)
    const label   = editingKey === "rank" ? "Kits de Rango" : "Kits Gratis"

    const form = new ModalFormData()
      .title(`§6Editar — ${label}`)
      .textField(
        "Nombre (usa § para colores):",
        "ej: §dKits de Rango",
        { defaultValue: current.name }
      )
      .textField(
        "Icono (minecraft:nombre):",
        "ej: minecraft:diamond",
        { defaultValue: current.icon }
      )
      .textField(
        "Slot en el cofre (0-26):",
        "ej: 11",
        { defaultValue: String(current.slot) }
      )

    const formRes = await ForceOpen(player, form)
    if (formRes.canceled) return AdminUI.editCategories(player)

    const [name, icon, slotStr] = formRes.formValues
    const slot = Math.min(25, Math.max(0, parseInt(slotStr) || current.slot))

    // Verificar que los dos slots no choquen
    const otherKey  = editingKey === "rank" ? "free" : "rank"
    const otherSlot = getCategory(otherKey).slot
    if (slot === otherSlot) {
      player.sendMessage("§cEse slot ya lo usa la otra categoría. Elige otro.")
      return AdminUI.editCategories(player)
    }

    CategoryDB.set(editingKey, {
      name: name?.trim() || current.name,
      icon: icon?.trim() || current.icon,
      slot: slot
    })

    player.sendMessage(`§aCategoría §e"${label}"§a actualizada.`)
    return AdminUI.editCategories(player)
  }

  AdminUI.selectKit = async (player, action) => {
    const kits = Kit.getKits()

    if (kits.length === 0) {
      player.sendMessage("§cNo hay kits creados.")
      return AdminUI.mainMenu(player)
    }

    const form = new ActionFormData()
      .title(action === "edit" ? "§6Editar Kit" : "§cEliminar Kit")
      .body("§aSelecciona un kit:")

    kits.forEach(k => {
      const items = Kit.getKitItems(k.name)
      const price = k.data.price ?? 0
      form.button(
        `${k.name}\n§7${items.length} items | ${price > 0 ? `$${Utility.formatMoney(price)}` : "Gratis"} | Cooldown: ${k.data.cooldown > 0 ? formatCooldown(k.data.cooldown) : "Ninguno"}`,
        "textures/items/book_written"
      )
    })
    form.button("§7Volver", "textures/blocks/barrier")

    const res = await ForceOpen(player, form)
    if (res.canceled || res.selection === kits.length) return AdminUI.mainMenu(player)

    const selectedKit = kits[res.selection]

    if (action === "edit") return AdminUI.editKit(player, selectedKit)
    if (action === "delete") return AdminUI.deleteKit(player, selectedKit)
  }

  AdminUI.editKit = async (player, kit) => {
    const items = Kit.getKitItems(kit.name)
    const slotActual = kit.data.slot ?? "Auto"
    const menu = new ActionFormData()
      .title(`§6Editar — ${kit.name}`)
      .body(
        `§aKit: §e${kit.name}\n` +
        `§7Items: §f${items.length} | ` +
        `Precio: §f${kit.data.price > 0 ? `$${Utility.formatMoney(kit.data.price)}` : "Gratis"} | ` +
        `Rango: §e${kit.data.requiredRank || "Todos"}\n` +
        `§7Slot en cofre: §e${slotActual}`
      )
      .button("§aEditar Items",       "textures/items/chest_front")
      .button("§eEditar Propiedades", "textures/items/book_writable")
      .button("§7Volver",             "textures/blocks/barrier")

    const res = await ForceOpen(player, menu)
    if (res.canceled || res.selection === 2) return AdminUI.selectKit(player, "edit")
    if (res.selection === 0) return AdminUI.editKitItems(player, kit)
    if (res.selection === 1) return AdminUI.editKitProps(player, kit)
  }

  // ── Editor visual de items (cofre doble) ────────────────────────────────────

  AdminUI.editKitItems = async (player, kit) => {
    const KIT_SLOTS   = 27   // filas 0-2 del cofre doble
    const INV_DISPLAY = 18   // filas 3-4 para mostrar inventario (2 filas × 9)
    const INV_SIZE    = 36   // slots reales del inventario del jugador

    // ── Cargar items del kit en array indexado por slot ──
    const saved    = Kit.getKitItems(kit.name)
    const kitSlots = new Array(KIT_SLOTS).fill(null)
    saved.forEach(entry => {
      const s = (entry.slot >= 0 && entry.slot < KIT_SLOTS) ? entry.slot : -1
      if (s !== -1 && !kitSlots[s]) {
        kitSlots[s] = entry.item.clone()
      } else {
        const free = kitSlots.findIndex(x => x === null)
        if (free !== -1) kitSlots[free] = entry.item.clone()
      }
    })

    // ── Cargar inventario del jugador como referencia virtual ──
    const container = player.getComponent("minecraft:inventory").container
    const invItems  = []
    for (let i = 0; i < INV_SIZE; i++) {
      const item = container.getItem(i)
      invItems.push(item ? item.clone() : null)
    }

    // 2 páginas: página 0 → inv[0..17], página 1 → inv[18..35]
    const totalPages = Math.ceil(INV_SIZE / INV_DISPLAY) // = 2
    let invPage = 0

    while (true) {
      const form = new ChestFormData("shop")
        .title(`§6Editar Kit §e${kit.name}`)

      // ── Filas 0-2 (slots 0-26): Items del kit ──
      for (let i = 0; i < KIT_SLOTS; i++) {
        const item = kitSlots[i]
        if (!item) continue
        form.button(
          i,
          `§e${Utility.getItemname(item)}`,
          [
            `§7Cantidad: §f${item.amount}`,
            `§c§lClick para quitar del kit`
          ],
          item.typeId,
          Math.min(item.amount, 99),
          false
        )
      }

      // ── Filas 3-4 (slots 27-44): Página de inventario ──
      const pageStart = invPage * INV_DISPLAY
      for (let j = 0; j < INV_DISPLAY; j++) {
        const invIndex = pageStart + j
        if (invIndex >= INV_SIZE) break
        const item = invItems[invIndex]
        if (!item) continue
        form.button(
          27 + j,
          `§a${Utility.getItemname(item)}`,
          [
            `§7Cantidad: §f${item.amount}`,
            `§a§lClick para añadir al kit`
          ],
          item.typeId,
          Math.min(item.amount, 99),
          false
        )
      }

      // ── Fila 5 (slots 45-53): Controles ──
      const kitCount = kitSlots.filter(x => x !== null).length

      form.button(45, `§a§lGuardar`,
        [`§7${kitCount} item(s) en el kit`, `§aGuarda los cambios`],
        "minecraft:chest", 1
      )
      form.button(46, `§c§lDescartar`,
        [`§7Cierra sin guardar`, `§cSe perderán los cambios`],
        "minecraft:barrier", 1
      )
      form.button(48, `§7◀ Anterior`,
        [`§8Página ${invPage + 1}/${totalPages}`],
        "minecraft:arrow", 1
      )
      form.button(49,
        `§fInv §e${invPage + 1}§f/§e${totalPages}`,
        [`§8Página actual del inventario`],
        "minecraft:paper", 1
      )
      form.button(50, `§7Siguiente ▶`,
        [`§8Página ${invPage + 1}/${totalPages}`],
        "minecraft:arrow", 1
      )
      form.button(53,
        `§7Kit: §e${kitCount}§7/§f${KIT_SLOTS}`,
        [`§8Slots usados en el kit`],
        "minecraft:book_written", 1
      )

      const res = await ForceOpen(player, form)

      // X o cierre = pedir confirmación
      if (res.canceled) {
        const dr = new ActionFormData()
          .title("§c¿Descartar cambios?")
          .body("§7Los cambios no guardados se perderán.")
          .button("§cSí, descartar", "textures/blocks/barrier")
          .button("§aVolver al editor", "textures/items/chest_front")
        const drRes = await ForceOpen(player, dr)
        if (drRes.canceled || drRes.selection === 0) return AdminUI.editKit(player, kit)
        continue
      }

      const sel = res.selection

      // Guardar
      if (sel === 45) {
        const oldItems = Kit.getKitItems(kit.name)
        for (const entry of oldItems) await entry.itemDB.delete()
        for (let i = 0; i < KIT_SLOTS; i++) {
          if (kitSlots[i]) await Kit.addItem(kitSlots[i].clone(), kit.name, i)
        }
        player.sendMessage(`§aKit "§e${kit.name}§a" guardado con §f${kitCount} §atipo(s) de items.`)
        return AdminUI.editKit(player, { name: kit.name, data: Kit.getKit(kit.name) ?? kit.data })
      }

      // Descartar
      if (sel === 46) {
        player.sendMessage(`§7Cambios descartados.`)
        return AdminUI.editKit(player, kit)
      }

      // Paginación
      if (sel === 48) { invPage = (invPage - 1 + totalPages) % totalPages; continue }
      if (sel === 50) { invPage = (invPage + 1) % totalPages; continue }

      // Click en slot del kit (0-26): quitar item → devolver a inventario virtual
      if (sel >= 0 && sel < KIT_SLOTS) {
        const item = kitSlots[sel]
        if (!item) continue
        const freeSlot = invItems.findIndex(x => x === null)
        if (freeSlot !== -1) {
          invItems[freeSlot] = item
          // Ir a la página donde quedó
          invPage = Math.floor(freeSlot / INV_DISPLAY)
        }
        kitSlots[sel] = null
        player.sendMessage(`§e${Utility.getItemname(item)} §7quitado del kit.`)
        continue
      }

      // Click en slot de inventario (27-44): añadir al kit
      if (sel >= 27 && sel <= 44) {
        const invIndex = pageStart + (sel - 27)
        if (invIndex >= INV_SIZE) continue
        const item = invItems[invIndex]
        if (!item) continue
        if (kitCount >= KIT_SLOTS) {
          player.sendMessage(`§cEl kit está lleno (máximo ${KIT_SLOTS} items).`)
          continue
        }
        const freeKit = kitSlots.findIndex(x => x === null)
        kitSlots[freeKit] = item
        invItems[invIndex] = null
        player.sendMessage(`§a${item.amount}x §e${Utility.getItemname(item)} §aañadido al kit.`)
        continue
      }
    }
  }

  // ── Editor de propiedades (antiguo editKit) ─────────────────────────────────

  AdminUI.editKitProps = async (player, kit) => {
    const ranks = getRanks()
    const rankOptions = ["Todos (sin restricción)", ...ranks]
    const currentRankIndex = kit.data.requiredRank
      ? rankOptions.indexOf(kit.data.requiredRank)
      : 0

    const form = new ModalFormData()
      .title(`§6Propiedades — ${kit.name}`)
      .textField(
        "Icono (minecraft:nombre):",
        "ej: minecraft:diamond",
        { defaultValue: kit.data.icon || "minecraft:book_written" }
      )
      .textField(
        "Descripción:",
        "ej: §aKit inicial§r\\nBuena suerte",
        {
          defaultValue: kit.data.description || "",
          tooltip: descTooltip
        }
      )
      .textField(
        "Precio (0 = gratis):",
        "ej: 500",
        { defaultValue: String(kit.data.price ?? 0) }
      )
      .dropdown(
        "Rango requerido:",
        rankOptions,
        { defaultValueIndex: currentRankIndex < 0 ? 0 : currentRankIndex }
      )
      .textField(
        "Cooldown en segundos:",
        "ej: 3600",
        { defaultValue: String(kit.data.cooldown ?? 0) }
      )
      .textField(
        "Slot en el cofre (0-25, vacío = automático):",
        "ej: 4",
        { defaultValue: kit.data.slot != null ? String(kit.data.slot) : "" }
      )

    const res = await ForceOpen(player, form)
    if (res.canceled) return AdminUI.editKit(player, kit)

    const [icon, description, priceStr, rankIndex, cooldownStr, slotStr] = res.formValues
    const cooldown = Math.max(0, parseInt(cooldownStr) || 0)
    const price    = Math.max(0, parseInt(priceStr) || 0)
    const requiredRank = rankIndex === 0 ? null : ranks[rankIndex - 1]

    const slotParsed = parseInt(slotStr)
    const slot = (!slotStr || slotStr.trim() === "" || isNaN(slotParsed))
      ? null
      : Math.min(25, Math.max(0, slotParsed))

    // Verificar conflicto de slot con otros kits de la misma categoría
    if (slot !== null) {
      const allKits     = Kit.getKits()
      const isRankKit   = !!requiredRank
      const conflicting = allKits.find(k =>
        k.name !== kit.name &&
        k.data.slot === slot &&
        !!k.data.requiredRank === isRankKit
      )
      if (conflicting) {
        player.sendMessage(`§cEl slot §e${slot}§c ya lo usa el kit §e"${conflicting.name}"§c. Elige otro.`)
        return AdminUI.editKitProps(player, kit)
      }
    }

    Kit.setKit(kit.name, {
      ...kit.data,
      icon:         icon?.trim() || "minecraft:book_written",
      description:  description?.trim() || "",
      price:        price,
      requiredRank: requiredRank,
      cooldown:     cooldown,
      slot:         slot
    })

    player.sendMessage(`§aKit "§e${kit.name}§a" actualizado.${slot !== null ? ` Slot: §f${slot}` : " Posición automática."}`)
    return AdminUI.editKit(player, { name: kit.name, data: Kit.getKit(kit.name) })
  }

  AdminUI.deleteKit = async (player, kit) => {
    const confirm = new ActionFormData()
      .title("§cEliminar Kit")
      .body(`§7¿Estás seguro que deseas eliminar el kit §e"${kit.name}"§7?\n§cEsta acción no se puede deshacer.`)
      .button("§cSí, eliminar", "textures/items/flint_and_steel")
      .button("§aCancelar",     "textures/items/bucket_water")

    const res = await ForceOpen(player, confirm)
    if (res.canceled || res.selection === 1) return AdminUI.selectKit(player, "delete")

    await Kit.removeKit(kit.name)
    player.sendMessage(`§aKit "§e${kit.name}§a" eliminado.`)
    return AdminUI.mainMenu(player)
  }

  // ── UI Jugador ──────────────────────────────────────────────────────────────

  const PlayerUI = {}

  // ── Menú principal: dos categorías ─────────────────────────────────────────

  PlayerUI.mainMenu = async (player) => {
    const allKits   = Kit.getKits()
    const rankKits  = allKits.filter(k => !!k.data.requiredRank)
    const freeKits  = allKits.filter(k => !k.data.requiredRank)

    if (allKits.length === 0) {
      return player.sendMessage("§cNo hay kits disponibles en el servidor.")
    }

    const catRank = getCategory("rank")
    const catFree = getCategory("free")

    const form = new ChestFormData("small")
      .title("§6Selecciona una categoría")

    form.button(
      catRank.slot,
      catRank.name,
      [
        `§7Kits exclusivos por rango`,
        ``,
        `§f${rankKits.length} §7kit(s) disponibles`,
        `§cAlgunos requieren rango especial`
      ],
      catRank.icon,
      rankKits.length || 1,
      false
    )

    form.button(
      catFree.slot,
      catFree.name,
      [
        `§7Kits accesibles para todos`,
        ``,
        `§f${freeKits.length} §7kit(s) disponibles`,
        `§aSin requisitos de rango`
      ],
      catFree.icon,
      freeKits.length || 1,
      false
    )

    const res = await ForceOpen(player, form)
    if (res.canceled) return

    if (res.selection === catRank.slot) return PlayerUI.categoryMenu(player, rankKits, catRank.name)
    if (res.selection === catFree.slot) return PlayerUI.categoryMenu(player, freeKits, catFree.name)
    return PlayerUI.mainMenu(player)
  }

  // ── Menú de kits por categoría (cofre pequeño) ──────────────────────────────

  PlayerUI.categoryMenu = async (player, kits, title) => {
    if (kits.length === 0) {
      player.sendMessage("§cNo hay kits en esta categoría.")
      return PlayerUI.mainMenu(player)
    }

    const form = new ChestFormData("small")
      .title(title)

    const slotToKit = {}

    // ── Paso 1: colocar kits con slot fijo ──
    const usedSlots = new Set()
    kits.forEach(k => {
      if (k.data.slot == null || k.data.slot > 25 || k.data.slot < 0) return
      if (usedSlots.has(k.data.slot)) return
      usedSlots.add(k.data.slot)
      slotToKit[k.data.slot] = k
    })

    // ── Paso 2: kits sin slot fijo → primer slot libre ──
    kits.forEach(k => {
      if (k.data.slot != null && !usedSlots.has(k.data.slot) === false && slotToKit[k.data.slot] === k) return
      if (slotToKit[Object.keys(slotToKit).find(s => slotToKit[s] === k)]) return
      if (k.data.slot != null && slotToKit[k.data.slot] === k) return
      // kit sin slot asignado o con conflicto
      if (k.data.slot != null && slotToKit[k.data.slot] === k) return
      let free = 0
      while (usedSlots.has(free)) free++
      if (free > 25) return
      usedSlots.add(free)
      slotToKit[free] = k
    })

    // ── Renderizar ──
    Object.entries(slotToKit).forEach(([slotStr, k]) => {
      const slot      = parseInt(slotStr)
      const kitItems  = Kit.getKitItems(k.name)
      const price     = k.data.price ?? 0
      const hasRank   = !k.data.requiredRank || player.hasTag(k.data.requiredRank)
      const cooldownLeft = Kit.getCooldown(player.name, k.name)
      const desc      = []

      if (!hasRank) {
        desc.push("§c§lKit Bloqueado")
        desc.push("")
        desc.push(`§7Rango requerido: §e${k.data.requiredRank}`)
        desc.push("")
        desc.push("§cNo tienes este rango.")
        desc.push("§7Habla con un §badmin§7 para adquirirlo.")
        desc.push("")
        desc.push("§8Contenido:")
        kitItems.forEach(e => desc.push(`§8${e.item.amount}x ${Utility.getItemname(e.item)}`))
        form.button(slot, `§8${k.name}`, desc, "minecraft:barrier", 1, false)
      } else {
        if (k.data.description) {
          parseDesc(k.data.description).split("\n").forEach(l => desc.push(l))
          desc.push("")
        }
        desc.push(cooldownLeft > 0 ? `§cCooldown: ${formatCooldown(cooldownLeft)}` : `§aDisponible`)
        desc.push(price > 0 ? `§6Precio: §f$${Utility.formatMoney(price)}` : `§aPrecio: §fGratis`)
        desc.push(k.data.requiredRank ? `§7Rango: §e${k.data.requiredRank}` : `§7Rango: §aTodos`)
        desc.push("")
        desc.push("§7Contenido:")
        kitItems.forEach(e => desc.push(`§f${e.item.amount}x §e${Utility.getItemname(e.item)}`))
        form.button(slot, `§e${k.name}`, desc, k.data.icon || "minecraft:book_written", 1, false)
      }
    })

    const res = await ForceOpen(player, form)
    if (res.canceled || res.selection === 26) return PlayerUI.mainMenu(player)

    const selectedKit = slotToKit[res.selection]
    if (!selectedKit) return PlayerUI.categoryMenu(player, kits, title)

    const hasRank = !selectedKit.data.requiredRank || player.hasTag(selectedKit.data.requiredRank)

    if (!hasRank) {
      const lockForm = new ActionFormData()
        .title("§c§lKit Bloqueado")
        .body(
          `§cNo tienes el rango §e${selectedKit.data.requiredRank}§c\n` +
          `necesario para usar §e"${selectedKit.name}"§c.\n\n` +
          `§7Habla con un §badministrador§7\n` +
          `del servidor para adquirirlo.`
        )
        .button("§aEntendido",     "textures/items/book_written")
        .button("§7Ver más kits",  "textures/ui/icon_recipe_nature")

      const lockRes = await ForceOpen(player, lockForm)
      if (lockRes.selection === 1) return PlayerUI.categoryMenu(player, kits, title)
      return
    }

    await PlayerUI.useKit(player, selectedKit, kits, title)
  }

  PlayerUI.useKit = async (player, kit, kits, title) => {
    const cooldownLeft = Kit.getCooldown(player.name, kit.name)
    const price = kit.data.price ?? 0

    if (cooldownLeft > 0) {
      return player.sendMessage(`§cDebes esperar §e${formatCooldown(cooldownLeft)} §cpara usar este kit.`)
    }

    // Verificar dinero
    if (price > 0) {
      const playerMoney = player.getMoney()
      if (price > playerMoney) {
        const falta = price - playerMoney
        return player.sendMessage(`§cFondos insuficientes. Te faltan §e$${Utility.formatMoney(falta)} §cpara este kit.`)
      }
    }

    const items = Kit.getKitItems(kit.name)
    const inventory = player.getComponent("minecraft:inventory").container

    if (inventory.emptySlotsCount < items.length) {
      return player.sendMessage(`§cNecesitas al menos §e${items.length} §ceslots libres en tu inventario.`)
    }

    const itemList = items.map(e =>
      `§7- §f${e.item.amount}x §e${Utility.getItemname(e.item)}`
    ).join("\n")

    const confirm = new ActionFormData()
      .title(`§6Kit — ${kit.name}`)
      .body(
        (kit.data.description ? `${parseDesc(kit.data.description)}\n\n` : "") +
        `§aRecibirás:\n\n` +
        itemList +
        (price > 0 ? `\n\n§6Precio: §f$${Utility.formatMoney(price)}` : "") +
        (kit.data.cooldown > 0 ? `\n§7Cooldown: §e${formatCooldown(kit.data.cooldown)}` : "")
      )
      .button("§aRecibir Kit", "textures/items/book_written")
      .button("§cCancelar",    "textures/blocks/barrier")

    const res = await ForceOpen(player, confirm)
    if (res.canceled || res.selection === 1) return PlayerUI.categoryMenu(player, kits, title)

    // Descontar dinero si tiene precio
    if (price > 0) {
      const playerMoney = player.getMoney()
      if (price > playerMoney) {
        const falta = price - playerMoney
        return player.sendMessage(`§cFondos insuficientes. Te faltan §e$${Utility.formatMoney(falta)} §cpara este kit.`)
      }
      await player.setMoney(playerMoney - price)
    }

    await Kit.giveKit(player, kit.name)
    Kit.setCooldown(player.name, kit.name)

    player.sendMessage(
      price > 0
        ? `§aRecibiste el kit §e"${kit.name}"§a por §f$${Utility.formatMoney(price)}§a.`
        : `§aRecibiste el kit §e"${kit.name}"§a.`
    )
  }

  // ── Comandos ────────────────────────────────────────────────────────────────

  Server.Commands.register({
    name: "kit",
    description: "Ver y usar kits disponibles",
    usage: "kit",
    category: "General"
  }, async (data, player, args) => {
    player.sendMessage({ translate: "mce.ui.closechat" })
    await PlayerUI.mainMenu(player)
  })

  Server.Commands.register({
    name: "kitadmin",
    description: "Administrar kits",
    usage: "kitadmin",
    category: "General",
    permission: "admin"
  }, async (data, player, args) => {
    if (args[0]?.toLowerCase() === "create") {
      player.sendMessage({ translate: "mce.ui.closechat" })
      return AdminUI.createKit(player)
    }
    player.sendMessage({ translate: "mce.ui.closechat" })
    await AdminUI.mainMenu(player)
  })
}

export default kitCommand