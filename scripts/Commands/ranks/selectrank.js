import { ModalFormData } from "../../Modules/TranslatedForms"
import { ForceOpen } from "../../Modules/Forms"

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

/**
 * @param {import("../../main").default} Server
 */
const selectrank = (Server) => {
  Server.Commands.register({
    name: "selectrank",
    description: "Choose which rank is shown in chat",
    usage: "selectrank",
    aliases: ["rankselect", "rank"],
    category: "Ranks"
  }, async (data, player, args) => {
    const rankTags = getVisibleRankTags(Server, player)
    const rankLabels = rankTags.map(rankTag => Server.Ranks.getRank(rankTag)?.displayName ?? rankTag)
    const currentRankTag = player.getTags()
      .find(tag => tag.startsWith(ACTIVE_RANK_TAG_PREFIX))
      ?.slice(ACTIVE_RANK_TAG_PREFIX.length)
    const currentIndex = Math.max(0, rankTags.indexOf(currentRankTag))

    const RankUI = new ModalFormData()
      .title("Select Rank")
      .dropdown("Choose the rank shown in chat", rankLabels, { defaultValueIndex: currentIndex })

    player.sendMessage("§eClose chat to choose your visible rank.")
    ForceOpen(player, RankUI).then(res => {
      if (!res || res.canceled) return
      const selectedRankTag = rankTags[res.formValues[0]]
      if (!selectedRankTag) return player.sendMessage("§cInvalid rank selection.")

      for (const tag of player.getTags().filter(tag => tag.startsWith(ACTIVE_RANK_TAG_PREFIX))) {
        player.removeTag(tag)
      }
      player.addTag(`${ACTIVE_RANK_TAG_PREFIX}${selectedRankTag}`)

      const selectedRankName = Server.Ranks.getRank(selectedRankTag)?.displayName ?? selectedRankTag
      player.sendMessage(`§aYour visible chat rank is now: §r${selectedRankName}`)
    })
  })
}

export default selectrank
