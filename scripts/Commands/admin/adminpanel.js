import {
  ActionFormData,
  ModalFormData
} from "../../Modules/TranslatedForms"
import Utility from "../../Modules/Utility"
import { ForceOpen } from "../../Modules/Forms"
import { Player } from "@minecraft/server"
import { CheckInventory } from "./inventorysee"
import * as MCE from "../../Modules/MinecraftEssentials"
import Land from "../../Modules/Land"
import QuestSystem from "../../Modules/QuestSystem"

/**
 * @param {import("../../main").default} Server 
 */
const adminpanel = (Server) => {
  Server.Commands.register({
    name: "adminpanel",
    description: "mce.command.adminpanel.description",
    usage: "adminpanel",
    aliases: ["ap"],
    permission: "adminpanel",
    category: "Admin"
  }, async (data, player, args) => {
    switch (args[0]?.toLowerCase()) {
      case "player":
        let targetPlayer = Server.getPlayer(args[1])
        if (!targetPlayer) break
        player.sendMessage({ translate: "mce.ui.closechat" })
        return panel_Player(player, targetPlayer)

      case "settings":
      case "setting":
        player.sendMessage({ translate: "mce.ui.closechat" })
        return panel_Settings(player)

      default:
        player.sendMessage({ translate: "mce.ui.closechat" })
        return panel_UI(player)
    }
  })

  const formatDimension = (dimensionId) => {
    if (!dimensionId) return "Unknown"
    const raw = dimensionId.split(":")[1] ?? dimensionId
    return raw.split('_').map(v => v[0].toUpperCase() + v.slice(1).toLowerCase()).join(" ")
  }

  const getKnownPlayers = () => {
    const players = new Set(Server.world.getAllPlayers().map(p => p.name))

    Server.HomeDB.keys().forEach(key => {
      const playerName = key.split("-")[0]
      if (playerName) players.add(playerName)
    })

    Server.Money.getAllMoney().forEach(data => {
      if (data?.playerName) players.add(data.playerName)
    })

    Object.keys(Land.getAllLands()).forEach(playerName => {
      if (playerName) players.add(playerName)
    })

    Server.BanDB.keys().forEach(playerName => {
      if (playerName) players.add(playerName)
    })

    return [...players].filter(Boolean)
  }

  const getPlayerProfile = (targetName) => {
    const onlinePlayer = Server.world.getAllPlayers().find(p => p.name === targetName)
    const homes = Server.HomeDB.keys().filter(key => key.startsWith(`${targetName}-`))
    const lands = Land.getLands(targetName)

    return {
      name: targetName,
      onlinePlayer,
      online: !!onlinePlayer,
      money: Server.Money.getMoney(targetName),
      homes,
      lands,
      banned: Server.BanDB.has(targetName),
      muted: onlinePlayer ? onlinePlayer.isMuted() : false,
      tpaDisabled: onlinePlayer ? onlinePlayer.hasTag("tpadisable") : false,
      isAdmin: onlinePlayer ? onlinePlayer.isAdmin() : false,
      id: onlinePlayer?.id,
      gameMode: onlinePlayer?.getGameMode?.(),
      position: onlinePlayer ? Object.values(onlinePlayer.location).map(Math.floor).join(", ") : "Offline",
      dimensionText: onlinePlayer ? formatDimension(onlinePlayer.dimension.id) : "Offline"
    }
  }

  /**
   * @param {Player} player 
   */
  const panel_UI = async (player) => {
    let tps = Math.floor(Server.TPS())
    if (tps > 20) tps = 20
    let serverTime = ""
    const DateNow = Date.now()
    const SecondPlayed = Math.ceil((DateNow - Server.timeStarted) / 1000);
    if (SecondPlayed >= 86400) {
      let day = Math.floor(SecondPlayed / 86400)
      serverTime += ` §e${day} §adays,`
    }
    if (SecondPlayed >= 3600) {
      let hour = Math.floor(SecondPlayed / 3600)
      serverTime += ` §e${hour % 24} §ahours,`
    }
    if (SecondPlayed >= 60) {
      let minute = Math.floor(SecondPlayed / 60)
      serverTime += ` §e${minute % 60} §aminutes,`
    }
    let second = SecondPlayed
    serverTime += ` §e${second % 60} §aseconds`
    let panelForm = new ActionFormData()
      .title("§l§eAdmin Panel")
      .body(`§aUsername : §e${player.name}
§aServer Online :§e${serverTime}
§aPlayers Online : §e${Server.world.getAllPlayers().length}
§aTPS : §e${tps}`)
      .button("§l§aPlayers")
      .button("§l§0Settings")
      .button("§l§eQuest Builder")
      .button("§l§cBanned Players")

    let res = await ForceOpen(player, panelForm)
    if (!res.canceled) {
      switch (res.selection) {
        case 0: {
          let players = getKnownPlayers().sort((a, b) => {
            const aOnline = Server.world.getAllPlayers().some(p => p.name === a)
            const bOnline = Server.world.getAllPlayers().some(p => p.name === b)
            if (aOnline !== bOnline) return aOnline ? -1 : 1
            return a.localeCompare(b)
          })
          if (players.length <= 0) return player.sendMessage("§cNo players detected")

          let playerPanel = new ActionFormData()
            .title("§l§ePlayers Panel")
            .body(`§aKnown Players : §e${players.length}
§aOnline : §e${Server.world.getAllPlayers().length}
§7You can inspect online and offline data from here.`)

          players.forEach(targetName => {
            const profile = getPlayerProfile(targetName)
            playerPanel.button(`§l§e${targetName}
§7${profile.online ? "§aOnline" : "§cOffline"} §7| Money: §a${Utility.formatMoney(profile.money)} §7| Homes: §b${profile.homes.length} §7| Lands: §6${profile.lands.length}`)
          })
          playerPanel.button("§l§c<== BACK")

          res = await ForceOpen(player, playerPanel)
          if (!res.canceled) {
            const targetName = players[res.selection]
            if (!targetName) return panel_UI(player)
            return panel_Player(player, targetName)
          }
          break;
        }

        case 1:
          return panel_Settings(player)

        case 2:
          return QuestSystem.openAdminMain(player)

        case 3:
          return panel_BannedPlayer(player)

        default:
          break;
      }
    }
  }

  /**
   * @param {Player} player 
   * @param {string} targetName 
   */
  const panel_Player = async (player, targetName) => {
    const profile = getPlayerProfile(targetName)
    const targetPlayer = profile.onlinePlayer

    let playerPanel = new ActionFormData()
      .title(`§l§e${profile.name} Panel`)
      .body(
`§aStatus : §e${profile.online ? "Online" : "Offline"}
§aBanned : §e${profile.banned ? "Yes" : "No"}
§aAdmin : §e${profile.online ? (profile.isAdmin ? "Yes" : "No") : "Unknown"}
§aGamemode : §e${profile.online ? profile.gameMode : "Offline"}
§aMoney : §e${Utility.formatMoney(profile.money)}
§aOwned Homes : §e${profile.homes.length}
§aOwned Lands : §e${profile.lands.length}
§aPosition : §e${profile.position}
§aDimension : §e${profile.dimensionText}`)

    const actions = []
    const addAction = (key, label) => {
      actions.push(key)
      playerPanel.button(label)
    }

    addAction("setMoney", "§l§aSet Money")
    addAction("homes", "§l§0List Homes")
    addAction("lands", "§l§eCheck Lands")

    if (targetPlayer) {
      addAction("teleport", "§l§2Teleport")
      addAction("tpa", `§l${profile.tpaDisabled ? "§aEnable" : "§cDisable"} TPA`)
      addAction("mute", targetPlayer.isMuted() ? "§l§aUnmute" : "§l§cMute")
      addAction("kick", "§l§eKick")
      addAction("banToggle", profile.banned ? "§l§aUnban" : "§l§cBan")
      addAction("inventory", "§l§6Check Inventory")
    } else {
      addAction("banToggle", profile.banned ? "§l§aUnban" : "§l§cBan")
    }

    addAction("back", "§l§c<== BACK")

    let res = await ForceOpen(player, playerPanel)
    if (!res.canceled) {
      const action = actions[res.selection]
      switch (action) {
        case "setMoney": {
          if (!player.checkPermission("economy")) return player.sendMessage("§cYou don't have permission to set money!")
          let moneyPanel = new ModalFormData()
            .title(`§l§eSet ${profile.name}'s Money`)
            .textField("Input Amount :", "Input Amount Here", { defaultValue: `${profile.money}` })

          res = await ForceOpen(player, moneyPanel)
          if (!res.canceled) {
            let amount = Number(res.formValues[0])
            if (isNaN(amount) || amount < 0) return player.sendMessage("§cInput a valid number.")
            await Server.Money.setMoney(profile.name, amount)
            player.sendMessage(`§aSuccessfully set ${profile.name}'s money to §e${Utility.formatMoney(amount)}`)
            return panel_Player(player, profile.name)
          }
          return panel_Player(player, profile.name)
        }

        case "homes":
          return panel_PlayerHomes(player, profile.name)

        case "lands":
          return panel_PlayerLands(player, profile.name)

        case "teleport":
          await Server.teleportPlayer(player, targetPlayer.location, { dimension: targetPlayer.dimension })
          return player.sendMessage("§aSuccessfully Teleported.")

        case "tpa":
          if (targetPlayer.hasTag("tpadisable")) await targetPlayer.removeTag("tpadisable")
          else await targetPlayer.addTag("tpadisable")
          return panel_Player(player, profile.name)

        case "mute":
          if (!player.checkPermission("mute")) return player.sendMessage("§cYou don't have permission to mute player!")
          if (targetPlayer.isMuted()) await targetPlayer.unmute()
          else await targetPlayer.mute()
          return panel_Player(player, profile.name)

        case "kick": {
          if (!player.checkPermission("kick")) return player.sendMessage("§cYou don't have permission to kick player!")
          let kickPanel = new ModalFormData()
            .title(`§l§4Kick ${profile.name}`)
            .textField("Input Razón:", "Input Reason Here")

          res = await ForceOpen(player, kickPanel)
          if (!res.canceled) {
            let reason = res.formValues[0]
            let result = await targetPlayer.kick(`
§c§lHas sido expulsado
Razón: §e${reason} 
§cPor: §e${player.name}`)
            if (result.successCount == 0) return player.sendMessage(`§cSomething error when kicked ${profile.name} from the game.`)
            return player.sendMessage(`§aSuccessfully kicked ${profile.name}`)
          }
          return panel_Player(player, profile.name)
        }

        case "banToggle": {
          if (!player.checkPermission("ban")) return player.sendMessage("§cYou don't have permission to ban player!")
          if (profile.banned) {
            await Server.BanDB.delete(profile.name)
            player.sendMessage(`§aSuccessfully unbanned ${profile.name}`)
            return panel_Player(player, profile.name)
          }

          let banPanel = new ModalFormData()
            .title(`§l§4Ban ${profile.name}`)
            .textField("Input Razón:", "Input Reason Here")

          res = await ForceOpen(player, banPanel)
          if (!res.canceled) {
            let reason = res.formValues[0]
            await Server.BanDB.set(profile.name, {
              reason: reason,
              by: player.name
            })

            if (targetPlayer) {
              let result = await targetPlayer.kick(`
§c§lHas sido baneado
Razón: §e${reason} 
§cPor: §e${player.name}`)
              if (result.successCount == 0) return player.sendMessage(`§cSomething error when banned ${profile.name} from the game.`)
            }

            player.sendMessage(`§aSuccessfully banned ${profile.name}`)
            return panel_Player(player, profile.name)
          }
          return panel_Player(player, profile.name)
        }

        case "inventory":
          if (!player.checkPermission("invsee")) return player.sendMessage("§cYou don't have permission to check inventory!")
          return CheckInventory(player, targetPlayer)

        default:
          return panel_UI(player)
      }
    }
  }

  /**
   * @param {Player} player 
   * @param {string} targetName 
   */
  const panel_PlayerHomes = async (player, targetName) => {
    let Homes = Server.HomeDB.keys().filter(h => h.startsWith(`${targetName}-`))
    if (Homes.length <= 0) {
      let playerPanel = new ActionFormData()
        .title(`§l§e${targetName}'s Homes Panel`)
        .body(`§c${targetName} doesn't have home!`)
        .button("§l§c<== BACK")

      let res = await ForceOpen(player, playerPanel)
      if (!res.canceled) return panel_Player(player, targetName)
      return
    }

    let playerPanel = new ActionFormData()
      .title(`§l§e${targetName}'s Homes Panel`)
      .body(`§aOwned Homes : §e${Homes.length}`)

    Homes.forEach(homeName => {
      let home = Server.HomeDB.get(homeName)
      if (!home) return playerPanel.button("§cHome not found")
      playerPanel.button(`§l§a${homeName.substring(`${targetName}-`.length)}
§e${Math.round(home.x)} | ${Math.round(home.y)} | ${Math.round(home.z)}`)
    })
    playerPanel.button("§l§c<== BACK")

    let res = await ForceOpen(player, playerPanel)
    if (!res.canceled) {
      let HomeName = Homes[res.selection]
      if (!HomeName) return panel_Player(player, targetName)

      let Home = Server.HomeDB.get(HomeName)
      if (!Home) {
        let homePanel = new ActionFormData()
          .title(`§l§e${targetName}'s Homes Panel`)
          .body("§cHome not found!")
          .button("§l§c<== BACK")

        res = await ForceOpen(player, homePanel)
        if (!res.canceled) return panel_PlayerHomes(player, targetName)
      } else {
        let homePanel = new ActionFormData()
          .title(`§l§e${targetName}'s Homes Panel`)
          .body(`§aName : §e${HomeName.substring(`${targetName}-`.length)}
§aPosition : §e${Math.round(Home.x)} | ${Math.round(Home.y)} | ${Math.round(Home.z)}
§aDimension : §e${Home.dimension}`)
          .button("§l§aTeleport")
          .button("§l§4Delete")
          .button("§l§c<== BACK")

        res = await ForceOpen(player, homePanel)
        if (!res.canceled) {
          switch (res.selection) {
            case 0:
              await Server.teleportPlayer(player, { x: Home.x, y: Home.y, z: Home.z }, { dimension: Server.getDimension(Home.dimension) })
              return player.sendMessage("§aSuccessfully Teleported.")

            case 1:
              await Server.HomeDB.delete(HomeName)
              return panel_PlayerHomes(player, targetName)

            case 2:
              return panel_PlayerHomes(player, targetName)

            default:
              break;
          }
        }
      }
    }
  }

  /**
   * @param {Player} player 
   * @param {string} targetName 
   */
  const panel_PlayerLands = async (player, targetName) => {
    const playerLands = Land.getLands(targetName)
    if (playerLands.length <= 0) {
      let landPanel = new ActionFormData()
        .title(`§l§e${targetName}'s Lands`)
        .body(`§c${targetName} doesn't have land!`)
        .button("§l§c<== BACK")

      let res = await ForceOpen(player, landPanel)
      if (!res.canceled) return panel_Player(player, targetName)
      return
    }

    let listPanel = new ActionFormData()
      .title(`§l§e${targetName}'s Lands`)
      .body(`§aLands : §e${playerLands.length}`)

    playerLands.forEach((land, index) => {
      listPanel.button(`§e#${index + 1}
§0${formatDimension(land.landDimension)} | X: ${land.landCenter.x} | Z: ${land.landCenter.z}`)
    })
    listPanel.button("§l§c<== BACK")

    let res = await ForceOpen(player, listPanel)
    if (!res.canceled) {
      const land = playerLands[res.selection]
      if (!land) return panel_Player(player, targetName)

      let landPanel = new ActionFormData()
        .title(`§l§e${targetName}'s Lands`)
        .body(`§e#${res.selection + 1}. §7Land:
 §e> §7Dimension: §e${formatDimension(land.landDimension)}
 §e> §7Center: §e${land.landCenter.x}, ${land.landCenter.z}
 §e> §7Members: §e${land.invites.join(", ") || "None."}
 §e> §7Created at: §b${land.creationDate || 0}`)
        .button("§l§2Teleport")
        .button("§l§4Delete")
        .button("§l§c<== BACK")

      res = await ForceOpen(player, landPanel)
      if (!res.canceled) {
        switch (res.selection) {
          case 0:
            await Server.teleportPlayer(player, { x: land.landCenter.x, y: player.location.y, z: land.landCenter.z }, { dimension: Server.getDimension(land.landDimension) })
            return player.sendMessage("§aSuccessfully Teleported.")

          case 1: {
            const deleteLand = await Land.deleteLand(land.landId, targetName)
            if (!deleteLand.deleted) return player.sendMessage("§cLand not found!")
            player.sendMessage("§aSuccessfully deleted land!")
            return panel_PlayerLands(player, targetName)
          }

          default:
            return panel_PlayerLands(player, targetName)
        }
      }
    }
  }

  /**
   * @param {Player} player 
   */
  const panel_Settings = async (player) => {
    let settingName = Object.keys(Server.Setting.List)
    let settingPanel = new ModalFormData()
      .title("§l§eSettings Panel")
    settingName.forEach((name, i) => {
      const settingData = Server.Setting.List[name]

      /** @type {import("@minecraft/server").RawMessage} */
      const rawtext = { rawtext: [{ text: `${name}\n` }, { translate: settingData[1] }] }

      if (i == 0) {
        settingPanel.label("Welcome to setting panel, you can see/edit setting here.\n\n")
        settingPanel.divider()
      }

      switch (settingData[0]) {
        case Server.Setting.Type.CUSTOMSTR:
          settingPanel.textField(rawtext, "Input text here", { defaultValue: Server.Setting.get(name) ?? undefined })
          break;
        case Server.Setting.Type.CUSTOMNUM:
          settingPanel.textField(rawtext, "Input number here", { defaultValue: Server.Setting.get(name)?.toString() ?? undefined })
          break;
        case Server.Setting.Type.TRUEFALSE:
          settingPanel.toggle(rawtext, { defaultValue: Server.Setting.get(name) ?? undefined })
          break;
      }
      settingPanel.divider()
    })
    settingPanel.submitButton("Save settings")

    let res = await ForceOpen(player, settingPanel)
    if (!res.canceled) {
      settingName.forEach((name, i) => {
        const settingData = Server.Setting.List[name]
        let value = res.formValues[i]

        switch (settingData[0]) {
          case Server.Setting.Type.CUSTOMSTR:
            Server.Setting.set(name, value)
            break;
          case Server.Setting.Type.CUSTOMNUM:
            value = Number(value)
            if (Number.isNaN(value))
              return player.sendMessage({ rawtext: [{ text: `§c${name} | ` }, { translate: "mce.command.setting.inputnumber" }] })

            if (value < 0) {
              const notAllowed = [
                "maxMoney", "homeLimit"
              ]
              if (notAllowed.includes(name))
                return player.sendMessage({ rawtext: [{ text: `§c${name} | ` }, { translate: "mce.command.setting.number.inputmorethanone" }] })
            }
            if (!Number.isFinite(value)) {
              const notAllowed = [
                "starterMoney"
              ]

              if (notAllowed.includes(name))
                return player.sendMessage({ rawtext: [{ text: `§c${name} | ` }, { translate: "mce.command.setting.number.infinity" }] })
            }

            Server.Setting.set(name, value)
            break;
          case Server.Setting.Type.TRUEFALSE:
            Server.Setting.set(name, value)
            break;
        }

      })

      player.sendMessage("§aSuccessfully Saved.")
    }
  }
  /**
   * @param {Player} player 
   */
  const panel_BannedPlayer = async (player) => {
    let bannedPlayers = Server.BanDB.keys()
    let bannedPanel = new ActionFormData()
      .title("§l§4Banned Panel")
      .body(`§aTotal Players Banned : §e${bannedPlayers.length}`)
    bannedPlayers.forEach(name => {
      bannedPanel.button(`§l§4${name}`)
    })
    bannedPanel.button("§l§c<== BACK")

    let res = await ForceOpen(player, bannedPanel)
    if (!res.canceled) {
      if (res.selection == bannedPlayers.length) return panel_UI(player)
      let playerName = bannedPlayers[res.selection]
      let bannedData = Server.BanDB.get(playerName)
      if (bannedData == undefined) return panel_BannedPlayer(player)
      let bannedPanel = new ActionFormData()
        .title("§l§4Banned Panel")
        .body(`§aRazón: §e${bannedData.reason}\n§aPor: §e${bannedData.by}${bannedData.duration ? `\n§aDuración: §e${Utility.formatTextFutureDate(bannedData.duration)}` : ""}`)
        .button("§l§aUnban")
        .button("§l§c<== BACK")

      res = await ForceOpen(player, bannedPanel)
      if (!res.canceled) {
        switch (res.selection) {
          case 0:
            if (!player.checkPermission("ban")) return player.sendMessage("§cYou don't have permission to unban!")
            await Server.BanDB.delete(playerName)
            player.sendMessage(`§aSuccessfully unbanned ${playerName}`)
            break;

          case 1:
            return panel_BannedPlayer(player)

          default:
            break;
        }
      }
    }
  }
}

export default adminpanel