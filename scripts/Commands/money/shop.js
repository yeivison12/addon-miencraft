import * as mc from "@minecraft/server"
import * as ui from "../../Modules/TranslatedForms"
import Shop from "../../Modules/Data/Shop"
import Utility from "../../Modules/Utility"
import { ForceOpen } from "../../Modules/Forms"
import ChestFormData from "../../Modules/ChestForms"
import { logPurchase } from "../../Modules/PurchaseLogger"
import EventEmitter from "../../Modules/EventEmitter"

const shop = (Server) => {
  Server.Commands.register({
    name: "shop",
    description: "mce.command.shop.description",
    usage: "shop <category?>",
    category: "Money"
  }, async (data, player, args) => {
    let groups = Shop.getGroups()
    if (Object.keys(groups).length <= 0) return player.sendMessage({ translate: "mce.command.shop.noitems" })
    if (args[0]) {
      const selectedGroup = args[0]
      if (!Object.keys(groups).includes(selectedGroup)) return player.sendMessage("§cCategoria no encontrada!")
      const items = Shop.getItems().filter(item => item.data.category == selectedGroup)
      player.sendMessage({ translate: "mce.ui.closechat" })
      return ShopForm.selectItem(player, items)
    }
    player.sendMessage({ translate: "mce.ui.closechat" })
    return ShopForm.mainForm(player)
  })

  const ShopForm = {}

  ShopForm.mainForm = (player) => {
    return ShopForm.selectGroup(player)
  }

  const SortType = {
    1: ["name", "Nombre"],
    2: ["price", "Precio"]
  }

  ShopForm.selectGroup = async (player) => {
    const groups = Shop.getGroups()
    const selectGroupForm = new ChestFormData()
      .title("Tienda")

    let slot = {}
    Object.entries(groups).forEach(([groupName, group]) => {
      let itemLength = Shop.getAmountByData({ category: group.displayname })
      selectGroupForm.button(group.index, group.displayname + `§r (§e${itemLength}§r)`, [], group.icon, 1, group.enchantedIcon ?? false)
      slot[group.index] = groupName
    })

    let res = await ForceOpen(player, selectGroupForm)
    if (!res) return undefined
    if (!res.canceled) {
      let group = slot[res.selection]
      const items = Shop.getItems().filter(item => item.data.category == group)
      return ShopForm.selectItem(player, items)
    }

    return undefined
  }

  ShopForm.searchItems = (player, items) => {
    const searchItemsUI = new ui.ModalFormData()
      .title("Buscar items")
      .textField("Nombre del item:", "Escribe aqui")

    ForceOpen(player, searchItemsUI).then(res => {
      if (!res.canceled) {
        const [search] = res.formValues
        items = items.filter(i => i.data.displayname.toLowerCase().includes(search.toLowerCase()))
        return ShopForm.selectItem(player, items, 1, 1, false)
      }
    })
  }

  ShopForm.selectItem = async (player, items, page = 1, sort = 1, search = true) => {
    if (items.length == 0) return player.sendMessage("§cNo se encontraron items.")
    items = items.sort((a, b) =>
      SortType[sort][0] == "name" ?
        Utility.compareString(a.data.displayname, b.data.displayname) :
        a.data[SortType[sort][0]] - b.data[SortType[sort][0]])
    const nextSort = sort == Object.keys(SortType).length ? 1 : sort + 1
    let groupName = items[0].data.category
    const pages = Math.ceil(items.length / 45)
    const selectItemForm = new ChestFormData("shop")
      .title(`Tienda — ${groupName}`)

    selectItemForm.pattern([5, 0], [
      'sg<gxg>gb'
    ], {
      "s": search ? { data: { itemName: `§7Buscar Items`, itemDesc: [], enchanted: false, stackAmount: 1 }, iconPath: 'minecraft:spyglass' } : null,
      "b": { data: { itemName: `§cVolver al Menu`, itemDesc: [], enchanted: false, stackAmount: 1 }, iconPath: 'minecraft:barrier' },
      "x": { data: { itemName: `§eOrdenado por: §c${SortType[sort][1]}`, itemDesc: [], enchanted: false, stackAmount: 1 }, iconPath: 'minecraft:mojang_banner_pattern' },
      ">": { data: { itemName: '§aSiguiente Pagina', itemDesc: ["", `§8Paginas: ${page} / ${pages}`], enchanted: false, stackAmount: 1 }, iconPath: 'textures/icons/right_arrow' },
      "<": { data: { itemName: '§aPagina Anterior', itemDesc: ["", `§8Paginas: ${page} / ${pages}`], enchanted: false, stackAmount: 1 }, iconPath: 'textures/icons/left_arrow' },
    })

    let startIndex = (page - 1) * 45
    let endIndex = startIndex + 45
    let pagedItems = items.slice(startIndex, endIndex)
    for (let i = 0; i < 45; i++) {
      if (!pagedItems[i]) continue;
      let item = pagedItems[i].item
      let itemData = pagedItems[i].data
      let itemDesc = []
      let enchantments = item.getComponent("minecraft:enchantable")?.getEnchantments() ?? []
      let enchantedItem = false
      if (enchantments.length > 0) {
        enchantedItem = true
        enchantments.forEach(e => itemDesc.push(Utility.enchantToText(e)))
      }
      itemDesc.push("")
      itemDesc.push(`§aClick para comprar §r(§e${itemData.price <= 0 ? "Gratis" : Utility.formatMoney(itemData.price)}§r)`)
      selectItemForm.button(i, itemData.displayname, itemDesc, itemData.icon, itemData.amount, enchantedItem)
    }

    let res = await ForceOpen(player, selectItemForm)

    // X del usuario o boton volver = volver al menu de categorias
    if (res.canceled || res.selection == 53) {
      return ShopForm.selectGroup(player)
    }

    if (res.selection == 45) {
      if (search) return ShopForm.searchItems(player, items)
    } else if (res.selection == 47) {
      if (page > 1) return ShopForm.selectItem(player, items, page - 1, sort, search)
    } else if (res.selection == 49) {
      return ShopForm.selectItem(player, items, page, nextSort, search)
    } else if (res.selection == 51) {
      if (page < pages) return ShopForm.selectItem(player, items, page + 1, sort, search)
    } else {
      const selectedItem = pagedItems[res.selection]
      let amount = await ShopForm.inputAmount(player, selectedItem)
      if (!amount) return ShopForm.selectItem(player, items, page, sort, search)
      let playerInventory = player.getInvetory()
      if (playerInventory.emptySlotsCount <= 0 || itemCanGet(player, selectedItem.item) <= 0)
        return player.sendMessage({ translate: "mce.player.inventory.full" })
      if (amount > itemCanGet(player, selectedItem.item) || amount < 1)
        return player.sendMessage("§cCantidad invalida!")
      let price = selectedItem.data.price * amount
      let confirm = await ShopForm.confirmBuy(player, selectedItem, amount, price)
      if (!confirm) return player.sendMessage({ translate: "mce.command.shop.purchase.canceled" })
      let playerMoney = player.getMoney()
      if (price > playerMoney) return player.sendMessage({ translate: "mce.command.insufficientfunds" })

      let item = selectedItem.itemDB.unStore()

      player.setMoney(playerMoney - price)
      separateAmount(selectedItem.data.amount * amount, item.maxAmount).forEach((amount) => {
        item.amount = amount
        player.getInvetory().addItem(item)
      })

      logPurchase(
        player,
        selectedItem.data.displayname,
        selectedItem.item.typeId,
        selectedItem.data.amount * amount,
        selectedItem.data.price,
        price
      )

      EventEmitter.emit("mce-quest-shop-buy", {
        playerName: player.name,
        itemId: selectedItem.item.typeId,
        itemName: selectedItem.data.displayname,
        amount: selectedItem.data.amount * amount,
        pricePerUnit: selectedItem.data.price,
        total: price
      })

      player.sendMessage({ translate: "mce.command.shop.purchase.successfully", with: [`${amount}`, selectedItem.data.displayname, Utility.formatMoney(price)] })
      return ShopForm.selectItem(player, items, page, sort, search)
    }

    return ShopForm.selectItem(player, items, page, sort, search)
  }

  ShopForm.inputAmount = async (player, item) => {
    const inputAmountForm = new ui.ModalFormData()
      .title(`${item.data.displayname}`)
      .textField(`Cantidad (Max ${Math.floor(itemCanGet(player, item.item) / item.data.amount)}):`, "Escribe un numero", { defaultValue: "1" })

    let res = await ForceOpen(player, inputAmountForm)
    if (!res.canceled) {
      let [amount] = res.formValues;
      return Number(amount)
    }
    return undefined
  }

  ShopForm.confirmBuy = async (player, item, amount, price) => {
    let confirmBuyForm = new ui.MessageFormData()
      .title({ translate: "mce.ui.purchaseconfirmation.title" })
      .body({ translate: "mce.ui.purchaseconfirmation_withamount.description", with: [item.data.displayname, Utility.formatMoney(price), `${item.data.amount * amount}`] })
      .button2({ translate: "mce.ui.purchaseconfirmation.accept" })
      .button1({ translate: "mce.ui.purchaseconfirmation.cancel" })

    let res = await ForceOpen(player, confirmBuyForm)
    if (!res.canceled) {
      if (res.selection === 1) return true
      else return false
    }
    return false
  }
}

const itemCanGet = (player, targetItem) => {
  const inventory = player.getInvetory()
  let canGet = inventory.emptySlotsCount * targetItem.maxAmount
  for (let slot = 0; slot < inventory.size; slot++) {
    const item = inventory.getItem(slot)
    if (!item) continue
    if (item.isStackableWith(targetItem) && item.amount < targetItem.maxAmount) {
      canGet += item.maxAmount - item.amount
    }
  }
  return canGet
}

const separateAmount = (amount, maxAmount) => {
  const divide = Math.floor(amount / maxAmount);
  const left = amount % maxAmount;
  const result = new Array(divide).fill(maxAmount);
  if (left !== 0) result.push(left);
  return result;
}

export default shop