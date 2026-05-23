import { Player, world } from "@minecraft/server"
import Config from "../Configuration"
import * as MCE from "../Modules/MinecraftEssentials"
import { ActionFormData, ModalFormData } from "../Modules/TranslatedForms"
import { ForceOpen } from "../Modules/Forms"
import Restful from "../Modules/Restful"
import Utility from "../Modules/Utility"
import Land from "../Modules/Land"
import QuestSystem from "../Modules/QuestSystem"

/**
 * @param {import("../main").default} Server 
 */
const compassMenu = (Server) => {
  const inUI = {}
  const FunctionUI = {}
  const T = (player, key, replacements = {}) => Utility.getLanguageText(player, key, replacements)

  /**
   * @type {{ buttonDisplay: string, buttonImage?: string, direct: { scriptEvent?: string }}[]}
   */
  const externalButton = []
  Restful.listen("registerMenuToMCE", {
    method: "POST",
    callback: ({ body }) => {
      externalButton.push(body)
    }
  })

  world.beforeEvents.itemUse.subscribe(async data => {
    const { source: player, itemStack } = data
    if (data.cancel || itemStack.typeId != Config.compassMenu.ItemId) return
    if (itemStack.nameTag === QuestSystem.questCompassName) return
    data.cancel = true
    await null;
    OpenMenu(player)
  })

  Server.Commands.register({
    name: "menu",
    category: "General",
    description: "Open the compass menu",
    
    usage: "menu"
  }, (data, player, args) => {
    player.sendMessage({ translate: "mce.ui.closechat" })
    OpenMenu(player)
  })

  /**
   * @param {Player} player 
   */
  const OpenMenu = (player) => {
    let gotDisabled = false
    if (player.checkTag("disablecompass")) gotDisabled = true
    if (gotDisabled || inUI[player.name]) return

    // --- Player Stats ---
    const playerMoney = player.getMoney()
    const claimBlocks = player.getClaimBlock()
    const playerLands = Land.getLands(player.name)
    
    let playerRanks = Server.Ranks.getRanks(player)
    .filter(r => r != Server.Ranks.DefaultRankTag && !Server.Ranks.getRank(r).hideRanks)

  	if (playerRanks.length <= 0) playerRanks.push(Server.Ranks.DefaultRankTag)

  	const playerRankText = playerRanks
  .map(rank => Server.Ranks.getRank(rank)?.displayName ?? rank)
  .join(Config.Ranks.rankSeparator)

    const Button = []
    if (Server.Setting.get("homeSystem")) Button.push({ type: "Home", text: T(player, "mce.ui.menu.home"), texture: "textures/icons/home" })
    Button.push({ type: "Warp", text: T(player, "mce.ui.menu.warp"), texture: "textures/icons/warps" })
    Button.push({ type: "Players", text: T(player, "mce.ui.menu.players"), texture: "textures/icons/players" })
    if (Server.Setting.get("auctionSystem")) Button.push({ type: "Auction", text: T(player, "mce.ui.menu.auction"), texture: "textures/blocks/chest_front" })
    if (Server.Setting.get("shopSystem")) Button.push({ type: "Shop", text: T(player, "mce.ui.menu.shop"), texture: "textures/icons/shop" })
    if (Server.Setting.get("sellSystem")) Button.push({ type: "Sell", text: T(player, "mce.ui.menu.sell"), texture: "textures/icons/sell" })
    Button.push({ type: "Quests", text: T(player, "mce.ui.menu.quests"), texture: "textures/items/compass_item" })
    Button.push({ type: "Kit", text: T(player, "mce.ui.menu.kit"), texture: "textures/items/book_written" })
    Button.push({ type: "Land", text: T(player, "mce.ui.menu.land"), texture: "textures/items/map_filled" })
    Button.push({ type: "Report", text: T(player, "mce.ui.menu.report"), texture: "textures/items/ender_pearl" })
    Button.push({ type: "Language", text: T(player, "mce.ui.menu.language"), texture: "textures/items/book_writable" })
    if (player.checkPermission("adminpanel")) Button.push({ type: "AdminPanel", text: T(player, "mce.ui.menu.admin"), texture: "textures/items/nether_star" })

    const MenuUI = new ActionFormData()
      .title(T(player, "mce.ui.menu.title"))
      .body(
        `${T(player, "mce.ui.menu.stats_title")}§r
` +
        `${T(player, "mce.ui.menu.money", { money: Utility.formatMoney(playerMoney) })}§r
` +
		`${T(player, "mce.ui.menu.rank", { rank: playerRankText })}§r
` +
        `${T(player, "mce.ui.menu.lands", { lands: playerLands.length })}§r
` +
        `§8──────────────§r

` +
        `${T(player, "mce.ui.menu.select_action")}`
      )
    Button.forEach(b => {
      MenuUI.button(b.text, b.texture)
    })
    externalButton.forEach(b => {
      MenuUI.button(b.buttonDisplay, b.buttonImage)
    })

    inUI[player.name] = true
    ForceOpen(player, MenuUI)
      .then(async res => {
        if (!res.canceled) {
          if (res.selection < Button.length) {
            await FunctionUI[Button[res.selection].type](player)
          } else {
            const data = externalButton[res.selection - Button.length]
            if (data?.direct?.scriptEvent) player.runCommand(`scriptevent ${data.direct.scriptEvent}`)
          }
        }
      })
      .catch(err => {
        try { player.sendMessage("§cNo se pudo abrir el menú. Intenta de nuevo.") } catch {}
        console.warn(`[MCE Menu] Error opening compass menu for ${player.name}: ${err}${err?.stack ?? ""}`)
      })
      .finally(() => {
        inUI[player.name] = false
      })
  }

  // =====================
  //   HOME FUNCTIONS
  // =====================
  const Homes = {}
  Homes.create = (player) => {
    const CreateHomeUI = new ModalFormData()
      .title(T(player, "mce.ui.home.create_title"))
      .textField(T(player, "mce.ui.home.name"), T(player, "mce.ui.generic.input_here"))

    ForceOpen(player, CreateHomeUI).then(async res => {
      if (!res.canceled) {
        const [homeName] = res.formValues
        if (homeName == "") return player.sendMessage(T(player, "mce.ui.generic.complete_form"))
        return MCE.runCommand(player, `sethome ${homeName}`)
      }
    })
  }

  Homes.remove = (player) => {
    const HomesList = []
    for (const [key] of Server.HomeDB.entries()) {
      const playerName = key.split("-")[0]
      const homeName = key.substring(`${playerName}-`.length)
      if (playerName == player.name) HomesList.push(homeName)
    }
    if (HomesList.length <= 0) return player.sendMessage({ translate: "mce.command.listhome.nohome" })
    const RemoveHomeUI = new ModalFormData()
      .title(T(player, "mce.ui.home.remove_title"))
      .dropdown(T(player, "mce.ui.generic.select_home"), HomesList)

    ForceOpen(player, RemoveHomeUI).then(async res => {
      if (!res.canceled) {
        const [homeSelect] = res.formValues
        const homeName = HomesList[homeSelect]
        return MCE.runCommand(player, `delhome ${homeName}`)
      }
    })
  }

  Homes.list = (player) => {
    const HomesList = {}
    for (const [key, homeData] of Server.HomeDB.entries()) {
      const [playerName, homeName] = key.split("-")
      if (playerName !== player.name || homeName == undefined) continue
      HomesList[homeName] = homeData
    }
    if (Object.keys(HomesList).length <= 0) return player.sendMessage({ translate: "mce.command.listhome.nohome" })
    const ListHomeUI = new ActionFormData()
      .title(T(player, "mce.ui.home.list_title"))
      .body(T(player, "mce.ui.generic.select_home"))
    for (const home in HomesList) {
      ListHomeUI.button(`${home}\n${T(player, "mce.ui.home.click_tp")}`)
    }

    ForceOpen(player, ListHomeUI).then(async res => {
      if (!res.canceled) {
        const homeSelect = res.selection
        const homeName = Object.keys(HomesList)[homeSelect]
        return MCE.runCommand(player, `home ${homeName}`)
      }
    })
  }

  FunctionUI.AdminPanel = async (player) => {
    player.sendMessage({ translate: "mce.ui.closechat" })
    return MCE.runCommand(player, "adminpanel")
  }

  FunctionUI.Home = (player) => {
    const MenuUI = new ActionFormData()
      .title(T(player, "mce.ui.home.title"))
      .body(T(player, "mce.ui.generic.select_actions"))
      .button(T(player, "mce.ui.home.create"))
      .button(T(player, "mce.ui.home.list"))
      .button(T(player, "mce.ui.home.remove"))

    ForceOpen(player, MenuUI).then(async res => {
      if (!res.canceled) {
        switch (res.selection) {
          case 0: return Homes.create(player)
          case 1: return Homes.list(player)
          case 2: return Homes.remove(player)
          default: break;
        }
      }
    })
  }

  // =====================
  //   WARP FUNCTIONS
  // =====================
  const Warps = {}
  Warps.panel = (player, warpName, warpData) => {
    const WarpUI = new ActionFormData()
      .title(T(player, "mce.ui.warp.title"))
      .body(T(player, "mce.ui.generic.select_actions"))
      .button(T(player, "mce.ui.generic.teleport"))
    if (player.checkPermission("warp")) WarpUI.button(T(player, "mce.ui.generic.remove"))

    ForceOpen(player, WarpUI).then(async res => {
      if (!res.canceled) {
        switch (res.selection) {
          case 0: return await MCE.runCommand(player, `warp ${warpName}`)
          case 1: return await MCE.runCommand(player, `delwarp ${warpName}`)
        }
      }
    })
  }

  FunctionUI.Warp = async (player) => {
    const WarpsList = {}
    for (const [warpName, warpData] of Server.WarpDB.entries()) {
      WarpsList[warpName] = warpData
    }
    const WarpsName = Object.keys(WarpsList)
    if (WarpsName.length <= 0) return player.sendMessage({ translate: "mce.command.listwarp.nowarp" })
    const WarpUI = new ActionFormData()
      .title(T(player, "mce.ui.warp.title"))
      .body(T(player, "mce.ui.generic.select_warp"))
    WarpsName.forEach(w => WarpUI.button(w))

    ForceOpen(player, WarpUI).then(res => {
      if (!res.canceled) {
        const WarpName = WarpsName[res.selection]
        const Warp = WarpsList[WarpName]
        return Warps.panel(player, WarpName, Warp)
      }
    })
  }

  // =====================
  //   PLAYERS FUNCTIONS
  // =====================
  const Players = {}
  Players.pay = (player, targetPlayer) => {
    const PayUI = new ModalFormData()
      .title(T(player, "mce.ui.pay.title"))
      .textField(T(player, "mce.ui.pay.amount"), T(player, "mce.ui.generic.input_here"))

    ForceOpen(player, PayUI).then(res => {
      if (!res.canceled) {
        const [amount] = res.formValues
        return MCE.runCommand(player, `pay "${targetPlayer.name}" ${amount}`)
      }
    })
  }

  Players.message = (player, targetPlayer) => {
    const MessageUI = new ModalFormData()
      .title(T(player, "mce.ui.message.title"))
      .textField(T(player, "mce.ui.message.input"), T(player, "mce.ui.message.input"))

    ForceOpen(player, MessageUI).then(res => {
      if (!res.canceled) {
        const [message] = res.formValues
        return MCE.runCommand(player, `message "${targetPlayer.name}" ${message}`)
      }
    })
  }

  Players.panel = (player, targetPlayer) => {
    const PlayersUI = new ActionFormData()
      .title(T(player, "mce.ui.players.player_menu", { player: targetPlayer.name }))
      .body(T(player, "mce.ui.generic.select_actions"))
      .button(T(player, "mce.ui.players.pay"))
      .button(T(player, "mce.ui.players.message"))
      .button(T(player, "mce.ui.players.tpa"))
      .button(T(player, "mce.ui.players.tpahere"))

    ForceOpen(player, PlayersUI).then(res => {
      if (!res.canceled) {
        switch (res.selection) {
          case 0: return Players.pay(player, targetPlayer)
          case 1: return Players.message(player, targetPlayer)
          case 2: return MCE.runCommand(player, `tpa "${targetPlayer.name}"`)
          case 3: return MCE.runCommand(player, `tpahere "${targetPlayer.name}"`)
        }
      }
    })
  }

  FunctionUI.Players = (player) => {
    const PlayersName = world.getAllPlayers().map(p => p.name)

    const PlayersUI = new ActionFormData()
      .title(T(player, "mce.ui.players.title"))
      .body(T(player, "mce.ui.generic.select_player"))
    PlayersName.forEach(p => PlayersUI.button(p))

    ForceOpen(player, PlayersUI).then(res => {
      if (!res.canceled) {
        const targetPlayer = world.getAllPlayers().find(p => p.name == PlayersName[res.selection])
        return Players.panel(player, targetPlayer)
      }
    })
  }

  // =====================
  //   LANGUAGE FUNCTION
  // =====================
  FunctionUI.Language = (player) => {
    const current = Utility.getPlayerLanguage(player)
    const currentLabel = current === "en" ? "English" : "Español"
    const LanguageUI = new ActionFormData()
      .title(T(player, "mce.ui.language.title"))
      .body(`${T(player, "mce.ui.language.body")}\n\n${T(player, "mce.ui.language.current", { language: currentLabel })}`)
      .button(T(player, "mce.ui.language.spanish"), "textures/items/book_normal")
      .button(T(player, "mce.ui.language.english"), "textures/items/book_writable")

    ForceOpen(player, LanguageUI).then(res => {
      if (!res.canceled) {
        const lang = res.selection === 1 ? "en" : "es"
        Utility.setPlayerLanguage(player, lang)
        const languageName = lang === "en" ? "English" : "Español"
        player.sendMessage(Utility.getLanguageText(player, "mce.ui.language.changed", { language: languageName }))
        return OpenMenu(player)
      }
    })
  }

  // =====================
  //   DIRECT FUNCTIONS
  // =====================
  FunctionUI.Auction = (player) => { return MCE.runCommand(player, "auctionhouse") }
  FunctionUI.Shop = (player) => { return MCE.runCommand(player, "shop") }
  FunctionUI.Sell = (player) => { return MCE.runCommand(player, "sell") }
  FunctionUI.Kit = (player) => { return MCE.runCommand(player, "kit") }
  FunctionUI.Quests = (player) => { return QuestSystem.openMain(player) }

  // =====================
  //   REPORT FUNCTION
  // =====================
  FunctionUI.Report = (player) => { return MCE.runCommand(player, "report") }

  // =====================
  //   LAND FUNCTIONS
  // =====================
  const LandMenu = {}

  /**
   * Invite a player to your land (must be standing in it)
   * @param {Player} player
   */
  LandMenu.invite = (player) => {
    const playersList = world.getAllPlayers().map(p => p.name).filter(p => p !== player.name)
    if (playersList.length <= 0) return player.sendMessage(T(player, "mce.ui.land.no_players"))

    const InviteUI = new ModalFormData()
      .title(T(player, "mce.ui.land.invite_title"))
      .dropdown(T(player, "mce.ui.land.select_invite"), playersList)

    ForceOpen(player, InviteUI).then(res => {
      if (!res.canceled) {
        const targetName = playersList[res.formValues[0]]
        return MCE.runCommand(player, `land invite "${targetName}"`)
      }
    })
  }

  /**
   * Kick a player from your land (must be standing in it)
   * Shows only players that are already invited to the current land
   * @param {Player} player
   */
  LandMenu.kick = (player) => {
    const currentLand = Land.testLand(player.location, player.dimension)
    if (!currentLand.isInside) return player.sendMessage(T(player, "mce.ui.land.must_stand"))
    if (currentLand.owner !== player.name && !player.isAdmin()) return player.sendMessage(T(player, "mce.ui.land.no_permission"))

    const members = currentLand.invites || []
    if (members.length <= 0) return player.sendMessage(T(player, "mce.ui.land.no_members"))

    const KickUI = new ModalFormData()
      .title(T(player, "mce.ui.land.kick_title"))
      .dropdown(T(player, "mce.ui.land.select_kick"), members)

    ForceOpen(player, KickUI).then(res => {
      if (!res.canceled) {
        const targetName = members[res.formValues[0]]
        return MCE.runCommand(player, `land kick "${targetName}"`)
      }
    })
  }

  /**
   * Show list of player's lands with details and teleport
   * @param {Player} player
   */
  LandMenu.list = (player) => {
    const playerLands = Land.getLands(player.name)
    if (playerLands.length <= 0) return player.sendMessage(T(player, "mce.ui.land.no_lands"))

    const sortedLands = playerLands.sort((a, b) => new Date(b.creationDate) - new Date(a.creationDate))

    const ListUI = new ActionFormData()
      .title(T(player, "mce.ui.land.my_lands"))
      .body(T(player, "mce.ui.land.have_lands", { count: playerLands.length }))

    sortedLands.forEach((land, i) => {
      const dim = land.landDimension.split(":")[1]
      const memberCount = land.invites ? land.invites.length : 0
      ListUI.button(`§e#${i + 1} §7| ${dim}\n§8X: ${Math.round(land.landCenter.x)} Z: ${Math.round(land.landCenter.z)} §7| ${T(player, "mce.ui.land.members")}: §a${memberCount}`)
    })

    ForceOpen(player, ListUI).then(res => {
      if (!res.canceled) {
        const selectedLand = sortedLands[res.selection]
        if (selectedLand) LandMenu.landDetail(player, selectedLand)
      }
    })
  }

  /**
   * Show details of a specific land with actions
   * @param {Player} player
   * @param {object} landData
   */
  LandMenu.landDetail = (player, landData) => {
    const dim = landData.landDimension.split(":")[1]
    const size = Land.calculateLandSize(landData.land.start, landData.land.end)
    const members = landData.invites.join(", ") || T(player, "mce.ui.land.none")

    const DetailUI = new ActionFormData()
      .title(T(player, "mce.ui.land.details_title"))
      .body(
        `§7Dimension: §e${dim}§r\n` +
        `§7Position: §eX: ${Math.round(landData.landCenter.x)}, Z: ${Math.round(landData.landCenter.z)}§r\n` +
        `§7Size: §e${size} blocks§r\n` +
        `§7Members: §a${members}§r\n` +
        `§7Created: §b${landData.creationDate || "Unknown"}§r`
      )
      .button(T(player, "mce.ui.generic.teleport"), "textures/items/ender_pearl")
      .button(T(player, "mce.ui.land.back_list"), "textures/ui/arrow_left")

    ForceOpen(player, DetailUI).then(res => {
      if (!res.canceled) {
        switch (res.selection) {
          case 0:
            const tp = { x: landData.landCenter.x, y: player.location.y, z: landData.landCenter.z }
            return player.teleport(tp)
          case 1:
            return LandMenu.list(player)
        }
      }
    })
  }

  /**
   * Main Land Menu - shows land stats and all land actions
   * @param {Player} player
   */
  FunctionUI.Land = (player) => {
    const currentLand = Land.testLand(player.location, player.dimension)
    const isInLand = currentLand.isInside

    const claimBlocks = player.getClaimBlock()
    const playerLands = Land.getLands(player.name)

    let bodyText = `${T(player, "mce.ui.land.management")}

`
    bodyText += `${T(player, "mce.ui.menu.claimblocks", { claimBlocks })}§r
`
    bodyText += `${T(player, "mce.ui.land.your_lands", { count: playerLands.length })}§r
`
    if (isInLand) {
      bodyText += `
${T(player, "mce.ui.land.standing_in", { owner: currentLand.owner })}§r`
      if (currentLand.invites && currentLand.invites.length > 0) {
        bodyText += `
§7${T(player, "mce.ui.land.members")}: §f${currentLand.invites.join(", ")}§r`
      }
    } else {
      bodyText += `
${T(player, "mce.ui.land.not_in_land")}§r`
    }

    const LandUI = new ActionFormData()
      .title(T(player, "mce.ui.land.menu_title"))
      .body(bodyText)
      .button(T(player, "mce.ui.land.button_my_lands"), "textures/items/map_filled")
      .button(T(player, "mce.ui.land.button_invite"), "textures/ui/Friend1")
      .button(T(player, "mce.ui.land.button_kick"), "textures/ui/Friend2")
      .button(T(player, "mce.ui.land.button_info"), "textures/ui/magnifyingGlass")
      .button(T(player, "mce.ui.land.button_settings"), "textures/ui/icon_setting")
      .button(T(player, "mce.ui.land.button_blocks"), "textures/items/book_written")

    ForceOpen(player, LandUI).then(res => {
      if (!res.canceled) {
        switch (res.selection) {
          case 0: return LandMenu.list(player)
          case 1: return LandMenu.invite(player)
          case 2: return LandMenu.kick(player)
          case 3: return MCE.runCommand(player, "land info")
          case 4: return MCE.runCommand(player, "land setting")
          case 5: return MCE.runCommand(player, "land checkblocks")
        }
      }
    })
  }
}

export default compassMenu
