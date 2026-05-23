import { world, system } from "@minecraft/server";
import Land from "../Modules/Land.js";

const landAnimals = () => {
  // Protege mobs no hostiles dentro de lands ajenas.
  // Dueno, invitados y admins pueden interactuar/danar; jugadores externos no.

  world.beforeEvents.entityHurt.subscribe((data) => {
    if (data.cancel) return;
    if (!data.hurtEntity || !isProtectedNonHostileMob(data.hurtEntity)) return;

    const attacker = getPlayerAttacker(data.damageSource);
    if (!attacker || isAdmin(attacker)) return;

    const land = Land.testLand(data.hurtEntity.location, data.hurtEntity.dimension);
    if (!land.isInside) return;
    if (isLandMember(land, attacker.name)) return;

    data.cancel = true;
    notify(attacker, "\u00a7cNo puedes dañar mobs no hostiles dentro de una land ajena.");
  });

  world.beforeEvents.playerInteractWithEntity.subscribe((data) => {
    if (data.cancel) return;

    const { player, target } = data;
    if (!player || !target || !isProtectedNonHostileMob(target)) return;
    if (isAdmin(player)) return;

    const land = Land.testLand(target.location, target.dimension);
    if (!land.isInside) return;
    if (isLandMember(land, player.name)) return;

    data.cancel = true;
    notify(player, "\u00a7cNo puedes interactuar con mobs no hostiles dentro de una land ajena.");
  });
};

function isProtectedNonHostileMob(entity) {
  if (!entity || entity.typeId === "minecraft:player") return false;
  if (!entity.hasComponent("minecraft:health")) return false;

  try {
    const family = entity.getComponent("minecraft:type_family");
    if (family?.hasTypeFamily("monster")) return false;
  } catch {}

  return true;
}

function getPlayerAttacker(damageSource) {
  const damagingEntity = damageSource?.damagingEntity;
  if (damagingEntity?.typeId === "minecraft:player") return damagingEntity;

  const projectile = damageSource?.damagingProjectile ?? damagingEntity;
  const owner = getProjectileOwner(projectile);
  if (owner?.typeId === "minecraft:player") return owner;

  return null;
}

function getProjectileOwner(entity) {
  if (!entity) return null;
  try {
    return entity.getComponent("minecraft:projectile")?.owner ?? null;
  } catch {
    return null;
  }
}

function isLandMember(land, playerName) {
  return land.owner === playerName || land.invites?.includes(playerName);
}

function isAdmin(player) {
  try {
    return typeof player.isAdmin === "function" && player.isAdmin();
  } catch {
    return false;
  }
}

function notify(player, message) {
  system.run(() => {
    try {
      player.onScreenDisplay.setActionBar(player.translateText ? player.translateText(message) : message);
    } catch {}
  });
}

export default landAnimals;
