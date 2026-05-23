import { system, world, Player } from "@minecraft/server";
import Land from "../../Modules/Land";
import * as ui from "../../Modules/TranslatedForms"
import { ForceOpen } from "../../Modules/Forms";
import Utility from "../../Modules/Utility";
import Ranks from "../../Modules/Ranks";

const LAND_FLY_TAG = "mce:land_fly";
const LAND_AUTO_FLY_OFF_TAG = "mce:land_auto_fly_off";

const isMoving = (entity) => {
  const MathRound = (x) => {
    return Math.round(x * 1000) / 1000;
  };

  /**
   * @type {{x: number, y: number, z: number}}
   */
  const vector = {
    x: MathRound(entity.getVelocity().x),
    y: MathRound(entity.getVelocity().y),
    z: MathRound(entity.getVelocity().z)
  };

  if (vector.x === 0 && vector.y === 0 && vector.z === 0) return false;
  else return true;
};

/**
 * 
 * @param {import("../../main").default} Server 
 */
const land = (Server) => {
  const Position = {}

  Server.Commands.register({
    name: "land",
    description: "Land Claim",
    category: "Land",
    usage: "land help"
  }, async (data, player, args) => {
    console.log(Ranks.getLandPermission(player, "land.claim_limit"))
    const commands = {
      "startpos": {
        description: ["Set start position land"],
        permission: "land.claim",
        callback: () => {
          const block = player.dimension.getBlock(player.location).below()
          return StartPos(player, block.location)
        }
      },
      "endpos": {
        description: ["Set end position land"],
        permission: "land.claim",
        callback: () => {
          const block = player.dimension.getBlock(player.location).below()
          return EndPos(player, block.location)
        }
      },
      "claim": {
        description: ["Claim a land"],
        permission: "land.claim",
        callback: () => ClaimFunction(player, args)
      },
      "list": {
        description: ["Provides list of your land"],
        callback: () => ListFunction(player)
      },
      "unclaim": {
        description: ["Unclaim a land"],
        permission: "land.unclaim",
        callback: () => UnClaimFunction(player)
      },
      "invite": {
        description: ["Invite player to your land", ["player_name"]],
        permission: "land.invite",
        callback: () => InviteFunction(player, args.slice(1))
      },
      "kick": {
        description: ["Kick player from your land", ["player_name"]],
        permission: "land.kick",
        callback: () => KickFunction(player, args.slice(1))
      },
      "transferownership": {
        description: ["Transfer land ownership", ["player_name"]],
        permission: "land.transferOwnership",
        callback: () => TransferOwnershipFunction(player, args.slice(1))
      },
      "info": {
        description: ["Provides land information"],
        callback: () => InfoFunction(player)
      },
      "setting": {
        description: ["Setting your land permissions for everyone"],
        permission: "land.setting",
        callback: () => SettingsFunction(player)
      },
      "checkblocks": {
        description: ["States the current claim blocks of a player"],
        callback: () => player.sendMessage(`§eTus bloques de protección: §r${player.getClaimBlock()} bloques`)
      },
      "fly": {
        description: ["Toggle your personal land auto-fly"],
        permission: "land.fly",
        strictPermission: true,
        callback: () => LandFlyPreferenceFunction(player, args.slice(1))
      },
      "expand": {
        description: ["Expand/resize the land you are standing on"],
        permission: "land.claim",
        callback: () => ExpandFunction(player)
      },
      "players": {
        description: ["Provides list of player lands", ["player_name?"]],
        admin: true,
        callback: () => {
          player.sendMessage("§eCierra el chat para mostrar el formulario.")
          return PlayerLandFunction(player, args.slice(1))
        }
      }
    }

    const HelpFunction = () => {
      const prefix = Server.Setting.get("commandPrefix")

      let message = `§eLista de comandos de tierra:`
      Object.keys(commands).forEach(name => {
        const options = commands[name]

        if (options.admin && !player.isAdmin()) return
        if (options.permission) {
          const hasPermission = Ranks.getLandPermission(player, options.permission) === true
          if (!hasPermission && (options.strictPermission || !player.isAdmin())) return
        }

        const cmd = `${prefix}land ${name}`
        const description = options.description
        message += `\n§e - §a${cmd} §e| ${cmd}${description[1] == undefined ? "" : ` ${description.map(v => v = `<${v}>`).join(" ")}`} (${description[0]})`
      })

      player.sendMessage(message)
    }

    if (args[0]) {
      const subcommand = commands[args[0].toLowerCase()]
      if (subcommand) {
        if (subcommand.admin && !player.isAdmin()) return HelpFunction()
        if (subcommand.permission) {
          const hasPermission = Ranks.getLandPermission(player, subcommand.permission) === true
          if (!hasPermission && (subcommand.strictPermission || !player.isAdmin())) return HelpFunction()
        }

        return subcommand.callback()
      }
    } else HelpFunction()
  })

  /**
   * @param {Player} player 
   * @param {{x: number, y: number, z: number}} location
   * @returns 
   */
  const StartPos = (player, location) => {
    if (!Position[player.name]) Position[player.name] = {}
    Position[player.name].start = {
      x: Math.floor(location.x),
      y: Math.floor(location.y),
      z: Math.floor(location.z),
      lastChange: Date.now()
    }
    return player.sendMessage(`§aSuccessfull set start pos on coordinate §ex: ${Math.floor(location.x)} z: ${Math.floor(location.z)}`);
  }

  /**
   * @param {Player} player 
   * @param {{x: number, y: number, z: number}} location
   * @returns 
   */
  const EndPos = (player, location) => {
    if (!Position[player.name]) Position[player.name] = {}
    Position[player.name].end = {
      x: Math.floor(location.x),
      y: Math.floor(location.y),
      z: Math.floor(location.z),
      lastChange: Date.now()
    }
    return player.sendMessage(`§a§aSuccessfull set end pos on coordinate §ex: ${Math.floor(location.x)} z: ${Math.floor(location.z)}`);
  }

  /**
   * @param {Player} player 
   * @param {number} args 
   */
  const ClaimConfirm = async (player, price) => {
    if (price <= 0) return true
    const ConfirmUI = new ui.MessageFormData()
      .title("§l§ePURCHASE CONFIRMATION")
      .body(`¿Proteger tierra por §e${Utility.formatMoney(price)}§r?`)
      .button2("§l§aACCEPT")
      .button1("§l§cCANCELAR")

    player.sendMessage("§eCierra el chat para mostrar el formulario.")
    let res = await ForceOpen(player, ConfirmUI)
    if (!res.canceled) {
      if (res.selection == 1) return true
    }
    return false
  }

  /**
   * @param {Player} player 
   * @param {string[]} args 
   */
  const ClaimFunction = async (player, args) => {
    if (!Position[player.name])
      return player.sendMessage("§cNo has marcado la posición.")
    if (!Position[player.name].start)
      return player.sendMessage("§cNo has marcado la posición inicial.")
    if (!Position[player.name].end)
      return player.sendMessage("§cNo has marcado la posición final.")

    const { start, end } = Position[player.name];
    const calculatedSize = Land.calculateLandSize(start, end);
    if (Server.Setting.get("costClaimBlock") && calculatedSize > player.getClaimBlock())
      return player.sendMessage("§cNo tienes suficientes bloques de protección.")
    let moneyCost = Server.Setting.get("moneyCostperBlock") * calculatedSize
    const playerMoney = player.getMoney()
    if (moneyCost > playerMoney)
      return player.sendMessage(`§cInsufficient funds. §ePrice: ${await Utility.formatMoney(moneyCost)}`)

    const checkOverlap = Land.checkOverlap(start, end, player)
    if (checkOverlap.isInside)
      return player.sendMessage(`§cTu tierra se superpone con otra tierra.`);

    const Confirm = await ClaimConfirm(player, moneyCost)
    if (!Confirm) {
      delete Position[player.name]
      return player.sendMessage("§cCancelado.")
    }

    const landResult = await Land.createLand(player, { x: start.x, z: start.z }, { x: end.x, z: end.z })
    delete Position[player.name]

    if (!landResult.created)
      return player.sendMessage(`§cTu tierra se superpone con otra tierra.`);

    await player.setMoney(playerMoney - moneyCost)
    if (Server.Setting.get("costClaimBlock")) player.setClaimBlock(player.getClaimBlock() - calculatedSize)

    const landCenter = Land.getCenter(start, end)
    Server.Log(`[Land] ${player.name} created land on ${player.dimension.id} | x: ${landCenter.x} z: ${landCenter.z}`)
    return player.sendMessage(`§aTierra creada correctamente${moneyCost > 0 ? ` §acon precio: §e${Utility.formatMoney(moneyCost)}.` : "."}`);
  }

  /**
   * Expand / resize the land the player is standing on using the new startpos/endpos
   * @param {Player} player 
   */
  const ExpandFunction = async (player) => {
    const currentLand = Land.testLand(player.location, player.dimension)
    if (!currentLand.isInside) return player.sendMessage("§cDebes estar dentro de la tierra que quieres expandir.")
    if (currentLand.owner !== player.name && !player.isAdmin()) return player.sendMessage("§cNo tienes permiso. Solo el dueño de la tierra puede expandirla.")

    if (!Position[player.name])
      return player.sendMessage("§cNo marcaste las nuevas posiciones. Usa primero §e!land startpos §cy §e!land endpos§c.")
    if (!Position[player.name].start)
      return player.sendMessage("§cNo marcaste la nueva posición inicial.")
    if (!Position[player.name].end)
      return player.sendMessage("§cNo marcaste la nueva posición final.")

    const { start: newStart, end: newEnd } = Position[player.name]
    const oldSize = Land.calculateLandSize(currentLand.data.land.start, currentLand.data.land.end)
    const newSize = Land.calculateLandSize(newStart, newEnd)
    const extraBlocks = Math.max(0, newSize - oldSize)

    if (Server.Setting.get("costClaimBlock") && extraBlocks > player.getClaimBlock())
      return player.sendMessage(`§cNo tienes suficientes bloques de protección. Necesitas §e${extraBlocks}§c bloques extra y tienes §e${player.getClaimBlock()}§c.`)

    let moneyCost = Server.Setting.get("moneyCostperBlock") * extraBlocks
    const playerMoney = player.getMoney()
    if (moneyCost > playerMoney)
      return player.sendMessage(`§cDinero insuficiente. Costo extra: §e${Utility.formatMoney(moneyCost)}`)

    const ConfirmUI = new ui.MessageFormData()
      .title("§l§eEXPANDIR TIERRA")
      .body(
        `Current size: §e${oldSize}§r blocks\n` +
        `New size: §e${newSize}§r blocks\n` +
        `Extra blocks needed: §e${extraBlocks}§r\n` +
        (moneyCost > 0 ? `Cost: §e${Utility.formatMoney(moneyCost)}§r\n` : "") +
        `\nConfirm expansion?`
      )
      .button2("§l§aEXPANDIR")
      .button1("§l§cCANCELAR")

    player.sendMessage("§eCierra el chat para mostrar el formulario.")
    const res = await ForceOpen(player, ConfirmUI)
    if (res.canceled || res.selection !== 1) {
      delete Position[player.name]
      return player.sendMessage("§cCancelado.")
    }

    const resizeResult = await Land.resizeLand(
      currentLand.id,
      currentLand.owner,
      { x: newStart.x, z: newStart.z },
      { x: newEnd.x, z: newEnd.z },
      player
    )
    delete Position[player.name]

    if (!resizeResult.resized) {
      if (resizeResult.error === "Overlap") return player.sendMessage(`§cLa nueva área se superpone con la tierra de §e${resizeResult.overlapOwner}§c.`)
      return player.sendMessage(`§cNo se pudo expandir: ${resizeResult.error}`)
    }

    await player.setMoney(playerMoney - moneyCost)
    if (Server.Setting.get("costClaimBlock") && extraBlocks > 0) player.setClaimBlock(player.getClaimBlock() - extraBlocks)

    Server.Log(`[Land] ${player.name} expanded land on ${player.dimension.id}`)
    return player.sendMessage(`§aTierra expandida correctamente.${moneyCost > 0 ? ` Costo: §e${Utility.formatMoney(moneyCost)}` : ""}`)
  }

  /**
   * @param {Player} player 
   */
  const ListFunction = async (player) => {
    const playerLands = Land.getLands(player.name);
    if (playerLands.length === 0)
      return player.sendMessage("§e----- Your lands -----\nNo lands found.");

    const lands = []
    let landCount = 1
    playerLands
      .sort((a, b) => new Date(b.creationDate) - new Date(a.creationDate))
      .forEach(
        (land) => {
          lands.push(`§e#${landCount}. §7Land: \n §e> §7Dimension: §e${land.landDimension.split(":")[1]
            }\n §e> §7Position: ${land.landCenter.x}, ${land.landCenter.z}\n §e> §7Members: §e${land.invites.join(", ") || "None."
            }\n §e> §7Created at: §b${land.creationDate || 0}`)
          landCount += 1
        })
    return player.sendMessage(`§e----- Your lands -----\n${lands.join("\n\n")}`);
  }

  /**
   * @param {Player} player 
   */
  const UnClaimFunction = async (player) => {
    const land = Land.testLand(player.location, player.dimension)
    if (!land.isInside) return player.sendMessage("§cDebes estar dentro de una tierra.")
    if (land.owner != player.name && !player.isAdmin()) return player.sendMessage("§cNo tienes permiso.")
    const { start, end } = land.data.land
    const calculatedSize = Land.calculateLandSize(start, end);
    let deleteResult = await Land.deleteLand(land.id, land.owner)
    if (deleteResult.error) return player.sendMessage(deleteResult.error)
    if (player.name == land.owner) player.setClaimBlock(player.getClaimBlock() + calculatedSize)
    return player.sendMessage("§aTierra desprotegida correctamente.")
  }

  /**
   * @param {Player} player 
   * @param {string[]} args 
   */
  const InviteFunction = async (player, args) => {
    if (!args[0]) return player.sendMessage("§cIngresa el nombre de un jugador.")
    let targetPlayer = Server.getPlayer(args[0])
    if (targetPlayer != undefined) {
      if (player == targetPlayer) return player.sendMessage("§cNo puedes invitarte a ti mismo.")
      const land = Land.testLand(player.location, player.dimension)
      if (!land.isInside) return player.sendMessage("§cDebes estar dentro de una tierra.")
      if (land.owner != player.name) return player.sendMessage("§cNo tienes permiso.")
      if (land.invites.includes(targetPlayer.name)) return player.sendMessage(`§c${targetPlayer.name} ya es miembro de esta tierra.`)
      await Land.invitePlayer(land.id, player.name, targetPlayer.name)
      targetPlayer.sendMessage(`§a${player.name} te dio acceso a su tierra.`)
      player.sendMessage("§aInvitación realizada correctamente.")
    } else {
      return player.sendMessage("§cNingún objetivo coincide con el selector.")
    }
  }

  /**
   * @param {Player} player 
   * @param {string[]} args 
   */
  const KickFunction = async (player, args) => {
    if (!args[0]) return player.sendMessage("§cIngresa el nombre de un jugador.")
    let targetPlayer = Server.getPlayer(args[0])
    if (targetPlayer != undefined) {
      if (player == targetPlayer) return player.sendMessage("§cNo puedes expulsarte a ti mismo.")
      const land = Land.testLand(player.location, player.dimension)
      if (!land.isInside) return player.sendMessage("§cDebes estar dentro de una tierra.")
      if (land.owner != player.name) return player.sendMessage("§cNo tienes permiso.")
      if (!land.invites.includes(targetPlayer.name)) return player.sendMessage(`§c${targetPlayer.name} no es miembro de esta tierra.`)
      await Land.removeInvite(land.id, player.name, targetPlayer.name)
      targetPlayer.sendMessage(`§a${player.name} quitó tu acceso a su tierra.`)
      player.sendMessage("§aJugador expulsado correctamente.")
    } else {
      return player.sendMessage("§cNingún objetivo coincide con el selector.")
    }
  }

  /**
   * @param {Player} player 
   * @param {string[]} args 
   */
  const TransferOwnershipFunction = async (player, args) => {
    if (!args[0]) return player.sendMessage("§cIngresa el nombre de un jugador.")
    let targetPlayer = Server.getPlayer(args[0])
    if (targetPlayer != undefined) {
      const land = Land.testLand(player.location, player.dimension)
      if (!land.isInside) return player.sendMessage("§cDebes estar dentro de una tierra.")
      if (land.owner != player.name && !player.isAdmin()) return player.sendMessage("§cNo tienes permiso.")
      if (land.owner == targetPlayer) return player.sendMessage("§cYa eres el dueño de esta tierra.")
      await Land.transferOwnership(land.id, land.owner, targetPlayer.name)
      targetPlayer.sendMessage(`§a${land.owner} te dio la propiedad de la tierra.`)
      player.sendMessage(`§aPropiedad transferida correctamente a ${targetPlayer.name}.`)
    } else {
      return player.sendMessage("§cNingún objetivo coincide con el selector.")
    }
  }

  /**
   * @param {Player} player 
   */
  const PlayerLandFunction = async (player, args) => {
    if (args[0]) {
      const targetName = args.join(" ")
      let targetPlayer = Server.getPlayer(targetName)
      if (targetPlayer) return PlayerLand(player, targetPlayer.name)
      if (Land.getLands(targetName).length > 0) return PlayerLand(player, targetName)
    }
    let players = world.getAllPlayers().map(p => p.name)
    Object.keys(Land.getAllLands()).forEach(p => {
      if (!players.includes(p)) players.push(p)
    })
    players = players.sort((a, b) => a.localeCompare(b))
    if (players.length <= 0) return player.sendMessage("§cNo players detected")
    let playerPanel = new ui.ActionFormData()
      .title("§l§ePlayers List")
      .body(`§aPlayers Online : §e${world.getAllPlayers().length}`)
    players.forEach(p => {
      playerPanel.button(`§l§e${p} ${world.getAllPlayers().find(pl => pl.name == p) == undefined ? "" : "§8(§aOnline§8)"}`)
    })

    ForceOpen(player, playerPanel).then(res => {
      if (!res.canceled) {
        const targetName = players[res.selection]
        return PlayerLand(player, targetName)
      }
    })
  }

  /**
   * @param {Player} player 
   * @param {Player} targetPlayer 
   */
  const PlayerLand = (player, targetName) => {
    const PlayerLands = Land.getLands(targetName)
    let count = 1
    let landPanel = new ui.ActionFormData()
      .title(`§l§eTierras de ${targetName}`)
      .body(`§aTierras: §e${PlayerLands.length}`)
    PlayerLands.forEach(p => {
      landPanel.button(`§e#${count}\n§0X: ${p.landCenter.x} | Z: ${p.landCenter.z}`)
      count += 1
    })
    landPanel.button("§l§c<== VOLVER")

    ForceOpen(player, landPanel).then(res => {
      if (!res.canceled) {
        let land = PlayerLands[res.selection]
        if (!land) return PlayerLandFunction(player, [])
        let landPanel = new ui.ActionFormData()
          .title(`§l§eTierras de ${targetName}`)
          .body(`§e#${res.selection + 1}. §7Land: \n §e> §7Dimension: §e${land.landDimension.split(":")[1]
            }\n §e> §7Position: ${land.landCenter.x}, ${land.landCenter.z}\n §e> §7Members: §e${land.invites.join(", ") || "None."
            }\n §e> §7Created at: §b${land.creationDate || 0}`)

          .button("§l§2Teletransportar")
          .button("§l§4Eliminar")
          .button("§l§c<== VOLVER")

        ForceOpen(player, landPanel).then(res => {
          if (!res.canceled) {
            switch (res.selection) {
              case 0:
                land.landCenter.y = player.location.y
                return player.teleport(land.landCenter)
              case 1:
                const deleteLand = Land.deleteLand(land.landId, targetName)
                if (deleteLand.error) {
                  if (deleteLand.error == "NotFound") return player.sendMessage("§cTierra no encontrada.")
                } else return player.sendMessage("§aTierra eliminada correctamente.")
              default:
                return PlayerLand(player, targetName)
            }
          }
        })
      }
    })
  }

  /**
   * 
   * @param {Player} player 
   * @returns 
   */
  const InfoFunction = (player) => {
    const land = Land.testLand(player.location, player.dimension)
    if (!land.isInside) return player.sendMessage("§cDebes estar dentro de una tierra.")

    const width = Math.abs(land.data.land.end.x - land.data.land.start.x) + 1;
    const depth = Math.abs(land.data.land.end.z - land.data.land.start.z) + 1;
    player.sendMessage(`§eLand Information:\n` +
      `§f- §7Owner: §e${land.owner}\n` +
      `§f- §7Members: §e${land.invites.join(", ") || "None."}\n` +
      `§f- §7Tamaño: §e${width}x${depth} (${Land.calculateLandSize(land.data.land.start, land.data.land.end)} bloques)`);
    if (!CooldownMark.includes(player.name)) {
      const { start, end } = land.data.land
      CooldownMark.push(player.name)
      const particle = system.runInterval(() => ParticleLand(start, end, player, player.location.y), 5)
      system.runTimeout(() => {
        system.clearRun(particle)
        CooldownMark.splice(CooldownMark.findIndex(p => p == player.name), 1)
      }, 20 * 5)
    }
  }

  const isPlayerFlying = (player) => {
    try {
      if (typeof player.isFlying === "boolean") return player.isFlying
      if (typeof player.isFlying === "function") return player.isFlying()
    } catch {}

    return false
  }

  const addSlowFalling = (player) => {
    try {
      if (typeof player.addEffect === "function") {
        player.addEffect("slow_falling", 10 * 20, { amplifier: 1, showParticles: false })
      }
    } catch {}
  }

  const disableCurrentLandFly = async (player) => {
    const hadLandFly = player.hasTag?.(LAND_FLY_TAG) === true
    if (!hadLandFly) return

    const wasFlying = isPlayerFlying(player)

    try {
      player.removeTag(LAND_FLY_TAG)
    } catch {}

    if (wasFlying) addSlowFalling(player)
  }

  /**
   * @param {Player} player
   * @param {string[]} args
   */
  const LandFlyPreferenceFunction = async (player, args) => {
    if (Ranks.getLandPermission(player, "land.fly") !== true) return player.sendMessage("§cNo tienes permiso de rango para usar land fly.")

    const value = String(args[0] ?? "").toLowerCase()
    const enableValues = ["on", "enable", "enabled", "true", "1", "si", "sí"]
    const disableValues = ["off", "disable", "disabled", "false", "0", "no"]

    let enabled
    if (!value) enabled = player.hasTag(LAND_AUTO_FLY_OFF_TAG)
    else if (enableValues.includes(value)) enabled = true
    else if (disableValues.includes(value)) enabled = false
    else {
      const prefix = Server.Setting.get("commandPrefix") ?? "!"
      return player.sendMessage(`§cUso: §e${prefix}land fly §7o §e${prefix}land fly <on|off>`)
    }

    if (enabled) {
      try {
        player.removeTag(LAND_AUTO_FLY_OFF_TAG)
      } catch {}
      return player.sendMessage("§a[Land] Auto-fly personal activado.")
    }

    try {
      player.addTag(LAND_AUTO_FLY_OFF_TAG)
    } catch {}

    await disableCurrentLandFly(player)
    return player.sendMessage("§e[Land] Auto-fly personal desactivado.")
  }

  /**
   * 
   * @param {Player} player 
   */
  const SettingsFunction = async (player) => {
    const SettingList = {
      "Allow Building (Not Working)": "building",
      "Allow Breaking": "breaking",
      "Allow Open Container": "openContainer",
      "Allow Open Ender Chest": "openEnderChest",
      "Allow Open Door": "openDoor",
      "Allow Open Fence Gate": "openFenceGate",
      "Allow Push Button": "pushButton",
      "Allow Use Lever": "useLever",
      "Allow Use Crafting Table": "useCraftingTable",
      "Allow Interact with Mobs": "interactWithMobs",
      "Allow PvP": "allowPvP",
      "Permitir vuelo en tierras": "allowFly"
    }

    const land = Land.testLand(player.location, player.dimension)
    if (!land.isInside) return player.sendMessage("§cDebes estar dentro de una tierra.")
    if (land.owner != player.name && !player.isAdmin()) return player.sendMessage("§cNo tienes permiso.")

    const SettingUI = new ui.ModalFormData()
      .title("Ajustes de Tierra")
    Object.keys(SettingList).forEach(settingName => {
      SettingUI.toggle(settingName, { defaultValue: land.setting[SettingList[settingName]] })
    })

    player.sendMessage("§eCierra el chat para mostrar el formulario.")
    ForceOpen(player, SettingUI).then(async res => {
      if (!res.canceled) {
        const newSetting = {}
        for (let i = 0; i < res.formValues.length; i++) {
          const settingName = Object.keys(SettingList)[i]
          const setting = SettingList[settingName]
          const value = res.formValues[i]

          newSetting[setting] = value
        }

        await Land.setSetting(land.id, land.owner, newSetting)
        return player.sendMessage("§aAjustes guardados correctamente.")
      }
    })
  }

  // Land System
  const CooldownNotify = {}
  const CooldownMark = []

  const NotifyText = (player, message) => {
    const Cooldown = CooldownNotify[player.name] ?? (Date.now() - 500)
    if (Date.now() - Cooldown >= 500) player.sendMessage(message)
    CooldownNotify[player.name] = Date.now()
  }

  const checkPermission = (player, location, data) => {
    if (data.cancel || player.isAdmin()) return
    const land = Land.testLand(location, player.dimension)
    if (land.isInside) {
      if (land.owner != player.name && !land.invites.includes(player.name)) {
        data.cancel = true
        const Cooldown = CooldownNotify[player.name] ?? (Date.now() - 500)
        if (Date.now() - Cooldown >= 500) player.sendMessage(`§cNo puedes hacer eso aquí. Dueño de la tierra: §e${land.owner}.`)
        CooldownNotify[player.name] = Date.now()
        if (!CooldownMark.includes(player.name)) {
          const { start, end } = land.data.land
          CooldownMark.push(player.name)
          const particle = system.runInterval(() => ParticleLand(start, end, player, location.y), 5)
          system.runTimeout(() => {
            system.clearRun(particle)
            CooldownMark.splice(CooldownMark.findIndex(p => p == player.name), 1)
          }, 20 * 3)
        }
      }
    }
  }

  world.beforeEvents.playerBreakBlock.subscribe(data => {
    const { player, block } = data
    if (data.cancel || player.isAdmin()) return
    const land = Land.testLand(block.location, player.dimension)
    if (land.isInside) {
      if (land.owner == player.name || land.invites.includes(player.name)) return
      if (land.setting.breaking) return
      data.cancel = true
      NotifyText(player, `§cNo puedes hacer eso aquí. Dueño de la tierra: §e${land.owner}.`)
      if (!CooldownMark.includes(player.name)) {
        const { start, end } = land.data.land
        CooldownMark.push(player.name)
        const particle = system.runInterval(() => ParticleLand(start, end, player, block.location.y), 5)
        system.runTimeout(() => {
          system.clearRun(particle)
          CooldownMark.splice(CooldownMark.findIndex(p => p == player.name), 1)
        }, 20 * 3)
      }
    }
  })

  // Cache para evitar recorrer todos los terrenos en cada bloque colocado
  const landPlaceCache = new Map()
  const LAND_CACHE_TICKS = 10 // reutiliza resultado por ~0.5 segundos

  world.beforeEvents.playerPlaceBlock.subscribe(data => {
    const { player, block } = data
    if (data.cancel || player.isAdmin()) return

    const now = system.currentTick
    const cacheKey = player.name
    const cached = landPlaceCache.get(cacheKey)

    let land
    if (
      cached &&
      (now - cached.tick) < LAND_CACHE_TICKS &&
      Math.abs(cached.x - block.location.x) < 16 &&
      Math.abs(cached.z - block.location.z) < 16
    ) {
      land = cached.result
    } else {
      land = Land.testLand(block.location, player.dimension)
      landPlaceCache.set(cacheKey, {
        tick: now,
        x: block.location.x,
        z: block.location.z,
        result: land
      })
    }

    if (land.isInside) {
      if (land.owner == player.name || land.invites.includes(player.name)) return
      data.cancel = true
      NotifyText(player, `§cNo puedes hacer eso aquí. Dueño de la tierra: §e${land.owner}.`)
      if (!CooldownMark.includes(player.name)) {
        const { start, end } = land.data.land
        CooldownMark.push(player.name)
        const particle = system.runInterval(() => ParticleLand(start, end, player, block.location.y), 5)
        system.runTimeout(() => {
          system.clearRun(particle)
          CooldownMark.splice(CooldownMark.findIndex(p => p == player.name), 1)
        }, 20 * 3)
      }
    }
  })

  world.beforeEvents.playerInteractWithBlock.subscribe(data => {
    const { player, block, itemStack } = data
    const poke = ["pokeb:trade_machine", "pokeb:pc"]
    if (poke.includes(block.typeId)) return
    if (data.cancel || player.isAdmin()) return
    const land = Land.testLand(block.location, player.dimension)
    if (land.isInside) {
      if (land.owner == player.name || land.invites.includes(player.name)) return
      if (itemStack && itemStack.typeId.includes("bucket")) return data.cancel = true
      if (block.getComponent("minecraft:inventory") != undefined && land.setting.openContainer) return
      if (block.typeId == "minecraft:ender_chest" && land.setting.openEnderChest) return
      if (block.typeId.includes("door") && land.setting.openDoor) return
      if (block.typeId.includes("fence_gate") && land.setting.openFenceGate) return
      if (block.typeId.includes("button") && land.setting.pushButton) return
      if (block.typeId == "minecraft:lever" && land.setting.useLever) return
      if (block.typeId == "minecraft:crafting_table" && land.setting.useCraftingTable) return
      data.cancel = true
      NotifyText(player, `§cNo puedes hacer eso aquí. Dueño de la tierra: §e${land.owner}.`)
      if (!CooldownMark.includes(player.name)) {
        const { start, end } = land.data.land
        CooldownMark.push(player.name)
        const particle = system.runInterval(() => ParticleLand(start, end, player, block.location.y), 5)
        system.runTimeout(() => {
          system.clearRun(particle)
          CooldownMark.splice(CooldownMark.findIndex(p => p == player.name), 1)
        }, 20 * 3)
      }
    }
  })

  world.beforeEvents.playerInteractWithEntity.subscribe(data => {
    const { player, target } = data
    if (data.cancel || player.isAdmin()) return
    const land = Land.testLand(target.location, player.dimension)
    if (land.isInside) {
      if (land.owner == player.name || land.invites.includes(player.name)) return
      if (land.setting.interactWithMobs) return
      data.cancel = true
      NotifyText(player, `§cNo puedes hacer eso aquí. Dueño de la tierra: §e${land.owner}.`)
      if (!CooldownMark.includes(player.name)) {
        const { start, end } = land.data.land
        CooldownMark.push(player.name)
        const particle = system.runInterval(() => ParticleLand(start, end, player, target.location.y), 5)
        system.runTimeout(() => {
          system.clearRun(particle)
          CooldownMark.splice(CooldownMark.findIndex(p => p == player.name), 1)
        }, 20 * 3)
      }
    }
  })

  // PvP Protection in Lands
  const CooldownPvP = {}
  const ProtectedFireAspect = {}

  const hasFireAspect = (player) => {
    try {
      const mainhand = player.getEquipmentInventory()?.getEquipment("Mainhand")
      const enchantments = mainhand?.getComponent("minecraft:enchantable")?.getEnchantments() ?? []
      return enchantments.some(enchantment => enchantment?.type?.id == "fire_aspect")
    } catch (error) {
      return false
    }
  }

  const markProtectedFire = (player, duration = 12000) => {
    ProtectedFireAspect[player.name] = Date.now() + duration
    system.run(() => {
      try { player.extinguishFire(false) } catch (error) { }
    })
    system.runTimeout(() => {
      try { player.extinguishFire(false) } catch (error) { }
    }, 1)
  }

  const PROTECTED_ENTITIES = new Set([
    "minecraft:painting",
    "minecraft:item_frame",
    "minecraft:glow_item_frame",
  ])

  world.beforeEvents.entityHurt.subscribe(data => {
    if (data.cancel) return
    if (data.damageSource.cause == "none") return

    if (data.hurtEntity && PROTECTED_ENTITIES.has(data.hurtEntity.typeId)) {
      const attacker = data.damageSource.damagingEntity
      if (!attacker || attacker.typeId !== "minecraft:player") return
      if (attacker.isAdmin()) return
      const land = Land.testLand(data.hurtEntity.location, data.hurtEntity.dimension)
      if (land.isInside) {
        if (land.owner !== attacker.name && !land.invites.includes(attacker.name)) {
          data.cancel = true
          NotifyText(attacker, `§cNo puedes hacer eso aquí. Dueño de la tierra: §e${land.owner}.`)
          return
        }
      }
      return
    }

    if (!data.hurtEntity || data.hurtEntity.typeId != "minecraft:player") return

    const hurtPlayer = data.hurtEntity
    const now = Date.now()

    if (data.damageSource.cause == "fire" || data.damageSource.cause == "fireTick") {
      if ((ProtectedFireAspect[hurtPlayer.name] ?? 0) > now) {
        data.cancel = true
        system.run(() => {
          try { hurtPlayer.extinguishFire(false) } catch (error) { }
        })
        return
      }

      if (ProtectedFireAspect[hurtPlayer.name]) delete ProtectedFireAspect[hurtPlayer.name]
      return
    }

    if (!data.damageSource.damagingEntity || data.damageSource.damagingEntity.typeId != "minecraft:player") return
    if (data.damageSource.damagingEntity == hurtPlayer) return

    const attacker = data.damageSource.damagingEntity

    const landHurt = Land.testLand(hurtPlayer.location, hurtPlayer.dimension)
    const landAttacker = Land.testLand(attacker.location, attacker.dimension)

    let blocked = false
    let landOwner = ""

    if (landHurt.isInside && !landHurt.setting.allowPvP) {
      blocked = true
      landOwner = landHurt.owner
    } else if (landAttacker.isInside && !landAttacker.setting.allowPvP) {
      blocked = true
      landOwner = landAttacker.owner
    }

    if (!blocked) return

    data.cancel = true

    if (hasFireAspect(attacker)) {
      markProtectedFire(hurtPlayer)
    }

    if (!CooldownPvP[attacker.name] || now - CooldownPvP[attacker.name] >= 2000) {
      system.run(() => attacker.sendMessage(`§cPvP is disabled in §e${landOwner}§c's land!`))
      CooldownPvP[attacker.name] = now
    }
  })

  world.beforeEvents.explosion.subscribe(data => {
    if (!Server.Setting.get("protectLandfromExplosion")) return
    const impact = data.getImpactedBlocks().filter(block => {
      const land = Land.testLand(block.location, block.dimension)
      return !land.isInside
    })
    data.setImpactedBlocks(impact)
  })

  // Land Claim by Item
  const CooldownSet = {}
  world.beforeEvents.playerInteractWithBlock.subscribe(data => {
    if (data.cancel) return
    const { player, itemStack } = data
    if (itemStack?.typeId == Server.Setting.get("itemClaimLand")) {
      const Cooldown = CooldownSet[player.name] ?? Date.now()
      data.cancel = true
      if (Cooldown > Date.now()) return
      if (player.isSneaking) {
        EndPos(player, data.block.location)
      } else {
        StartPos(player, data.block.location)
      }
      CooldownSet[player.name] = Date.now() + 500
    }
  })

  // Particle
  const calculateCorner = (coordinate1, coordinate2) => {
    const { x: x1, z: z1 } = coordinate1;
    const { x: x2, z: z2 } = coordinate2;

    const corner1 = { x: x1, z: z1 };
    const corner2 = { x: x1, z: z2 };
    const corner3 = { x: x2, z: z2 };
    const corner4 = { x: x2, z: z1 };

    return [corner1, corner2, corner3, corner4];
  }

  const safeSpawnParticle = (player, location) => {
    if (!player || !player.isValid) return
    try {
      player.spawnParticle(Server.Setting.get("particleClaim"), location)
    } catch (error) {
      // Evita LocationInUnloadedChunkError y otros errores de posición inválida/chunk descargado
    }
  }

  const ParticleLand = (start, end, player, y) => {
    calculateCorner(start, end).forEach(c => {
      safeSpawnParticle(player, { x: c.x + 0.5, y: y + 1.30, z: c.z + 0.5 })
    })
    const center = Land.getCenter(start, end)
    safeSpawnParticle(player, { x: center.x + 0.5, y: y + 1.30, z: center.z + 0.5 })
  }

  system.runInterval(() => {
    for (const playerName in Position) {
      const location = Position[playerName]
      const startLocation = location.start
      const endLocation = location.end
      if (startLocation && (Date.now() - startLocation.lastChange) >= 300000) delete Position[playerName].start
      if (endLocation && (Date.now() - endLocation.lastChange) >= 300000) delete Position[playerName].end
      if (Position[playerName] && !Position[playerName].start && !Position[playerName].end) delete Position[playerName]
    }
  }, 5)

  system.runInterval(() => {
    for (const playerName in Position) {
      const location = Position[playerName]
      if (!location) continue

      const startLocation = location.start
      const endLocation = location.end
      const player = world.getAllPlayers().find(p => p.name == playerName)

      if (!player || !player.isValid) continue

      if (startLocation && endLocation) {
        ParticleLand(startLocation, endLocation, player, Math.max(startLocation.y, endLocation.y))
      } else {
        if (startLocation) {
          safeSpawnParticle(player, {
            x: startLocation.x + 0.5,
            y: startLocation.y + 1.30,
            z: startLocation.z + 0.5
          })
        }
        if (endLocation) {
          safeSpawnParticle(player, {
            x: endLocation.x + 0.5,
            y: endLocation.y + 1.30,
            z: endLocation.z + 0.5
          })
        }
      }
    }
  }, 10)

  const Notify = (player, text) => {
    switch (Server.Setting.get("notifyLand").toLowerCase()) {
      case "chat":
        return player.sendMessage(text)

      case "actionbar":
        return player.onScreenDisplay.setActionBar(player.translateText ? player.translateText(text) : Utility.translateVisibleText?.(player, text) ?? text)

      case "title":
        return player.onScreenDisplay.setTitle(player.translateText ? player.translateText(text) : Utility.translateVisibleText?.(player, text) ?? text)

      default:
        return
    }
  }

  const LandLog = {}
  system.runInterval(() => {
    world.getAllPlayers().forEach(player => {
      if (!player || !player.isValid) return
      try {
        if (!isMoving(player)) return
        if (player.location.y <= -63) return

        let land = Land.testLand(player.location, player.dimension)

        if (!land.isInside && LandLog[player.name]) {
          land = LandLog[player.name]
          delete LandLog[player.name]
          Notify(player, `§eHas salido de la tierra de ${land.owner}.`)
        } else if (land.isInside) {
          const landOld = LandLog[player.name]
          if (!landOld || (landOld.owner != land.owner && landOld.id != land.id)) {
            LandLog[player.name] = land
            Notify(player, `§eEstás entrando a la tierra de ${land.owner}.`)
          }
        }
      } catch (e) {
      }
    })
  }, 5)
}

export default land