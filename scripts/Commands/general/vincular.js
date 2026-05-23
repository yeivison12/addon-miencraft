const vincular = (Server) => {
  Server.Commands.register({
    name: "vincular",
    description: "Genera un código para vincular tu cuenta web con tu personaje.",
    usage: "vincular",
    category: "General",
  }, async (data, player) => {
    if (!Server.WebPanel || !Server.WebPanel.enabled) {
      return player.sendMessage("§cEl sistema de panel web no está habilitado en este servidor.");
    }
    await Server.WebPanel.issueLinkCode(player);
  });
};

export default vincular;
