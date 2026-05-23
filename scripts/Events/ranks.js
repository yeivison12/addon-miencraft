import { system, world } from "@minecraft/server"
import Config from "../Configuration"
import Utility from "../Modules/Utility"

const ACTIVE_RANK_TAG_PREFIX = "mce:active_rank:"

const getVisibleRankTags = (Server, player) => {
  let rankTags = Server.Ranks.getRanks(player)
    .filter(rankTag => {
      if (rankTag == Server.Ranks.DefaultRankTag) return false
      const rankData = Server.Ranks.getRank(rankTag)
      return rankData && !rankData.hideRanks
    })

  if (rankTags.length <= 0) rankTags.push(Server.Ranks.DefaultRankTag)
  return rankTags
}

const clearSelectedRankTags = (player) => {
  for (const tag of player.getTags().filter(tag => tag.startsWith(ACTIVE_RANK_TAG_PREFIX))) {
    player.removeTag(tag)
  }
}

const getSelectedRankTag = (Server, player) => {
  const visibleRankTags = getVisibleRankTags(Server, player)
  const selectedRankTag = player.getTags()
    .find(tag => tag.startsWith(ACTIVE_RANK_TAG_PREFIX))
    ?.slice(ACTIVE_RANK_TAG_PREFIX.length)

  if (selectedRankTag && visibleRankTags.includes(selectedRankTag)) return selectedRankTag
  return visibleRankTags[0]
}

const ensureSelectedRank = (Server, player) => {
  const visibleRankTags = getVisibleRankTags(Server, player)
  const selectedRankTag = player.getTags()
    .find(tag => tag.startsWith(ACTIVE_RANK_TAG_PREFIX))
    ?.slice(ACTIVE_RANK_TAG_PREFIX.length)

  if (selectedRankTag && visibleRankTags.includes(selectedRankTag)) return selectedRankTag

  clearSelectedRankTags(player)
  const fallbackRankTag = visibleRankTags[0]
  player.addTag(`${ACTIVE_RANK_TAG_PREFIX}${fallbackRankTag}`)
  return fallbackRankTag
}

const getSelectedRankData = (Server, player) => {
  const selectedRankTag = getSelectedRankTag(Server, player)
  return Server.Ranks.getRank(selectedRankTag)
}

const getRankColor = (rankData, property) => {
  const value = rankData?.[property]
  return typeof value == "string" && value.trim() != "" ? value : undefined
}

const updatePlayerNameTag = (Server, player) => {
  if (!player || !player.isValid) return
  if ((Server.Setting.get("showRankOnNameTag") ?? Config.Ranks.displayOnNameTag) != true) return

  ensureSelectedRank(Server, player)
  const selectedRankData = getSelectedRankData(Server, player)
  const rank = selectedRankData?.displayName ?? Config.Ranks.defaultRank.displayName

  let playerName = player.name
  const colorName = getRankColor(selectedRankData, "colorName")
  if (colorName) playerName = Utility.formatColor(playerName, colorName)

  player.nameTag = Config.Ranks.nameTag
    .replaceAll("{RANK}", rank)
    .replaceAll("{PLAYERNAME}", playerName)
}

/**
 * @param {import("../main").default} Server
 */
const ranks = (Server) => {
  // Important: Minecraft Essentials no longer intercepts chat here.
  // Bedrock Bridge must receive the natural Minecraft chat event so it can keep
  // its normal Discord upload, linked avatar, webhook metadata and plugin flow.
  // This file only keeps the selected Essentials rank in the player's nameTag.

  world.afterEvents.playerSpawn.subscribe(({ player }) => {
    system.run(() => updatePlayerNameTag(Server, player))
  })

  system.runInterval(() => {
    world.getAllPlayers().forEach(player => updatePlayerNameTag(Server, player))
  }, 40)
}

export default ranks
