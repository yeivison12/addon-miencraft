import * as mc from "@minecraft/server"
import * as ui from "../../Modules/TranslatedForms"
import ChestFormData from "../../Modules/ChestForms"
import Auction from "../../Modules/Data/Auction"
import { ForceOpen } from "../../Modules/Forms"
import Utility from "../../Modules/Utility"
import Config from "../../Configuration"
import EventEmitter from "../../Modules/EventEmitter"

const auctionhouse = (Server) => {
  Server.Commands.register({
    name: "auctionhouse",
    description: "mce.command.auctionhouse.description",
    usage: "auctionhouse <add/view?>",
    aliases: ["auction", "ah"],
    settingname: "auction",
    category: "Money"
  }, async (data, player, args) => {
    const MainForm = new ChestFormData("small")
      .title(Utility.getLanguageText(player, "mce.ui.auctionhouse.title"))
      .pattern([0, 0], [
        "xxxxxxxxx",
        `${player.isAdmin() ? "xxpxmxyxx" : "xxpxxxyxx"}`,
        "xxxxxxxxx"
      ], {
        "x": { data: { itemName: '', itemDesc: [] }, iconPath: 'textures/blocks/glass_black' },
        "p": { data: { itemName: '§e' + Utility.getLanguageText(player, "mce.ui.auctionhouse.allauctions"), itemDesc: [Utility.getLanguageText(player, "mce.ui.auctionhouse.allauctions.desc")] }, iconPath: 'minecraft:golden_carrot' },
        "m": { data: { itemName: '§e' + Utility.getLanguageText(player, "mce.ui.auctionhouse.manage") + ' (§aAdmin§e)', itemDesc: [Utility.getLanguageText(player, "mce.ui.auctionhouse.manage.desc")] }, iconPath: 'minecraft:gold_block' },
        "y": { data: { itemName: '§e' + Utility.getLanguageText(player, "mce.ui.auctionhouse.myauctions"), itemDesc: [Utility.getLanguageText(player, "mce.ui.auctionhouse.myauctions.desc")] }, iconPath: 'minecraft:gold_ingot' }
      })

    switch (args[0]?.toLowerCase()) {
      case "add":
        return MyAuction.addAuction(player, true)

      case "view":
        return AllAuction.allList(player, 1, true)

      default:
        // ENVIAR MENSAJE SOLO UNA VEZ AL INICIO (Si es por comando de chat)
        player.sendMessage({ translate: "mce.ui.closechat" })
        
        let showMainMenu = true
        while (showMainMenu) {
          // Eliminado de aquí para que no se repita al volver de sub-menús
          let res = await ForceOpen(player, MainForm)
          if (!res.canceled) {
            switch (res.selection) {
              case 11:
                await AllAuction.allList(player)
                break

              case 13:
                if (!player.checkPermission("auctionhouse")) {
                  showMainMenu = false
                } else {
                  await ManageAuction.allList(player)
                }
                break

              case 15:
                await MyAuction.myList(player)
                break

              default:
                showMainMenu = false
                break
            }
          } else {
            showMainMenu = false
          }
        }
        break
    }
  })

  // ALL AUCTIONS
  const SortType = {
    1: ["createdAt", "Creation Date"],
    2: ["price", "Price"],
    3: ["id", "Item Id"]
  }

  const AllAuction = {}

  /**
   * @param {mc.Player} player
   */
  AllAuction.allList = async (player, page = 1, show = false, sort = 1) => {
    let auctionItems = Auction.getItems().sort((a, b) =>
      SortType[sort][0] == "id" ?
        Utility.compareString(a.item.typeId, b.item.typeId) :
        a.data[SortType[sort][0]] - b.data[SortType[sort][0]])
    const nextSort = sort == Object.keys(SortType).length ? 1 : sort + 1
    const pages = Math.ceil((auctionItems.length || 1) / 45)
    const myListForm = new ChestFormData("shop")
      .title(Utility.getLanguageText(player, "mce.ui.auctionhouse.title"))

    myListForm.pattern([5, 0], [
      'bg<gxg>gg'
    ], {
      "b": { data: { itemName: '§c' + Utility.getLanguageText(player, "mce.ui.auctionhouse.backtomenu"), itemDesc: [], enchanted: false, stackAmount: 1 }, iconPath: 'minecraft:barrier' },
      "x": { data: { itemName: '§e' + Utility.getLanguageText(player, "mce.ui.auctionhouse.sortedby") + ': §c' + SortType[sort][1], itemDesc: [], enchanted: false, stackAmount: 1 }, iconPath: 'minecraft:mojang_banner_pattern' },
      ">": { data: { itemName: '§a' + Utility.getLanguageText(player, "mce.ui.auctionhouse.nextpage"), itemDesc: ["", `§8${Utility.getLanguageText(player, "mce.ui.auctionhouse.pages")}: ${page} / ${pages}`], enchanted: false, stackAmount: 1 }, iconPath: 'textures/icons/right_arrow' },
      "<": { data: { itemName: '§a' + Utility.getLanguageText(player, "mce.ui.auctionhouse.prevpage"), itemDesc: ["", `§8${Utility.getLanguageText(player, "mce.ui.auctionhouse.pages")}: ${page} / ${pages}`], enchanted: false, stackAmount: 1 }, iconPath: 'textures/icons/left_arrow' },
    })

    let startIndex = (page - 1) * 45
    let endIndex = startIndex + 45
    let pagedItems = auctionItems.slice(startIndex, endIndex)
    for (let i = 0; i < 45; i++) {
      if (!pagedItems[i]) continue;
      let item = pagedItems[i].item
      let itemData = pagedItems[i].data
      let itemDesc = []
      let durability = 0
      if (item.getComponent("minecraft:durability")) {
        let dura = item.getComponent("minecraft:durability")
        durability = Math.floor((dura.maxDurability - dura.damage) / dura.maxDurability * 100)

      }
      let enchantments = item.getComponent("minecraft:enchantable")?.getEnchantments() ?? []
      let enchantedItem = false
      if (enchantments.length > 0) {
        enchantedItem = true
        enchantments.forEach(e => itemDesc.push(Utility.enchantToText(e)))
      }
      itemDesc.push("")
      itemDesc.push(`§7${Utility.getLanguageText(player, "mce.ui.auctionhouse.seller")}: §e${itemData.playerName == player.name ? Utility.getLanguageText(player, "mce.ui.auctionhouse.you") : itemData.playerName}`)
      itemDesc.push(`§a${Utility.getLanguageText(player, "mce.ui.auctionhouse.clicktobuy")} §r(§e${Utility.formatMoney(itemData.price)}§r)`)

      myListForm.button(i, `${itemData.displayname} §r(§e${item.typeId}§r)`, itemDesc, item.typeId, item.amount, enchantedItem, durability)
    }

    if (show) player.sendMessage({ translate: "mce.ui.closechat" })
    let res = await ForceOpen(player, myListForm)
    if (!res.canceled) {
      if (res.selection == 45) {
        return
      } else if (res.selection == 47) {
        if (page > 1) return await AllAuction.allList(player, page - 1, false, sort)
      } else if (res.selection == 49) {
        return await AllAuction.allList(player, page, false, nextSort)
      } else if (res.selection == 51) {
        if (page < pages) return await AllAuction.allList(player, page + 1, false, sort)
      } else {
        let item = pagedItems[res.selection]
        if (!Auction.isValid(item)) return player.sendMessage({ translate: "mce.command.auctionhouse.item.unknown" })
        if (item.data.playerName == player.name) return player.sendMessage({ translate: "mce.command.auctionhouse.seller.self" })
        if (item.data.price > player.getMoney()) return player.sendMessage({ translate: "mce.command.insufficientfunds" })
        let inventory = player.getInvetory()
        if (inventory.emptySlotsCount <= 0) return player.sendMessage({ translate: "mce.player.inventory.full" })
        if ((await PurchaseConfirm(player, item.data.displayname, item.data.price)) == false) return
        let sellerName = item.data.playerName

        let cloneItem = await Auction.takeItem(item)
        await player.setMoney(player.getMoney() - item.data.price)

        const sellerPlayer = Server.getPlayer(sellerName)
        if (sellerPlayer) {
          await Server.Money.setMoney(sellerName, Server.Money.getMoney(sellerName) + item.data.price)
          sellerPlayer.sendMessage({ translate: "mce.player.auction.gotsold" })
        } else {
          Auction.addPendingPayout(sellerName, {
            price: item.data.price,
            displayname: item.data.displayname,
            amount: cloneItem.amount,
            itemTypeId: cloneItem.typeId,
            soldAt: Date.now()
          })
        }

        inventory.addItem(cloneItem)
        EventEmitter.emit("mce-quest-auction-buy", {
          playerName: player.name,
          sellerName,
          itemId: cloneItem.typeId,
          itemName: item.data.displayname,
          amount: 1,
          itemAmount: cloneItem.amount,
          price: item.data.price
        })

        player.sendMessage({ translate: "mce.command.auctionhouse.purchased", with: [`${cloneItem.amount}`, item.data.displayname, Utility.formatMoney(item.data.price)] })
        await Server.sleep(1000)
        return await AllAuction.allList(player, page)
      }
      return await AllAuction.allList(player, page)
    }
  }

  // MY AUCTIONS

  const MyAuction = {}

  /**
   * @param {mc.Player} player
   */
  MyAuction.myList = async (player, page = 1) => {
    let myItems = Auction.getItems().filter(i => i.data.playerName == player.name)
    const pages = Math.ceil((myItems.length || 1) / 45)
    const myListForm = new ChestFormData("shop")
      .title(Utility.getLanguageText(player, "mce.ui.auctionhouse.myauctions"))

    myListForm.pattern([5, 0], [
      'bg<gxg>gg'
    ], {
      "b": { data: { itemName: '§c' + Utility.getLanguageText(player, "mce.ui.auctionhouse.backtomenu"), itemDesc: [], enchanted: false, stackAmount: 1 }, iconPath: 'minecraft:barrier' },
      "x": { data: { itemName: '§e' + Utility.getLanguageText(player, "mce.ui.auctionhouse.createauction"), itemDesc: [], enchanted: false, stackAmount: 1 }, iconPath: 'minecraft:gold_nugget' },
      ">": { data: { itemName: '§a' + Utility.getLanguageText(player, "mce.ui.auctionhouse.nextpage"), itemDesc: ["", `§8${Utility.getLanguageText(player, "mce.ui.auctionhouse.pages")}: ${page} / ${pages}`], enchanted: false, stackAmount: 1 }, iconPath: 'textures/icons/right_arrow' },
      "<": { data: { itemName: '§a' + Utility.getLanguageText(player, "mce.ui.auctionhouse.prevpage"), itemDesc: ["", `§8${Utility.getLanguageText(player, "mce.ui.auctionhouse.pages")}: ${page} / ${pages}`], enchanted: false, stackAmount: 1 }, iconPath: 'textures/icons/left_arrow' },
    })

    let startIndex = (page - 1) * 45
    let endIndex = startIndex + 45
    let pagedItems = myItems.slice(startIndex, endIndex)
    for (let i = 0; i < 45; i++) {
      if (!pagedItems[i]) continue;
      let item = pagedItems[i].item
      let itemData = pagedItems[i].data
      let itemDesc = []
      let durability = 0
      if (item.getComponent("minecraft:durability")) {
        let dura = item.getComponent("minecraft:durability")
        durability = Math.floor((dura.maxDurability - dura.damage) / dura.maxDurability * 100)

      }
      let enchantments = item.getComponent("minecraft:enchantable")?.getEnchantments() ?? []
      let enchantedItem = false
      if (enchantments.length > 0) {
        enchantedItem = true
        enchantments.forEach(e => itemDesc.push(Utility.enchantToText(e)))
      }
      itemDesc.push("")
      itemDesc.push(`§c${Utility.getLanguageText(player, "mce.ui.auctionhouse.clicktoremove")}`)
      myListForm.button(i, `${itemData.displayname}`, itemDesc, item.typeId, item.amount, enchantedItem, durability)
    }

    let res = await ForceOpen(player, myListForm)
    if (!res.canceled) {
      if (res.selection == 45) {
        return
      } else if (res.selection == 47) {
        if (page > 1) return await MyAuction.myList(player, page - 1)
      } else if (res.selection == 49) {
        return MyAuction.addAuction(player)
      } else if (res.selection == 51) {
        if (page < pages) return await MyAuction.myList(player, page + 1)
      } else {
        let item = pagedItems[res.selection]
        if (!Auction.isValid(item)) return player.sendMessage({ translate: "mce.command.auctionhouse.item.unknown" })
        let inventory = player.getInvetory()
        if (inventory.emptySlotsCount <= 0) return player.sendMessage({ translate: "mce.player.inventory.full" })

        let cloneItem = await Auction.takeItem(item)
        inventory.addItem(cloneItem)

        return player.sendMessage({ translate: "mce.command.auctionhouse.item.removed" })
      }
      return await MyAuction.myList(player, page)
    }
  }

  /**
   * @param {mc.Player} player
   */
  MyAuction.addAuction = async (player, show = false) => {
    let inventory = player.getInvetory()
    let slot = player.selectedSlotIndex
    let selectedSlot = inventory.getSlot(slot)
    let selectedItem = selectedSlot.getItem()
    if (!selectedItem) return player.sendMessage({ translate: "mce.command.auctionhouse.holditem" })
    selectedItem = selectedItem.clone()
    const addItemForm = new ui.ModalFormData()
      .title(Utility.getLanguageText(player, "mce.ui.auctionhouse.title"))
      .textField({ translate: "mce.ui.auctionhouse.price" }, { translate: "mce.ui.auctionhouse.price.placeholder" })
      .textField({ translate: "mce.ui.auctionhouse.displayname" }, { translate: "mce.ui.auctionhouse.displayname.placeholder" })

    if (show) player.sendMessage({ translate: "mce.ui.closechat" })
    let res = await ForceOpen(player, addItemForm)
    if (!res.canceled) {
      if (!selectedSlot.getItem()) return player.sendMessage({ translate: "mce.command.auctionhouse.holditem" })
      var [price, name] = res.formValues
      if (price == "") return player.sendMessage({ translate: "mce.ui.auctionhouse.inputform" })
      price = Number(price.replace(',', '.'))
      if (isNaN(price) || price <= 0) return player.sendMessage({ translate: "mce.command.auctionhouse.add.price.inputnumber" })
      if (price <= 0) return player.sendMessage({ translate: "mce.command.auctionhouse.add.price.inputmorethanone" })
      if (name == "") name = Utility.getItemname(selectedItem)

      await inventory.setItem(slot)
      await Auction.addItem(selectedItem, {
        playerName: player.name,
        price: price,
        displayname: name,
        createdAt: Date.now()
      })
      EventEmitter.emit("mce-quest-auction-create", {
        playerName: player.name,
        itemId: selectedItem.typeId,
        itemName: name,
        amount: 1,
        itemAmount: selectedItem.amount,
        price
      })

      return player.sendMessage({ translate: "mce.command.auctionhouse.item.added" })
    }
  }

  // MANAGE AUCTIONS

  const ManageAuction = {}

  /**
   * @param {mc.Player} player
   */
  ManageAuction.allList = async (player, page = 1, sort = 1) => {
    let auctionItems = Auction.getItems().sort((a, b) =>
      SortType[sort][0] == "id" ?
        Utility.compareString(a.item.typeId, b.item.typeId) :
        a.data[SortType[sort][0]] - b.data[SortType[sort][0]])
    const nextSort = sort == Object.keys(SortType).length ? 1 : sort + 1
    const pages = Math.ceil((auctionItems.length || 1) / 45)
    const myListForm = new ChestFormData("shop")
      .title(Utility.getLanguageText(player, "mce.ui.auctionhouse.title"))

    myListForm.pattern([5, 0], [
      'bg<gxg>gg'
    ], {
      "b": { data: { itemName: '§c' + Utility.getLanguageText(player, "mce.ui.auctionhouse.backtomenu"), itemDesc: [], enchanted: false, stackAmount: 1 }, iconPath: 'minecraft:barrier' },
      "x": { data: { itemName: '§e' + Utility.getLanguageText(player, "mce.ui.auctionhouse.sortedby") + ': §c' + SortType[sort][1], itemDesc: [], enchanted: false, stackAmount: 1 }, iconPath: 'minecraft:mojang_banner_pattern' },
      ">": { data: { itemName: '§a' + Utility.getLanguageText(player, "mce.ui.auctionhouse.nextpage"), itemDesc: ["", `§8${Utility.getLanguageText(player, "mce.ui.auctionhouse.pages")}: ${page} / ${pages}`], enchanted: false, stackAmount: 1 }, iconPath: 'textures/icons/right_arrow' },
      "<": { data: { itemName: '§a' + Utility.getLanguageText(player, "mce.ui.auctionhouse.prevpage"), itemDesc: ["", `§8${Utility.getLanguageText(player, "mce.ui.auctionhouse.pages")}: ${page} / ${pages}`], enchanted: false, stackAmount: 1 }, iconPath: 'textures/icons/left_arrow' },
    })

    let startIndex = (page - 1) * 45
    let endIndex = startIndex + 45
    let pagedItems = auctionItems.slice(startIndex, endIndex)
    for (let i = 0; i < 45; i++) {
      if (!pagedItems[i]) continue;
      let item = pagedItems[i].item
      let itemData = pagedItems[i].data
      let itemDesc = []
      let durability = 0
      if (item.getComponent("minecraft:durability")) {
        let dura = item.getComponent("minecraft:durability")
        durability = Math.floor((dura.maxDurability - dura.damage) / dura.maxDurability * 100)

      }
      let enchantments = item.getComponent("minecraft:enchantable")?.getEnchantments() ?? []
      let enchantedItem = false
      if (enchantments.length > 0) {
        enchantedItem = true
        enchantments.forEach(e => itemDesc.push(Utility.enchantToText(e)))
      }
      itemDesc.push("")
      itemDesc.push(`§7${Utility.getLanguageText(player, "mce.ui.auctionhouse.seller")}: §e${itemData.playerName == player.name ? Utility.getLanguageText(player, "mce.ui.auctionhouse.you") : itemData.playerName}`)
      itemDesc.push(`§7${Utility.getLanguageText(player, "mce.ui.auctionhouse.price")}: §e${Utility.formatMoney(itemData.price)}`)
      itemDesc.push(`§c${Utility.getLanguageText(player, "mce.ui.auctionhouse.clicktoremove")}`)
      myListForm.button(i, `${itemData.displayname} §r(§e${item.typeId}§r)`, itemDesc, item.typeId, item.amount, enchantedItem, durability)
    }

    let res = await ForceOpen(player, myListForm)
    if (!res.canceled) {
      if (res.selection == 45) {
        return
      } else if (res.selection == 47) {
        if (page > 1) return await ManageAuction.allList(player, page - 1, sort)
      } else if (res.selection == 49) {
        return await ManageAuction.allList(player, page, nextSort)
      } else if (res.selection == 51) {
        if (page < pages) return await ManageAuction.allList(player, page + 1, sort)
      } else {
        let item = pagedItems[res.selection]
        if (!Auction.isValid(item)) return player.sendMessage({ translate: "mce.command.auctionhouse.item.unknown" })
        let inventory = player.getInvetory()
        if (inventory.emptySlotsCount <= 0) return player.sendMessage({ translate: "mce.player.inventory.full" })

        let cloneItem = await Auction.takeItem(item)
        inventory.addItem(cloneItem)

        return player.sendMessage({ translate: "mce.command.auctionhouse.item.removed" })
      }
      return await ManageAuction.allList(player, page)
    }
  }

  const PurchaseConfirm = async (player, itemName, price) => {
    let confirmBuyForm = new ui.MessageFormData()
      .title(Utility.getLanguageText(player, "mce.ui.auctionhouse.title"))
      .body({ translate: "mce.ui.purchaseconfirmation.description", with: [itemName, Utility.formatMoney(price)] })
      .button2({ translate: "mce.ui.purchaseconfirmation.accept" })
      .button1({ translate: "mce.ui.purchaseconfirmation.cancel" })

    let res = await ForceOpen(player, confirmBuyForm)
    if (!res.canceled) {
      if (res.selection === 1) {
        return true
      } else {
        return false
      }
    }

    return false
  }
}

export default auctionhouse