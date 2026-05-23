import { world, system } from "@minecraft/server"
import { ActionFormData, MessageFormData, ModalFormData } from "./TranslatedForms"
import { ForceOpen } from "./Forms"
import Utility from "./Utility"

const Casino = {}

// ─── UTILIDAD ────────────────────────────────────────────────────────────────

const fmt = (n) => Utility.formatMoney(n)

const deductBet = async (player, bet) => {
  const balance = player.getMoney()
  if (bet <= 0) { player.sendMessage("§cLa apuesta debe ser mayor a 0."); return false }
  if (bet > balance) { player.sendMessage(`§cNo tienes suficiente dinero. Tienes §e${fmt(balance)}`); return false }
  await player.setMoney(balance - bet)
  return true
}

const awardWin = async (player, amount) => {
  await player.setMoney(player.getMoney() + amount)
}

// ─── MENU PRINCIPAL ──────────────────────────────────────────────────────────

Casino.openMenu = async (player) => {
  const balance = player.getMoney()
  const form = new ActionFormData()
    .title("§l§6Casino")
    .body(`§eSaldo: §a${fmt(balance)}\n§7Elige un juego para apostar:`)
    .button("§lTragamonedas", "textures/icons/slots.png")
    .button("§lDados", "textures/icons/dice")
    .button("§lBlackjack", "textures/icons/blackjack.png")
    .button("§lRuleta", "textures/icons/roulette.png")

  const res = await ForceOpen(player, form)
  if (!res || res.canceled) return

  if (res.selection === 0) await Casino.slots(player)
  else if (res.selection === 1) await Casino.dice(player)
  else if (res.selection === 2) await Casino.blackjack(player)
  else if (res.selection === 3) await Casino.roulette(player)
}

// ─── TRAGAMONEDAS ────────────────────────────────────────────────────────────

const SLOT_SYMBOLS = ["C", "L", "N", "U", "*", "D", "7"]
const SLOT_NAMES   = { C: "Cereza", L: "Limon", N: "Naranja", U: "Uva", "*": "Estrella", D: "Diamante", "7": "SIETE" }
const SLOT_MULTIPLIERS = { C: 2, L: 3, N: 4, U: 5, "*": 8, D: 15, "7": 25 }

Casino.slots = async (player) => {
  const betForm = new ModalFormData()
    .title("§lTragamonedas")
    .textField("Apuesta (tienes §e" + fmt(player.getMoney()) + "§r)", "Ej: 100", "100")

  const betRes = await ForceOpen(player, betForm)
  if (!betRes || betRes.canceled) return Casino.openMenu(player)

  const bet = Number(String(betRes.formValues[0]).replace(',', '.'))
  if (isNaN(bet)) { player.sendMessage("§cNumero invalido."); return Casino.openMenu(player) }
  if (!await deductBet(player, bet)) return Casino.openMenu(player)

  const reels = [
    SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)],
    SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)],
    SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)]
  ]

  const spinDisplay = `[ ${SLOT_NAMES[reels[0]]} | ${SLOT_NAMES[reels[1]]} | ${SLOT_NAMES[reels[2]]} ]`

  let resultMsg = ""
  let winAmount = 0

  if (reels[0] === reels[1] && reels[1] === reels[2]) {
    winAmount = bet * SLOT_MULTIPLIERS[reels[0]]
    await awardWin(player, winAmount)
    resultMsg = `§a§lJACKPOT! §r§aTres ${SLOT_NAMES[reels[0]]}!\nGanaste §e${fmt(winAmount)}§a!`
  } else if (reels[0] === reels[1] || reels[1] === reels[2] || reels[0] === reels[2]) {
    winAmount = bet * 1.5
    await awardWin(player, winAmount)
    resultMsg = `§e§lDos iguales! §r§eGanaste §a${fmt(winAmount)}§e!`
  } else {
    resultMsg = `§c§lPerdiste §r§c${fmt(bet)}. §7Suerte la proxima!`
  }

  const balance = player.getMoney()
  const resultForm = new MessageFormData()
    .title("§lTragamonedas - Resultado")
    .body(`§f${spinDisplay}\n\n${resultMsg}\n\n§7Saldo actual: §e${fmt(balance)}`)
    .button1("§l< Volver al Casino")
    .button2("§lSalir")

  const res = await ForceOpen(player, resultForm)
  if (res && !res.canceled && res.selection === 0) return Casino.openMenu(player)
}

// ─── DADOS ───────────────────────────────────────────────────────────────────

Casino.dice = async (player) => {
  const form = new ModalFormData()
    .title("§lDados")
    .textField("Apuesta (tienes §e" + fmt(player.getMoney()) + "§r)", "Ej: 100", "100")
    .dropdown("Apostar a:", ["Alto (4-6) - paga 2x", "Bajo (1-3) - paga 2x", "Numero exacto - paga 6x", "Par - paga 2x", "Impar - paga 2x"], 0)

  const betRes = await ForceOpen(player, form)
  if (!betRes || betRes.canceled) return Casino.openMenu(player)

  const bet = Number(String(betRes.formValues[0]).replace(',', '.'))
  const choice = betRes.formValues[1]

  if (isNaN(bet)) { player.sendMessage("§cNumero invalido."); return Casino.openMenu(player) }

  let exactNumber = 0
  if (choice === 2) {
    const numForm = new ModalFormData()
      .title("§lDados - Numero exacto")
      .dropdown("Elige el numero:", ["1", "2", "3", "4", "5", "6"], 0)
    const numRes = await ForceOpen(player, numForm)
    if (!numRes || numRes.canceled) return Casino.openMenu(player)
    exactNumber = numRes.formValues[0] + 1
  }

  if (!await deductBet(player, bet)) return Casino.openMenu(player)

  const roll = Math.floor(Math.random() * 6) + 1
  const diceDisplay = ["", "[1]", "[2]", "[3]", "[4]", "[5]", "[6]"]

  let won = false
  let multiplier = 0
  let choiceLabel = ""

  if (choice === 0) { won = roll >= 4; multiplier = 2; choiceLabel = "Alto (4-6)" }
  else if (choice === 1) { won = roll <= 3; multiplier = 2; choiceLabel = "Bajo (1-3)" }
  else if (choice === 2) { won = roll === exactNumber; multiplier = 6; choiceLabel = `Exacto: ${exactNumber}` }
  else if (choice === 3) { won = roll % 2 === 0; multiplier = 2; choiceLabel = "Par" }
  else if (choice === 4) { won = roll % 2 !== 0; multiplier = 2; choiceLabel = "Impar" }

  let resultMsg = ""
  if (won) {
    const winAmount = bet * multiplier
    await awardWin(player, winAmount)
    resultMsg = `§a§lGanaste! §r§aCobraste §e${fmt(winAmount)}§a!`
  } else {
    resultMsg = `§c§lPerdiste §r§c${fmt(bet)}. §7Suerte la proxima!`
  }

  const balance = player.getMoney()
  const resultForm = new MessageFormData()
    .title("§lDados - Resultado")
    .body(`§eSalio: §f${diceDisplay[roll]} ${roll}\n§7Tu apuesta: §f${choiceLabel}\n\n${resultMsg}\n\n§7Saldo: §e${fmt(balance)}`)
    .button1("§l< Volver al Casino")
    .button2("§lSalir")

  const res = await ForceOpen(player, resultForm)
  if (res && !res.canceled && res.selection === 0) return Casino.openMenu(player)
}

// ─── BLACKJACK ───────────────────────────────────────────────────────────────

const CARD_VALUES = { A: 11, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8, "9": 9, "10": 10, J: 10, Q: 10, K: 10 }
const CARD_SUITS = ["(P)", "(C)", "(D)", "(T)"]
const CARD_NAMES = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"]

const newDeck = () => {
  const deck = []
  for (const suit of CARD_SUITS)
    for (const name of CARD_NAMES)
      deck.push({ name, suit })
  return deck.sort(() => Math.random() - 0.5)
}

const drawCard = (deck) => deck.splice(0, 1)[0]

const handValue = (hand) => {
  let total = hand.reduce((s, c) => s + CARD_VALUES[c.name], 0)
  let aces = hand.filter(c => c.name === "A").length
  while (total > 21 && aces > 0) { total -= 10; aces-- }
  return total
}

const handStr = (hand) => hand.map(c => `${c.name}${c.suit}`).join("  ")

Casino.blackjack = async (player) => {
  const betForm = new ModalFormData()
    .title("§lBlackjack")
    .textField("Apuesta (tienes §e" + fmt(player.getMoney()) + "§r)", "Ej: 100", "100")

  const betRes = await ForceOpen(player, betForm)
  if (!betRes || betRes.canceled) return Casino.openMenu(player)

  const bet = Number(String(betRes.formValues[0]).replace(',', '.'))
  if (isNaN(bet)) { player.sendMessage("§cNumero invalido."); return Casino.openMenu(player) }
  if (!await deductBet(player, bet)) return Casino.openMenu(player)

  const deck = newDeck()
  const playerHand = [drawCard(deck), drawCard(deck)]
  const dealerHand = [drawCard(deck), drawCard(deck)]

  if (handValue(playerHand) === 21) {
    const win = bet * 2.5
    await awardWin(player, win)
    const balance = player.getMoney()
    const res = await ForceOpen(player, new MessageFormData()
      .title("§lBlackjack - NATURAL!")
      .body(`§aTus cartas: §f${handStr(playerHand)}\n§aDealer: §f${handStr(dealerHand)}\n\n§a§lBLACKJACK NATURAL!\n§aGanaste §e${fmt(win)}§a!\n\n§7Saldo: §e${fmt(balance)}`)
      .button1("§l< Volver al Casino")
      .button2("§lSalir"))
    if (res && !res.canceled && res.selection === 0) return Casino.openMenu(player)
    return
  }

  let playerBusted = false
  while (true) {
    const pVal = handValue(playerHand)
    const actionForm = new ActionFormData()
      .title("§lBlackjack")
      .body(
        `§eTus cartas: §f${handStr(playerHand)} §7(${pVal})\n` +
        `§eDealer muestra: §f${dealerHand[0].name}${dealerHand[0].suit} §7+ [?]\n\n` +
        `§7Apuesta: §e${fmt(bet)}`
      )
      .button("§lPedir carta")
      .button("§lPlantarse")

    const action = await ForceOpen(player, actionForm)
    if (!action || action.canceled || action.selection === 1) break

    playerHand.push(drawCard(deck))
    if (handValue(playerHand) > 21) { playerBusted = true; break }
  }

  while (!playerBusted && handValue(dealerHand) < 17) dealerHand.push(drawCard(deck))

  const pVal = handValue(playerHand)
  const dVal = handValue(dealerHand)

  let resultMsg = ""
  if (playerBusted) {
    resultMsg = `§c§lTe pasaste de 21.\n§r§cPerdiste §c${fmt(bet)}.`
  } else if (dVal > 21) {
    await awardWin(player, bet * 2)
    resultMsg = `§a§lEl dealer se paso!\n§r§aGanaste §e${fmt(bet * 2)}§a!`
  } else if (pVal > dVal) {
    await awardWin(player, bet * 2)
    resultMsg = `§a§lGanaste!\n§r§aCobraste §e${fmt(bet * 2)}§a!`
  } else if (pVal === dVal) {
    await awardWin(player, bet)
    resultMsg = `§e§lEmpate.\n§r§eTe devolvemos §e${fmt(bet)}.`
  } else {
    resultMsg = `§c§lPerdiste.\n§r§cEl dealer gana con ${dVal}.`
  }

  const balance = player.getMoney()
  const res = await ForceOpen(player, new MessageFormData()
    .title("§lBlackjack - Resultado")
    .body(
      `§eTus cartas: §f${handStr(playerHand)} §7(${pVal})\n` +
      `§eDealer: §f${handStr(dealerHand)} §7(${dVal})\n\n` +
      `${resultMsg}\n\n§7Saldo: §e${fmt(balance)}`
    )
    .button1("§l< Volver al Casino")
    .button2("§lSalir"))
  if (res && !res.canceled && res.selection === 0) return Casino.openMenu(player)
}

// ─── RULETA ──────────────────────────────────────────────────────────────────

const ROULETTE_REDS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]

Casino.roulette = async (player) => {
  const form = new ModalFormData()
    .title("§lRuleta")
    .textField("Apuesta (tienes §e" + fmt(player.getMoney()) + "§r)", "Ej: 100", "100")
    .dropdown("Tipo de apuesta:", [
      "Rojo - paga 2x",
      "Negro - paga 2x",
      "Par - paga 2x",
      "Impar - paga 2x",
      "Bajo (1-18) - paga 2x",
      "Alto (19-36) - paga 2x",
      "Docena 1 (1-12) - paga 3x",
      "Docena 2 (13-24) - paga 3x",
      "Docena 3 (25-36) - paga 3x",
      "Numero exacto (0-36) - paga 36x"
    ], 0)

  const betRes = await ForceOpen(player, form)
  if (!betRes || betRes.canceled) return Casino.openMenu(player)

  const bet = Number(String(betRes.formValues[0]).replace(',', '.'))
  const choice = betRes.formValues[1]
  if (isNaN(bet)) { player.sendMessage("§cNumero invalido."); return Casino.openMenu(player) }

  let exactNum = 0
  if (choice === 9) {
    const numForm = new ModalFormData()
      .title("§lRuleta - Numero exacto")
      .textField("Elige numero del 0 al 36:", "Ej: 7", "7")
    const numRes = await ForceOpen(player, numForm)
    if (!numRes || numRes.canceled) return Casino.openMenu(player)
    exactNum = parseInt(numRes.formValues[0])
    if (isNaN(exactNum) || exactNum < 0 || exactNum > 36) {
      player.sendMessage("§cNumero invalido (0-36).")
      return Casino.openMenu(player)
    }
  }

  if (!await deductBet(player, bet)) return Casino.openMenu(player)

  const roll = Math.floor(Math.random() * 37)
  const isRed = ROULETTE_REDS.includes(roll)
  const isBlack = roll !== 0 && !isRed
  const colorLabel = roll === 0 ? "§a0 (Verde)" : isRed ? `§c${roll} (Rojo)` : `§8${roll} (Negro)`

  let won = false
  let multiplier = 0
  let choiceLabel = ""

  if (choice === 0) { won = isRed; multiplier = 2; choiceLabel = "Rojo" }
  else if (choice === 1) { won = isBlack; multiplier = 2; choiceLabel = "Negro" }
  else if (choice === 2) { won = roll !== 0 && roll % 2 === 0; multiplier = 2; choiceLabel = "Par" }
  else if (choice === 3) { won = roll % 2 !== 0; multiplier = 2; choiceLabel = "Impar" }
  else if (choice === 4) { won = roll >= 1 && roll <= 18; multiplier = 2; choiceLabel = "Bajo (1-18)" }
  else if (choice === 5) { won = roll >= 19 && roll <= 36; multiplier = 2; choiceLabel = "Alto (19-36)" }
  else if (choice === 6) { won = roll >= 1 && roll <= 12; multiplier = 3; choiceLabel = "Docena 1" }
  else if (choice === 7) { won = roll >= 13 && roll <= 24; multiplier = 3; choiceLabel = "Docena 2" }
  else if (choice === 8) { won = roll >= 25 && roll <= 36; multiplier = 3; choiceLabel = "Docena 3" }
  else if (choice === 9) { won = roll === exactNum; multiplier = 36; choiceLabel = `Numero ${exactNum}` }

  let resultMsg = ""
  if (won) {
    const winAmount = bet * multiplier
    await awardWin(player, winAmount)
    resultMsg = `§a§lGanaste!\n§r§aCobraste §e${fmt(winAmount)}§a!`
  } else {
    resultMsg = `§c§lPerdiste §r§c${fmt(bet)}. §7Suerte la proxima!`
  }

  const balance = player.getMoney()
  const res = await ForceOpen(player, new MessageFormData()
    .title("§lRuleta - Resultado")
    .body(
      `§eSalio: §f${colorLabel}\n§7Tu apuesta: §f${choiceLabel}\n\n${resultMsg}\n\n§7Saldo: §e${fmt(balance)}`
    )
    .button1("§l< Volver al Casino")
    .button2("§lSalir"))
  if (res && !res.canceled && res.selection === 0) return Casino.openMenu(player)
}

export default Casino