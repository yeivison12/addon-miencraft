import { ActionFormData, ModalFormData } from "../../Modules/TranslatedForms";
import { getSalesLog, clearSalesLog } from "../../Modules/SalesLogger";
import { ForceOpen } from "../../Modules/Forms";
import Utility from "../../Modules/Utility";

// ── Helpers ────────────────────────────────────────────────────────────────

function getPlayerStats(sales, playerName) {
  const playerSales = sales.filter(s => s.playerName === playerName);
  const totalItems = playerSales.reduce((acc, s) => acc + s.amount, 0);
  const totalMoney = playerSales.reduce((acc, s) => acc + s.total, 0);
  const totalVentas = playerSales.length;

  const itemMap = {};
  playerSales.forEach(s => {
    if (!itemMap[s.itemId]) {
      itemMap[s.itemId] = { name: s.itemName, totalAmount: 0, totalMoney: 0, ventas: 0 };
    }
    itemMap[s.itemId].totalAmount += s.amount;
    itemMap[s.itemId].totalMoney += s.total;
    itemMap[s.itemId].ventas += 1;
  });

  const topItems = Object.values(itemMap).sort((a, b) => b.totalAmount - a.totalAmount);
  const recentSales = [...playerSales].reverse().slice(0, 15);

  return { totalItems, totalMoney, totalVentas, topItems, recentSales };
}

function getGlobalStats(sales) {
  const totalVentas = sales.length;
  const totalItems = sales.reduce((acc, s) => acc + s.amount, 0);
  const totalMoney = sales.reduce((acc, s) => acc + s.total, 0);
  const uniquePlayers = new Set(sales.map(s => s.playerName)).size;
  const promedio = totalVentas > 0 ? Math.round(totalMoney / totalVentas) : 0;

  const itemMap = {};
  sales.forEach(s => {
    if (!itemMap[s.itemId]) {
      itemMap[s.itemId] = { name: s.itemName, totalAmount: 0, totalMoney: 0 };
    }
    itemMap[s.itemId].totalAmount += s.amount;
    itemMap[s.itemId].totalMoney += s.total;
  });

  const topItems = Object.values(itemMap).sort((a, b) => b.totalMoney - a.totalMoney).slice(0, 5);
  const bottomItems = Object.values(itemMap).sort((a, b) => a.totalMoney - b.totalMoney).slice(0, 5);

  const playerMap = {};
  sales.forEach(s => {
    if (!playerMap[s.playerName]) {
      playerMap[s.playerName] = { totalAmount: 0, totalMoney: 0, ventas: 0 };
    }
    playerMap[s.playerName].totalAmount += s.amount;
    playerMap[s.playerName].totalMoney += s.total;
    playerMap[s.playerName].ventas += 1;
  });

  const topPlayers = Object.entries(playerMap)
    .map(([name, stats]) => ({ name, ...stats }))
    .sort((a, b) => b.totalMoney - a.totalMoney)
    .slice(0, 5);

  return { totalVentas, totalItems, totalMoney, uniquePlayers, promedio, topItems, bottomItems, topPlayers };
}

// ── Submenús ────────────────────────────────────────────────────────────────

async function showPlayerSearch(player, sales, openMainMenu) {
  const players = [...new Set(sales.map(s => s.playerName))].sort();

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

  await showPlayerDetail(player, sales, matches[sel.selection], openMainMenu);
}

async function showPlayerDetail(player, sales, targetName, openMainMenu) {
  const { totalItems, totalMoney, totalVentas, topItems, recentSales } = getPlayerStats(sales, targetName);

  const detailMenu = new ActionFormData()
    .title(targetName)
    .body(
      `§aVentas: §f${totalVentas}\n` +
      `§aItems totales: §f${totalItems}\n` +
      `§aDinero generado: §f$${Utility.formatMoney(totalMoney)}\n` +
      `§aPromedio/venta: §f$${totalVentas > 0 ? Utility.formatMoney(Math.round(totalMoney / totalVentas)) : 0}`
    )
    .button("Items mas vendidos",     "textures/blocks/chest_front")
    .button("Ventas recientes",       "textures/items/clock_item")
    .button("Buscar item especifico", "textures/items/spyglass")
    .button("Volver",                 "textures/blocks/barrier");

  const res = await ForceOpen(player, detailMenu);
  if (res.canceled || res.selection === 3) return openMainMenu();

  if (res.selection === 0) {
    const topBody = topItems.slice(0, 10).map((item, i) =>
      `§a${i + 1}. §f${item.name}\n   §aVendidos: §f${item.totalAmount} §a| Ingresos: §f$${Utility.formatMoney(item.totalMoney)}`
    ).join("\n\n") || "§aSin datos";

    const topForm = new ActionFormData()
      .title(`Top Items — ${targetName}`)
      .body(topBody)
      .button("Volver al jugador", "textures/blocks/barrier");

    await ForceOpen(player, topForm);
    return showPlayerDetail(player, sales, targetName, openMainMenu);
  }

  if (res.selection === 1) {
    const recentBody = recentSales.map(s =>
      `§a${s.amount}x §f${s.itemName} §a$§f${Utility.formatMoney(s.total)}`
    ).join("\n\n") || "§aSin ventas recientes";

    const recentForm = new ActionFormData()
      .title(`Ventas Recientes — ${targetName}`)
      .body(recentBody)
      .button("Volver al jugador", "textures/blocks/barrier");

    await ForceOpen(player, recentForm);
    return showPlayerDetail(player, sales, targetName, openMainMenu);
  }

  if (res.selection === 2) {
    const itemSearch = new ModalFormData()
      .title(`Buscar Item — ${targetName}`)
      .textField("Nombre del item:", "ej: Diamond");

    const itemRes = await ForceOpen(player, itemSearch);
    if (itemRes.canceled) return showPlayerDetail(player, sales, targetName, openMainMenu);

    const itemQuery = (itemRes.formValues[0] ?? "").toLowerCase().trim();
    const playerSales = sales.filter(s => s.playerName === targetName);
    const filtered = playerSales.filter(s => s.itemName.toLowerCase().includes(itemQuery));

    if (filtered.length === 0) {
      const nf = new ActionFormData()
        .title("Sin resultados")
        .body(`§aSin resultados de "§f${itemQuery}§a" para §f${targetName}.`)
        .button("Volver al jugador", "textures/blocks/barrier");

      await ForceOpen(player, nf);
      return showPlayerDetail(player, sales, targetName, openMainMenu);
    }

    const filteredTotal = filtered.reduce((acc, s) => acc + s.total, 0);
    const filteredAmount = filtered.reduce((acc, s) => acc + s.amount, 0);

    const itemBody =
      `§aTransacciones: §f${filtered.length}\n` +
      `§aTotal vendidos: §f${filteredAmount}\n` +
      `§aDinero generado: §f$${Utility.formatMoney(filteredTotal)}\n\n` +
      [...filtered].reverse().slice(0, 8).map(s =>
        `§a${s.amount}x §f${s.itemName} §a$§f${Utility.formatMoney(s.total)}`
      ).join("\n");

    const itemForm = new ActionFormData()
      .title(`${itemQuery} — ${targetName}`)
      .body(itemBody)
      .button("Volver al jugador", "textures/blocks/barrier");

    await ForceOpen(player, itemForm);
    return showPlayerDetail(player, sales, targetName, openMainMenu);
  }
}

async function showGlobalStats(player, sales, openMainMenu) {
  const { totalVentas, totalItems, totalMoney, uniquePlayers, promedio, topItems, bottomItems, topPlayers } = getGlobalStats(sales);

  const statsMenu = new ActionFormData()
    .title("Estadisticas Globales")
    .body(
      `§aVentas totales: §f${totalVentas}\n` +
      `§aItems vendidos: §f${totalItems}\n` +
      `§aDinero generado: §f$${Utility.formatMoney(totalMoney)}\n` +
      `§aJugadores activos: §f${uniquePlayers}\n` +
      `§aPromedio/venta: §f$${Utility.formatMoney(promedio)}`
    )
    .button("Top 5 Items",       "textures/items/gold_ingot")
    .button("Bottom 5 Items",    "textures/items/rotten_flesh")
    .button("Top Vendedores",    "textures/icons/players")
    .button("Ultimas 10 ventas", "textures/items/clock_item")
    .button("Volver",            "textures/blocks/barrier");

  const res = await ForceOpen(player, statsMenu);
  if (res.canceled || res.selection === 4) return openMainMenu();

  if (res.selection === 0) {
    const body = topItems.map((item, i) =>
      `§a${i + 1}. §f${item.name}\n   §aVendidos: §f${item.totalAmount} §a| Ingresos: §f$${Utility.formatMoney(item.totalMoney)}`
    ).join("\n\n");

    const f = new ActionFormData()
      .title("Top 5 Items")
      .body(body)
      .button("Volver", "textures/blocks/barrier");
    await ForceOpen(player, f);
    return showGlobalStats(player, sales, openMainMenu);
  }

  if (res.selection === 1) {
    const body = bottomItems.map((item, i) =>
      `§a${i + 1}. §f${item.name}\n   §aVendidos: §f${item.totalAmount} §a| Ingresos: §f$${Utility.formatMoney(item.totalMoney)}`
    ).join("\n\n");

    const f = new ActionFormData()
      .title("Bottom 5 Items")
      .body(body)
      .button("Volver", "textures/blocks/barrier");
    await ForceOpen(player, f);
    return showGlobalStats(player, sales, openMainMenu);
  }

  if (res.selection === 2) {
    const body = topPlayers.map((p, i) =>
      `§a${i + 1}. §f${p.name}\n   §aVentas: §f${p.ventas} §a| Items: §f${p.totalAmount} §a| Total: §f$${Utility.formatMoney(p.totalMoney)}`
    ).join("\n\n");

    const f = new ActionFormData()
      .title("Top Vendedores")
      .body(body)
      .button("Volver", "textures/blocks/barrier");
    await ForceOpen(player, f);
    return showGlobalStats(player, sales, openMainMenu);
  }

  if (res.selection === 3) {
    const recentSales = [...sales].reverse().slice(0, 10);
    const body = recentSales.map(s =>
      `§a${s.playerName}: §f${s.amount}x ${s.itemName} §a$§f${Utility.formatMoney(s.total)}`
    ).join("\n\n");

    const f = new ActionFormData()
      .title("Ultimas 10 Ventas")
      .body(body)
      .button("Volver", "textures/blocks/barrier");
    await ForceOpen(player, f);
    return showGlobalStats(player, sales, openMainMenu);
  }
}

async function showItemSearch(player, sales, openMainMenu) {
  const searchForm = new ModalFormData()
    .title("Buscar Item Global")
    .textField("Nombre del item:", "ej: Diamond");

  const res = await ForceOpen(player, searchForm);
  if (res.canceled) return openMainMenu();

  const query = (res.formValues[0] ?? "").toLowerCase().trim();
  const filtered = query === "" ? sales : sales.filter(s => s.itemName.toLowerCase().includes(query));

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
  const uniqueSellers = new Set(filtered.map(s => s.playerName)).size;

  const body =
    `§aTransacciones: §f${filtered.length}\n` +
    `§aTotal vendidos: §f${totalAmount}\n` +
    `§aDinero generado: §f$${Utility.formatMoney(totalMoney)}\n` +
    `§aVendedores unicos: §f${uniqueSellers}\n\n` +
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

async function showMainMenu(player, sales) {
  const openMainMenu = () => showMainMenu(player, getSalesLog());

  const mainMenu = new ActionFormData()
    .title("Sales Dashboard")
    .body(
      `§aVentas registradas: §f${sales.length}\n` +
      `§aJugadores unicos: §f${new Set(sales.map(s => s.playerName)).size}`
    )
    .button("Buscar por Jugador",    "textures/icons/players")
    .button("Buscar Item Global",    "textures/icons/shop")
    .button("Estadisticas Globales", "textures/items/book_written")
    .button("Limpiar Registros",     "textures/blocks/barrier")
    .button("Cerrar",                "textures/blocks/door_wood_upper");

  const res = await ForceOpen(player, mainMenu);
  if (res.canceled || res.selection === 4) return;

  if (res.selection === 0) return showPlayerSearch(player, sales, openMainMenu);
  if (res.selection === 1) return showItemSearch(player, sales, openMainMenu);
  if (res.selection === 2) return showGlobalStats(player, sales, openMainMenu);

  if (res.selection === 3) {
    const confirm = new ActionFormData()
      .title("¿Estas seguro?")
      .body("§aTodos los registros de ventas seran eliminados.\n§aEsta accion no se puede deshacer.")
      .button("Si, borrar todo", "textures/items/lava_bucket")
      .button("Cancelar",        "textures/items/bucket_water");

    const confirmRes = await ForceOpen(player, confirm);

    if (!confirmRes.canceled && confirmRes.selection === 0) {
      clearSalesLog();
      player.sendMessage("§aRegistro de ventas borrado correctamente.");
    } else {
      return openMainMenu();
    }
  }
}

// ── Comando ──────────────────────────────────────────────────────────────────

export default function selesCommand(Server) {
  Server.Commands.register({
    name: "seles",
    description: "mce.command.seles.description",
    usage: "seles",
    category: "Money",
    permission: "admin"
  }, async (data, player, args) => {
    const sales = getSalesLog();

    if (sales.length === 0) {
      return player.sendMessage("§cNo hay ventas registradas aun.");
    }

    await showMainMenu(player, sales);
  });
}