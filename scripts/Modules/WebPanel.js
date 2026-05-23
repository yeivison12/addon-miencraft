import { ItemStack, ItemTypes, system, world } from "@minecraft/server";
import { http, HttpHeader, HttpRequest, HttpRequestMethod } from "@minecraft/server-net";
import EventEmitter from "./EventEmitter";
import Land from "./Land";
import Shop from "./Data/Shop";
import Sell from "./Data/Sell";
import ChestShop from "./ChestShop";
import { getPurchaseLog } from "./PurchaseLogger";
import { getSalesLog } from "./SalesLogger";

const WebPanel = (Server) => {
  const config = Server.Setting.get("webPanel") ?? {
    enabled: true,
    baseUrl: "http://192.168.101.60:80",
    sharedToken: "u&zhddr^bdr#co@qfjyi5l8s9v0@1",
    orderPollIntervalTicks: 100,
    snapshotIntervalTicks: 600,
    presenceHeartbeatIntervalTicks: 200,
    storeSyncIntervalTicks: 2400,
    restorePollIntervalTicks: 400,
    panelProbeMinIntervalTicks: 100,
    panelProbeMaxIntervalTicks: 2400,
    panelFailureThreshold: 2,
  };

  const baseUrl = String(config.baseUrl || "").replace(/\/$/, "");
  const sharedToken = String(config.sharedToken || "");
  const enabled = Boolean(config.enabled) && !!baseUrl && !!sharedToken;

  const UNAVAILABLE_STATUS = 0;
  const PROBE_PATH = "/api/addon/orders/pending/?player_name=__panel_probe__";
  const failureThreshold = Math.max(1, Number(config.panelFailureThreshold || 2));
  const minProbeTicks = Math.max(20, Number(config.panelProbeMinIntervalTicks || 100));
  const maxProbeTicks = Math.max(minProbeTicks, Number(config.panelProbeMaxIntervalTicks || 2400));

  const requestQueue = [];
  let queueRunning = false;
  let recoveryScheduled = false;

  const panelState = {
    available: enabled,
    degraded: false,
    failureCount: 0,
    probeDelayTicks: minProbeTicks,
    nextProbeAt: 0,
    probeInFlight: false,
    lastFailureAt: 0,
    lastSuccessAt: 0,
  };

  const nowMs = () => Date.now();

  const unavailableResponse = (detail = "Panel unavailable") => ({
    status: UNAVAILABLE_STATUS,
    body: { detail },
  });

  const isUnavailableResponse = (response) => !response || response.status === UNAVAILABLE_STATUS;

  const scheduleRecoverySync = () => {
    if (!enabled || recoveryScheduled) return;
    recoveryScheduled = true;

    system.runTimeout(() => {
      recoveryScheduled = false;

      syncPresence();
      syncStoreData();

      const players = world.getAllPlayers();
      players.forEach((player, index) => {
        if (!player || !player.isValid) return;
        system.runTimeout(() => {
          syncPlayer(player);
        }, 10 + index * 5);
        system.runTimeout(() => {
          pollOrdersForPlayer(player);
        }, 30 + index * 5);
      });
    }, 20);
  };

  const markPanelSuccess = () => {
    const wasDegraded = panelState.degraded;
    panelState.available = true;
    panelState.degraded = false;
    panelState.failureCount = 0;
    panelState.probeDelayTicks = minProbeTicks;
    panelState.nextProbeAt = 0;
    panelState.lastSuccessAt = nowMs();

    if (wasDegraded) {
      console.warn("WebPanel connection restored. Resuming normal sync and polling.");
      scheduleRecoverySync();
    }
  };

  const markPanelFailure = (reason = "unknown") => {
    panelState.failureCount += 1;
    panelState.lastFailureAt = nowMs();

    if (!panelState.degraded && panelState.failureCount >= failureThreshold) {
      panelState.available = false;
      panelState.degraded = true;
      panelState.nextProbeAt = panelState.lastFailureAt + panelState.probeDelayTicks * 50;
      console.warn(
        ` WebPanel unreachable. Entering degraded mode after ${panelState.failureCount} failures. Reason: ${reason}`,
      );
      return;
    }

    if (!panelState.degraded && panelState.failureCount === 1) {
      console.warn(`WebPanel request failed. Retrying before degrading. Reason: ${reason}`);
      return;
    }

    if (panelState.degraded) {
      panelState.available = false;
    }
  };

  const shouldAllowRequest = (meta = {}) => {
    if (!enabled) return false;
    if (!panelState.degraded) return true;
    if (meta.force || meta.probe || meta.critical) return true;
    return false;
  };

  const processQueue = async () => {
    if (queueRunning) return;
    queueRunning = true;

    while (requestQueue.length > 0) {
      const { path, method, body, resolve, meta } = requestQueue.shift();
      try {
        const result = await rawRequest(path, method, body, meta);
        resolve(result);
      } catch (err) {
        resolve(unavailableResponse(String(err)));
      }
      await new Promise((r) => system.runTimeout(r, 4));
    }

    queueRunning = false;
  };

  const getHeaders = () => [
    new HttpHeader("Content-Type", "application/json"),
    new HttpHeader("X-Addon-Token", sharedToken),
  ];

  const rawRequest = async (path, method = HttpRequestMethod.Get, body = null, meta = {}) => {
    const req = new HttpRequest(`${baseUrl}${path}`);
    req.method = method;
    req.headers = getHeaders();
    if (body !== null) req.body = JSON.stringify(body);

    try {
      const response = await http.request(req);
      markPanelSuccess();

      let parsed = {};
      try {
        parsed = response.body ? JSON.parse(response.body) : {};
      } catch {
        parsed = { raw: response.body ?? "" };
      }

      return { status: response.status, body: parsed };
    } catch (error) {
      markPanelFailure(meta.label || path || String(error));
      return unavailableResponse(String(error));
    }
  };

  const requestJson = (path, method = HttpRequestMethod.Get, body = null, meta = {}) => {
    if (!shouldAllowRequest(meta)) {
      return Promise.resolve(unavailableResponse("Panel in degraded mode"));
    }

    return new Promise((resolve) => {
      requestQueue.push({ path, method, body, resolve, meta });
      processQueue();
    });
  };

  const maybeProbePanel = async () => {
    if (!enabled || !panelState.degraded || panelState.probeInFlight) return;
    if (nowMs() < panelState.nextProbeAt) return;

    panelState.probeInFlight = true;
    try {
      const response = await requestJson(
        PROBE_PATH,
        HttpRequestMethod.Get,
        null,
        { probe: true, force: true, label: "probe" },
      );

      if (isUnavailableResponse(response)) {
        panelState.probeDelayTicks = Math.min(maxProbeTicks, panelState.probeDelayTicks * 2);
        panelState.nextProbeAt = nowMs() + panelState.probeDelayTicks * 50;
      }
    } finally {
      panelState.probeInFlight = false;
    }
  };

  const pendingSyncs = new Map();

  const debouncedSync = (playerName, delayTicks = 40) => {
    if (!enabled || !playerName) return;
    if (pendingSyncs.has(playerName)) {
      system.clearRun(pendingSyncs.get(playerName));
    }
    const id = system.runTimeout(() => {
      pendingSyncs.delete(playerName);
      const player = Server.getPlayer(playerName);
      if (player) syncPlayer(player);
    }, delayTicks);
    pendingSyncs.set(playerName, id);
  };

  const getPlayerHomes = (playerName) => {
    const homes = [];
    Server.HomeDB.forEach((key, value) => {
      if (!key.startsWith(`${playerName}-`)) return;
      const homeName = key.slice(playerName.length + 1);
      homes.push({
        name: homeName,
        x: value.x,
        y: value.y,
        z: value.z,
        dimension: value.dimension,
      });
    });
    return homes;
  };

  const getPlayerLands = (playerName) => {
    return Land.getLands(playerName).map((land) => ({
      land_id: land.landId,
      dimension: land.landDimension,
      center_x: land.landCenter?.x ?? 0,
      center_z: land.landCenter?.z ?? 0,
      start_x: land.land?.start?.x ?? 0,
      start_z: land.land?.start?.z ?? 0,
      end_x: land.land?.end?.x ?? 0,
      end_z: land.land?.end?.z ?? 0,
      invites: land.invites ?? [],
      settings: land.landSetting ?? {},
      source_creation_date: land.creationDate ?? "",
    }));
  };

  const getBackData = (playerName) => {
    const back = Server.BackDB.get(playerName);
    if (!back) return null;
    return { x: back.x, y: back.y, z: back.z, dimension: back.dimension };
  };

  const getBanData = (playerName) => {
    const ban = Server.BanDB.get(playerName);
    if (!ban) return null;
    return {
      reason: ban.reason ?? "",
      by: ban.by ?? "System",
      until_text: ban.duration ? new Date(ban.duration).toLocaleString() : "",
    };
  };

  const getReportCounts = (playerName) => {
    let received = 0;
    let sent = 0;
    Server.ReportDB.forEach((_, value) => {
      const report = value?.reportData;
      if (!report) return;
      if (report.target === playerName) received += 1;
      if (report.reporter === playerName) sent += 1;
    });
    return { received, sent };
  };

  const buildSnapshot = (player) => {
    const reports = getReportCounts(player.name);
    const avatarUrl =
      typeof player.getDynamicProperty === "function"
        ? String(player.getDynamicProperty("esp:pfp") || "")
        : "";

    return {
      player_name: player.name,
      player_uuid: player.name || "",
      avatar_url: avatarUrl,
      money: Server.Money.getMoney(player.name),
      claim_blocks: typeof player.getClaimBlock === "function" ? player.getClaimBlock() : 0,
      ranks: Server.Ranks.getRanks(player),
      homes: getPlayerHomes(player.name),
      lands: getPlayerLands(player.name),
      back: getBackData(player.name),
      ban: getBanData(player.name),
      is_banned: Server.BanDB.has(player.name),
      is_online: true,
      reports_received_count: reports.received,
      reports_sent_count: reports.sent,
    };
  };

  const buildStoreSnapshot = () => {
    const shopGroups = Object.entries(Shop.getGroups()).map(([slug, group]) => ({
      slug,
      displayname: group.displayname ?? slug,
      icon: group.icon ?? "",
      index: Number(group.index ?? 0),
    }));

    const shopItems = Shop.getItems().map(({ item, data }) => ({
      item_id: item?.typeId ?? "unknown",
      displayname: data?.displayname ?? item?.typeId ?? "Unknown",
      icon: data?.icon ?? "",
      price: Number(data?.price ?? 0),
      amount: Number(data?.amount ?? 1),
      category: data?.category ?? "",
      one_time_purchase: Boolean(data?.oneTimePurchase ?? false),
    }));

    const sellItems = Sell.getItems().map((item) => ({
      id: item.id,
      item_id: item.itemid,
      displayname: item.displayname,
      price: Number(item.price ?? 0),
    }));

    const chestShops = ChestShop.GetAllShops().map((shop) => ({
      data_id: shop.dataId,
      owner_name: shop.playerName,
      item_id: shop.itemId,
      item_name: shop.itemId,
      type: shop.type,
      price: Number(shop.price ?? 0),
      admin_shop: Boolean(shop.adminShop),
      dimension_id: shop.dimensionId,
      sign_location: shop.signLocation,
      chest_location: shop.chestLocation,
    }));

    return {
      generated_at: Date.now(),
      shop_groups: shopGroups,
      shop_items: shopItems,
      sell_items: sellItems,
      chest_shops: chestShops,
      purchases: getPurchaseLog().slice(-1000),
      sales: getSalesLog().slice(-1000),
    };
  };

  const activeSyncs = new Set();

  const syncPlayer = async (player) => {
    if (!enabled || !player || !player.isValid) return;
    if (activeSyncs.has(player.name)) return;

    activeSyncs.add(player.name);
    try {
      const snapshot = buildSnapshot(player);
      const response = await requestJson(
        "/api/addon/sync/player-snapshot/",
        HttpRequestMethod.Post,
        snapshot,
        { label: `snapshot:${player.name}` },
      );

      if (isUnavailableResponse(response)) return;
      if (response.status >= 400) {
        console.warn(`WebPanel sync fail ${player.name}: ${response.status}`);
      }
    } finally {
      activeSyncs.delete(player.name);
    }
  };

  let syncingPresence = false;

  const syncPresence = async () => {
    if (!enabled || syncingPresence) return;

    syncingPresence = true;
    try {
      const onlinePlayers = world.getAllPlayers()
        .filter((player) => player && player.isValid)
        .map((player) => player.name);

      const response = await requestJson(
        "/api/addon/presence/heartbeat/",
        HttpRequestMethod.Post,
        { online_players: onlinePlayers },
        { label: "presence-heartbeat" },
      );

      if (isUnavailableResponse(response)) return;
      if (response.status >= 400) {
        console.warn(`WebPanel presence heartbeat failed: ${response.status}`);
      }
    } finally {
      syncingPresence = false;
    }
  };

  // ═══════════════════════════════════════════════════════════
  //  MARCA PLAYER OFFLINE
  // ═══════════════════════════════════════════════════════════
  const MAX_OFFLINE_RETRIES = 3;

  const markPlayerOffline = async (playerName, retryCount = 0) => {
    if (!enabled || !playerName) return;

    const attempt = retryCount + 1;
    console.warn(`\n🔴 [OFFLINE ${attempt}/${MAX_OFFLINE_RETRIES}] Marking ${playerName} as OFFLINE...`);

    const response = await requestJson(
      "/api/addon/presence/offline/",
      HttpRequestMethod.Post,
      { player_name: playerName },
      { label: `offline:${playerName}`, force: true, critical: true },
    );

    if (isUnavailableResponse(response)) {
      console.error(`[OFFLINE] Panel unavailable for ${playerName}`);

      if (retryCount < MAX_OFFLINE_RETRIES) {
        const delayMs = 500 * Math.pow(2, retryCount);
        const delayTicks = Math.ceil(delayMs / 50);
        console.warn(`[OFFLINE] Retrying in ${delayMs}ms...`);
        system.runTimeout(() => {
          markPlayerOffline(playerName, retryCount + 1);
        }, delayTicks);
      } else {
        console.error(`[OFFLINE] FAILED after ${MAX_OFFLINE_RETRIES} attempts for ${playerName}`);
      }
      return;
    }

    if (response.status >= 400) {
      console.error(`[OFFLINE] Panel error for ${playerName}: ${response.status}`);

      if (retryCount < MAX_OFFLINE_RETRIES) {
        const delayMs = 500 * Math.pow(2, retryCount);
        const delayTicks = Math.ceil(delayMs / 50);
        console.warn(`[OFFLINE] Retrying in ${delayMs}ms...`);
        system.runTimeout(() => {
          markPlayerOffline(playerName, retryCount + 1);
        }, delayTicks);
      }
      return;
    }

    console.warn(`[OFFLINE] Successfully marked ${playerName} as OFFLINE\n`);
  };

  let syncingStore = false;

  const syncStoreData = async () => {
    if (!enabled || syncingStore) return;
    syncingStore = true;

    try {
      const response = await requestJson(
        "/api/addon/store/sync/",
        HttpRequestMethod.Post,
        buildStoreSnapshot(),
        { label: "store-sync" },
      );

      if (isUnavailableResponse(response)) return;
      if (response.status >= 400) {
        console.warn(`WebPanel store sync failed: ${response.status}`);
      }
    } finally {
      syncingStore = false;
    }
  };


  // ═══════════════════════════════════════════════════════════
  //  RESTORE JOBS: WebPanel → Addon
  //  Permite que Django edite !shop / !sell y el addon aplique
  //  los cambios dentro del mundo de forma controlada.
  // ═══════════════════════════════════════════════════════════
  const sleepTicks = (ticks = 1) => new Promise((resolve) => system.runTimeout(resolve, ticks));

  const normalizeItemId = (value) => {
    let itemId = String(value || "").trim().toLowerCase().replace(/\s+/g, "_");
    if (!itemId) return "";
    if (!itemId.includes(":")) itemId = `minecraft:${itemId}`;
    return itemId;
  };

  const toSafeInteger = (value, fallback = 0, min = 0) => {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.max(min, Math.floor(number));
  };

  const applyStoreRestorePayload = async (payload = {}) => {
    if (payload.schema !== "store_restore_v1") {
      throw new Error(`Unsupported restore schema: ${payload.schema || "missing"}`);
    }

    const shopGroups = Array.isArray(payload.shop_groups) ? payload.shop_groups : [];
    const shopItems = Array.isArray(payload.shop_items) ? payload.shop_items : [];
    const sellItems = Array.isArray(payload.sell_items) ? payload.sell_items : [];

    await Shop.resetData();
    await Sell.resetData();
    await sleepTicks(5);

    let groupsApplied = 0;
    for (const group of shopGroups.slice(0, Shop.maxGroup)) {
      const slug = String(group.slug || group.displayname || "").trim();
      if (!slug) continue;
      Shop.addGroup(slug, {
        displayname: String(group.displayname || slug),
        icon: normalizeItemId(group.icon || "minecraft:chest") || "minecraft:chest",
        index: toSafeInteger(group.index, groupsApplied, 0),
        enchantedIcon: Boolean(group.enchantedIcon || group.enchanted_icon || false),
      });
      groupsApplied++;
    }

    let shopApplied = 0;
    let shopSkipped = 0;
    for (const row of shopItems) {
      const itemId = normalizeItemId(row.item_id || row.itemid || row.id);
      if (!itemId || !ItemTypes.get(itemId)) {
        shopSkipped++;
        continue;
      }

      const category = String(row.category || "General").trim() || "General";
      if (!Shop.getGroups()[category] && Object.keys(Shop.getGroups()).length < Shop.maxGroup) {
        Shop.addGroup(category, {
          displayname: category,
          icon: normalizeItemId(row.icon || itemId) || itemId,
          index: Object.keys(Shop.getGroups()).length,
          enchantedIcon: false,
        });
      }

      const item = new ItemStack(itemId, 1);
      Shop.addItem(item, {
        displayname: String(row.displayname || itemId),
        price: toSafeInteger(row.price, 0, 0),
        icon: normalizeItemId(row.icon || itemId) || itemId,
        amount: toSafeInteger(row.amount, 1, 1),
        category,
        oneTimePurchase: Boolean(row.one_time_purchase || row.oneTimePurchase || false),
      });
      shopApplied++;
      if (shopApplied % 20 === 0) await sleepTicks(2);
    }

    let sellApplied = 0;
    let sellSkipped = 0;
    for (const row of sellItems) {
      const itemId = normalizeItemId(row.item_id || row.itemid || row.id);
      if (!itemId || !ItemTypes.get(itemId)) {
        sellSkipped++;
        continue;
      }
      await Sell.addItem(itemId, {
        itemid: itemId,
        displayname: String(row.displayname || itemId),
        price: toSafeInteger(row.price, 0, 0),
      });
      sellApplied++;
      if (sellApplied % 40 === 0) await sleepTicks(2);
    }

    await sleepTicks(10);
    syncStoreData();

    return {
      groupsApplied,
      shopApplied,
      sellApplied,
      shopSkipped,
      sellSkipped,
    };
  };

  const ackRestoreJob = async (jobId, success, message) => {
    const response = await requestJson(
      `/api/addon/restore/${jobId}/ack/`,
      HttpRequestMethod.Post,
      { success, message },
      { label: `restore-ack:${jobId}`, force: true, critical: true },
    );

    if (isUnavailableResponse(response)) return;
    if (response.status >= 400) {
      console.warn(`WebPanel restore ack failed ${jobId}: ${response.status}`);
    }
  };

  let pollingRestoreJobs = false;

  const pollRestoreJobs = async () => {
    if (!enabled || pollingRestoreJobs) return;
    pollingRestoreJobs = true;
    try {
      const response = await requestJson(
        "/api/addon/restore/pending/?limit=2",
        HttpRequestMethod.Get,
        null,
        { label: "restore-pending" },
      );

      if (isUnavailableResponse(response)) return;
      if (response.status >= 400) return;

      const jobs = response.body?.jobs ?? [];
      for (const job of jobs) {
        try {
          const summary = await applyStoreRestorePayload(job.payload || {});
          await ackRestoreJob(job.job_id, true, `Store restore applied: ${JSON.stringify(summary)}`);
        } catch (error) {
          console.error(`[WebPanel Restore] Job ${job.job_id} failed: ${error?.stack || error}`);
          await ackRestoreJob(job.job_id, false, String(error?.message || error));
        }
      }
    } finally {
      pollingRestoreJobs = false;
    }
  };

  const cleanGiftText = (value, fallback = "") => {
    const text = String(value ?? fallback).replace(/§/g, "").trim();
    return text.length > 240 ? `${text.slice(0, 240).trim()}...` : text;
  };

  const notifyDeliveredOrder = (player, order, rewardMessage) => {
    if (!order?.is_gift) {
      player.sendMessage(`§aTu compra fue entregada. ${rewardMessage}`);
      return;
    }

    const sender = cleanGiftText(order.gift_sender, "otro jugador") || "otro jugador";
    const productName = cleanGiftText(order.product_name, "un producto") || "un producto";
    const giftMessage = cleanGiftText(order.gift_message, "");

    player.sendMessage(`§d§l[Regalo]§r §f${sender} te envió §e${productName}§f.`);
    if (giftMessage) player.sendMessage(`§dMensaje de ${sender}: §f${giftMessage}`);
    player.sendMessage(`§aContenido entregado: ${rewardMessage}`);

    try {
      player.onScreenDisplay?.setTitle("§d¡Recibiste un regalo!", {
        subtitle: `§fDe ${sender}`,
        fadeInDuration: 10,
        stayDuration: 70,
        fadeOutDuration: 20,
      });
    } catch (error) {
      // Algunas versiones de la API no soportan títulos; el chat ya muestra el regalo.
    }
  };

  const deliverOrderToPlayer = async (player, order) => {
    if (!player || !player.isValid) return { success: false, message: "Player offline or invalid" };

    try {
      if (order.product_type === "money") {
        const amount = Number(order.money_amount || 0);
        const currentMoney = Server.Money.getMoney(player.name);
        const nextMoney = currentMoney + amount;
        Server.Money.setMoney(player.name, nextMoney);
        notifyDeliveredOrder(player, order, `Recibiste §e${amount}§a monedas.`);
        return {
          success: true,
          message: order.is_gift
            ? `Gift money delivered: ${amount} from ${order.gift_sender || "unknown"}`
            : `Money delivered: ${amount}`,
        };
      }

      if (order.product_type === "rank") {
        const rankTag = String(order.rank_tag || "").trim();
        if (!rankTag) return { success: false, message: "Missing rank_tag" };
        if (!Server.Ranks.getRank(rankTag)) return { success: false, message: `Rank ${rankTag} does not exist in rankDB` };
        if (!player.hasTag(rankTag)) Server.Ranks.addRank(player, rankTag);
        notifyDeliveredOrder(player, order, `Ahora tienes el rango/tag §e${rankTag}§a.`);
        return {
          success: true,
          message: order.is_gift
            ? `Gift rank delivered: ${rankTag} from ${order.gift_sender || "unknown"}`
            : `Rank delivered: ${rankTag}`,
        };
      }

      return { success: false, message: `Unsupported product type: ${order.product_type}` };
    } catch (error) {
      return { success: false, message: String(error) };
    }
  };

  const ackOrder = async (orderId, success, message) => {
    const response = await requestJson(
      `/api/addon/orders/${orderId}/ack/`,
      HttpRequestMethod.Post,
      { success, message },
      { label: `ack:${orderId}` },
    );

    if (isUnavailableResponse(response)) return;
    if (response.status >= 400) {
      console.warn(`⚠️ WebPanel ackOrder failed ${orderId}: ${response.status}`);
    }
  };

  const activePolls = new Set();

  const pollOrdersForPlayer = async (player) => {
    if (!enabled || !player || !player.isValid) return;
    if (activePolls.has(player.name)) return;

    activePolls.add(player.name);
    try {
      const response = await requestJson(
        `/api/addon/orders/pending/?player_name=${encodeURIComponent(player.name)}`,
        HttpRequestMethod.Get,
        null,
        { label: `poll:${player.name}` },
      );

      if (isUnavailableResponse(response)) return;
      if (response.status >= 400) return;

      const orders = response.body?.orders ?? [];
      for (const order of orders) {
        const result = await deliverOrderToPlayer(player, order);
        await ackOrder(order.order_id, result.success, result.message);
      }

      if (orders.length > 0) debouncedSync(player.name, 20);
    } finally {
      activePolls.delete(player.name);
    }
  };

  const issueLinkCode = async (player) => {
    if (!enabled) {
      player.sendMessage("§cEl panel web está deshabilitado o mal configurado.");
      return null;
    }

    const response = await requestJson(
      "/api/addon/link-codes/issue/",
      HttpRequestMethod.Post,
      {
        player_name: player.name,
        player_uuid: player.name || "",
      },
      { label: `link-code:${player.name}`, force: true },
    );

    if (isUnavailableResponse(response)) {
      player.sendMessage("§cEl panel web no está disponible en este momento. Inténtalo más tarde.");
      return null;
    }

    if (response.status >= 400 || !response.body?.code) {
      player.sendMessage(`§cNo se pudo generar el código. ${response.body?.detail ?? ""}`);
      return null;
    }

    const code = response.body.code;
    const minutes = response.body.minutes_valid ?? 10;
    player.sendMessage(`§aCódigo de vinculación: §e${code}`);
    player.sendMessage(`§7Ve al panel web, pulsa en §fVincular tu personaje§7 y pega ese código. Vence en ${minutes} minutos.`);
    return code;
  };

  Server.WebPanel = {
    config,
    enabled,
    syncPlayer,
    syncPresence,
    syncStoreData,
    pollRestoreJobs,
    pollOrdersForPlayer,
    issueLinkCode,
    markPlayerOffline,
    queueSyncByName: debouncedSync,
    getStatus: () => ({
      ...panelState,
      requestQueueLength: requestQueue.length,
      queueRunning,
    }),
  };

  world.afterEvents.playerSpawn.subscribe((event) => {
    if (!enabled) return;
    if (!event.player || !event.player.isValid) return;
    const delay = 40 + Math.floor(Math.random() * 60);
    system.runTimeout(() => syncPresence(), Math.max(5, delay - 20));
    system.runTimeout(() => syncPlayer(event.player), delay);
    system.runTimeout(() => pollOrdersForPlayer(event.player), delay + 40);
  });

  world.afterEvents.playerLeave.subscribe(({ playerName }) => {
    if (!enabled || !playerName) return;
    console.warn(`\nPLAYER LEAVE EVENT: ${playerName}`);
    system.runTimeout(() => {
      markPlayerOffline(playerName);
      syncPresence();
    }, 1);
  });

  EventEmitter.on("mce-playerMoneyChanged", ({ playerName }) => debouncedSync(playerName, 40));
  Server.HomeDB.onSet.subscribe((data) => debouncedSync(data.key.split("-")[0], 60));
  Server.HomeDB.onDelete.subscribe((data) => debouncedSync(data.key.split("-")[0], 60));
  Server.BackDB.onSet.subscribe((data) => debouncedSync(data.key, 60));
  Server.BanDB.onSet.subscribe((data) => debouncedSync(data.key, 40));
  Server.BanDB.onDelete.subscribe((data) => debouncedSync(data.key, 40));
  Server.ReportDB.onSet.subscribe((data) => {
    const report = data.value?.reportData;
    if (!report) return;
    debouncedSync(report.reporter, 80);
    debouncedSync(report.target, 80);
  });

  system.runInterval(() => {
    if (!enabled) return;
    syncPresence();
  }, Number(config.presenceHeartbeatIntervalTicks || 200));

  let syncIndex = 0;
  system.runInterval(() => {
    if (!enabled) return;
    const players = world.getAllPlayers();
    if (players.length === 0) return;
    syncIndex = syncIndex % players.length;
    const player = players[syncIndex];
    if (player && player.isValid) syncPlayer(player);
    syncIndex++;
  }, Number(config.snapshotIntervalTicks || 600));

  let pollIndex = 0;
  system.runInterval(() => {
    if (!enabled) return;
    const players = world.getAllPlayers();
    if (players.length === 0) return;
    pollIndex = pollIndex % players.length;
    const player = players[pollIndex];
    if (player && player.isValid) pollOrdersForPlayer(player);
    pollIndex++;
  }, Number(config.orderPollIntervalTicks || 200));

  system.runInterval(() => {
    if (!enabled) return;
    syncStoreData();
  }, Number(config.storeSyncIntervalTicks || 2400));

  system.runInterval(() => {
    if (!enabled) return;
    pollRestoreJobs();
  }, Number(config.restorePollIntervalTicks || 400));

  system.runInterval(() => {
    if (!enabled) return;
    maybeProbePanel();
  }, 60); // OPTIMIZED: was 20 ticks (1/s), 60 ticks (3s) is plenty for panel probing

  console.warn(`\n═══════════════════════════════════════════════════════════\n WebPanel module loaded\n Enabled: ${enabled}\n Base URL: ${baseUrl}\n Token: ${sharedToken?.substring(0, 10)}...\n Offline Retries: ${MAX_OFFLINE_RETRIES}\n Presence Heartbeat Ticks: ${Number(config.presenceHeartbeatIntervalTicks || 200)}\n═══════════════════════════════════════════════════════════\n`);
};

export default WebPanel;