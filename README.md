# Entre Cristales: comanda por QR

Carta y comanda del restobar Entre Cristales. El cliente escanea el QR de su mesa, elige productos y envía el pedido; el panel del local muestra todas las mesas a la vez. No incluye pago en línea.

- `#/mesa/7`: vista del cliente (mesas 1 a 24)
- `admin/`: panel del local, con contraseña: mesas por atender, servidas y libres, avisos de voz, productos y stock, QR por mesa y reinicio de mesas. Se instala como app (`admin/manifest.webmanifest`, `admin/sw.js`); la página del cliente nunca ofrece instalarse
- `qr-mesas.pdf`: las 24 tarjetas para imprimir, 4 por hoja

El cliente (`index.html`, `cliente.js`) y el panel (`admin/`, `admin.js`) son páginas separadas y no se enlazan entre sí; comparten `comun.js` y `carta.js`.

Los pedidos, la carta, las fotos y la contraseña viven en una base de datos Supabase (`base-de-datos/`, los archivos se aplican en orden). Las tablas están en un esquema privado: la página solo puede llamar a funciones que revisan cada dato. El precio sale siempre de la carta guardada, y la contraseña se guarda cifrada y se revisa en el servidor. La llave que aparece en `comun.js` es pública por diseño.

Al tocar "Agregar", lo elegido aparece en el panel como "Eligiendo, aún no piden", sin reloj ni voz (`base-de-datos/002-eligiendo.sql`). Al tocar "Pedir ahora", la mesa pasa a "Por atender" y empieza a correr el tiempo.

El panel consulta cada 1,5 segundos y el cliente cada 5. Si se corta la conexión, ambos lo avisan. Al liberar o reiniciar mesas, las ventas quedan guardadas como cerradas.

`qrcode.js` es qrcode-generator (MIT, Kazuhiko Arase). Tipografías Rye y Barlow Semi Condensed (SIL OFL).

Fotos de productos en `img/p/` y sonido de la puerta en `sonido/`: Wikimedia Commons, con autor y licencia en `creditos.html`.

Parte sin pedidos. En el panel, "Reiniciar mesas" las deja libres y también permite cargar pedidos de ejemplo.
