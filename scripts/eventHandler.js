import chatSend from "./Events/chatSend"
import playerDie from "./Events/playerDie"
import playerSpawn from "./Events/playerSpawn"
import entityDie from "./Events/entityDie"
import combat from "./Events/combat"
import ranks from "./Events/ranks"
import compassMenu from "./Events/compassMenu"
import antiDupeBundles from "./Events/antiDupeBundles";
import landFly from "./Events/landFly";
import entityLimiter from "./Events/entityLimiter";
import landAnimals from "./Events/landAnimals";
import announcements from "./Events/announcements";
import QuestSystem from "./Modules/QuestSystem";
import ExtendedEnchantments from "./Modules/ExtendedEnchantments";
import casino from "./Events/casino"
const eventHandler = (server) => {
  chatSend(server)
  playerDie(server)
  playerSpawn(server)
  entityDie(server)
  combat(server)
  ranks(server)
  landAnimals(server);
  compassMenu(server)
  antiDupeBundles(server);
  landFly(server);
  entityLimiter(server);
  announcements(server);
  casino(server);
  QuestSystem.init(server);
  ExtendedEnchantments.init();
}

export default eventHandler