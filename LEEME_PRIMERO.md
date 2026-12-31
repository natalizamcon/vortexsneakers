# VORTEX SNEAKERS · Cómo dejar la aplicación funcionando

Esta carpeta tiene todo: la aplicación (sirve igual en computadora y en celular) y la base de datos.
Solo vas a usar tres cosas: **Supabase** (donde se guardan los datos), **GitHub** (donde se guarda el código) y **Netlify** (la página web pública).

Sigue los pasos en orden. No hace falta saber programar.

---

## Parte 1 · Supabase (la base de datos)

### 1. Crear el proyecto
1. Entra a **supabase.com** e inicia sesión.
2. Toca **New project**.
3. Ponle un nombre (por ejemplo `vortex-sneakers`), escribe una contraseña para la base de datos (guárdala) y en **Region** elige **South America (São Paulo)**.
4. Toca **Create new project** y espera un par de minutos.

### 2. Crear todas las tablas (un solo copiar y pegar)
1. En el menú de la izquierda entra a **SQL Editor**.
2. Toca **New query**.
3. Abre el archivo `supabase/01_base_de_datos.sql` de esta carpeta (con el Bloc de notas, por ejemplo), copia **todo** y pégalo.
4. Toca **Run**. Debe decir **Success**.

Esto crea todo lo necesario: inventario, lotes, clientes, reservas, ventas, pagos, gastos, agenda, permisos y la carpeta de fotos. También deja cargados tus dos fardos iniciales (Bs 1.800 y Bs 1.900, con Bs 300 de envío).

### 3. Revisar la carpeta de fotos
1. En el menú de la izquierda entra a **Storage**.
2. Debe aparecer una carpeta llamada **productos** marcada como **Public**.
3. **Solo si no aparece:** toca **New bucket**, escribe exactamente `productos`, activa **Public bucket** y toca **Save**.

### 4. Crear tu usuario administrador
1. En el menú de la izquierda entra a **Authentication** → **Users**.
2. Toca **Add user** → **Create new user**.
3. Escribe tu correo y la contraseña que quieras.
4. **Marca la casilla “Auto Confirm User”**.
5. Toca **Create user**.

### 5. Darle permisos de administrador
1. Vuelve a **SQL Editor** → **New query**.
2. Abre el archivo `supabase/02_administrador.sql`.
3. Cambia solo estas dos líneas:
   - `tu-correo@ejemplo.com` → el **mismo correo** del paso 4.
   - `Administrador` → tu nombre.
4. Copia todo, pégalo y toca **Run**. Debe decir **Success**.

### 6. Copiar los dos datos de conexión
1. Entra a **Project Settings** (el engranaje) → **API** (o **Data API** / **API Keys**).
2. Copia la **Project URL** (empieza con `https://` y termina en `.supabase.co`).
3. Copia la **Publishable key** (empieza con `sb_publishable_`). Si tu proyecto muestra la versión anterior, usa la clave **anon public**.

⚠️ **Nunca** uses la clave **secret** ni **service_role**.

---

## Parte 2 · Conectar la aplicación (dos variables)

Abre el archivo `src/config.ts` y reemplaza solo lo que está entre comillas:

```ts
export const SUPABASE_URL = "https://TU-PROYECTO.supabase.co";   // ← pega tu Project URL
export const SUPABASE_KEY = "PEGA-AQUI-TU-PUBLISHABLE-KEY";      // ← pega tu Publishable key
```

Guarda el archivo. Puedes hacerlo antes de subir la carpeta a GitHub, o después, directamente en GitHub (paso 8).

---

## Parte 3 · GitHub (guardar el código)

### 7. Subir la carpeta
1. Entra a **github.com** e inicia sesión.
2. Toca **New** (nuevo repositorio), ponle de nombre `vortex-sneakers`, elige **Private** y toca **Create repository**.
3. En la página que aparece, toca el enlace **uploading an existing file**.
4. Abre la carpeta `vortex-sneakers` en tu computadora, selecciona **todo su contenido** (no la carpeta, sino lo que hay dentro) y arrástralo a la página.
5. Abajo toca **Commit changes**.

### 8. (Si no lo hiciste antes) Pegar la URL y la clave en GitHub
1. En tu repositorio entra a `src` → `config.ts`.
2. Toca el lápiz ✏️ (Edit).
3. Pega tu URL y tu clave entre las comillas.
4. Toca **Commit changes**.

---

## Parte 4 · Netlify (publicar la página)

### 9. Conectar con GitHub
1. Entra a **netlify.com** e inicia sesión (puedes usar tu cuenta de GitHub).
2. Toca **Add new site** → **Import an existing project** → **GitHub**.
3. Autoriza el acceso y elige el repositorio `vortex-sneakers`.
4. No cambies nada: el archivo `netlify.toml` ya le indica a Netlify cómo construir la app.
5. Toca **Deploy**. En 1 o 2 minutos verás el enlace público (algo como `https://nombre.netlify.app`).

Cada vez que cambies algo en GitHub, Netlify vuelve a publicar solo.

### 10. Entrar
Abre el enlace de Netlify e inicia sesión con el correo y la contraseña del paso 4.

---

## Después de entrar

- **Crear cuentas para tu socio y empleados:** menú **Usuarios y permisos** → **Crear usuario**. Escribes nombre, correo, contraseña y rol (Administrador, Vendedor o Encargado de inventario). Queda listo al instante; no tienes que volver a Supabase.
- **Completar el proveedor inicial:** en **Compras y lotes**, toca el lápiz del proveedor para poner su nombre y número. Con el lápiz de cada fardo puedes corregir su fecha de compra.
- **Cargar los pares:** **Inventario** → **Nuevo par**, con las fotos tomadas desde el celular.
- **Instalar en el celular como una app:**
  - Android (Chrome): menú ⋮ → **Instalar aplicación** o **Agregar a pantalla principal**.
  - iPhone (Safari): botón Compartir → **Agregar a inicio**.
- **Reservas vencidas:** si una reserva vence y no tenía adelanto, el par vuelve solo a Disponibles. Si tenía adelanto, queda marcada en rojo para que ustedes decidan si la convierten en venta o la cancelan.
- **Avisos de la agenda:** toca la campana 🔔 y luego **Activar avisos en este dispositivo**. Los avisos llegan mientras la app está abierta.

## Si algo no funciona

| Lo que ves | Qué hacer |
|---|---|
| “Falta conectar la base de datos” | Revisa que pegaste bien la URL y la clave en `src/config.ts`. |
| “Correo o contraseña incorrectos” | Revisa el usuario en Supabase → Authentication → Users. |
| “Tu usuario todavía no tiene acceso” | Ejecuta `02_administrador.sql` con ese mismo correo. |
| “No se pudieron cargar los datos” | Ejecuta otra vez `01_base_de_datos.sql` (no borra nada). |
| Las fotos no suben | Revisa el paso 3: debe existir la carpeta `productos` marcada como pública. |

**Nota:** en el plan gratuito, Supabase pausa los proyectos que pasan 7 días sin uso. Si te ocurre, entra a supabase.com y toca **Restore project**; no se pierden datos.

## Tienda en línea (abierta al público)

- Quien abre la página **sin iniciar sesión ve el catálogo**: solo pares disponibles, con fotos, talla, cm, color, estado, descripción y precio. Nunca ve costos, fardos, lotes ni finanzas.
- Para **comprar**, el cliente crea su cuenta desde la misma tienda solo con **nombre, correo y contraseña**. El celular es opcional: lo puede agregar después en “Mi cuenta”. No hace falta configurar nada en Supabase.
- El cliente elige cómo recibirlo: **recoger en paquetería** (Cochabamba), **recoger en nuestra tienda** (Cochabamba) o **envío a otro departamento** por encomienda.
- El pedido **aparta los pares** por las horas configuradas y llega a **Reservas** marcado como “Tienda”, con botón de WhatsApp.
- El personal entra con su correo desde el botón **Ingresar** (o “¿Eres parte del equipo?” al pie de la tienda).
- Las cuentas de clientes **no tienen acceso** a ningún módulo interno: la base de datos se lo impide.
- Solo el personal puede instalar la app en el celular; a los clientes no se les ofrece.
- **Ver como cliente:** en el menú (o el ícono del ojo arriba a la derecha en la computadora) puedes ver la tienda tal cual la ve un cliente. Puedes navegar y armar un pedido de prueba, pero no se envía nada. Toca **Volver al sistema** para regresar.

## QR de pago

- En **Inventario → QR de pago** subes la imagen del QR de tu banco (desde la galería o con la cámara) y escribes su monto, por ejemplo Bs 180. Si el QR es de monto libre, deja el monto vacío.
- **QR automático:** cada par nuevo recibe solo el QR de su mismo precio; si no hay, el de monto libre. Si cambias el precio, cambia también su QR.
- **Compras de varios pares:** el cliente ve **Pagar todo con un QR** por el total. Se usa un QR con ese monto exacto o, si no hay, el de monto libre (el cliente escribe el total en su banco). Lo más práctico es subir un **QR de monto libre**.
- Al guardarlo se abre la lista de pares **ya marcados los que tienen ese mismo precio**: revisa y toca **Guardar**. Un mismo QR sirve para todos los pares que quieras.
- También puedes tocar **Seleccionar varios** en el inventario, marcar los pares y tocar **Asignar QR**.
- En la ficha de cada par ves su QR y puedes **Compartir** o **Cambiar**. Si el monto del QR no coincide con el precio del par, aparece un aviso.
- El cliente ve el botón **Pagar con QR** en “Mis pedidos” mientras el par está apartado o le falta pagar. Cuando el pago está completo, el QR ya no se muestra.
- Los QR se guardan en la misma carpeta de fotos `productos` (no hay que crear otra).

## Pago con comprobante y seguimiento del envío

1. El cliente toca **Comprar** y pasa directo a pagar en **Mis pedidos**. **No se aparta nada:** los pares siguen en el catálogo y se los lleva quien pague primero.
2. Paga con el QR y sube su comprobante (si pagó varios pares con QR distintos, sube uno por cada pago, hasta 6; y si le faltó uno, puede agregarlo mientras está en revisión). En ese momento los pares se apartan para él (si nadie pagó antes) y el pedido queda **En revisión**.
3. En **Reservas** aparece “comprobantes de pago por revisar”. Al tocarlo ven el comprobante, el pedido, quién recoge y su CI.
4. **Aprobar pago**: escribes cuánto llegó y la fecha en que lo envías o lo dejas en la paquetería. Se registra la venta pagada, los pares pasan al historial y **la foto del comprobante se borra**.
5. **Rechazar**: escribes el motivo; el pedido se cancela y **los pares vuelven al catálogo**.
6. El cliente ve el seguimiento: Pedido recibido → Pago → Preparando → Enviado (o En la paquetería) → Entregado, y su WhatsApp de contacto.
- En **Configuración → Tienda en línea** está el **WhatsApp de contacto** (62035357) y los datos de la **paquetería en Cochabamba**.
- Los comprobantes se guardan en una carpeta **privada** llamada `comprobantes`.

## Videos de los pares

- Al crear o editar un par, y en la ficha de cada par, tienes **Grabar video** y **Subir video**.
- **Grabar video** abre la cámara dentro de la app (hasta 1 minuto). Puedes cambiar de cámara, activar el sonido, revisar el video y repetirlo antes de usarlo.
- **Subir video** toma uno de tu galería. Si pesa más de 48 MB, la app lo hace más liviano antes de subirlo (tarda lo mismo que dura el video y queda sin sonido). Videos de hasta 3 minutos.
- Los clientes ven los videos en la tienda: en el catálogo aparece la etiqueta **Video** y en el detalle del par el botón **Ver video**.

## Tienda: Lo compro y carrito

- Cada par tiene dos botones: **Lo compro** (compra solo ese par, directo) y **Añadir al carrito** (para juntar varios y comprarlos juntos).
- Al comprar se muestra el WhatsApp de contacto por si el cliente tiene dudas.
- Entregas: **paquetería en Cochabamba**, **recojo en nuestra tienda** o **encomienda a otro departamento de Bolivia** (no al extranjero).

## Botón atrás y fotos

- En el celular, el botón **atrás** cierra la ventana abierta o vuelve a la página anterior; en la página de inicio hay que presionarlo dos veces seguidas para salir.
- Al subir fotos se abre **Ajustar foto**: elige la forma (cuadrada, vertical, horizontal u original), acerca con los dedos o la barra, mueve la foto dentro del marco y gírala. Para las fotos **ya subidas**, abre la ficha del par y toca **Ajustar tamaño de esta foto** o **Ajustar todas** (te las muestra una por una; “Usar sin recortar” deja esa como está).

## Pares duplicados

- Al guardar un par nuevo con video, la app revisa el video **antes** de guardar: si el video no sirve, no se guarda nada y puedes corregirlo.
- Si el par se guardó pero un video no se pudo subir, te lo dice: agrega el video desde la ficha del par, **no vuelvas a crear el par**.
- Mientras se guarda no se puede cerrar la ventana, y un doble toque ya no guarda dos veces.
- Si registras un par igual a otro del mismo fardo registrado ese día, la app te pregunta si de verdad es otro par.
- La tienda busca también por **cm** (ej.: “27”, “27,5 cm”, “27cm”) y por talla (“talla 42”).

## Tienda en el celular

- Las fotos se deslizan con el dedo (carrusel con puntitos), en el catálogo y en el detalle del par.
- Con una ventana abierta, la página de atrás ya no se mueve. La ventana se cierra deslizándola hacia abajo desde su barra de arriba (sin recargar la página).
- Al escribir, la ventana se acomoda arriba del teclado.
- El logo lleva al inicio del catálogo.
- Las fotos se pueden ajustar las veces que quieras: siempre se parte de la foto original, sin perder calidad.
- En “Imagen para redes” eliges qué foto usar (empieza con la que estabas viendo en la ficha).
- Tarjetas más compactas: en el celular se ven dos filas completas. **Lo compro** y el botón del carrito (+🛍) van lado a lado.
- Filtros **Talla** y **Medida (cm)** como listas desplazables, y arriba el aviso “Las tallas varían según la marca: guíate por los cm”.
- **Subir varios QR a la vez:** en Inventario → QR de pago → “Subir QR (uno o varios)”. Cada QR se ve en grande (tócalo para ampliarlo y leer el monto) y tiene su propio campo de monto. Al guardar, cada QR se pone solo en los pares de su precio que no tienen QR.
- **Editar varios QR a la vez:** en QR de pago → “Editar varios”. Cada QR se muestra con su imagen completa (también el monto de abajo) y su campo de monto; cambias los que quieras y guardas todo junto. Si cambias el monto, el QR pasa a los pares de ese precio.

## Paqueterías con mapa

- En **Configuración → Tienda en línea → 1. Recoger en paquetería** está **MARKET B (Av. Heroínas entre Ayacucho y Junín)**. Toca **Editar** para cambiar nombre, dirección y mapa; **Agregar paquetería** para sumar otras; y el interruptor **Mostrar en la tienda** para ocultarlas.
- Ubicación: pega el enlace de Google Maps (Compartir → Copiar enlace) o, si estás en la paquetería, toca **Estoy en la paquetería: usar mi ubicación**.
- Al comprar con “Recoger en paquetería”, el cliente ve el nombre, la dirección, el **mapa** y el botón **Abrir en Maps**. Si hay varias, elige una. En “Mis pedidos” ve “Dónde recoger”.

## Tres formas de recibir el pedido (versión 02/12)

Primero pega en Supabase el archivo `supabase/16_actualizacion_recojo_tienda.sql` (SQL Editor → New query → pegar todo → Run). Debe decir ✅.

1. **Recoger en paquetería**: MARKET B y las que agregues (nombre, dirección en palabras y ubicación en Google Maps).
2. **Recoger en nuestra tienda** (tu domicilio): sin costo de envío. Para activarla:
   - Ve a **Configuración → Tienda en línea → 2. Recoger en nuestra tienda**.
   - Llena: el **nombre** que ve el cliente, la **zona** (esta sí la ve todo el mundo, ej.: “Zona Sarco”), la **dirección exacta**, las **indicaciones** (horario, avisar antes por WhatsApp) y la ubicación en Maps (o toca **Estoy en la tienda: usar mi ubicación**).
   - Prende el interruptor (**Visible**) y toca **Guardar**.
   - **Por seguridad**, la dirección exacta y el mapa solo los ve el cliente **después de subir su comprobante** de pago, en “Mis pedidos”. Antes de pagar solo ve la zona.
   - Para recoger en la tienda el carnet (CI) es opcional.
3. **Envío a otro departamento**: igual que antes (los lugares están en **Destinos de encomienda**).

Cuando apruebas el pago de un pedido con recojo en tienda, la venta queda como **Recojo** (no aparece en la agenda de envíos). Cuando el cliente lo recoja, márcalo como **Entregado**.

## Tienda renovada (versión 02/12)

- Arriba se explica en 3 pasos cómo comprar: **Elige tu par → Paga con QR → Recíbelo**.
- Las **tallas** son botones que se tocan (se deslizan en el celular). Debajo: medida en cm, para quién y orden. Si filtras, ves cuántos pares hay y un botón **Limpiar**.
- Cada tarjeta muestra primero el **precio**, luego el modelo y etiquetas de **talla** y **cm**.
- Al comprar hay **3 pasos numerados**: 1. Tus pares · 2. ¿Cómo lo recibes? · 3. ¿Quién lo recoge?. El total y el botón **Comprar** quedan siempre abajo, y si falta algo se dice qué falta. La tienda recuerda la última forma de entrega que eligió el cliente.
- En **Mis pedidos**, si falta pagar se ve un aviso y los pasos **1. Paga con QR** y **2. Sube tu comprobante**. El botón **Mis pedidos** ahora está siempre arriba (también en el celular).
- En el menú del sistema y en Configuración se ve la **versión de la app**: así sabes si el celular ya tiene la última.

## Carrito más claro y registro fácil (versión 03/12)

Primero pega en Supabase el archivo `supabase/17_actualizacion_registro_facil.sql` (SQL Editor → New query → pegar todo → Run). Debe decir ✅.

- **En el celular entran 2 pares por fila.** Antes la fila de tallas empujaba la página y se veía un par y medio.
- **Botón del carrito con palabras.** Cada tarjeta tiene **Lo compro** y debajo **Añadir al carrito**. Al tocarlo, la foto del tenis **vuela hasta la bolsa de arriba**, la bolsa “late” y aparece el aviso “Listo, está en tu carrito”. El botón cambia a **✓ En tu carrito** (si lo tocas otra vez, se quita).
- **Registro en 3 datos:** nombre, correo y contraseña. Sin celular ni ciudad. La pestaña **Soy nuevo** sale primero.
- El cliente puede agregar su **celular (opcional)** en **Mi cuenta**. Los clientes que no lo pongan no tendrán botón de WhatsApp en el sistema: los ves por su correo.
- **Foto del detalle fija:** al abrir un tenis, la foto grande se ve **entera y quieta** (ya no queda a medio deslizar). Para ver las otras fotos: flechas a los lados, pasar el dedo o tocar las miniaturas. Abajo dice qué foto es (ej.: 2 / 5). Tocar la foto la amplía.

## Tecnología bajo pedido (versión 30/12)

Primero pega en Supabase el archivo `supabase/22_actualizacion_orden_categorias.sql` (SQL Editor → New query → pegar todo → Run). Debe decir ✅. Incluye todo lo anterior.

**Agregar productos por link (menú → Proveedor → Agregar por link):**
1. Copia el link del producto en digicorp.com.bo y pégalo. Pueden ser varios, uno por línea.
2. Toca **Buscar productos**: se traen el código, el nombre, la descripción y las fotos.
3. Escribe el **precio del proveedor** que ves con tu cuenta de Digicorp y revisa que haya stock en Cochabamba. El link no trae esos dos datos.
4. Toca **Agregar a la tienda**.

- Para cambiar el precio de un producto que ya tienes, toca su nombre en la lista o pega otra vez su link.
- **Cambiar tu precio de venta:** escríbelo en **Tu precio**, antes de subir el producto o cuando ya está en la tienda (y toca **Aplicar cambios a la tienda**). Dice “A mano” y no se mueve aunque cambie el margen o el precio de Digicorp. La flecha ↺ vuelve al automático.
- Si Digicorp sube o baja, escribe el precio nuevo en la columna **Proveedor**.
- Los pedidos ya hechos conservan el precio con el que se pidieron.
- Si se agota, toca su nombre y activa **Agotado en el proveedor**: se oculta de la tienda.

**Cargar productos con una lista (menú → Proveedor):**
1. Toca **Subir lista del proveedor** y elige tu Excel (.xlsx) o CSV.
2. Revisa las columnas. En stock marca **CB Pacata** y **CB Hipódromo**: se suman. Si dan 0, el producto queda agotado y se oculta.
3. Pon el margen general arriba. Si un producto necesita otro margen, escríbelo en su fila (la flecha ↺ vuelve al general).
4. Elige con el interruptor qué se ve en la tienda.
5. Toca **Aplicar cambios a la tienda**. Antes de eso no cambia nada.

- Los productos se reconocen por el **código del proveedor**. El nombre que tú corrijas no se pisa.
- Si un producto tuyo no viene en la lista, sale como “No vino en la lista” y **no se oculta solo**.
- Los productos nuevos agotados o sin precio no se guardan.
- Las fotos de los enlaces se copian solas, solo a productos sin fotos (hasta 8). Al final ves cuáles no se pudieron copiar.
- **Aviso “Bajo pedido”:** cada producto tiene el botón **Bajo pedido: oculto / se ve**. Al principio está oculto en todos. Tócalo donde quieras que el cliente lo vea y aplica los cambios. Oculto, el cliente ve solo “Entrega en X días hábiles” al abrir el producto.
- **Mínimo 3 fotos:** si un producto entra con pocas, la app busca las demás en Digicorp (hasta 8). Para los que ya tienes, toca **Completar fotos** en Proveedor. Si no llega a 3, te dice cuáles son para que las subas tú.
- **Reemplazar fotos al subir la lista:** si un producto de la lista tiene menos de 3 fotos, sale la casilla **Reemplazar las fotos** (ya marcada). Sube el juego completo y quita las viejas. Si no quieres cambiarlas, desmárcala antes de aplicar.
- **Categorías:** en Proveedor toca **Categorías** para agregar o quitar las que quieras (solo administradores). También puedes crear una al elegir la de un producto: **+ Nueva categoría…**
- **Botón atrás:** retrocede un paso a la vez y vuelve al mismo lugar donde estabas (sección, filtros y altura). Para salir de la app hay que presionarlo dos veces en el inicio.
- **Videos de tecnología:** en Proveedor toca **+ Video** en el producto, o ábrelo para grabar uno, verlo o eliminarlo. Los que pesan mucho se reducen solos.
- **Orden de la tienda:** en el menú, **Orden de la tienda** (solo administradores), elige qué productos van primero y en qué lugar. En **Por categorías** acomodas las categorías y los productos dentro de cada una.
- **Eliminar categorías:** en **Categorías**, toca el tacho. Los productos no se borran: eliges a qué categoría pasan.
- **Listas sin repetidos:** al subir una lista, lo que ya tienes se reconoce por el código o por el nombre, y solo se actualiza su precio y stock. Lo que se parece pero no es seguro entra apagado, para que decidas.
- **Quitar repetidos:** si hay productos repetidos, sale un aviso rojo en Proveedor. Revisa la lista, elige con qué precio se quedan y quítalos todos juntos.
- **Características completas:** los productos nuevos traen solos la información detallada de Digicorp. Para los que ya tienes, toca **Actualizar información** en Proveedor. Tu descripción se queda arriba y el cliente abre el resto con **Ver características**.
- **+ Fotos en cada producto:** en su misma fila ves cuántas tiene y subes las que quieras, sin cambiarles el nombre. El filtro **Faltan fotos** muestra solo los que no llegan a 3.
- **Buscar en Digicorp:** si el código de tu lista no es el verdadero, busca el producto por nombre y tócalo: se corrige el código y se traen sus fotos. Usa ese mismo código en tu lista, porque con otro código entra como producto nuevo.
- **Subir fotos en grupo:** arrastra muchas fotos con el código como nombre: `TF-T23-YW.jpg`, `TF-T23-YW-2.jpg`.
- Toca el nombre de un producto para cambiar sus datos o fotos.

**Configuración → Tecnología bajo pedido:** margen general, redondeo (Bs 1, 5 o 10), días de entrega y categorías.

**Pedidos de tecnología:**
1. El cliente paga y sube su comprobante. El producto sigue en la tienda.
2. Confirma con el proveedor y marca **Ya confirmé con el proveedor que lo tiene**. Recién ahí puedes aprobar.
3. Si no hay, recházalo con **El proveedor ya no lo tiene**: el cliente ve que le devuelves el dinero. La devolución la haces tú desde tu banco.
4. Al comprarlo, pasa el pedido a **En camino del proveedor**. Cuando te llegue, a **Preparando**.

Si alguien compra tenis y tecnología juntos, se hacen **dos pedidos**, con un pago cada uno.

**Consejo:** ten un QR de **monto libre** en “QR de pago”. Sirve para la tecnología, porque sus precios cambian.

**Logo y fondo en las fotos:** en la tienda, la primera foto de cada producto (tenis y tecnología) lleva el logo de VORTEX. Si la foto tiene fondo blanco, se le pone un fondo suave con los colores de la marca. Es automático y no cambia tus fotos guardadas.
