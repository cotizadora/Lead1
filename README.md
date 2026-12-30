# Entre Cristales: comanda por QR

Carta y comanda del restobar Entre Cristales. El cliente escanea el QR de su mesa, elige productos y envía el pedido; el panel del local muestra todas las mesas a la vez. No incluye pago en línea.

- `#/mesa/7`: vista del cliente (mesas 1 a 24)
- `admin/`: panel del local, con contraseña: mesas por atender, servidas y libres, avisos de voz, productos y stock, QR por mesa y reinicio de mesas. Se instala como app (`admin/manifest.webmanifest`, `admin/sw.js`); la página del cliente nunca ofrece instalarse
- `garzon/`: app del garzón, instalable. Cada día escanea el QR del turno que abre el administrador, ve solo las mesas que le asignó el panel, marca la entrega, corrige etapas y registra el pago
- `prueba/`: página suelta para probar con tres teléfonos; no se enlaza desde la carta ni el panel
- `qr-mesas.pdf`: las 24 tarjetas para imprimir, 4 por hoja

El cliente (`index.html`, `cliente.js`) y el panel (`admin/`, `admin.js`) son páginas separadas y no se enlazan entre sí; comparten `comun.js` y `carta.js`.

Los pedidos, la carta, las fotos y la contraseña viven en una base de datos Supabase (`base-de-datos/`, los archivos se aplican en orden). Las tablas están en un esquema privado: la página solo puede llamar a funciones que revisan cada dato. El precio sale siempre de la carta guardada, y la contraseña se guarda cifrada y se revisa en el servidor. La llave que aparece en `comun.js` es pública por diseño.

Al tocar "Agregar", lo elegido aparece en el panel como "Eligiendo, aún no piden", sin reloj ni voz (`base-de-datos/002-eligiendo.sql`). Al tocar "Pedir ahora", la mesa pasa a "Por atender" y empieza a correr el tiempo.

Al pedir, el cliente ve abajo una línea de tiempo (`seguimiento.js`) que avanza sola con la etapa que marca el local: recibido, preparando, en camino y entregado. Diez minutos después de la entrega se guarda. El cliente no tiene botón para llamar a quien atiende.

Garzones, asignación de mesas y pagos están en `base-de-datos/003-garzones-y-pagos.sql` y `equipo.js`. El porcentaje de cada garzón son sus entregas sobre el total desde que abrió el turno o desde el último reinicio de mesas. La propina parte en 10 % y se redondea a la decena. No hay cobro en línea: solo se anota cómo pagaron. En Pagos y propinas se junta el total y se ve el reparto en partes iguales o según las cuentas cobradas por cada uno; es un cálculo en pantalla, no mueve dinero.

En Garzones, el QR del turno aparece listo al entrar, salvo que queden pagos del turno anterior por revisar; en ese caso se abre con un botón. También se puede enviar el acceso por WhatsApp. Si la cámara en vivo no abre, el garzón toma una foto del QR (`base-de-datos/004-turno-del-dia.sql`). Autoriza hasta las 8:00 de la mañana siguiente, para no cortar la noche. Al sacar a alguien del turno el QR cambia solo.

El panel consulta cada 1,5 segundos y el cliente cada 5. Si se corta la conexión, ambos lo avisan. Al liberar o reiniciar mesas, las ventas quedan guardadas como cerradas.

`qrcode.js` es qrcode-generator (MIT, Kazuhiko Arase). `jsqr.js` es jsQR 1.4.0 (Apache 2.0, `jsqr.LICENSE`). Tipografías Rye y Barlow Semi Condensed (SIL OFL).

Fotos de productos en `img/p/` y sonido de la puerta en `sonido/`: Wikimedia Commons, con autor y licencia en `creditos.html`.

Parte sin pedidos. En el panel, "Reiniciar mesas" las deja libres y también permite cargar pedidos de ejemplo.
