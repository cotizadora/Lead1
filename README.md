# Entre Cristales: comanda por QR

Maqueta navegable del restobar Entre Cristales. El cliente escanea el QR de su mesa, elige productos y envía el pedido; el panel del local muestra todas las mesas a la vez. No incluye pago en línea.

- `#/mesa/7`: vista del cliente (mesas 1 a 24)
- `admin/`: panel del local, con contraseña: mapa de mesas con tiempos y alertas de voz, lista por espera, productos y stock, y QR por mesa
- `qr-mesas.pdf`: las 24 tarjetas para imprimir, 4 por hoja

El cliente (`index.html`, `cliente.js`) y el panel (`admin/`, `admin.js`) son páginas separadas y no se enlazan entre sí; comparten `comun.js` y `carta.js`.

La contraseña del panel no está escrita en el código, solo su huella, y al cambiarla vale en ese equipo. Es una barrera para la maqueta: al ser una página estática en un repositorio público, no protege datos reales. En el piloto la clave la debe revisar el servidor.

Es una página estática, sin instalación. Los pedidos se guardan solo en el navegador: el cliente y el panel se comunican en el mismo equipo. Para usarla entre teléfonos distintos hace falta una base de datos.

`qrcode.js` es qrcode-generator (MIT, Kazuhiko Arase). Tipografías Rye y Barlow Semi Condensed (SIL OFL).

Fotos de productos en `img/p/` y sonido de la puerta en `sonido/`: Wikimedia Commons, con autor y licencia en `creditos.html`.
