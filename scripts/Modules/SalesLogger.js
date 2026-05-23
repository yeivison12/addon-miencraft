import { world } from "@minecraft/server";

const STORAGE_KEY = "mce_sales_log";
const CHUNK_SIZE = 30000;
const MAX_ENTRIES = 1000;

function saveChunked(data) {
  const trimmed = data.length > MAX_ENTRIES ? data.slice(-MAX_ENTRIES) : data;
  const json = JSON.stringify(trimmed);
  const chunks = [];
  for (let i = 0; i < json.length; i += CHUNK_SIZE) {
    chunks.push(json.slice(i, i + CHUNK_SIZE));
  }

  world.setDynamicProperty(`${STORAGE_KEY}_count`, chunks.length);
  chunks.forEach((chunk, i) => {
    world.setDynamicProperty(`${STORAGE_KEY}_${i}`, chunk);
  });

  let i = chunks.length;
  while (world.getDynamicProperty(`${STORAGE_KEY}_${i}`) !== undefined) {
    world.setDynamicProperty(`${STORAGE_KEY}_${i}`, undefined);
    i++;
  }
}

function loadChunked() {
  const count = world.getDynamicProperty(`${STORAGE_KEY}_count`);
  if (!count) return [];

  let json = "";
  for (let i = 0; i < count; i++) {
    json += world.getDynamicProperty(`${STORAGE_KEY}_${i}`) ?? "";
  }

  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function normalizePlayerRef(playerRef) {
  if (typeof playerRef === "string") {
    return { playerName: playerRef, playerId: "" };
  }

  return {
    playerName: playerRef?.name ?? "unknown",
    playerId: playerRef?.id ?? "",
  };
}

export function logSale(playerRef, item, amount, price) {
  const sales = loadChunked();
  const player = normalizePlayerRef(playerRef);

  sales.push({
    playerName: player.playerName,
    playerId: player.playerId,
    itemId: item?.id ?? item?.typeId ?? "unknown",
    itemName: item?.name ?? item?.nameData ?? item?.id ?? "Unknown",
    amount: Number(amount ?? 0),
    pricePerUnit: Number(price ?? 0),
    total: Number(amount ?? 0) * Number(price ?? 0),
    timestamp: Date.now(),
  });

  saveChunked(sales);
}

export function getSalesLog() {
  return loadChunked();
}

export function clearSalesLog() {
  const count = world.getDynamicProperty(`${STORAGE_KEY}_count`) ?? 0;
  for (let i = 0; i < count; i++) {
    world.setDynamicProperty(`${STORAGE_KEY}_${i}`, undefined);
  }
  world.setDynamicProperty(`${STORAGE_KEY}_count`, undefined);
}
