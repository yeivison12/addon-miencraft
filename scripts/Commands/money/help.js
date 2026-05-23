import Lang from "../../Modules/LanguageSystem";
import * as ui from "../../Modules/TranslatedForms";
import { ForceOpen } from "../../Modules/Forms";

/**
 * 
 * @param {import("../../main").default} Server 
 */
const help = (Server) => {
  // Help command in both Spanish and English
  const registerHelpCommand = (name, lang) => {
    Server.Commands.register({
      name: name,
      description: Lang.translate("cmd.help", lang),
      usage: name,
      category: "Money"
    }, async (data, player, args) => {
      const helpUI = new ui.ModalFormData()
        .title(Lang.translate("help.title", lang))
        .textField(
          Lang.translate("help.sell", lang) + "\n" +
          Lang.translate("help.sell_hand", lang) + "\n" +
          Lang.translate("help.sell_all", lang) + "\n\n" +
          Lang.translate("help.sales", lang) + "\n" +
          Lang.translate("help.sales_player", lang) + "\n" +
          Lang.translate("help.sales_top", lang) + "\n" +
          Lang.translate("help.sales_total", lang) + "\n\n" +
          Lang.translate("help.seles", lang) + "\n" +
          Lang.translate("help.seles_export", lang) + "\n" +
          Lang.translate("help.seles_clear", lang),
          "Info"
        );
      
      await ForceOpen(player, helpUI);
    });
  };

  // Register both language versions
  registerHelpCommand("help", "en");
  registerHelpCommand("ayuda", "es");
};

export default help;
