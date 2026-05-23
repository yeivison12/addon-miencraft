import * as mc from "@minecraft/server";
import Land from "../Modules/Land";

const { system, world, GameMode } = mc;
const InputButton = mc.InputButton ?? { Jump: "Jump", Sneak: "Sneak" };
const ButtonState = mc.ButtonState ?? { Pressed: "Pressed", Released: "Released" };

const LAND_FLY_TAG = "mce:land_fly";
const LAND_AUTO_FLY_OFF_TAG = "mce:land_auto_fly_off";

const FLIGHT_MODE_ABILITY = "ability";
const FLIGHT_MODE_SIMULATED = "simulated";

const flightStates = new Map();
const simulatedAirStates = new Map();
const simulatedLastProtectionAt = new Map();
const lastMessageAt = new Map();

const MESSAGE_COOLDOWN_MS = 4000;
const CHECK_INTERVAL_TICKS = 3; // OPTIMIZED: was 1 (every tick), now every 3 ticks - flight still feels responsive
const SLOW_FALLING_SECONDS = 10;
const SLOW_FALLING_TICKS = SLOW_FALLING_SECONDS * 20;

// Fallback compatible: no es mayfly nativo, pero intenta copiar la sensación de creativo.
// La velocidad horizontal se regula con aceleración y frenado, no con empujones bruscos.
const SIM_MAX_HORIZONTAL_SPEED = 0.42;
const SIM_SPRINT_MULTIPLIER = 1.35;
const SIM_VERTICAL_UP_SPEED = 0.34;
const SIM_VERTICAL_DOWN_SPEED = -0.30;
const SIM_VERTICAL_HOVER_SPEED = 0.015;
const SIM_HORIZONTAL_ACCELERATION = 0.48;
const SIM_VERTICAL_ACCELERATION = 0.72;
const SIM_IDLE_BRAKE = 0.82;
const SIM_MAX_HORIZONTAL_IMPULSE = 0.32;
const SIM_MAX_VERTICAL_IMPULSE = 0.36;
const SIM_INPUT_EPSILON = 0.02;
const SIM_SLOW_FALLING_REFRESH_TICKS = 15;
const SIM_SLOW_FALLING_DURATION_TICKS = 45;

let mayflyCommandAvailable;
let warnedAboutMissingAbility = false;

const gameModeValue = (mode) => String(mode ?? "").toLowerCase();

const isCreativeOrSpectator = (player) => {
  try {
    if (typeof player.getGameMode !== "function") return false;

    const mode = player.getGameMode();
    const modeText = gameModeValue(mode);

    return (
      mode === GameMode?.Creative ||
      mode === GameMode?.creative ||
      mode === GameMode?.Spectator ||
      mode === GameMode?.spectator ||
      modeText === "creative" ||
      modeText === "spectator"
    );
  } catch {
    return false;
  }
};

const isValidPlayer = (player) => {
  try {
    if (!player) return false;
    if (typeof player.isValid === "function") return player.isValid();
    return player.isValid !== false;
  } catch {
    return false;
  }
};

const isAutoFlyEnabled = (player) => {
  try {
    return player.hasTag?.(LAND_AUTO_FLY_OFF_TAG) !== true;
  } catch {
    return true;
  }
};

const isFlying = (player) => {
  try {
    if (typeof player.isFlying === "boolean") return player.isFlying;
    if (typeof player.isFlying === "function") return player.isFlying();
  } catch {}

  return false;
};

const isOnGround = (player) => {
  try {
    if (typeof player.isOnGround === "boolean") return player.isOnGround;
  } catch {}

  return false;
};

const isSprinting = (player) => {
  try {
    if (typeof player.isSprinting === "boolean") return player.isSprinting;
  } catch {}

  return false;
};

const getVelocity = (player) => {
  try {
    return player.getVelocity?.() ?? { x: 0, y: 0, z: 0 };
  } catch {}

  return { x: 0, y: 0, z: 0 };
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const currentTick = () => {
  try {
    if (typeof system.currentTick === "number") return system.currentTick;
  } catch {}

  return Math.floor(Date.now() / 50);
};

const sendCooldownMessage = (player, message) => {
  const key = player.id ?? player.name;
  const now = Date.now();
  const previous = lastMessageAt.get(key) ?? 0;

  if (now - previous < MESSAGE_COOLDOWN_MS) return;

  player.sendMessage(message);
  lastMessageAt.set(key, now);
};

const runPlayerCommand = async (player, command) => {
  if (typeof player.runCommandAsync === "function") {
    return await player.runCommandAsync(command);
  }

  if (typeof player.runCommand === "function") {
    return player.runCommand(command);
  }

  throw new Error("El jugador no tiene runCommand/runCommandAsync disponible");
};

const isMissingAbilityCommandError = (error) => {
  const text = String(error ?? "").toLowerCase();
  return text.includes("unexpected \"ability\"") || text.includes("unknown command") || text.includes("cannot be found");
};

const addSlowFalling = (player, ticks = SLOW_FALLING_TICKS) => {
  try {
    if (typeof player.addEffect === "function") {
      player.addEffect("slow_falling", ticks, { amplifier: 1, showParticles: false });
      return true;
    }
  } catch {}

  try {
    runPlayerCommand(player, `effect @s slow_falling ${Math.ceil(ticks / 20)} 1 true`);
    return true;
  } catch {}

  return false;
};

const markLandFly = (player, enabled) => {
  try {
    if (enabled) player.addTag(LAND_FLY_TAG);
    else player.removeTag(LAND_FLY_TAG);
  } catch {}
};

const setMayFly = async (player, enabled) => {
  if (enabled && mayflyCommandAvailable !== false) {
    try {
      await runPlayerCommand(player, "ability @s mayfly true");
      mayflyCommandAvailable = true;
      markLandFly(player, true);
      return { changed: true, mode: FLIGHT_MODE_ABILITY };
    } catch (error) {
      if (isMissingAbilityCommandError(error)) {
        mayflyCommandAvailable = false;
        if (!warnedAboutMissingAbility) {
          warnedAboutMissingAbility = true;
          console.warn("[LandFly] El comando 'ability' no existe en este servidor/mundo. Usando vuelo simulado por Script API.");
        }
      } else {
        console.warn(`[LandFly] No se pudo activar mayfly para ${player.name}: ${error}`);
        return { changed: false, mode: null };
      }
    }
  }

  if (!enabled && mayflyCommandAvailable === true) {
    try {
      await runPlayerCommand(player, "ability @s mayfly false");
    } catch (error) {
      if (isMissingAbilityCommandError(error)) mayflyCommandAvailable = false;
      else console.warn(`[LandFly] No se pudo desactivar mayfly para ${player.name}: ${error}`);
    }
  }

  markLandFly(player, enabled);
  return { changed: true, mode: FLIGHT_MODE_SIMULATED };
};

const canUseLandFly = (Server, player, landInfo) => {
  if (!landInfo?.isInside) return false;
  if (!isAutoFlyEnabled(player)) return false;

  // El permiso del rango es obligatorio para todos, incluidos admins.
  // Sin `land.fly: true`, nadie recibe fly desde el sistema de lands.
  if (Server.Ranks.getLandPermission(player, "land.fly") !== true) return false;

  if (landInfo.setting?.allowFly === false) return false;

  const hasAccess = landInfo.owner === player.name || landInfo.invites?.includes(player.name);
  if (!hasAccess) return false;

  return true;
};

const getButtonPressed = (player, button) => {
  try {
    return player.inputInfo?.getButtonState?.(button) === ButtonState.Pressed;
  } catch {}

  return false;
};

const getMovementVector = (player) => {
  try {
    return player.inputInfo?.getMovementVector?.() ?? { x: 0, y: 0 };
  } catch {}

  return { x: 0, y: 0 };
};

const normalizeHorizontalView = (player) => {
  try {
    const view = player.getViewDirection();
    const length = Math.sqrt((view.x * view.x) + (view.z * view.z));
    if (length <= 0.0001) return { x: 0, z: 1 };
    return { x: view.x / length, z: view.z / length };
  } catch {}

  return { x: 0, z: 1 };
};

const refreshSimulatedFlightProtection = (player, stateKey) => {
  const now = currentTick();
  const previous = simulatedLastProtectionAt.get(stateKey) ?? -999999;

  if (now - previous < SIM_SLOW_FALLING_REFRESH_TICKS) return;

  simulatedLastProtectionAt.set(stateKey, now);
  addSlowFalling(player, SIM_SLOW_FALLING_DURATION_TICKS);
};

const applySafeImpulse = (player, impulse) => {
  try {
    player.applyImpulse?.({
      x: clamp(impulse.x, -SIM_MAX_HORIZONTAL_IMPULSE, SIM_MAX_HORIZONTAL_IMPULSE),
      y: clamp(impulse.y, -SIM_MAX_VERTICAL_IMPULSE, SIM_MAX_VERTICAL_IMPULSE),
      z: clamp(impulse.z, -SIM_MAX_HORIZONTAL_IMPULSE, SIM_MAX_HORIZONTAL_IMPULSE),
    });
  } catch (error) {
    console.warn(`[LandFly] No se pudo aplicar vuelo compatible para ${player.name}: ${error}`);
  }
};

const applySimulatedFlight = (player, stateKey) => {
  const jumping = getButtonPressed(player, InputButton.Jump);
  const sneaking = getButtonPressed(player, InputButton.Sneak);
  const grounded = isOnGround(player);
  const wasInAir = simulatedAirStates.get(stateKey) === true;

  // Igual que creativo: el jugador decide despegar con salto; en tierra puede caminar normal.
  if (!wasInAir && grounded && !jumping) return;

  const inAir = !grounded || jumping || sneaking || wasInAir;
  simulatedAirStates.set(stateKey, inAir);
  if (!inAir) return;

  // Si aterriza y no está intentando subir/bajar, se deja caminar normal otra vez.
  if (grounded && wasInAir && !jumping && !sneaking) {
    simulatedAirStates.set(stateKey, false);
    simulatedLastProtectionAt.delete(stateKey);
    return;
  }

  refreshSimulatedFlightProtection(player, stateKey);

  const movement = getMovementVector(player);
  let forwardAmount = Number(movement.y ?? 0);
  let strafeAmount = Number(movement.x ?? 0);
  const inputLength = Math.sqrt((forwardAmount * forwardAmount) + (strafeAmount * strafeAmount));

  if (inputLength > 1) {
    forwardAmount /= inputLength;
    strafeAmount /= inputLength;
  }

  const hasHorizontalInput = inputLength > SIM_INPUT_EPSILON;
  const forward = normalizeHorizontalView(player);
  const right = { x: -forward.z, z: forward.x };
  const speed = SIM_MAX_HORIZONTAL_SPEED * (isSprinting(player) ? SIM_SPRINT_MULTIPLIER : 1);

  const target = {
    x: hasHorizontalInput ? (forward.x * forwardAmount + right.x * strafeAmount) * speed : 0,
    z: hasHorizontalInput ? (forward.z * forwardAmount + right.z * strafeAmount) * speed : 0,
    y: SIM_VERTICAL_HOVER_SPEED,
  };

  if (jumping && !sneaking) target.y = SIM_VERTICAL_UP_SPEED;
  else if (sneaking && !jumping) target.y = SIM_VERTICAL_DOWN_SPEED;

  const velocity = getVelocity(player);

  // Frenado fuerte cuando suelta controles: esto se siente más parecido a creativo que dejar inercia.
  const horizontalAccel = hasHorizontalInput ? SIM_HORIZONTAL_ACCELERATION : SIM_IDLE_BRAKE;
  const verticalAccel = (jumping || sneaking) ? SIM_VERTICAL_ACCELERATION : SIM_IDLE_BRAKE;

  applySafeImpulse(player, {
    x: (target.x - Number(velocity.x ?? 0)) * horizontalAccel,
    y: (target.y - Number(velocity.y ?? 0)) * verticalAccel,
    z: (target.z - Number(velocity.z ?? 0)) * horizontalAccel,
  });
};

const disableLandFly = async (player, stateKey) => {
  const state = flightStates.get(stateKey);
  const mode = state?.mode ?? FLIGHT_MODE_SIMULATED;
  const wasFlyingNow = isFlying(player) || (mode === FLIGHT_MODE_SIMULATED && simulatedAirStates.get(stateKey) === true && !isOnGround(player));

  const result = await setMayFly(player, false);
  if (!result.changed) return;

  if (wasFlyingNow) addSlowFalling(player);

  flightStates.set(stateKey, { active: false, mode: null });
  simulatedAirStates.delete(stateKey);
  simulatedLastProtectionAt.delete(stateKey);
};

/**
 * Auto-fly de territorios.
 *
 * Reglas finales:
 * - El jugador puede apagar/encender su auto-fly personal con `land fly`.
 * - El permiso de rango `land.fly` es obligatorio para todos, incluidos admins.
 * - El territorio debe tener activo el setting `allowFly`.
 * - Dueño e invitados pueden usarlo; visitantes no.
 * - El claim se evalúa en X/Z, por lo que funciona en toda la altura del territorio.
 * - Solo avisa al activar; al salir o perder permiso desactiva en silencio.
 * - Si el comando Education `ability` existe, usa mayfly real.
 * - Si `ability` no existe, usa vuelo compatible suavizado con input del jugador y sin ponerlo en creativo.
 * - Slow Falling al salir solo se aplica si estaba volando o suspendido por el sistema.
 */
const landFly = (Server) => {
  // OPTIMIZED: Cache last known land info per player to avoid calling Land.testLand every tick
  const landInfoCache = new Map(); // stateKey -> { landInfo, x, z, tick }
  const CACHE_MOVE_THRESHOLD = 4; // recalculate if player moved more than 4 blocks
  const CACHE_MAX_TICKS = 20; // force recalculate every 20 ticks regardless

  const getCachedLandInfo = (player, stateKey) => {
    const pos = player.location;
    const now = system.currentTick;
    const cached = landInfoCache.get(stateKey);
    if (cached) {
      const dx = Math.abs(pos.x - cached.x);
      const dz = Math.abs(pos.z - cached.z);
      const dtick = now - cached.tick;
      if (dx < CACHE_MOVE_THRESHOLD && dz < CACHE_MOVE_THRESHOLD && dtick < CACHE_MAX_TICKS) {
        return cached.landInfo;
      }
    }
    const landInfo = Land.testLand(player.location, player.dimension);
    landInfoCache.set(stateKey, { landInfo, x: pos.x, z: pos.z, tick: now });
    return landInfo;
  };

  // OPTIMIZED: Simulated flight needs every-tick updates for responsiveness
  // Land boundary checks only need to run at CHECK_INTERVAL_TICKS
  system.runInterval(() => {
    for (const player of world.getAllPlayers()) {
      if (!isValidPlayer(player)) continue;
      const stateKey = player.id ?? player.name;
      if (isCreativeOrSpectator(player)) continue;
      const state = flightStates.get(stateKey);
      if (state?.active === true && state?.mode === FLIGHT_MODE_SIMULATED) {
        applySimulatedFlight(player, stateKey);
      }
    }
  }, 1); // simulated flight stays at 1 tick for smooth movement

  system.runInterval(() => {
    const onlineKeys = new Set();

    for (const player of world.getAllPlayers()) {
      if (!isValidPlayer(player)) continue;

      const stateKey = player.id ?? player.name;
      onlineKeys.add(stateKey);

      if (isCreativeOrSpectator(player)) continue;

      const landInfo = getCachedLandInfo(player, stateKey); // OPTIMIZED: uses cache
      const shouldHaveFly = canUseLandFly(Server, player, landInfo);
      const hasLandFlyTag = player.hasTag?.(LAND_FLY_TAG) === true;
      const state = flightStates.get(stateKey);
      const hasLandFlyState = state?.active === true;
      const hasLandFly = hasLandFlyState || hasLandFlyTag;

      if (shouldHaveFly && !hasLandFlyState && state?.pending !== true) {
        flightStates.set(stateKey, { active: false, mode: null, pending: true });
        setMayFly(player, true).then((result) => {
          if (!result.changed) {
            flightStates.set(stateKey, { active: false, mode: null });
            return;
          }

          flightStates.set(stateKey, { active: true, mode: result.mode });
          sendCooldownMessage(player, "§a[Land] §fAuto-fly activado en este territorio.");
        });
      }

      if (!shouldHaveFly && hasLandFly) {
        disableLandFly(player, stateKey);
      }
    }

    for (const key of flightStates.keys()) {
      if (!onlineKeys.has(key)) {
        flightStates.delete(key);
        simulatedAirStates.delete(key);
        simulatedLastProtectionAt.delete(key);
        lastMessageAt.delete(key);
        landInfoCache.delete(key); // OPTIMIZED: clean cache too
      }
    }
  }, CHECK_INTERVAL_TICKS);
};

export default landFly;
