import { ActionFormData, ModalFormData } from "../../Modules/TranslatedForms";
import { getPurchaseLog, clearPurchaseLog } from "../../Modules/PurchaseLogger";
import { ForceOpen } from "../../Modules/Forms";
import Utility from "../../Modules/Utility";

// ── Helpers ────────────────────────────────────────────────────────────────

function getPlayerStats(purchases, playerName) {
  const playerPurchases = purchases.filter(s => s.playerName === playerName);
  const totalItems = playerPurchases.reduce((acc, s) => acc + s.amount, 0);
  const totalMoney = playerPurchases.reduce((acc, s) => acc + s.total, 0);
  const totalCompras = playerPurchases.length;

  const itemMap = {};
  playerPurchases.forEach(s => {
    if (!itemMap[s.itemId]) {
      itemMap[s.itemId] = { name: s.itemName, totalAmount: 0, totalMoney: 0, compras: 0 };
    }
    itemMap[s.itemId].totalAmount += s.amount;
    itemMap[s.itemId].totalMoney += s.total;
    itemMap[s.itemId].compras += 1;
  });

  const topItems = Object.values(itemMap).sort((a, b) => b.totalAmount - a.totalAmount);
  const recentPurchases = [...playerPurchases].reverse().slice(0, 15);

  return { totalItems, totalMoney, totalCompras, topItems, recentPurchases };
}

function getGlobalStats(purchases) {
  const totalCompras = purchases.length;
  const totalItems = purchases.reduce((acc, s) => acc + s.amount, 0);
  const totalMoney = purchases.reduce((acc, s) => acc + s.total, 0);
  const uniquePlayers = new Set(purchases.map(s => s.playerName)).size;
  const promedio = totalCompras > 0 ? Math.round(totalMoney / totalCompras) : 0;

  const itemMap = {};
  purchases.forEach(s => {
    if (!itemMap[s.itemId]) {
      itemMap[s.itemId] = { name: s.itemName, totalAmount: 0, totalMoney: 0 };
    }
    itemMap[s.itemId].totalAmount += s.amount;
    itemMap[s.itemId].totalMoney += s.total;
  });

  const topItems = Object.values(itemMap).sort((a, b) => b.totalMoney - a.totalMoney).slice(0, 5);
  const bottomItems = Object.values(itemMap).sort((a, b) => a.totalMoney - b.totalMoney).slice(0, 5);

  const playerMap = {};
  purchases.forEach(s => {
    if (!playerMap[s.playerName]) {
      playerMap[s.playerName] = { totalAmount: 0, totalMoney: 0, compras: 0 };
    }
    playerMap[s.playerName].totalAmount += s.amount;
    playerMap[s.playerName].totalMoney += s.total;
    playerMap[s.playerName].compras += 1;
  });

  const topPlayers = Object.entries(playerMap)
    .map(([name, stats]) => ({ name, ...stats }))
    .sort((a, b) => b.totalMoney - a.totalMoney)
    .slice(0, 5);

  return { totalCompras, totalItems, totalMoney, uniquePlayers, promedio, topItems, bottomItems, topPlayers };
}

// ── Submenús ────────────────────────────────────────────────────────────────

async function showPlayerSearch(player, purchases, openMainMenu) {
  const players = [...new Set(purchases.map(s => s.playerName))].sort();

  const searchForm = new ModalFormData()
    .title("Buscar Jugador")
    .textField("Nombre del jugador (parcial o completo):", "ej: Steve");

  const res = await ForceOpen(player, searchForm);
  if (res.canceled) return openMainMenu();

  const query = (res.formValues[0] ?? "").toLowerCase().trim();
  const matches = query === ""
    ? players
    : players.filter(n => n.toLowerCase().includes(query));

  if (matches.length === 0) {
    const notFound = new ActionFormData()
      .title("Sin resultados")
      .body(`§aSin resultados para "§f${query}§a".`)
      .button("Volver al menu", "textures/blocks/barrier");

    await ForceOpen(player, notFound);
    return openMainMenu();
  }

  const selectForm = new ActionFormData()
    .title("Resultados")
    .body(`§aJugadores encontrados: §f${matches.length}`);

  matches.forEach(name => selectForm.button(name, "textures/icons/players"));
  selectForm.button("Volver", "textures/blocks/barrier");

  const sel = await ForceOpen(player, selectForm);
  if (sel.canceled || sel.selection === matches.length) return openMainMenu();

  await showPlayerDetail(player, purchases, matches[sel.selection], openMainMenu);
}

async function showPlayerDetail(player, purchases, targetName, openMainMenu) {
  const { totalItems, totalMoney, totalCompras, topItems, recentPurchases } = getPlayerStats(purchases, targetName);

  const detailMenu = new ActionFormData()
    .title(targetName)
    .body(
      `§aCompras: §f${totalCompras}\n` +
      `§aItems totales: §f${totalItems}\n` +
      `§aDinero gastado: §f$${Utility.formatMoney(totalMoney)}\n` +
      `§aPromedio/compra: §f$${totalCompras > 0 ? Utility.formatMoney(Math.round(totalMoney / totalCompras)) : 0}`
    )
    .button("Items mas comprados",     "textures/blocks/chest_front")
    .button("Compras recientes",       "textures/items/clock_item")
    .button("Buscar item especifico",  "textures/items/spyglass")
    .button("Volver",                  "textures/blocks/barrier");

  const res = await ForceOpen(player, detailMenu);
  if (res.canceled || res.selection === 3) return openMainMenu();

  if (res.selection === 0) {
    const topBody = topItems.slice(0, 10).map((item, i) =>
      `§a${i + 1}. §f${item.name}\n   §aComprados: §f${item.totalAmount} §a| Gastado: §f$${Utility.formatMoney(item.totalMoney)}`
    ).join("\n\n") || "§aSin datos";

    const topForm = new ActionFormData()
      .title(`Top Items — ${targetName}`)
      .body(topBody)
      .button("Volver al jugador", "textures/blocks/barrier");

    await ForceOpen(player, topForm);
    return showPlayerDetail(player, purchases, targetName, openMainMenu);
  }

  if (res.selection === 1) {
    const recentBody = recentPurchases.map(s =>
      `§a${s.amount}x §f${s.itemName} §a$§f${Utility.formatMoney(s.total)}`
    ).join("\n\n") || "§aSin compras recientes";

    const recentForm = new ActionFormData()
      .title(`Compras Recientes — ${targetName}`)
      .body(recentBody)
      .button("Volver al jugador", "textures/blocks/barrier");

    await ForceOpen(player, recentForm);
    return showPlayerDetail(player, purchases, targetName, openMainMenu);
  }

  if (res.selection === 2) {
    const itemSearch = new ModalFormData()
      .title(`Buscar Item — ${targetName}`)
      .textField("Nombre del item:", "ej: Diamond");

    const itemRes = await ForceOpen(player, itemSearch);
    if (itemRes.canceled) return showPlayerDetail(player, purchases, targetName, openMainMenu);

    const itemQuery = (itemRes.formValues[0] ?? "").toLowerCase().trim();
    const playerPurchases = purchases.filter(s => s.playerName === targetName);
    const filtered = playerPurchases.filter(s => s.itemName.toLowerCase().includes(itemQuery));

    if (filtered.length === 0) {
      const nf = new ActionFormData()
        .title("Sin resultados")
        .body(`§aSin resultados de "§f${itemQuery}§a" para §f${targetName}.`)
        .button("Volver al jugador", "textures/blocks/barrier");

      await ForceOpen(player, nf);
      return showPlayerDetail(player, purchases, targetName, openMainMenu);
    }

    const filteredTotal = filtered.reduce((acc, s) => acc + s.total, 0);
    const filteredAmount = filtered.reduce((acc, s) => acc + s.amount, 0);

    const itemBody =
      `§aTransacciones: §f${filtered.length}\n` +
      `§aTotal comprados: §f${filteredAmount}\n` +
      `§aDinero gastado: §f$${Utility.formatMoney(filteredTotal)}\n\n` +
      [...filtered].reverse().slice(0, 8).map(s =>
        `§a${s.amount}x §f${s.itemName} §a$§f${Utility.formatMoney(s.total)}`
      ).join("\n");

    const itemForm = new ActionFormData()
      .title(`${itemQuery} — ${targetName}`)
      .body(itemBody)
      .button("Volver al jugador", "textures/blocks/barrier");

    await ForceOpen(player, itemForm);
    return showPlayerDetail(player, purchases, targetName, openMainMenu);
  }
}

async function showGlobalStats(player, purchases, openMainMenu) {
  const { totalCompras, totalItems, totalMoney, uniquePlayers, promedio, topItems, bottomItems, topPlayers } = getGlobalStats(purchases);

  const statsMenu = new ActionFormData()
    .title("Estadisticas Globales")
    .body(
      `§aCompras totales: §f${totalCompras}\n` +
      `§aItems comprados: §f${totalItems}\n` +
      `§aDinero gastado: §f$${Utility.formatMoney(totalMoney)}\n` +
      `§aJugadores activos: §f${uniquePlayers}\n` +
      `§aPromedio/compra: §f$${Utility.formatMoney(promedio)}`
    )
    .button("Top 5 Items",        "textures/items/gold_ingot")
    .button("Bottom 5 Items",     "textures/items/rotten_flesh")
    .button("Top Compradores",    "textures/icons/players")
    .button("Ultimas 10 compras", "textures/items/clock_item")
    .button("Volver",             "textures/blocks/barrier");

  const res = await ForceOpen(player, statsMenu);
  if (res.canceled || res.selection === 4) return openMainMenu();

  if (res.selection === 0) {
    const body = topItems.map((item, i) =>
      `§a${i + 1}. §f${item.name}\n   §aComprados: §f${item.totalAmount} §a| Gastado: §f$${Utility.formatMoney(item.totalMoney)}`
    ).join("\n\n");

    const f = new ActionFormData()
      .title("Top 5 Items")
      .body(body)
      .button("Volver", "textures/blocks/barrier");
    await ForceOpen(player, f);
    return showGlobalStats(player, purchases, openMainMenu);
  }

  if (res.selection === 1) {
    const body = bottomItems.map((item, i) =>
      `§a${i + 1}. §f${item.name}\n   §aComprados: §f${item.totalAmount} §a| Gastado: §f$${Utility.formatMoney(item.totalMoney)}`
    ).join("\n\n");

    const f = new ActionFormData()
      .title("Bottom 5 Items")
      .body(body)
      .button("Volver", "textures/blocks/barrier");
    await ForceOpen(player, f);
    return showGlobalStats(player, purchases, openMainMenu);
  }

  if (res.selection === 2) {
    const body = topPlayers.map((p, i) =>
      `§a${i + 1}. §f${p.name}\n   §aCompras: §f${p.compras} §a| Items: §f${p.totalAmount} §a| Total: §f$${Utility.formatMoney(p.totalMoney)}`
    ).join("\n\n");

    const f = new ActionFormData()
      .title("Top Compradores")
      .body(body)
      .button("Volver", "textures/blocks/barrier");
    await ForceOpen(player, f);
    return showGlobalStats(player, purchases, openMainMenu);
  }

  if (res.selection === 3) {
    const recentPurchases = [...purchases].reverse().slice(0, 10);
    const body = recentPurchases.map(s =>
      `§a${s.playerName}: §f${s.amount}x ${s.itemName} §a$§f${Utility.formatMoney(s.total)}`
    ).join("\n\n");

    const f = new ActionFormData()
      .title("Ultimas 10 Compras")
      .body(body)
      .button("Volver", "textures/blocks/barrier");
    await ForceOpen(player, f);
    return showGlobalStats(player, purchases, openMainMenu);
  }
}

async function showItemSearch(player, purchases, openMainMenu) {
  const searchForm = new ModalFormData()
    .title("Buscar Item Global")
    .textField("Nombre del item:", "ej: Diamond");

  const res = await ForceOpen(player, searchForm);
  if (res.canceled) return openMainMenu();

  const query = (res.formValues[0] ?? "").toLowerCase().trim();
  const filtered = query === "" ? purchases : purchases.filter(s => s.itemName.toLowerCase().includes(query));

  if (filtered.length === 0) {
    const nf = new ActionFormData()
      .title("Sin resultados")
      .body(`§aSin resultados para "§f${query}§a".`)
      .button("Volver al menu", "textures/blocks/barrier");

    await ForceOpen(player, nf);
    return openMainMenu();
  }

  const totalAmount = filtered.reduce((acc, s) => acc + s.amount, 0);
  const totalMoney = filtered.reduce((acc, s) => acc + s.total, 0);
  const uniqueBuyers = new Set(filtered.map(s => s.playerName)).size;

  const body =
    `§aTransacciones: §f${filtered.length}\n` +
    `§aTotal comprados: §f${totalAmount}\n` +
    `§aDinero gastado: §f$${Utility.formatMoney(totalMoney)}\n` +
    `§aCompradores unicos: §f${uniqueBuyers}\n\n` +
    [...filtered].reverse().slice(0, 8).map(s =>
      `§a${s.playerName}: §f${s.amount}x ${s.itemName} §a$§f${Utility.formatMoney(s.total)}`
    ).join("\n\n");

  const resultForm = new ActionFormData()
    .title(`Item: ${query}`)
    .body(body)
    .button("Volver al menu", "textures/blocks/barrier");

  await ForceOpen(player, resultForm);
  return openMainMenu();
}

// ── Menú Principal ───────────────────────────────────────────────────────────

async function showMainMenu(player, purchases) {
  const openMainMenu = () => showMainMenu(player, getPurchaseLog());

  const mainMenu = new ActionFormData()
    .title("Compras Dashboard")
    .body(
      `§aCompras registradas: §f${purchases.length}\n` +
      `§aJugadores unicos: §f${new Set(purchases.map(s => s.playerName)).size}`
    )
    .button("Buscar por Jugador",    "textures/icons/players")
    .button("Buscar Item Global",    "textures/icons/shop")
    .button("Estadisticas Globales", "textures/items/book_written")
    .button("Limpiar Registros",     "textures/blocks/barrier")
    .button("Cerrar",                "textures/blocks/door_wood_upper");

  const res = await ForceOpen(player, mainMenu);
  if (res.canceled || res.selection === 4) return;

  if (res.selection === 0) return showPlayerSearch(player, purchases, openMainMenu);
  if (res.selection === 1) return showItemSearch(player, purchases, openMainMenu);
  if (res.selection === 2) return showGlobalStats(player, purchases, openMainMenu);

  if (res.selection === 3) {
    const confirm = new ActionFormData()
      .title("¿Estas seguro?")
      .body("§aTodos los registros de compras seran eliminados.\n§aEsta accion no se puede deshacer.")
      .button("Si, borrar todo", "textures/items/lava_bucket")
      .button("Cancelar",        "textures/items/bucket_water");

    const confirmRes = await ForceOpen(player, confirm);

    if (!confirmRes.canceled && confirmRes.selection === 0) {
      clearPurchaseLog();
      player.sendMessage("§aRegistro de compras borrado correctamente.");
    } else {
      return openMainMenu();
    }
  }
}

// ── Comando ──────────────────────────────────────────────────────────────────

export default function comprasCommand(Server) {
  Server.Commands.register({
    name: "compras",
    description: "Ver registro de compras del shop",
    usage: "compras",
    category: "Money",
    permission: "admin"
  }, async (data, player, args) => {
    const purchases = getPurchaseLog();

    if (purchases.length === 0) {
      return player.sendMessage("§cNo hay compras registradas aun.");
    }

    await showMainMenu(player, purchases);
  });
}