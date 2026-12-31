// Carga los datos de Supabase y los convierte al formato que usan las pantallas.
// Las acciones llaman a las operaciones seguras de la base de datos.
import { supabase, fotoUrl, mensajeError, comprimirImagen, BUCKET, BUCKET_COMPROBANTES } from "./supabase";
import { prepararVideo, MAX_MB } from "../components/videos";
import { leerLink, conCaracteristicas, huella, mismaFoto, FOTOS_MINIMO, FOTOS_MAXIMO } from "./proveedor";
import { ROLES, colorHex, isoLocal, addDays, TODAY, bs, fdate } from "./utils";

const num = (v) => Number(v) || 0;

/** Lee una tabla completa (Supabase entrega de a 1000 filas) */
async function leerTodo(tabla: string, orden = "creado_en") {
  const filas = [];
  const paso = 1000;
  for (let desde = 0; ; desde += paso) {
    const { data, error } = await supabase.from(tabla).select("*").order(orden, { ascending: true }).range(desde, desde + paso - 1);
    if (error) throw error;
    filas.push(...(data || []));
    if (!data || data.length < paso) break;
  }
  return filas;
}

export const DB_VACIA = {
  users: [], providers: [], lots: [], products: [], tec: [], todos: [], clients: [], reservations: [], sales: [], payments: [], qrs: [], comprobantes: [],
  expenses: [], otherIncome: [], events: [], audit: [],
  config: { canales: [], metodos: [], destinos: [], vigenciaHoras: 48, diasBajaRotacion: 30, whatsapp: "", paqueteria: "", paqueterias: [], recojoTienda: null, tecMargen: 25, tecRedondeo: 10, tecDias: 3, tecSubcategorias: [], tecActualizado: null },
};

export async function cargarTodo(esAdmin: boolean) {
  const [perfiles, cfg, proveedores, lotes, productos, fotos, clientes, reservas, ventas, items, pagos, gastos, otros, eventos, auditoria, qrs, comprobantes, videos] = await Promise.all([
    leerTodo("perfiles"),
    supabase.from("configuracion").select("*").eq("id", 1).maybeSingle(),
    leerTodo("proveedores"),
    leerTodo("lotes", "id"),
    leerTodo("productos", "codigo"),
    leerTodo("producto_fotos", "orden"),
    leerTodo("clientes"),
    leerTodo("reservas"),
    leerTodo("ventas"),
    leerTodo("venta_items", "id"),
    leerTodo("pagos"),
    esAdmin ? leerTodo("gastos") : Promise.resolve([]),
    esAdmin ? leerTodo("otros_ingresos") : Promise.resolve([]),
    leerTodo("eventos", "fecha"),
    esAdmin ? supabase.from("auditoria").select("*").order("ts", { ascending: false }).limit(800) : Promise.resolve({ data: [] }),
    // QR de pago (si la base todavía no tiene esta tabla, la app sigue funcionando sin ellos)
    leerTodo("qr_pagos", "creado_en").catch(() => []),
    leerTodo("comprobantes", "creado_en").catch(() => []),
    leerTodo("producto_videos", "creado_en").catch(() => []),
  ]);
  if (cfg.error) throw cfg.error;
  if ((auditoria as any).error) throw (auditoria as any).error;

  const fotosPor = {};
  fotos.forEach((f) => { (fotosPor[f.producto_id] = fotosPor[f.producto_id] || []).push({ id: f.id, ruta: f.ruta, url: fotoUrl(f.ruta), orden: f.orden, original: f.original || "", urlOriginal: f.original ? fotoUrl(f.original) : "" }); });
  const videosPor = {};
  (videos as any[]).forEach((v) => { (videosPor[v.producto_id] = videosPor[v.producto_id] || []).push({ id: v.id, ruta: v.ruta, url: fotoUrl(v.ruta), portada: v.portada || "", portadaUrl: v.portada ? fotoUrl(v.portada) : "", duracion: v.duracion == null ? null : num(v.duracion) }); });
  const itemsPor = {};
  items.forEach((i) => { (itemsPor[i.venta_id] = itemsPor[i.venta_id] || []).push({ id: i.id, productId: i.producto_id, precio: num(i.precio), costo: num(i.costo), activo: i.activo, bajoPedido: !!i.bajo_pedido, precioLista: i.precio_lista == null ? null : num(i.precio_lista) }); });

  const c = cfg.data || {};
  // "products" son solo los tenis (como siempre); la tecnología va aparte en "tec" y "todos" junta ambos para buscar
  const todos = productos.map((p) => {
      const ph = (fotosPor[p.id] || []).sort((a, b) => a.orden - b.orden);
      return {
        id: p.id, codigo: p.codigo, lote: p.lote_id, marca: p.marca, modelo: p.modelo, origen: p.origen, categoria: p.categoria,
        talla: num(p.talla), cm: p.cm == null ? null : num(p.cm), color: p.color, hex: colorHex(p.color), estadoFisico: p.estado_fisico, descripcion: p.descripcion || "", obs: p.obs || "",
        photos: ph, fotos: ph.length, videos: videosPor[p.id] || [], fechaIngreso: p.fecha_ingreso, creado: p.creado_en, costoCompra: num(p.costo_compra), costoTransporte: num(p.costo_transporte),
        precio: num(p.precio), estado: p.estado, socio: p.creado_por,
        bajaMotivo: p.baja_motivo || "", bajaEn: p.baja_en || null, bajaPor: p.baja_por || null, qrId: p.qr_id || null,
        esTec: p.tipo === "Tecnología", subcategoria: p.subcategoria || "", provCodigo: p.prov_codigo || "", provPrecio: num(p.prov_precio), margen: p.margen == null ? null : num(p.margen), aviso: !!p.ver_bajo_pedido, precioFijo: p.precio_fijo == null ? null : num(p.precio_fijo),
        diasEntrega: p.dias_entrega == null ? null : num(p.dias_entrega), enTienda: p.en_tienda !== false, agotado: !!p.agotado,
      };
    });
  return {
    comprobantes: (comprobantes as any[]).map((c) => ({ id: c.id, pedido: c.pedido_web, clienteId: c.cliente_id, ruta: c.ruta || "", archivos: (c.archivos && c.archivos.length ? c.archivos : c.ruta ? [c.ruta] : []), monto: c.monto == null ? null : num(c.monto), estado: c.estado, provConfirmado: !!c.prov_confirmado, motivo: c.motivo || "", ventaId: c.venta_id, creado: c.creado_en, revisadoPor: c.revisado_por, revisadoEn: c.revisado_en })),
    qrs: (qrs as any[]).map((q) => ({ id: q.id, nombre: q.nombre, monto: q.monto == null ? null : num(q.monto), ruta: q.ruta, url: fotoUrl(q.ruta), creado: q.creado_en })),
    users: perfiles.map((u) => ({ id: u.id, nombre: u.nombre || u.email, email: u.email, rolKey: u.rol, rol: ROLES[u.rol] || u.rol, activo: u.activo, estado: u.activo ? "Activo" : "Sin acceso" })),
    providers: proveedores.map((p) => ({ id: p.id, nombre: p.nombre, telefono: p.telefono || "", desde: isoLocal(new Date(p.creado_en)) })),
    lots: lotes.map((l) => ({ id: l.id, nombre: l.nombre, proveedorId: l.proveedor_id, fecha: l.fecha, origen: l.origen, pares: num(l.pares), compra: num(l.costo_compra), transporte: num(l.costo_transporte), otros: num(l.otros_gastos), socio: l.creado_por, obs: l.obs || "" })),
    products: todos.filter((p) => !p.esTec), tec: todos.filter((p) => p.esTec), todos,
    clients: clientes.map((x) => ({ id: x.id, nombre: x.nombre, telefono: x.telefono, zona: x.zona || "", direccion: x.direccion || "", obs: x.obs || "", fechaRegistro: isoLocal(new Date(x.creado_en)), cuentaWeb: !!x.usuario_id, email: x.email || "" })),
    reservations: reservas.map((r) => ({ id: r.id, productId: r.producto_id, clienteId: r.cliente_id, creado: r.creado_en, vence: r.vence, socio: r.creado_por, canal: r.canal, adelanto: num(r.adelanto), estado: r.estado, obs: r.obs || "", envio: r.envio || {}, ventaId: r.venta_id, web: !!r.web, tipoWeb: r.tipo_web || "", pedidoWeb: r.pedido_web || "", bajoPedido: !!r.bajo_pedido, precio: r.precio == null ? null : num(r.precio) })),
    sales: ventas.map((s) => {
      const e = s.entrega || {};
      return {
        id: s.id, fecha: s.fecha, clienteId: s.cliente_id, canal: s.canal, socio: s.creado_por, estado: s.estado, obs: s.motivo || s.obs || "",
        items: itemsPor[s.id] || [], pedido: s.pedido, regalo: !!s.regalo, bajoPedido: !!s.bajo_pedido,
        entrega: { tipo: e.tipo || "Recojo en punto", costo: num(e.costo), pagaCliente: !!e.pagaCliente, direccion: e.direccion || "", destino: e.destino || "", transportista: e.transportista || "", fechaEstimada: e.fechaEstimada || s.fecha },
      };
    }),
    payments: pagos.map((p) => ({ id: p.id, ventaId: p.venta_id, reservaId: p.reserva_id, fecha: p.fecha, monto: num(p.monto), metodo: p.metodo, socio: p.creado_por, anulado: p.anulado })),
    expenses: gastos.map((g) => ({ id: g.id, fecha: g.fecha, concepto: g.concepto, categoria: g.categoria, monto: num(g.monto), metodo: g.metodo, socio: g.creado_por, obs: g.obs || "", anulado: g.anulado, ventaId: g.venta_id })),
    otherIncome: otros.map((o) => ({ id: o.id, fecha: o.fecha, concepto: o.concepto, monto: num(o.monto), metodo: o.metodo, socio: o.creado_por })),
    events: eventos.map((e) => ({ id: e.id, titulo: e.titulo, tipo: e.tipo, fecha: e.fecha, hora: String(e.hora || "09:00").slice(0, 5), recordatorio: num(e.recordatorio), notas: e.notas || "", hecho: e.hecho, socio: e.creado_por })),
    audit: ((auditoria as any).data || []).map((a) => ({ id: a.id, ts: a.ts, user: a.usuario, accion: a.accion, entidad: a.entidad, detalle: a.detalle })),
    config: {
      canales: c.canales || [], metodos: c.metodos || [], destinos: c.destinos || [],
      vigenciaHoras: c.vigencia_horas || 48, diasBajaRotacion: c.dias_baja_rotacion || 30,
      whatsapp: c.whatsapp || "", paqueteria: c.paqueteria_cbba || "", paqueterias: Array.isArray(c.paqueterias) ? c.paqueterias : [],
      recojoTienda: c.recojo_tienda && typeof c.recojo_tienda === "object" ? c.recojo_tienda : null,
      tecMargen: c.tec_margen == null ? 25 : num(c.tec_margen), tecRedondeo: num(c.tec_redondeo) || 10, tecDias: num(c.tec_dias) || 3,
      tecSubcategorias: Array.isArray(c.tec_subcategorias) ? c.tec_subcategorias : [], tecActualizado: c.tec_actualizado || null,
      tiendaOrden: Array.isArray(c.tienda_orden) ? c.tienda_orden : null, // null = falta pegar la actualización 21
      vitrina: c.tienda_vitrina || null, // null = falta pegar la actualización 22
    },
  };
}

/** Acciones del negocio. Cada una devuelve algo "verdadero" si salió bien. */
export function crearAcciones({ db, me, recargar, toast }) {
  const fallo = (e) => { toast(mensajeError(e), "err"); return null; };
  const auditar = (accion, entidad, detalle) => { supabase.rpc("auditar", { p_accion: accion, p_entidad: entidad || "", p_detalle: detalle || "" }).then(() => {}, () => {}); };
  const rpc = async (fn, args, ok?) => {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) return fallo(error);
    if (ok) toast(typeof ok === "function" ? ok(data) : ok);
    await recargar();
    return data ?? true;
  };
  const prod = (id) => db.todos.find((p) => p.id === id);

  async function subirFotos(productId, files, desde = 0) {
    let n = 0;
    for (let i = 0; i < files.length; i++) {
      const blob = await comprimirImagen(files[i]);
      const ruta = `${productId}/${Date.now()}-${i}.jpg`;
      const up = await supabase.storage.from(BUCKET).upload(ruta, blob, { contentType: "image/jpeg", upsert: false });
      if (up.error) { fallo(up.error); break; }
      const ins = await supabase.from("producto_fotos").insert({ producto_id: productId, ruta, orden: desde + i });
      if (ins.error) { fallo(ins.error); break; }
      n++;
    }
    return n;
  }

  // Guarda una foto en Storage y la pone en el producto. Devuelve "" si salió bien o el motivo si no.
  async function guardarFoto(productId, archivo: Blob, orden): Promise<string> {
    try { const b = await (window as any).createImageBitmap(archivo); b.close?.(); } catch { return "no es una imagen que se pueda abrir"; }
    const blob = await comprimirImagen(archivo as File);
    const ruta = `${productId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
    const up = await supabase.storage.from(BUCKET).upload(ruta, blob, { contentType: "image/jpeg", upsert: false });
    if (up.error) return "no se pudo subir";
    const ins = await supabase.from("producto_fotos").insert({ producto_id: productId, ruta, orden });
    if (ins.error) { await supabase.storage.from(BUCKET).remove([ruta]); return mensajeError(ins.error); }
    return "";
  }
  // Copia una foto desde un enlace (por ejemplo, la web del proveedor).
  // Si se le pasan las huellas de las fotos que ya hay, no repite ninguna (devuelve "repetida").
  async function copiarFoto(productId, url: string, orden, huellas = null): Promise<string> {
    const corte = new AbortController();
    const reloj = setTimeout(() => corte.abort(), 20000);
    try {
      const r = await fetch(url, { signal: corte.signal, referrerPolicy: "no-referrer", credentials: "omit" });
      if (!r.ok) return r.status === 404 ? "el enlace ya no existe" : `la página respondió con error ${r.status}`;
      const blob = await r.blob();
      if (!huellas) return await guardarFoto(productId, blob, orden);
      const h = await huella(blob);
      if (huellas.some((x) => mismaFoto(x, h))) return "repetida";
      const motivo = await guardarFoto(productId, blob, orden);
      if (!motivo) huellas.push(h);
      return motivo;
    } catch { return corte.signal.aborted ? "tardó demasiado" : "la página no deja copiarla"; }
    finally { clearTimeout(reloj); }
  }

  // Completa con las fotos de Digicorp los productos que tienen menos de 4. Las que ya hay no se tocan ni se repiten.
  async function completarDesdeDigicorp(prods, onEstado) {
    const r = { copiadas: 0, reemplazados: 0, fallidas: [], pocas: [] };
    const quitar = async (fotos) => {
      const { error } = await supabase.from("producto_fotos").delete().in("id", fotos.map((f) => f.id));
      if (!error) await supabase.storage.from(BUCKET).remove(fotos.flatMap((f) => [f.ruta, f.original]).filter(Boolean));
      return !error;
    };
    const cola = [...prods];
    let vistos = 0;
    await Promise.all([0, 1, 2].map(async () => {
      while (cola.length) {
        const p = cola.shift();
        onEstado(`Buscando más fotos: ${++vistos} de ${prods.length} productos.`);
        const { data, error } = await supabase.from("producto_fotos").select("*").eq("producto_id", p.id);
        if (error) { r.pocas.push({ ...p, n: 0, motivo: "no se pudo revisar, intenta otra vez" }); continue; }
        let n = data.length, orden = data.reduce((a, f) => Math.max(a, (f.orden || 0) + 1), 0);
        if (n >= (p.todas ? FOTOS_MAXIMO : FOTOS_MINIMO)) continue;
        const ficha = await leerLink(p.codigo);
        if (p.reemplazar && n) {
          // Primero se suben las nuevas; las viejas se quitan solo si el juego nuevo es igual o más completo
          const nuevas = [], antes = new Set(data.map((f) => f.id));
          for (const url of [...new Set<string>([...(p.fotos || []), ...ficha.fotos])]) {
            if (nuevas.length >= FOTOS_MAXIMO) break;
            const motivo = await copiarFoto(p.id, url, orden, nuevas);
            if (!motivo) orden++;
            else if (motivo !== "repetida") r.fallidas.push({ codigo: p.codigo, nombre: p.nombre, url, motivo });
          }
          let motivo = ficha.ok ? "Digicorp no tiene más" : "no se encontró en Digicorp con ese código";
          if (nuevas.length >= n) {
            if (await quitar(data)) { r.reemplazados++; n = nuevas.length; }
            else { n += nuevas.length; motivo = "no se pudieron quitar las fotos viejas"; }
            r.copiadas += nuevas.length;
          } else if (nuevas.length) {
            const { data: ahora } = await supabase.from("producto_fotos").select("*").eq("producto_id", p.id);
            const sobran = (ahora || []).filter((f) => !antes.has(f.id));
            if (sobran.length) await quitar(sobran);
          }
          if (n < FOTOS_MINIMO) r.pocas.push({ ...p, n, motivo });
          continue;
        }
        const huellas = !ficha.fotos.length ? [] : await Promise.all(data.map(async (f) => { try { return await huella(await (await fetch(fotoUrl(f.ruta))).blob()); } catch { return null; } }));
        for (const url of ficha.fotos) {
          if (n >= FOTOS_MAXIMO) break;
          const motivo = await copiarFoto(p.id, url, orden, huellas);
          if (!motivo) { n++; orden++; r.copiadas++; }
          else if (motivo !== "repetida") r.fallidas.push({ codigo: p.codigo, nombre: p.nombre, url, motivo });
        }
        if (n < FOTOS_MINIMO) r.pocas.push({ ...p, n, motivo: ficha.ok ? "Digicorp no tiene más" : "no se encontró en Digicorp con ese código" });
      }
    }));
    return r;
  }

  // La función de la base guarda hasta 2000 letras: si la descripción es más larga, se guarda completa aparte
  async function descripcionLarga(id, texto) {
    if (String(texto || "").trim().length <= 2000) return null;
    return (await supabase.from("productos").update({ descripcion: String(texto).trim().slice(0, 10000) }).eq("id", id)).error;
  }
  // Trae las características de Digicorp y las pone debajo de la descripción de cada producto
  async function traerCaracteristicas(prods, onEstado) {
    const r = { actualizados: 0, sinInfo: [], noEncontrados: [], errores: 0 };
    const cola = [...prods], conImagenes = [];
    let vistos = 0;
    await Promise.all([0, 1, 2].map(async () => {
      while (cola.length) {
        const p = cola.shift();
        onEstado(`Leyendo características: ${++vistos} de ${prods.length} productos.`);
        const f = await leerLink(p.codigo);
        if (!f.ok) { r.noEncontrados.push(p); continue; }
        if (f.conImagenes) conImagenes.push({ ...p, todas: true });
        if (!f.caracteristicas) { if (!f.conImagenes) r.sinInfo.push(p); continue; }
        const { data, error } = await supabase.from("productos").select("*").eq("id", p.id);
        const actual = data?.[0];
        if (error || !actual) { r.errores++; continue; }
        const nueva = conCaracteristicas(actual.descripcion || f.descripcion, f.caracteristicas);
        if (nueva !== actual.descripcion) {
          const g = await supabase.from("productos").update({ descripcion: nueva }).eq("id", p.id);
          if (g.error) { r.errores++; continue; }
        }
        r.actualizados++;
      }
    }));
    return { ...r, conImagenes };
  }

  // Sube videos: los reduce si pesan mucho, guarda una portada y los registra en el par
  // Revisa y reduce los videos ANTES de guardar nada (si uno no sirve, no se guarda el par a medias)
  async function prepararVideos(files, onEstado = (_t: string) => {}) {
    const listos = [];
    for (let i = 0; i < files.length; i++) {
      const pre = files.length > 1 ? `Video ${i + 1} de ${files.length}: ` : "";
      try { listos.push(await prepararVideo(files[i], (t) => onEstado(pre + t))); }
      catch (e) { onEstado(""); toast(`${files.length > 1 ? `Video ${i + 1}: ` : ""}${e?.message || "No se pudo leer ese video."} No se guardó nada.`, "err"); return null; }
    }
    return listos;
  }
  async function subirVideos(productId, files, onEstado = (_t: string) => {}, preparados = null) {
    let n = 0;
    const lista = preparados || (await prepararVideos(files, onEstado)) || [];
    for (let i = 0; i < lista.length; i++) {
      const pre = lista.length > 1 ? `Video ${i + 1} de ${lista.length}: ` : "";
      const v = lista[i];
      onEstado(pre + "Subiendo el video… puede tardar un poco");
      const base = `${productId}/videos/${Date.now()}-${i}`;
      const up = await supabase.storage.from(BUCKET).upload(`${base}.${v.ext}`, v.blob, { contentType: v.tipo, upsert: false });
      if (up.error) {
        const grande = /size|large|413/i.test(String(up.error.message || up.error));
        toast(grande ? `El video pesa más de lo que permite Supabase (${MAX_MB} MB). Graba uno más corto.` : "No se pudo subir el video. Revisa tu conexión e inténtalo otra vez.", "err");
        continue;
      }
      let portada = null;
      if (v.portada) {
        const pu = await supabase.storage.from(BUCKET).upload(`${base}-portada.jpg`, v.portada, { contentType: "image/jpeg", upsert: false });
        if (!pu.error) portada = `${base}-portada.jpg`;
      }
      const ins = await supabase.from("producto_videos").insert({ producto_id: productId, ruta: `${base}.${v.ext}`, portada, duracion: v.duracion ? Math.round(v.duracion * 10) / 10 : null });
      if (ins.error) { await supabase.storage.from(BUCKET).remove([`${base}.${v.ext}`, portada].filter(Boolean)); fallo(ins.error); break; }
      n++;
    }
    onEstado("");
    return n;
  }
  // Videos de pares que se borraron por completo (la base ya borró sus filas)
  async function limpiarVideos(ids) {
    const rutas = ids.flatMap((id) => (prod(id)?.videos || []).flatMap((v) => [v.ruta, v.portada].filter(Boolean)));
    if (!rutas.length) return;
    const { data } = await supabase.from("productos").select("id").in("id", ids);
    const siguen = new Set((data || []).map((x) => x.id));
    const borrar = ids.filter((id) => !siguen.has(id)).flatMap((id) => (prod(id)?.videos || []).flatMap((v) => [v.ruta, v.portada].filter(Boolean)));
    if (borrar.length) await supabase.storage.from(BUCKET).remove(borrar);
  }

  return {
    async addVideos(productId, files, onEstado) {
      const p = prod(productId);
      const n = await subirVideos(productId, files, onEstado);
      if (n) { auditar("Agregó videos", p?.codigo, `${n} video(s)`); toast(n === 1 ? "Video agregado." : `${n} videos agregados.`); }
      await recargar();
      return n;
    },
    async deleteVideo(video, codigo) {
      const del = await supabase.from("producto_videos").delete().eq("id", video.id);
      if (del.error) return fallo(del.error);
      await supabase.storage.from(BUCKET).remove([video.ruta, video.portada].filter(Boolean));
      auditar("Eliminó video", codigo, "");
      toast("Video eliminado."); await recargar(); return true;
    },
    async reserve(d) {
      return rpc("reservar_par", {
        p_producto: d.productId, p_cliente: d.clienteId || null, p_canal: d.canal, p_horas: Number(d.horas) || 48,
        p_adelanto: Number(d.adelanto) || 0, p_metodo: d.metodo,
        p_envio: { entrega: d.entrega, delivery: Number(d.delivery) || 0, pagaCliente: !!d.pagaCliente, direccion: d.direccion || "", destino: d.destino || "", fechaEnvio: d.fechaEnvio || "", transportista: d.transportista || "" },
        p_obs: d.obs || "",
      }, (id) => `${prod(d.productId)?.codigo || "Par"} reservado (${id}) por ${d.horas} horas.`);
    },
    async cancelReservation(id, motivo = "") {
      const r = db.reservations.find((x) => x.id === id);
      return rpc("cancelar_reserva", { p_reserva: id, p_motivo: motivo }, r?.bajoPedido ? "Pedido cancelado." : `Reserva cancelada. ${prod(r?.productId)?.codigo || "El par"} volvió al catálogo de disponibles.`);
    },
    async sell(data) {
      const cli = db.clients.find((c) => c.id === data.clienteId);
      const recojo = data.entrega === "Recojo en punto";
      return rpc("registrar_venta", {
        p_cliente: data.clienteId || null, p_canal: data.canal,
        p_items: data.items.map((i) => ({ producto_id: i.productId, precio: Number(i.precio) || 0 })),
        p_reservas: data.reservaIds || [], p_pago: Number(data.pago) || 0, p_metodo: data.metodo,
        p_entrega: {
          tipo: data.entrega, costo: recojo ? 0 : Number(data.delivery) || 0, pagaCliente: !!data.pagaCliente,
          direccion: data.direccion || cli?.direccion || "", destino: data.entrega === "Encomienda" ? data.destino : "",
          transportista: data.transportista || "", fechaEstimada: recojo ? TODAY : data.fechaEnvio || addDays(TODAY, 1),
        },
        p_obs: data.obs || "",
        p_regalo: !!data.regalo, p_entregado: recojo && !!data.entregado,
      }, (id) => data.regalo
        ? `Regalo ${id} registrado${recojo && data.entregado ? " y entregado" : ""}.`
        : recojo && data.entregado ? `Venta ${id} registrada y entregada.` : `Venta ${id} registrada. El pedido quedó pendiente de preparación.`);
    },
    async editSale(ventaId, cambios) {
      const r = await rpc("editar_venta", {
        p_venta: ventaId, p_regalo: !!cambios.regalo,
        p_precios: cambios.regalo ? [] : (cambios.precios || []).map((x) => ({ id: x.id, precio: Number(x.precio) || 0 })),
        p_canal: cambios.canal || null, p_pedido: cambios.pedido || null,
      });
      if (!r) return false;
      const dev = Number(r?.devuelto) || 0;
      toast(`${ventaId} actualizada.${dev > 0 ? ` Los pagos de ${bs(dev)} quedaron como devueltos.` : ""}`);
      return true;
    },
    async pay(ventaId, monto, metodo) {
      return rpc("registrar_pago", { p_venta: ventaId, p_monto: Number(monto) || 0, p_metodo: metodo }, `Pago de ${bs(monto)} registrado en ${ventaId}.`);
    },
    async voidSale(ventaId, motivo) {
      return rpc("anular_venta", { p_venta: ventaId, p_motivo: motivo }, `${ventaId} anulada. Los pares volvieron al inventario y los pagos quedaron como reembolsados.`);
    },
    async advanceOrder(ventaId) {
      return rpc("avanzar_pedido", { p_venta: ventaId }, (st) => `${ventaId}: ${String(st).toLowerCase()}.`);
    },
    async addExpense(e) {
      const { error } = await supabase.from("gastos").insert({ fecha: e.fecha, concepto: e.concepto.trim(), categoria: e.categoria, monto: Number(e.monto), metodo: e.metodo, obs: e.obs || "" });
      if (error) return fallo(error);
      auditar("Registró gasto", e.categoria, `${e.concepto} — ${bs(e.monto)}`);
      toast("Gasto registrado."); await recargar(); return true;
    },
    async annulExpense(id) {
      const g = db.expenses.find((x) => x.id === id);
      const { error } = await supabase.from("gastos").update({ anulado: true }).eq("id", id);
      if (error) return fallo(error);
      auditar("Anuló gasto", g?.categoria, `${g?.concepto} — ${bs(g?.monto)}`);
      toast("Gasto anulado."); await recargar(); return true;
    },
    async addIncome(e) {
      const { error } = await supabase.from("otros_ingresos").insert({ fecha: TODAY, concepto: e.concepto.trim(), monto: Number(e.monto), metodo: e.metodo });
      if (error) return fallo(error);
      auditar("Registró otro ingreso", "Finanzas", `${e.concepto} — ${bs(e.monto)}`);
      toast("Ingreso registrado."); await recargar(); return true;
    },
    async addClient(c) {
      const tel = String(c.telefono || "").replace(/\s+/g, "");
      const { data, error } = await supabase.from("clientes").insert({ nombre: c.nombre.trim(), telefono: tel, zona: c.zona || "", direccion: c.direccion || "", obs: c.obs || "" }).select().single();
      if (error) return fallo(error);
      auditar("Registró cliente", data.nombre, data.telefono);
      toast(`Cliente ${data.nombre} registrado.`);
      await recargar();
      return { id: data.id, nombre: data.nombre, telefono: data.telefono, zona: data.zona, direccion: data.direccion };
    },
    async updateClient(id, c) {
      const { error } = await supabase.from("clientes").update({ nombre: c.nombre.trim(), telefono: String(c.telefono).replace(/\s+/g, ""), zona: c.zona || "", direccion: c.direccion || "", obs: c.obs || "" }).eq("id", id);
      if (error) return fallo(error);
      auditar("Editó cliente", c.nombre, c.telefono);
      toast("Cliente actualizado."); await recargar(); return true;
    },
    async saveLot(l, prov, id = null) {
      return rpc("guardar_lote", {
        p_id: id, p_nombre: l.nombre, p_fecha: l.fecha || null, p_origen: l.origen, p_pares: Number(l.pares) || 0,
        p_compra: Number(l.compra) || 0, p_transporte: Number(l.transporte) || 0, p_otros: Number(l.otros) || 0, p_obs: l.obs || "",
        p_proveedor_id: prov.id || null, p_prov_nombre: prov.nombre || "", p_prov_telefono: prov.telefono || "",
      }, (lid) => (id ? `Lote ${lid} actualizado.` : `Lote ${lid} registrado. Ya puedes cargar sus pares en Inventario.`));
    },
    async updateProvider(id, nombre, telefono) {
      const { error } = await supabase.from("proveedores").update({ nombre: nombre.trim(), telefono: telefono.trim() }).eq("id", id);
      if (error) return fallo(error);
      auditar("Editó proveedor", nombre, telefono);
      toast("Proveedor actualizado."); await recargar(); return true;
    },
    async saveProduct(p, files = [], id = null, vids = [], onEstado = (_t: string) => {}) {
      const listos = vids.length ? await prepararVideos(vids, onEstado) : [];
      if (!listos) return false; // un video no sirvió: no se guarda nada y la ventana sigue abierta
      const fila = {
        lote_id: p.lote, marca: p.marca.trim(), modelo: (p.modelo || "").trim(), origen: p.origen, categoria: p.categoria,
        talla: Number(p.talla), cm: String(p.cm ?? "").trim() === "" ? null : Number(String(p.cm).replace(",", ".")),
        color: String(p.color || "").trim(), estado_fisico: p.estadoFisico, descripcion: p.descripcion || "", obs: p.obs || "", precio: Number(p.precio),
      };
      const q = id ? supabase.from("productos").update(fila).eq("id", id).select().single() : supabase.from("productos").insert(fila).select().single();
      const { data, error } = await q;
      if (error) return fallo(error);
      const subidas = files.length ? await subirFotos(data.id, files, id ? (prod(id)?.fotos || 0) : 0) : 0;
      const nv = listos.length ? await subirVideos(data.id, [], onEstado, listos) : 0;
      if (listos.length && nv < listos.length) {
        toast(`${data.codigo} ${id ? "se actualizó" : "se guardó"}, pero ${listos.length - nv === 1 ? "un video no se pudo subir" : "algunos videos no se pudieron subir"}. Agrégalo desde la ficha del par (no vuelvas a crear el par).`, "err");
      }
      auditar(id ? "Editó producto" : "Registró producto", data.codigo, `${data.marca} ${data.modelo} T${data.talla}${subidas ? ` · ${subidas} foto(s)` : ""}`);
      if (!(listos.length && nv < listos.length)) toast(id ? `${data.codigo} actualizado${nv ? ` con ${nv} video(s) nuevo(s)` : ""}.` : `${data.codigo} agregado al inventario${subidas ? ` con ${subidas} foto(s)` : ""}${nv ? ` y ${nv} video(s)` : ""}.`);
      await recargar();
      return data.codigo;
    },
    async addPhotos(productId, files) {
      const p = prod(productId);
      const n = await subirFotos(productId, files, p?.fotos || 0);
      if (n) { auditar("Agregó fotos", p?.codigo, `${n} foto(s)`); toast(`${n} foto(s) agregada(s).`); }
      await recargar();
      return n;
    },
    // ---------- Tecnología (panel Proveedor) ----------
    /** Guarda la lista en la tienda y luego intenta copiar las fotos. Devuelve el resumen y las fotos que fallaron. */
    async aplicarProveedor(filas, config, onEstado = (_t: string) => {}) {
      onEstado("Guardando productos y precios…");
      const { data, error } = await supabase.rpc("tec_aplicar", {
        p_filas: filas.map((f) => ({ id: f.id, codigo: f.codigo, nombre: f.nombre, descripcion: f.descripcion, subcategoria: f.subcategoria, costo: f.costo, margen: f.margen, precio_fijo: f.precioFijo ?? null, dias: f.dias, en_tienda: f.enTienda, agotado: f.agotado, aviso: f.aviso })),
        p_config: config,
      });
      if (error) { onEstado(""); return fallo(error); }
      // Fotos: solo para productos que todavía no tienen ninguna (así no se repiten al volver a subir la lista)
      const pendientes = filas.filter((f) => !f.nFotos && f.fotos.length && data.ids[f.clave]);
      const total = pendientes.reduce((a, f) => a + Math.min(f.fotos.length, 8), 0);
      const fallidas = [];
      let copiadas = 0, vistas = 0;
      const copiar = async (f) => {
        let orden = 0;
        for (const url of f.fotos.slice(0, 8)) {
          onEstado(`Copiando fotos: ${++vistas} de ${total}`);
          const motivo = await copiarFoto(data.ids[f.clave], url, orden);
          if (motivo) fallidas.push({ codigo: f.codigo, nombre: f.nombre, url, motivo });
          else { copiadas++; orden++; }
        }
      };
      // De a 3 productos a la vez: rápido sin saturar la conexión
      const cola = [...pendientes];
      await Promise.all([0, 1, 2].map(async () => { while (cola.length) await copiar(cola.shift()); }));
      // Si la lista trajo pocas fotos, se completan con las de Digicorp (solo en los que recién entran o no tenían ninguna)
      const mas = filas.filter((f) => data.ids[f.clave] && !f.fotosListas && (!f.id || f.porLink || f.reemplazarFotos || (!f.nFotos && f.fotos.length)));
      const c = mas.length ? await completarDesdeDigicorp(mas.map((f) => ({ id: data.ids[f.clave], codigo: f.codigo, nombre: f.nombre, reemplazar: f.reemplazarFotos, fotos: f.fotos })), onEstado) : { copiadas: 0, reemplazados: 0, fallidas: [], pocas: [] };
      const nuevos = filas.filter((f) => data.ids[f.clave] && (!f.id || f.porLink || f.reemplazarFotos));
      const car = nuevos.length ? await traerCaracteristicas(nuevos.map((f) => ({ id: data.ids[f.clave], codigo: f.codigo, nombre: f.nombre })), onEstado) : null;
      onEstado("");
      await recargar();
      return { ...data, info: car, copiadas: copiadas + c.copiadas, reemplazados: c.reemplazados, fallidas: [...fallidas, ...c.fallidas], pocas: c.pocas };
    },
    /** Botón "Completar fotos": productos de tecnología con menos de 4 fotos */
    async completarFotos(productos, onEstado = (_t: string) => {}) {
      const r = await completarDesdeDigicorp(productos.map((p) => ({ id: p.id, codigo: p.provCodigo, nombre: p.marca })), onEstado);
      onEstado("");
      if (r.copiadas) auditar("Completó fotos desde Digicorp", "Tecnología", `${r.copiadas} foto(s)`);
      await recargar();
      return r;
    },
    /** Botón "Actualizar información": características (y fotos que falten) de todos los productos que ya tienes */
    async actualizarInfo(productos, onEstado = (_t: string) => {}) {
      const lista = productos.map((p) => ({ id: p.id, codigo: p.provCodigo, nombre: p.marca }));
      const info = await traerCaracteristicas(lista, onEstado);
      const ids = new Set(info.conImagenes.map((p) => p.id));
      const malos = new Set(info.noEncontrados.map((p) => p.id));
      const pocas = new Set(productos.filter((p) => p.fotos < FOTOS_MINIMO).map((p) => p.id));
      const f = await completarDesdeDigicorp(lista.filter((p) => !malos.has(p.id) && (ids.has(p.id) || pocas.has(p.id))).map((p) => ({ ...p, todas: ids.has(p.id) })), onEstado);
      onEstado("");
      if (info.actualizados) auditar("Actualizó información desde Digicorp", "Tecnología", `${info.actualizados} producto(s)`);
      await recargar();
      return { ...f, info };
    },
    /** Eligieron el producto en el buscador de Digicorp: corrige el código (si nadie más lo tiene) y trae sus fotos */
    async usarDeDigicorp(p, codigo, onEstado = (_t: string) => {}) {
      const otro = db.tec.find((x) => x.id !== p.id && x.provCodigo.toUpperCase() === codigo.toUpperCase());
      if (!otro && p.provCodigo.toUpperCase() !== codigo.toUpperCase()) {
        const { error } = await supabase.rpc("tec_guardar", { p_id: p.id, p: { codigo, nombre: p.marca, descripcion: p.descripcion, subcategoria: p.subcategoria, costo: String(p.provPrecio), margen: String(p.margen ?? ""), precio_fijo: String(p.precioFijo ?? ""), dias: String(p.diasEntrega ?? "") } });
        if (error) return fallo(error);
        const largo = await descripcionLarga(p.id, p.descripcion);
        if (largo) return fallo(largo);
      }
      await traerCaracteristicas([{ id: p.id, codigo, nombre: p.marca }], onEstado);
      const r = await completarDesdeDigicorp([{ id: p.id, codigo, nombre: p.marca, todas: true }], onEstado);
      onEstado("");
      await recargar();
      return { ...r, otro };
    },
    async guardarTec(id, t) {
      const largo = String(t.descripcion || "").trim().length > 2000;
      const ok = await rpc("tec_guardar", { p_id: id, p: { codigo: t.codigo, nombre: t.nombre, descripcion: t.descripcion, subcategoria: t.subcategoria, costo: String(t.costo), margen: String(t.margen ?? ""), precio_fijo: String(t.precioFijo ?? ""), dias: String(t.dias ?? ""), en_tienda: t.enTienda, agotado: t.agotado, aviso: t.aviso } }, largo ? undefined : (c) => `${c} actualizado.`);
      if (!ok || !largo) return ok;
      const error = await descripcionLarga(id, t.descripcion);
      if (error) return fallo(error);
      toast(`${ok} actualizado.`);
      await recargar();
      return ok;
    },
    async eliminarTec(p) {
      const { data, error } = await supabase.rpc("tec_eliminar", { p_id: p.id });
      if (error) return fallo(error);
      const archivos = data?.oculto ? [] : [...(data?.rutas || []), ...p.videos.flatMap((v) => [v.ruta, v.portada].filter(Boolean))];
      if (archivos.length) await supabase.storage.from(BUCKET).remove(archivos);
      toast(data?.oculto ? `${p.codigo} ya tuvo pedidos: no se borra, quedó oculto en la tienda.` : `${p.codigo} eliminado.`);
      await recargar();
      return true;
    },
    /** Quita los repetidos elegidos: pares = [{ queda, sobra }]. usarNuevo = el que queda toma el precio del repetido más reciente */
    async quitarRepetidos(pares, usarNuevo, onEstado = (_t: string) => {}) {
      if (usarNuevo) {
        onEstado("Pasando los precios…");
        const por = new Map<string, any>();
        for (const x of pares) { const y = por.get(x.queda.id); if (!y || x.sobra.creado > y.sobra.creado) por.set(x.queda.id, x); }
        const { error } = await supabase.rpc("tec_aplicar", {
          p_config: {},
          p_filas: [...por.values()].map(({ queda: q, sobra: s }) => ({ id: q.id, codigo: q.provCodigo, nombre: q.marca, descripcion: q.descripcion, subcategoria: q.subcategoria || s.subcategoria, costo: s.provPrecio, margen: s.margen, precio_fijo: s.precioFijo, dias: q.diasEntrega, en_tienda: q.enTienda, agotado: s.agotado, aviso: q.aviso })),
        });
        if (error) { onEstado(""); return fallo(error); }
      }
      const r = { quitados: 0, ocultos: 0, errores: [] };
      const cola = [...pares], rutas = [];
      await Promise.all([0, 1, 2].map(async () => {
        while (cola.length) {
          const { sobra } = cola.shift();
          const { data, error } = await supabase.rpc("tec_eliminar", { p_id: sobra.id });
          if (error) { r.errores.push(sobra.codigo); continue; }
          if (data?.oculto) r.ocultos++; else { r.quitados++; rutas.push(...sobra.videos.flatMap((v) => [v.ruta, v.portada].filter(Boolean))); }
          rutas.push(...(data?.rutas || []));
          onEstado(`Quitando repetidos: ${r.quitados + r.ocultos} de ${pares.length}`);
        }
      }));
      for (let i = 0; i < rutas.length; i += 100) await supabase.storage.from(BUCKET).remove(rutas.slice(i, i + 100));
      onEstado("");
      await recargar();
      return r;
    },
    /** Elimina una categoría de tecnología. Sus productos pasan a "destino" ("" = quedan sin categoría) */
    async eliminarCategoria(nombre, destino = "") {
      const usan = db.tec.filter((p) => p.subcategoria === nombre).length;
      if (usan) {
        const { error } = await supabase.from("productos").update({ subcategoria: destino }).eq("tipo", "Tecnología").eq("subcategoria", nombre);
        if (error) return fallo(error);
      }
      const { error } = await supabase.from("configuracion").update({ tec_subcategorias: db.config.tecSubcategorias.filter((x) => x !== nombre) }).eq("id", 1);
      if (error) { await recargar(); return fallo(error); }
      auditar("Eliminó categoría", nombre, usan ? `${usan} producto(s) a ${destino || "sin categoría"}` : "");
      toast(`Categoría “${nombre}” eliminada.`);
      await recargar();
      return true;
    },
    /** Subir fotos en grupo: items = [{ p, file }] ya ordenados por producto y número de foto */
    async subirFotosGrupo(items, onEstado = (_t: string) => {}) {
      const orden = {}, fallidas = [];
      let n = 0;
      for (let i = 0; i < items.length; i++) {
        const { p, file } = items[i];
        onEstado(`Subiendo ${i + 1} de ${items.length}…`);
        if (orden[p.id] === undefined) orden[p.id] = p.photos.reduce((a, f) => Math.max(a, f.orden + 1), 0);
        const motivo = await guardarFoto(p.id, file, orden[p.id]);
        if (motivo) fallidas.push({ archivo: file.name, motivo });
        else { orden[p.id]++; n++; }
      }
      onEstado("");
      if (n) auditar("Subió fotos en grupo", "Tecnología", `${n} foto(s)`);
      await recargar();
      return { n, fallidas };
    },
    // ---------- QR de pago ----------
    async refrescar() { await recargar(); },
    async createQR(file, nombre, monto, productIds = [], { silencioso = false } = {}) {
      // Los QR casi no se comprimen: tienen que poder escanearse
      const grande = file.size > 1.5 * 1024 * 1024;
      const blob = grande ? await comprimirImagen(file, 1400, 0.95) : file;
      const ext = grande ? "jpg" : (String(file.name || "").split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
      const ruta = `qr/${crypto.randomUUID ? crypto.randomUUID() : Date.now()}.${ext}`;
      const up = await supabase.storage.from(BUCKET).upload(ruta, blob, { contentType: blob.type || "image/png", upsert: false });
      if (up.error) return fallo(up.error);
      const { data: id, error } = await supabase.rpc("crear_qr", { p_nombre: nombre || "", p_monto: monto === "" || monto == null ? null : Number(monto), p_ruta: ruta });
      if (error) { await supabase.storage.from(BUCKET).remove([ruta]); return fallo(error); }
      if (productIds.length) {
        const r = await supabase.rpc("asignar_qr", { p_qr: id, p_productos: productIds, p_reemplazar: false });
        if (r.error) { fallo(r.error); if (!silencioso) await recargar(); return id; }
      }
      if (silencioso) return id;
      toast(productIds.length ? `QR guardado y asignado a ${productIds.length} par${productIds.length === 1 ? "" : "es"}.` : "QR guardado.");
      await recargar();
      return id;
    },
    async editQR(qr, nombre, monto, { silencioso = false } = {}) {
      const args = { p_qr: qr.id, p_nombre: nombre, p_monto: monto === "" || monto == null ? null : Number(monto) };
      if (!silencioso) return rpc("editar_qr", args, "QR actualizado.");
      const { error } = await supabase.rpc("editar_qr", args);
      if (error) return fallo(error);
      return true;
    },
    async assignQR(qrId, productIds, reemplazar = false, { silencioso = false } = {}) {
      if (silencioso) {
        const { data, error } = await supabase.rpc("asignar_qr", { p_qr: qrId, p_productos: productIds, p_reemplazar: reemplazar });
        if (error) { fallo(error); return null; }
        return data;
      }
      const n = await rpc("asignar_qr", { p_qr: qrId, p_productos: productIds, p_reemplazar: reemplazar });
      if (n === null) return false;
      toast(qrId ? `QR asignado a ${productIds.length} par${productIds.length === 1 ? "" : "es"}.` : `Se quitó el QR de ${productIds.length} par${productIds.length === 1 ? "" : "es"}.`);
      return true;
    },
    async deleteQR(qr) {
      const { data, error } = await supabase.rpc("eliminar_qr", { p_qr: qr.id });
      if (error) return fallo(error);
      if (data) await supabase.storage.from(BUCKET).remove([data]);
      toast("QR eliminado. Los pares que lo usaban quedaron sin QR.");
      await recargar();
      return true;
    },
    // Comprobantes de pago de la tienda (carpeta privada: se ven con un enlace temporal)
    async urlComprobante(ruta) {
      if (!ruta) return "";
      const { data, error } = await supabase.storage.from(BUCKET_COMPROBANTES).createSignedUrl(ruta, 600);
      if (error) { fallo(error); return ""; }
      return data?.signedUrl || "";
    },
    async aprobarPago(c, { monto, metodo, fecha, guia, confirmado = false }) {
      // Tecnología: queda anotado que se confirmó con el proveedor antes de aprobar
      if (confirmado && !c.provConfirmado) {
        const r = await supabase.rpc("tec_confirmar_proveedor", { p_comprobante: c.id });
        if (r.error) return fallo(r.error);
      }
      const { data, error } = await supabase.rpc("aprobar_comprobante", { p_comprobante: c.id, p_monto: monto === "" || monto == null ? null : Number(monto), p_metodo: metodo, p_fecha_envio: fecha || null, p_guia: guia || "" });
      if (error) return fallo(error);
      // El pago ya está en el banco: la foto del comprobante se borra
      const rutas = [...new Set([...(data?.rutas || []), ...(c.archivos || []), data?.ruta].filter(Boolean))];
      if (rutas.length) await supabase.storage.from(BUCKET_COMPROBANTES).remove(rutas).catch(() => {});
      toast(`Pago aprobado. Se registró la venta ${data?.venta || ""} y se borró el comprobante.`);
      await recargar();
      return data?.venta || true;
    },
    async rechazarPago(c, motivo) {
      const { data, error } = await supabase.rpc("rechazar_comprobante", { p_comprobante: c.id, p_motivo: motivo });
      if (error) return fallo(error);
      const rutas = [...new Set([...String(data || "").split("|"), ...(c.archivos || [])].filter(Boolean))];
      if (rutas.length) await supabase.storage.from(BUCKET_COMPROBANTES).remove(rutas).catch(() => {});
      toast("Comprobante rechazado. El cliente verá el motivo.");
      await recargar();
      return true;
    },
    async programarEnvio(ventaId, fecha, guia) {
      return rpc("programar_envio", { p_venta: ventaId, p_fecha: fecha || null, p_guia: guia || "" }, "Envío actualizado. El cliente ya ve la fecha.");
    },
    async reorderPhotos(productId, ids, portada = false) {
      const { error } = await supabase.rpc("ordenar_fotos", { p_producto: productId, p_ids: ids });
      if (error) return fallo(error);
      toast(portada ? "Portada cambiada." : "Orden de fotos guardado.");
      await recargar();
      return true;
    },
    // Cambiar fotos ya subidas por su versión ajustada (cada una mantiene su lugar y la portada sigue igual)
    async replacePhotos(productId, cambios, codigo) {
      let n = 0;
      for (const { photo, file } of cambios) {
        const ruta = `${productId}/${Date.now()}-${n}-r.jpg`;
        const up = await supabase.storage.from(BUCKET).upload(ruta, file, { contentType: "image/jpeg", upsert: false });
        if (up.error) { fallo(up.error); break; }
        // Se guarda cuál es la foto original para poder volver a ajustarla las veces que quieras sin perder calidad
        let original = photo.original || photo.ruta;
        let ins = await supabase.from("producto_fotos").insert({ producto_id: productId, ruta, orden: photo.orden ?? 0, original });
        if (ins.error && /original/.test(String(ins.error.message || ""))) {
          // La base de datos todavía no tiene la columna "original": se ajusta como antes
          original = null;
          ins = await supabase.from("producto_fotos").insert({ producto_id: productId, ruta, orden: photo.orden ?? 0 });
        }
        if (ins.error) { await supabase.storage.from(BUCKET).remove([ruta]); fallo(ins.error); break; }
        await supabase.from("producto_fotos").delete().eq("id", photo.id);
        // La versión anterior se borra; la original se conserva
        if (photo.ruta !== original) await supabase.storage.from(BUCKET).remove([photo.ruta]);
        n++;
      }
      if (n) { auditar("Ajustó fotos", codigo, `${n} foto(s)`); toast(n === 1 ? "Foto ajustada." : `${n} fotos ajustadas.`); }
      await recargar();
      return n > 0;
    },
    async replacePhoto(productId, photo, file, codigo) {
      return this.replacePhotos(productId, [{ photo, file }], codigo);
    },
    async deletePhoto(photo, codigo) {
      const del = await supabase.from("producto_fotos").delete().eq("id", photo.id);
      if (del.error) return fallo(del.error);
      await supabase.storage.from(BUCKET).remove([photo.ruta, photo.original].filter(Boolean));
      auditar("Eliminó foto", codigo, "");
      toast("Foto eliminada."); await recargar(); return true;
    },
    async deleteProducts(ids, motivo, nota = "") {
      const { data, error } = await supabase.rpc("eliminar_pares", { p_ids: ids, p_motivo: motivo, p_nota: nota });
      if (error) return fallo(error);
      const r = data || {};
      if (r.rutas && r.rutas.length) await supabase.storage.from(BUCKET).remove(r.rutas);
      if (r.borrados) await limpiarVideos(ids);
      const partes = [];
      if (r.borrados) partes.push(`${r.borrados} par(es) eliminado(s) por completo`);
      if (r.baja) partes.push(`${r.baja} par(es) dado(s) de baja (están en la pestaña Eliminados)`);
      if (r.omitidos && r.omitidos.length) partes.push(`no se tocaron ${r.omitidos.join(", ")} porque ya no estaban disponibles`);
      toast((partes.join("; ") || "No se eliminó ningún par") + ".", r.omitidos && r.omitidos.length ? "err" : "ok");
      await recargar();
      return true;
    },
    async restoreProduct(p) {
      return rpc("restaurar_par", { p_id: p.id }, `${p.codigo} volvió a Disponibles.`);
    },
    async deleteProduct(p) {
      const { data, error } = await supabase.rpc("eliminar_producto", { p_id: p.id });
      if (error) return fallo(error);
      if (data && data.length) await supabase.storage.from(BUCKET).remove(data);
      await limpiarVideos([p.id]);
      toast(`${p.codigo} eliminado del inventario.`); await recargar(); return true;
    },
    async addDestino(name) {
      if (db.config.destinos.includes(name)) return true;
      const { error } = await supabase.rpc("agregar_destino", { p_nombre: name });
      if (error) return fallo(error);
      toast(`“${name}” agregado a los destinos de encomienda.`); await recargar(); return true;
    },
    async setConfig(cfg) {
      const fila: any = {};
      if (cfg.canales) fila.canales = cfg.canales;
      if (cfg.metodos) fila.metodos = cfg.metodos;
      if (cfg.destinos) fila.destinos = cfg.destinos;
      if (cfg.vigenciaHoras) fila.vigencia_horas = cfg.vigenciaHoras;
      if (cfg.diasBajaRotacion) fila.dias_baja_rotacion = cfg.diasBajaRotacion;
      if (cfg.whatsapp !== undefined) fila.whatsapp = String(cfg.whatsapp).replace(/[^0-9+]/g, "");
      if (cfg.paqueteria !== undefined) fila.paqueteria_cbba = String(cfg.paqueteria).trim().slice(0, 300);
      if (cfg.paqueterias !== undefined) fila.paqueterias = cfg.paqueterias;
      if (cfg.recojoTienda !== undefined) fila.recojo_tienda = cfg.recojoTienda;
      if (cfg.tiendaOrden !== undefined) fila.tienda_orden = cfg.tiendaOrden;
      if (cfg.vitrina !== undefined) fila.tienda_vitrina = cfg.vitrina;
      if (cfg.tecMargen !== undefined) fila.tec_margen = cfg.tecMargen;
      if (cfg.tecRedondeo !== undefined) fila.tec_redondeo = cfg.tecRedondeo;
      if (cfg.tecDias !== undefined) fila.tec_dias = cfg.tecDias;
      if (cfg.tecSubcategorias !== undefined) fila.tec_subcategorias = cfg.tecSubcategorias;
      const { error } = await supabase.from("configuracion").update(fila).eq("id", 1);
      if (error) return fallo(error);
      toast("Configuración guardada."); await recargar(); return true;
    },
    async saveEvent(ev, semanas = 0) {
      const fila = { titulo: ev.titulo.trim(), tipo: ev.tipo, fecha: ev.fecha, hora: ev.hora || "09:00", recordatorio: Number(ev.recordatorio) || 0, notas: ev.notas || "" };
      if (ev.id) {
        const { error } = await supabase.from("eventos").update(fila).eq("id", ev.id);
        if (error) return fallo(error);
        toast("Actividad actualizada."); await recargar(); return true;
      }
      const filas = Array.from({ length: 1 + Number(semanas) }, (_, k) => ({ ...fila, fecha: addDays(ev.fecha, k * 7) }));
      const { error } = await supabase.from("eventos").insert(filas);
      if (error) return fallo(error);
      auditar("Agendó actividad", fila.titulo, `${fdate(ev.fecha)} ${fila.hora}${semanas > 0 ? ` y ${semanas} semanas más` : ""}`);
      toast(filas.length > 1 ? `${filas.length} actividades agendadas, una por semana.` : `Actividad agendada para el ${fdate(ev.fecha)}.`);
      await recargar(); return true;
    },
    async toggleEvent(id) {
      const ev = db.events.find((x) => x.id === id);
      const { error } = await supabase.from("eventos").update({ hecho: !ev.hecho }).eq("id", id);
      if (error) return fallo(error);
      await recargar(); return true;
    },
    async deleteEvent(id) {
      const { error } = await supabase.from("eventos").delete().eq("id", id);
      if (error) return fallo(error);
      toast("Actividad eliminada."); await recargar(); return true;
    },
    async createUser(u) {
      return rpc("admin_crear_usuario", { p_email: u.email, p_password: u.password, p_nombre: u.nombre, p_rol: u.rol }, `Usuario ${u.email} creado. Ya puede iniciar sesión.`);
    },
    async updateUser(id, u) {
      return rpc("admin_actualizar_usuario", { p_id: id, p_nombre: u.nombre, p_rol: u.rol, p_activo: u.activo }, "Usuario actualizado.");
    },
    async setUserPassword(id, password) {
      return rpc("admin_cambiar_password", { p_id: id, p_password: password }, "Contraseña cambiada.");
    },
    async changeMyPassword(password) {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) return fallo(error);
      toast("Tu contraseña se cambió."); return true;
    },
  };
}

/** Archivos (fotos y videos) de pares que la base de datos eliminó: se borran de la carpeta "productos". */
export async function limpiarArchivosPendientes() {
  try {
    const { data, error } = await supabase.from("archivos_por_borrar").select("ruta").limit(500);
    if (error || !data || !data.length) return;
    const rutas = data.map((x) => x.ruta);
    const r = await supabase.storage.from(BUCKET).remove(rutas);
    if (r.error) return;
    await supabase.from("archivos_por_borrar").delete().in("ruta", rutas);
  } catch {}
}
