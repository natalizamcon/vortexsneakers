# VORTEX SNEAKERS — guía para Claude

Sistema de gestión y tienda en línea de VORTEX SNEAKERS (tenis usados, Cochabamba, Bolivia).
Dueños: dos socios (administradores). Roles: admin, vendedor, inventario. Clientes de la tienda: cuentas aparte.

## Cómo hablar con la dueña
- Siempre en **español**, con palabras simples, sin jerga técnica.
- Al terminar: decir qué cambió y los pasos exactos para actualizar (Supabase si hay SQL, y `git add . / git commit / git push`).
- Netlify cobra créditos por cada publicación: **juntar varios cambios** y pedir un solo `git push`.

## Tecnología (no cambiar)
- React + TypeScript + Vite + Tailwind. Iconos: lucide-react 0.383. Gráficos: recharts.
- Supabase (base de datos + Auth + Storage). Hosting: Netlify (`netlify.toml` redirige todo a `index.html`).
- Conexión en `src/config.ts` (URL y Publishable Key). **No subir ni sobrescribir ese archivo.**

## Reglas de seguridad y de Supabase (obligatorias)
- **Nunca** usar la service_role key en la app. Todo funciona con la Publishable Key + RLS.
- **No** usar Edge Functions, funciones serverless, la CLI de Supabase ni el Table Editor.
- Todo cambio de base de datos va en **un script SQL que la dueña pega una sola vez** en el SQL Editor.
  - Los scripts son **acumulativos e idempotentes** (se pueden correr varias veces): `create table if not exists`, `add column if not exists`, `create or replace function`, `drop policy if exists`…
  - Si cambia el tipo que devuelve una función, hacer `drop function if exists` antes.
  - Al final: `notify pgrst, 'reload schema';` y un `select` que muestre ✅ / ❌ en lenguaje simple.
  - El script completo está en `supabase/01_base_de_datos.sql` (instalación nueva). Cada actualización nueva se agrega también al final de ese archivo (antes de “Avisar a Supabase…”), y se crea un archivo `supabase/NN_actualizacion_*.sql` acumulado que reemplaza al anterior.
- Las acciones importantes son funciones `security definer` que validan el rol con `public._exigir(array[...])` y registran en auditoría con `public._audit(...)`.
- Cambios de estado de productos solo dentro de funciones con `set_config('vortex.interno','si', true)`.
- Registro de clientes: solo nombre, correo y contraseña (celular opcional, único solo si existe; se agrega en "Mi cuenta" con `cliente_cambiar_celular`).
- Los clientes de la tienda **no** tienen fila en `perfiles` y **no** pueden leer tablas internas; usan solo funciones públicas (`catalogo_publico`, `cliente_*`, `tienda_config`).
- Storage: carpeta pública `productos` (fotos, videos, QR en `qr/`), carpeta privada `comprobantes`. Los archivos no se pueden borrar con SQL: la app los borra (o se anotan en `archivos_por_borrar`).

## Estructura
- `src/App.tsx`: sesión (tienda / sistema / sin acceso), menú, ventanas (`modal.type`).
- `src/lib/data.ts`: carga de datos (`cargarTodo`) y todas las acciones (`crearAcciones`).
- `src/lib/utils.ts`: cálculos (métricas, ganancias, regalos), formatos, constantes.
- `src/pages/`: Dashboard, Inventory, Lots, Sales (reservas, ventas, pedidos), Clients, Finance, Admin (config, usuarios), Tienda (pública), Qr, Pagos (comprobantes), Orden (qué va primero en la tienda), Proveedor (lista de Digicorp, márgenes, fotos en grupo).
- `src/components/`: ui (Modal, Btn…), photos, recorte, videos, carrusel, mapa, search.
- `src/lib/atras.ts`: botón atrás del celular (una entrada del historial por paso, creada con un toque; nunca hacer `pushState` al retroceder, Chrome la ignora y se sale de la app). `src/lib/bloqueo.ts`: la página no se mueve con ventanas abiertas.

## Reglas de negocio clave
- Cada par es único (código V001…). Fardos/lotes con costo; ganancia líquida = ventas − costo (los regalos solo descuentan su costo).
- Tienda: sin reservas, **se lo lleva quien pague primero** (el par se aparta al subir el comprobante). Pago con QR + comprobante; el personal aprueba o rechaza (rechazo = pares vuelven al catálogo; al aprobar se registra la venta y se borra el comprobante).
- Tres formas de entrega en la tienda (`modo`): `cochabamba` = recoger en paquetería (lista configurable, ej. MARKET B, Av. Heroínas entre Ayacucho y Junín), `tienda` = recoger en nuestra tienda/domicilio (`configuracion.recojo_tienda`; la dirección exacta solo la ve el cliente que ya pagó; CI opcional; la venta queda como "Recojo en punto"), `envio` = encomienda a otro departamento. No hay envíos al extranjero.
- **Tecnología bajo pedido** (`productos.tipo = 'Tecnología'`, códigos T001…): no es única ni se bloquea; se compara por `prov_codigo`; precio = costo + margen, redondeado hacia arriba (lo calcula la base), salvo que tenga `precio_fijo` (puesto a mano), que manda siempre. En la app: `db.products` = solo tenis, `db.tec` = tecnología, `db.todos` = ambos. Carrito mixto = dos pedidos. No se aprueba el pago sin confirmar con el proveedor. El cliente nunca ve costo, margen ni código del proveedor.
- Orden de la tienda (`pages/Orden.tsx`): `configuracion.tienda_orden` (uuid[]) dice qué productos van primero; lo publica `tienda_config` como `orden`. `configuracion.tienda_vitrina` guarda el orden de las categorías y de los productos dentro de cada una; las reglas están en `lib/orden.ts`.
- Listas sin repetidos: `comparar` busca primero por código y luego por nombre (`src/lib/repetidos.ts`: marca, modelo, medidas y color). "igual" = se actualiza el que ya existe; "parecido" = entra apagado y no se guarda si no lo encienden.
- Características: se leen de `assets.descripcionExtendida` de Digicorp, se pasan a texto (nunca se muestra su HTML) y se guardan en `descripcion` después de una línea `Características`. `tec_aplicar`/`tec_guardar` cortan a 2000 letras: lo más largo se guarda con `descripcionLarga`.
- El aviso "Bajo pedido" es opcional por producto (`ver_bajo_pedido`, apagado por defecto): el cliente solo lo ve si está encendido; si no, ve "Entrega en X días hábiles". Portada de la tienda: solo "Lo que buscas, al mejor precio." y los 3 pasos. La primera foto lleva logo y, si su fondo es blanco, colores suaves de la marca (`components/marca.tsx`, solo visual: no cambia el archivo).
- Productos por link (Proveedor → Agregar por link): `netlify.toml` reenvía `/digicorp-producto/*` a la ficha pública de Digicorp (solo código, nombre, descripción y fotos). El precio y el stock no son públicos: los escribe el personal. No pedir ni guardar la cuenta de Digicorp.
- WhatsApp de contacto: 62035357. Textos de la tienda cortos.

## Antes de entregar
- Revisar que compile: `npx tsc --noEmit` y `npm run build`.
- Probar en tamaño celular (iPhone) además de computadora.
- Actualizar `LEEME_PRIMERO.md` con lo nuevo, en lenguaje simple.
