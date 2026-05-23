Essentials Advanced Quests - Storage Split v6

Esta version mejora el almacenamiento de quests custom sin borrar progreso de jugadores.

Cambios clave:
- Las quests custom ya no dependen de una sola propiedad gigante mce_quests_custom_v4.
- Se crea un indice ligero: mce_quests_custom_index_v6.
- Cada quest custom se guarda en una propiedad separada: mce_quest_custom_v6_<id>.
- El progreso de jugadores se conserva en mce_quests_v4. No se borra ni se cambia.
- Los IDs de quests se mantienen, por eso las quests completadas/activas de jugadores siguen apuntando a las mismas misiones.
- La propiedad vieja mce_quests_custom_v4 no se borra; queda como respaldo.

Uso admin:
- !questadmin abre el panel.
- !questadmin storage revisa y fuerza migracion del almacenamiento.
- Dentro de !questadmin hay un boton: Estado almacenamiento.

Recomendacion:
1. Instalar limpio.
2. Reiniciar servidor/mundo completo.
3. Ejecutar !questadmin storage.
4. Revisar que el conteo de quests custom coincida.
5. Probar una quest ya completada por un jugador para confirmar que no se perdio progreso.

No incluye motor economico automatico.
No toca precios, shop, sell, WebPanel ni Bedrock Bridge.
