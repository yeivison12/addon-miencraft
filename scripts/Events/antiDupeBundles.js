import { system, world } from "@minecraft/server";

const SCAN_INTERVAL = 60; // ticks (antes 5 - reducido para evitar lag de scripts)
const RADIUS_XZ = 4; // antes 6 - reducido para escanear menos bloques
const RADIUS_Y = 2; // antes 3 - reducido para escanear menos bloques

// SI TUS "SACOS" SON CUSTOM, AGREGA AQUI SUS IDS EXACTOS
const SACK_EXACT_IDS = new Set([
  "minecraft:bundle",
  // "tuaddon:saco",
  // "tuaddon:saco_pequeno",
  // "tuaddon:saco_grande",
]);

const SACK_PATTERNS = [
  "bundle",
  "sack",
  "bag",
  "saco",
];

const CONTAINER_BLOCKS = new Set([
  "minecraft:hopper",
  "minecraft:chest",
  "minecraft:trapped_chest",
  "minecraft:barrel",
  "minecraft:dispenser",
  "minecraft:dropper",
  "minecraft:furnace",
  "minecraft:blast_furnace",
  "minecraft:smoker",
]);

const isSackItem = (item) => {
  const typeId = String(item?.typeId || "").toLowerCase();
  if (!typeId) return false;
  if (SACK_EXACT_IDS.has(typeId)) return true;
  return SACK_PATTERNS.some((part) => typeId.includes(part));
};

const getBlockSafe = (dimension, location) => {
  try {
    return dimension.getBlock(location);
  } catch {
    return null;
  }
};

const getContainer = (block) => {
  try {
    const comp = block?.getComponent("minecraft:inventory");
    return comp?.container ?? null;
  } catch {
    return null;
  }
};

const clearContainerSacks = (block, reason = "") => {
  if (!block || !CONTAINER_BLOCKS.has(block.typeId)) return 0;

  const container = getContainer(block);
  if (!container) return 0;

  let removed = 0;

  for (let i = 0; i < container.size; i++) {
    const item = container.getItem(i);
    if (!isSackItem(item)) continue;

    container.setItem(i, undefined);
    removed++;
  }

  if (removed > 0) {
    const p = block.location;
    console.warn(
      `[ANTI-DUPE] Removed ${removed} sack item(s) from ${block.typeId} ${reason} @ ${p.x} ${p.y} ${p.z}`
    );
  }

  return removed;
};

const clearDroppedSacksAboveHopper = (hopperBlock) => {
  if (!hopperBlock || hopperBlock.typeId !== "minecraft:hopper") return 0;

  let removed = 0;

  try {
    const entities = hopperBlock.dimension.getEntities({
      type: "minecraft:item",
      location: {
        x: hopperBlock.location.x + 0.5,
        y: hopperBlock.location.y + 1.0,
        z: hopperBlock.location.z + 0.5,
      },
      maxDistance: 1.25,
    });

    for (const entity of entities) {
      const itemComp = entity.getComponent("minecraft:item");
      const stack = itemComp?.itemStack;
      if (!isSackItem(stack)) continue;

      entity.kill();
      removed++;
    }
  } catch {}

  if (removed > 0) {
    const p = hopperBlock.location;
    console.warn(
      `[ANTI-DUPE] Removed ${removed} dropped sack item(s) above hopper @ ${p.x} ${p.y} ${p.z}`
    );
  }

  return removed;
};

const protectHopperNetwork = (hopperBlock) => {
  if (!hopperBlock || hopperBlock.typeId !== "minecraft:hopper") return 0;

  let removed = 0;

  // limpia la tolva
  removed += clearContainerSacks(hopperBlock, "(hopper)");

  // limpia el contenedor justo arriba de la tolva
  const above = getBlockSafe(hopperBlock.dimension, {
    x: hopperBlock.location.x,
    y: hopperBlock.location.y + 1,
    z: hopperBlock.location.z,
  });

  if (above && CONTAINER_BLOCKS.has(above.typeId)) {
    removed += clearContainerSacks(above, "(above hopper)");
  }

  // limpia items tirados sobre la tolva
  removed += clearDroppedSacksAboveHopper(hopperBlock);

  return removed;
};

const antiDupeBundles = () => {
  // 1) bloquear meter saco directo en tolva
  // 2) bloquear meter saco en contenedor que este encima de una tolva
  world.beforeEvents.playerInteractWithBlock.subscribe((event) => {
    const { player, block, itemStack } = event;
    if (!player?.isValid || !block || !isSackItem(itemStack)) return;

    const clickedIsHopper = block.typeId === "minecraft:hopper";

    const below = getBlockSafe(block.dimension, {
      x: block.location.x,
      y: block.location.y - 1,
      z: block.location.z,
    });

    const clickedContainerAboveHopper =
      CONTAINER_BLOCKS.has(block.typeId) && below?.typeId === "minecraft:hopper";

    if (!clickedIsHopper && !clickedContainerAboveHopper) return;

    event.cancel = true;

    system.run(() => {
      try {
        player.sendMessage("§cNo puedes meter sacos en tolvas ni en contenedores conectados a tolvas.");
      } catch {}
    });

    console.warn(
      `[ANTI-DUPE] Blocked ${player.name} using ${itemStack.typeId} on ${block.typeId} @ ${block.location.x} ${block.location.y} ${block.location.z}`
    );
  });

  // escaneo continuo
  system.runInterval(() => {
    const checked = new Set();

    for (const player of world.getAllPlayers()) {
      if (!player?.isValid) continue;

      const dim = player.dimension;
      const px = Math.floor(player.location.x);
      const py = Math.floor(player.location.y);
      const pz = Math.floor(player.location.z);

      for (let dx = -RADIUS_XZ; dx <= RADIUS_XZ; dx++) {
        for (let dy = -RADIUS_Y; dy <= RADIUS_Y; dy++) {
          for (let dz = -RADIUS_XZ; dz <= RADIUS_XZ; dz++) {
            const x = px + dx;
            const y = py + dy;
            const z = pz + dz;
            const key = `${dim.id}:${x},${y},${z}`;

            if (checked.has(key)) continue;
            checked.add(key);

            const block = getBlockSafe(dim, { x, y, z });
            if (!block || block.typeId !== "minecraft:hopper") continue;

            protectHopperNetwork(block);
          }
        }
      }
    }
  }, SCAN_INTERVAL);
};

export default antiDupeBundles;