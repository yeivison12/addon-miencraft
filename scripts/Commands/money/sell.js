import Sell from "../../Modules/Data/Sell"
import Utility from "../../Modules/Utility"
import { ForceOpen } from "../../Modules/Forms"
import { ItemStack, Player } from "@minecraft/server"
import * as ui from "../../Modules/TranslatedForms"
import ChestFormData from "../../Modules/ChestForms"
import { logSale } from "../../Modules/SalesLogger";
import EventEmitter from "../../Modules/EventEmitter"

const sell = (Server) => {
  const SellForm = {}

  const findItem = (player, itemId) => {
    const inventory = player.getComponent("minecraft:inventory").container
    for (let slot = 0; slot < inventory.size; slot++) {
      if (inventory.getItem(slot)?.typeId == itemId) return true
    }
    return false
  }

  SellForm.selectItem = async (player, items, page = 1, search = true) => {
    items.sort((a, b) => Utility.compareString(a.displayname, b.displayname))
    const onlyShowOwnedItems = player.getDynamicProperty("Sell_onlyShowOwnedItems") ?? false
    if (onlyShowOwnedItems) items = items.filter(({ itemid }) => findItem(player, itemid))

    const pages = Math.ceil(items.length / 45)
    let selectItemForm = new ChestFormData("shop")
      .title(`§l§eItem Sell`)

    selectItemForm.pattern([5, 0], [
      'sg<gxg>go'
    ], {
      "s": search ? { data: { itemName: `§7Buscar Items`, itemDesc: [], enchanted: false, stackAmount: 1 }, iconPath: 'minecraft:spyglass' } : null,
      "x": { data: { itemName: `§cCerrar`, itemDesc: [], enchanted: false, stackAmount: 1 }, iconPath: 'minecraft:barrier' },
      ">": { data: { itemName: '§aSiguiente Pagina', itemDesc: ["", `§8Paginas: ${page} / ${pages}`], enchanted: false, stackAmount: 1 }, iconPath: 'textures/icons/right_arrow' },
      "<": { data: { itemName: '§aPagina Anterior', itemDesc: ["", `§8Paginas: ${page} / ${pages}`], enchanted: false, stackAmount: 1 }, iconPath: 'textures/icons/left_arrow' },
      "o": { data: { itemName: `§eVer solo items que tengo: ${onlyShowOwnedItems ? "§aOn" : "§cOff"}`, itemDesc: [], enchanted: false, stackAmount: 1 }, iconPath: `textures/items/${onlyShowOwnedItems ? "ender_eye" : "ender_pearl"}` }
    })

    let startIndex = (page - 1) * 45
    let endIndex = startIndex + 45
    let pagedItems = items.slice(startIndex, endIndex)
    for (let i = 0; i < 45; i++) {
      if (!pagedItems[i]) continue;
      let item = pagedItems[i]
      let itemDesc = []
      itemDesc.push("")
      itemDesc.push(`§aClick para vender §r(§e${Utility.formatMoney(item.price)}§r)`)
      selectItemForm.button(i, item.displayname, itemDesc, item.itemid)
    }

    let res = await ForceOpen(player, selectItemForm)
    if (!res.canceled) {
      if (res.selection == 45) {
        if (search) return SellForm.searchItems(player, items)
      } else if (res.selection == 47) {
        if (page > 1) return SellForm.selectItem(player, items, page - 1)
      } else if (res.selection == 49) {
        return undefined
      } else if (res.selection == 51) {
        if (page < pages) return SellForm.selectItem(player, items, page + 1)
      } else if (res.selection == 53) {
        player.setDynamicProperty("Sell_onlyShowOwnedItems", !onlyShowOwnedItems)
        if (onlyShowOwnedItems == true) items = Sell.getItems()
        SellForm.selectItem(player, items, page)
      } else {
        let selectItem = pagedItems[res.selection]

        let itemAmount = player.getItemAmount(selectItem.itemid)
        if (itemAmount <= 0) return player.sendMessage("§cNo tienes suficientes items.")
        var amount = await SellForm.inputAmount(player, selectItem, itemAmount)
        if ((player.getMoney() + (selectItem.price * amount)) >= Server.Money.getMaxMoney()) return player.sendMessage("§cTu dinero alcanzará el máximo.")
        if (!amount) return
        var inventory = player.getInvetory()

        var sold = 0
        for (let slot = 0; slot < inventory.size; slot++) {
          if (!inventory.getItem(slot) || inventory.getItem(slot).typeId != selectItem.itemid) continue;
          if (sold >= amount) break;
          var itemSelected = inventory.getItem(slot)
          for (let i = itemSelected.amount - 1; i >= 0; i--) {
            if (sold >= amount) break;
            if (i <= 0) {
              inventory.setItem(slot)
            } else {
              itemSelected.amount = i
              inventory.setItem(slot, itemSelected)
            }
            sold = sold + 1
          }
        }

        var price = selectItem.price * sold
        await player.setMoney(player.getMoney() + price)
        player.sendMessage(`§aVendiste §f${sold}x §e${selectItem.displayname} §apor §f$${Utility.formatMoney(price)}`)
        logSale(player, selectItem, sold, selectItem.price)
        EventEmitter.emit("mce-quest-sale", {
          playerName: player.name,
          itemId: selectItem.itemid,
          itemName: selectItem.displayname,
          amount: sold,
          pricePerUnit: selectItem.price,
          total: price
        })
      }
    }
    return undefined
  }

  SellForm.searchItems = (player, items) => {
    const searchItemsUI = new ui.ModalFormData()
      .title("Buscar items")
      .textField("Nombre del item:", "Escribe aqui")

    ForceOpen(player, searchItemsUI).then(res => {
      if (!res.canceled) {
        const [search] = res.formValues
        items = items.filter(i => i.displayname.toLowerCase().includes(search.toLowerCase()))
        return SellForm.selectItem(player, items, 1, false)
      }
    })
  }

  SellForm.inputAmount = async (player, item, amount) => {
    let inputAmountForm = new ui.ModalFormData()
      .title(`${item.displayname} Vender`)
      .slider(`§eItem: §r${item.displayname}
§ePrecio: §r${Utility.formatMoney(item.price)}
§eTienes: §r${amount} item(s)

Cantidad`, 1, amount, { valueStep: 1 })

    let res = await ForceOpen(player, inputAmountForm)
    if (!res.canceled) {
      let [amount] = res.formValues
      return amount
    }
    return undefined
  }

  Server.Commands.register({
    name: "sell",
    description: "mce.command.sell.description",
    usage: "sell <hand/all?>",
    category: "Money"
  }, async (data, player, args) => {
    let items = await Sell.getItems()
    if (items.length <= 0) return player.sendMessage("§cNo hay items disponibles para vender.")

    switch (args[0]?.toLowerCase()) {
      case "hand":
        var selectedSlot = player.selectedSlotIndex
        var selectedItem = player.getInvetory().getItem(selectedSlot)
        if (selectedItem == undefined) return player.sendMessage({ translate: "mce.command.sell.holditem" })
        var itemData = items.find(i => i.itemid == selectedItem.typeId)
        if (itemData == undefined) return player.sendMessage({ translate: "mce.command.sell.notsellable" })
        var sold = selectedItem.amount
        if ((player.getMoney() + (itemData.price * sold)) >= Server.Money.getMaxMoney()) return player.sendMessage("§cTu dinero va a alcanzar el máximo.")
        player.getInvetory().setItem(selectedSlot)
        var price = itemData.price * sold
        await player.setMoney(player.getMoney() + price)
        player.sendMessage({ translate: "mce.command.sell.successfully", with: [`${sold}`, itemData.displayname, Utility.formatMoney(price)] })
        logSale(player, itemData, sold, itemData.price)
        EventEmitter.emit("mce-quest-sale", {
          playerName: player.name,
          itemId: itemData.itemid,
          itemName: itemData.displayname,
          amount: sold,
          pricePerUnit: itemData.price,
          total: price
        })
        break

      case "all":
        const confirmUI = new ui.MessageFormData()
          .title("§c§lVENDER TODO")
          .body("¿Estás seguro?")
          .button2("§a§lSÍ")
          .button1("§c§lNO")

        ForceOpen(player, confirmUI).then(res => {
          if (!res.canceled) {
            if (res.selection === 1) {
              var inventory = player.getInvetory()
              var sold = 0
              var getMoney = 0
              var maxMoney = false
              const questSales = {}
              for (let i = 0; i < inventory.size; i++) {
                if ((player.getMoney() + getMoney) >= Server.Money.getMaxMoney()) { maxMoney = true; break }
                let item = inventory.getItem(i)
                if (item == undefined) continue
                let itemData = items.find(i => i.itemid == item.typeId)
                if (itemData == undefined) continue
                var amount = item.amount
                inventory.setItem(i)
                sold += amount
                getMoney += amount * itemData.price
                logSale(player, itemData, amount, itemData.price)
                if (!questSales[itemData.itemid]) questSales[itemData.itemid] = { itemData, amount: 0, total: 0 }
                questSales[itemData.itemid].amount += amount
                questSales[itemData.itemid].total += amount * itemData.price
              }

              if (sold <= 0 && maxMoney) return player.sendMessage("§cTu dinero alcanzó el máximo.")
              if (sold <= 0) return player.sendMessage("§cNo hay items para vender.")
              player.setMoney(player.getMoney() + getMoney)
              for (const sale of Object.values(questSales)) {
                EventEmitter.emit("mce-quest-sale", {
                  playerName: player.name,
                  itemId: sale.itemData.itemid,
                  itemName: sale.itemData.displayname,
                  amount: sale.amount,
                  pricePerUnit: sale.itemData.price,
                  total: sale.total
                })
              }
              return player.sendMessage(`§aVendiste ${sold} items por §f$${Utility.formatMoney(getMoney)}`)
            }
          }
        })
        break

      default:
        return SellForm.selectItem(player, items)
    }
  });
}

export default sell