WebPanel Restore Jobs - Addon

Qué agrega:
- El addon consulta /api/addon/restore/pending/ cada cierto intervalo.
- Si hay una orden restore_store, reemplaza !shop y !sell con los datos enviados por Django.
- Después confirma en /api/addon/restore/<id>/ack/.
- Luego fuerza syncStoreData() para que el WebPanel vea el estado aplicado.

Configuración opcional en webPanel:
restorePollIntervalTicks: 400

Uso:
1. Instala el panel Django actualizado.
2. Ejecuta migraciones en Django.
3. Instala este addon.
4. Desde /panel-admin/tienda/editor/ crea o edita items.
5. Espera el polling del addon o reinicia/entra al mundo para acelerar sincronización.

Alcance:
- Solo aplica shop_groups, shop_items y sell_items.
- No toca kits, quests, picos, rangos, economía ni WebPanel de pagos.
