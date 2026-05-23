Sistema de regalos integrado
===========================

El módulo scripts/Modules/WebPanel.js ahora entiende órdenes con estos campos:
- is_gift
- gift_sender
- gift_recipient
- gift_message
- product_name

Cuando una orden marcada como regalo llega desde la web, el addon entrega el dinero/rango al jugador destinatario y muestra en chat:
- quién envió el regalo
- qué producto recibió
- el mensaje opcional escrito desde la tienda

También intenta mostrar un título en pantalla. Si la versión de la API no soporta títulos, el chat sigue funcionando.

No se cambiaron las credenciales ni el token compartido. El addon conserva la configuración actual de WebPanel.
