# Entre Cristales: comanda por QR

Maqueta navegable del restobar Entre Cristales. El cliente escanea el QR de su mesa, elige productos y envía el pedido; el panel del local muestra todas las mesas a la vez. No incluye pago en línea.

- `#/mesa/7`: vista del cliente (mesas 1 a 24)
- `#/panel`: mapa de mesas con tiempos y alertas de voz, lista por espera, productos y stock, y QR por mesa
- `qr-mesas.pdf`: las 24 tarjetas para imprimir, 4 por hoja

Es una página estática, sin instalación. Los pedidos se guardan solo en el navegador: el cliente y el panel se comunican en el mismo equipo. Para usarla entre teléfonos distintos hace falta una base de datos.

`qrcode.js` es qrcode-generator (MIT, Kazuhiko Arase). Tipografías Rye y Barlow Semi Condensed (SIL OFL).
