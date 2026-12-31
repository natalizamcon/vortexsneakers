// Lista del proveedor (Digicorp): leer Excel/CSV, elegir columnas, comparar con lo que ya tienes y calcular precios.
// Aquí no se guarda nada: solo cálculos. Guardar se hace en data.ts (aplicarProveedor).
import { norm } from "./utils";
import { masParecido } from "./repetidos";

/** Precio de venta = costo + margen, redondeado hacia arriba (igual que _tec_precio en la base de datos) */
export const precioVenta = (costo: number, margen: number, redondeo: number) =>
  Math.ceil(Number(((costo * (100 + margen)) / 100 / redondeo).toFixed(7))) * redondeo;

/** Código para comparar: sin espacios alrededor y en mayúsculas */
export const normCodigo = (c) => String(c ?? "").trim().toUpperCase();

/** "Bs 1.234,50", "1,234.50", "245" → número. Vacío o texto → null */
export function aNumero(v): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  let t = String(v ?? "").replace(/bs\.?/gi, "").replace(/[^\d.,-]/g, "");
  if (!/\d/.test(t)) return null;
  const coma = t.lastIndexOf(","), punto = t.lastIndexOf(".");
  if (coma >= 0 && punto >= 0) {
    // Hay los dos: el último es el decimal
    t = coma > punto ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  } else if (coma >= 0 || punto >= 0) {
    const s = coma >= 0 ? "," : ".";
    const partes = t.split(s);
    // "1.250" o "1.250.000" son miles; "12,5" o "0.125" son decimales
    const miles = partes.length > 2 || (partes[1].length === 3 && !/^-?0?$/.test(partes[0]));
    t = miles ? partes.join("") : partes.join(".");
  }
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Stock: número, ">10", "Disponible", "Sí" → cantidad; vacío, "Agotado", "No" → 0 */
export function aStock(v): number {
  const t = norm(v).trim();
  if (/^(no|sin|agotad|0+$)/.test(t)) return 0;
  const n = aNumero(v);
  if (n != null) return Math.max(0, n);
  return /^(si|x|disponible|hay|en stock|con stock|ok)\b/.test(t) ? 1 : 0;
}

/** Lee un CSV con ; , o tabulador y con comillas */
export function leerCSV(texto: string): string[][] {
  const t = texto.replace(/^\ufeff/, "");
  const primera = t.slice(0, t.search(/\r?\n/) < 0 ? undefined : t.search(/\r?\n/));
  const sep = [";", "\t", ","].map((s) => [s, primera.split(s).length] as [string, number]).sort((a, b) => b[1] - a[1])[0][0];
  const filas: string[][] = [];
  let fila: string[] = [], celda = "", comillas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (comillas) {
      if (c === '"' && t[i + 1] === '"') { celda += '"'; i++; }
      else if (c === '"') comillas = false;
      else celda += c;
    } else if (c === '"' && celda === "") comillas = true;
    else if (c === sep) { fila.push(celda); celda = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      fila.push(celda); filas.push(fila); fila = []; celda = "";
    } else celda += c;
  }
  if (celda !== "" || fila.length) { fila.push(celda); filas.push(fila); }
  return filas;
}

/** Abre el archivo (Excel .xlsx o CSV) y devuelve sus filas */
export async function leerArchivo(file: File): Promise<any[][]> {
  const nombre = file.name.toLowerCase();
  let filas: any[][];
  if (/\.xlsx$/.test(nombre)) {
    const { readSheet } = await import("read-excel-file/universal-single-thread");
    filas = (await readSheet(file as any)) as any[][];
  } else if (/\.(csv|txt|tsv)$/.test(nombre)) {
    const buf = await file.arrayBuffer();
    let texto: string;
    // Excel en español suele guardar el CSV con otra codificación: así no se rompen los acentos
    try { texto = new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch { texto = new TextDecoder("windows-1252").decode(buf); }
    filas = leerCSV(texto);
  } else throw new Error("Sube un archivo de Excel (.xlsx) o CSV. Si es .xls, ábrelo en Excel y guárdalo como .xlsx.");
  filas = filas.map((f) => f.map((c) => (typeof c === "string" ? c.trim() : c ?? ""))).filter((f) => f.some((c) => c !== ""));
  if (filas.length < 2) throw new Error("El archivo está vacío o solo tiene títulos.");
  return filas;
}

export type Columnas = { codigo: number; nombre: number; descripcion: number; subcategoria: number; precio: number; stock: number[]; fotos: number[] };

const PISTAS: [keyof Columnas, RegExp][] = [
  ["codigo", /^(cod|codigo|sku|referencia|part ?number)/], ["nombre", /^(nombre|producto|titulo|articulo)/],
  ["descripcion", /^(descrip|detalle|caracter|especific)/], ["subcategoria", /^(sub ?-?categoria|categoria|rubro|familia)/],
  ["precio", /(precio|costo|p\.? ?unit|importe)/],
];

/** Encuentra la fila de títulos y adivina las columnas (siempre se pueden cambiar a mano) */
export function detectarColumnas(filas: any[][]): { titulos: number; columnas: Columnas } {
  const puntaje = (f) => f.filter((c) => { const t = norm(c).trim(); return PISTAS.some(([, re]) => re.test(t)) || /stock|pacata|hipodromo|foto|imagen/.test(t); }).length;
  let titulos = 0;
  filas.slice(0, 15).forEach((f, i) => { if (puntaje(f) > puntaje(filas[titulos])) titulos = i; });
  const cab = filas[titulos].map((c) => norm(c).trim());
  const columnas: Columnas = { codigo: -1, nombre: -1, descripcion: -1, subcategoria: -1, precio: -1, stock: [], fotos: [] };
  const usada = new Set<number>();
  const todas = (re: RegExp) => cab.map((t, i) => (re.test(t) && !usada.has(i) ? i : -1)).filter((i) => i >= 0);
  // Stock: solo los almacenes de Cochabamba; si no están, una columna de stock general
  columnas.stock = todas(/pacata|hipodromo/);
  if (!columnas.stock.length) columnas.stock = todas(/(stock|cantidad|existencia|disponib).*(cochabamba|cbba|\bcb\b)|(cochabamba|cbba).*stock/);
  if (!columnas.stock.length) columnas.stock = todas(/^(stock|cantidad|existencia|disponib)/).slice(0, 1);
  columnas.stock.forEach((i) => usada.add(i));
  columnas.fotos = todas(/foto|imagen|image|url/);
  columnas.fotos.forEach((i) => usada.add(i));
  PISTAS.forEach(([k, re]) => { const i = todas(re)[0]; if (i !== undefined) { (columnas as any)[k] = i; usada.add(i); } });
  if (columnas.nombre < 0 && columnas.descripcion >= 0) { columnas.nombre = columnas.descripcion; columnas.descripcion = -1; }
  return { titulos, columnas };
}

export type FilaProveedor = { codigo: string; nombre: string; descripcion: string; subcategoria: string; costo: number | null; stock: number; fotos: string[] };

/** Convierte las filas del archivo usando las columnas elegidas */
export function leerProductos(filas: any[][], titulos: number, c: Columnas): { lista: FilaProveedor[]; sinCodigo: number; repetidos: string[] } {
  const vistos = new Map<string, FilaProveedor>();
  const repetidos: string[] = [];
  let sinCodigo = 0;
  const txt = (f, i) => (i >= 0 ? String(f[i] ?? "").trim() : "");
  filas.slice(titulos + 1).forEach((f) => {
    const codigo = normCodigo(txt(f, c.codigo));
    if (!codigo) { sinCodigo++; return; }
    if (vistos.has(codigo)) { repetidos.push(codigo); return; }
    const costo = c.precio >= 0 ? aNumero(f[c.precio]) : null;
    vistos.set(codigo, {
      codigo, nombre: txt(f, c.nombre), descripcion: txt(f, c.descripcion), subcategoria: txt(f, c.subcategoria),
      costo: costo && costo > 0 ? Math.round(costo * 100) / 100 : null,
      stock: c.stock.reduce((a, i) => a + aStock(f[i]), 0),
      fotos: [...new Set(c.fotos.flatMap((i) => txt(f, i).split(/[|\n]/)).map((u) => u.trim()).filter((u) => /^https?:\/\//i.test(u)))],
    });
  });
  return { lista: [...vistos.values()], sinCodigo, repetidos };
}

/** Subcategoría de la lista (o una sugerida por el nombre), siempre entre las que tú tienes */
export const SUGERIDAS: [RegExp, string][] = [
  // Las específicas van primero; si no tienes esa categoría, se usa la general de más abajo
  [/smart ?watch|reloj/, "Smartwatches"],
  [/proyector/, "Proyectores"],
  [/router|repetidor|access point|\bswitch\b/, "Redes"],
  [/mochila|maletin/, "Mochilas"],
  [/power ?bank|cargador|\bups\b/, "Carga y energía"],
  [/webcam/, "Computación"],
  [/camara|dash ?cam/, "Cámaras"],
  [/audifono|parlante|auricular|headset|microfono|soundbar|earbud/, "Audio"],
  [/\bssd\b|disco|memoria|pendrive|flash|micro ?sd|\bnvme\b|\bhdd\b/, "Almacenamiento"],
  [/mouse|teclado|monitor|laptop|notebook|webcam|computador|\bpc\b|impresora|router|tablet/, "Computación"],
  [/cargador|cable|adaptador|hub|soporte|funda|power ?bank|mochila|estuche/, "Accesorios"],
];
export function elegirSubcategoria(f: { subcategoria: string; nombre: string; descripcion: string }, propias: string[]) {
  const igual = (t) => propias.find((p) => norm(p) === norm(t).trim()) || "";
  if (f.subcategoria && igual(f.subcategoria)) return igual(f.subcategoria);
  const t = norm(f.nombre);
  const s = SUGERIDAS.find(([re, cat]) => re.test(t) && igual(cat));
  return s ? igual(s[1]) : "";
}

export type Estado = "sube" | "baja" | "nuevo" | "agotado" | "vuelve" | "igual" | "falta" | "sinprecio";
export const ESTADO_TXT: Record<Estado, string> = { sube: "Subió", baja: "Bajó", nuevo: "Nuevo", agotado: "Agotado", vuelve: "Volvió a haber", igual: "Igual", falta: "No vino en la lista", sinprecio: "Sin precio" };

export type FilaPanel = {
  clave: string; id: string | null; codigo: string; interno: string; nombre: string; descripcion: string; subcategoria: string;
  antes: number | null; costo: number | null; estado: Estado; agotado: boolean; fotos: string[]; nFotos: number; margen: number | null; dias: number | null; enTienda: boolean; precioActual: number | null; precioFijo: number | null; aviso: boolean;
  /** Ya lo tenías con otro código (se reconoció por el nombre): código que trae la lista */
  codigoLista?: string;
  /** Se parece a este, pero no es seguro: entra apagado hasta que lo decidas */
  duda?: { codigo: string; marca: string } | null;
};

/** Compara la lista (o nada, si todavía no se subió) con los productos que ya tienes: por código y, si el código es otro, por el nombre.
 *  separados: códigos de la lista que la persona marcó como "Es otro producto" */
export function comparar(lista: FilaProveedor[] | null, tec: any[], subcategorias: string[], separados: string[] = []): FilaPanel[] {
  const mios = new Map(tec.map((p) => [normCodigo(p.provCodigo), p]));
  const base = (p) => ({ clave: normCodigo(p.provCodigo), id: p.id, codigo: p.provCodigo, interno: p.codigo, nombre: p.marca, descripcion: p.descripcion, subcategoria: p.subcategoria, antes: p.provPrecio, nFotos: p.fotos, margen: p.margen, dias: p.diasEntrega, enTienda: p.enTienda, precioActual: p.precio, precioFijo: p.precioFijo, aviso: !!p.aviso });
  if (!lista) return tec.map((p) => ({ ...base(p), costo: p.provPrecio, estado: (p.agotado ? "agotado" : "igual") as Estado, agotado: p.agotado, fotos: [] }));
  // Primero los que coinciden por código; con los que quedan libres se busca por nombre
  const vistos = new Set<string>(lista.filter((f) => mios.has(f.codigo)).map((f) => f.codigo));
  const visibles = tec.filter((p) => p.enTienda), ocultos = tec.filter((p) => !p.enTienda);
  const nuevos: any[] = [];
  const filas: FilaPanel[] = lista.map((f) => {
    let p = mios.get(f.codigo), duda = null;
    const porNombre = !p && !separados.includes(f.codigo);
    if (porNombre) {
      const libres = (l) => l.filter((x) => !vistos.has(normCodigo(x.provCodigo)));
      const a = masParecido(f.nombre, libres(visibles)), b = a?.tipo === "igual" ? a : masParecido(f.nombre, libres(ocultos));
      const m = b?.tipo === "igual" ? b : a;
      if (m?.tipo === "igual") { p = m.p; vistos.add(normCodigo(p.provCodigo)); }
      // Ya se usó en otra fila de esta lista, o solo se parece: no se agrega sin preguntar
      else { const d = masParecido(f.nombre, [...nuevos, ...tec]); duda = d ? { codigo: d.p.codigo, marca: d.p.marca } : null; }
    }
    const agotado = f.stock <= 0;
    if (!p) nuevos.push({ codigo: f.codigo, marca: f.nombre });
    if (!p) return {
      duda, clave: f.codigo, id: null, codigo: f.codigo, interno: "", nombre: f.nombre || f.codigo, descripcion: f.descripcion, subcategoria: elegirSubcategoria(f, subcategorias),
      antes: null, costo: f.costo, estado: agotado ? "agotado" : f.costo == null ? "sinprecio" : "nuevo", agotado, fotos: f.fotos, nFotos: 0, margen: null, dias: null, enTienda: !duda, precioActual: null, precioFijo: null, aviso: false,
    };
    const costo = f.costo ?? p.provPrecio;
    const estado: Estado = agotado ? "agotado" : f.costo == null ? "sinprecio" : costo > p.provPrecio ? "sube" : costo < p.provPrecio ? "baja" : p.agotado ? "vuelve" : "igual";
    return { ...base(p), codigoLista: porNombre ? f.codigo : undefined, descripcion: p.descripcion || f.descripcion, costo, estado, agotado, fotos: f.fotos };
  });
  tec.filter((p) => !vistos.has(normCodigo(p.provCodigo))).forEach((p) => filas.push({ ...base(p), costo: p.provPrecio, estado: "falta", agotado: p.agotado, fotos: [] }));
  return filas;
}

/** Busca a qué producto pertenece una foto por su nombre: TF-T23-YW.jpg o TF-T23-YW-2.jpg */
const limpio = (t) => String(t || "").toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "");
export function asignarFoto(archivo: string, tec: any[]): { p: any; orden: number } | null {
  const n = limpio(archivo.replace(/\.[a-z0-9]+$/i, ""));
  const buscar = (c) => tec.find((p) => limpio(p.provCodigo) === c);
  const exacto = buscar(n);
  if (exacto) return { p: exacto, orden: 1 };
  const m = n.match(/^(.+)-(\d{1,2})$/);
  const p = m && buscar(m[1]);
  return p ? { p, orden: Number(m[2]) } : null;
}

// ---------- Agregar productos por link ----------
/** Saca los códigos de los links pegados (o códigos sueltos), sin repetir */
export function codigosDeLinks(texto: string): { codigos: string[]; malos: string[] } {
  const codigos: string[] = [], malos: string[] = [];
  const poner = (c: string) => { const n = c.replace(/\s+/g, " ").trim(); if (n && !codigos.some((x) => normCodigo(x) === normCodigo(n))) codigos.push(n); };
  // Varios links pegados seguidos también se separan
  String(texto || "").replace(/(https?:\/\/)/gi, "\n$1").split(/[\n\r]+/).map((l) => l.trim()).filter(Boolean).forEach((l) => {
    const m = l.match(/\/producto\/([^?#\s]+)/i);
    if (m && /digicorp/i.test(l)) {
      try { poner(decodeURIComponent(m[1].replace(/\/+$/, ""))); } catch { malos.push(l); }
    } else if (/^https?:|^www\.|\.com/i.test(l) || l.length > 40) malos.push(l);
    else poner(l);
  });
  return { codigos, malos };
}

/** Lee la ficha pública de Digicorp. No trae precio ni stock (solo se ven con cuenta). */
export type Ficha = { ok: boolean; codigo: string; nombre: string; descripcion: string; caracteristicas: string; fotos: string[]; conImagenes: boolean };
const fichas = new Map<string, Ficha>(); // para no pedir dos veces la misma mientras la página está abierta
export async function leerLink(codigo: string): Promise<Ficha> {
  const nada: Ficha = { ok: false, codigo, nombre: "", descripcion: "", caracteristicas: "", fotos: [], conImagenes: false };
  if (fichas.has(normCodigo(codigo))) return fichas.get(normCodigo(codigo));
  try {
    const control = new AbortController(), reloj = setTimeout(() => control.abort(), 15000);
    const r = await fetch(`/digicorp-producto/${encodeURIComponent(codigo)}`, { signal: control.signal }).finally(() => clearTimeout(reloj));
    if (!r.ok || r.status === 204) return nada;
    const f = fichaDigicorp(await r.json(), codigo);
    if (f.ok) fichas.set(normCodigo(codigo), f);
    return f;
  } catch { return nada; }
}

/** Pasa las características (vienen como página web) a texto simple: títulos, "• puntos" y "Dato: valor" en las tablas */
export function textoCaracteristicas(html: string): string {
  const doc = new DOMParser().parseFromString(String(html || "").replace(/src\s*=\s*("data:[^"]*"|'data:[^']*')/gi, ""), "text/html");
  doc.querySelectorAll("script,style,button,svg,head").forEach((x) => x.remove());
  const plano = (n) => String(n.textContent || "").replace(/[\s\u00a0]+/g, " ").trim();
  const lineas: string[] = [];
  let actual = "";
  const cortar = () => { const l = actual.replace(/[\s\u00a0]+/g, " ").trim(); if (l && l !== "•") lineas.push(l); actual = ""; };
  const andar = (n: any) => {
    if (n.nodeType === 3) { actual += n.data; return; }
    if (n.nodeType !== 1) return;
    const tag = n.tagName;
    if (tag === "BR") return cortar();
    if (tag === "TR") { cortar(); const c = Array.from(n.children).map(plano).filter(Boolean); if (c.length) lineas.push("• " + (c.length === 2 ? `${c[0].replace(/:$/, "")}: ${c[1]}` : c.join(" · "))); return; }
    if (tag === "LI") { cortar(); actual = "• "; n.childNodes.forEach((h) => { if (h.nodeType === 1 && /^(P|DIV)$/.test(h.tagName) && (actual === "• " || !actual.trim())) h.childNodes.forEach(andar); else andar(h); }); return cortar(); }
    const bloque = /^(P|DIV|H[1-6]|UL|OL|TABLE|SECTION|ARTICLE|HR|BLOCKQUOTE)$/.test(tag);
    if (/^H[1-6]$/.test(tag)) { cortar(); const x = plano(n); if (x) lineas.push("", x); return; }
    if (bloque && actual.trim() !== "•") cortar();
    n.childNodes.forEach(andar);
    if (bloque) cortar();
  };
  doc.body.childNodes.forEach(andar); cortar();
  return lineas.join("\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, 8000);
}
const MARCA_CAR = "\n\nCaracterísticas\n";
/** Deja tu descripción arriba y pone (o renueva) las características debajo */
export const conCaracteristicas = (descripcion: string, car: string) => (car ? `${String(descripcion || "").split(MARCA_CAR)[0].trim()}${MARCA_CAR}${car}`.trim() : descripcion);

export function fichaDigicorp(d: any, codigo: string): Ficha {
  const limpiar = (t) => String(t || "").replace(/\s+/g, " ").trim();
  if (!d || !limpiar(d.sku)) return { ok: false, codigo, nombre: "", descripcion: "", caracteristicas: "", fotos: [], conImagenes: false };
  const nombre = limpiar(d.nombre);
  // "NOMBRE*DATO*DATO" → "DATO · DATO" (el nombre ya se muestra arriba)
  const partes = limpiar(d.descripcion).split("*").map((x) => x.trim()).filter(Boolean);
  if (partes.length > 1 && norm(partes[0]) === norm(nombre)) partes.shift();
  const fotos = (d.assets?.imagenes || []).slice().sort((a, b) => (a.posicion || 0) - (b.posicion || 0)).map((i) => String(i.url || "")).filter((u) => /^https:\/\//.test(u));
  // Algunas características vienen como imagen: se agregan al final de las fotos
  const html = String(d.assets?.descripcionExtendida || "");
  const enTexto = [...html.matchAll(/<img[^>]+src\s*=\s*["']https:\/\/assets\.digicorp\.com\.bo\/product_assets\/([^"'?#]+)/gi)].map((x) => "/digicorp-imagen/" + x[1]);
  return { ok: true, codigo: limpiar(d.sku), nombre, descripcion: partes.join(" · "), caracteristicas: textoCaracteristicas(html), fotos: [...new Set<string>([...fotos, ...enTexto])], conImagenes: enTexto.length > 0 };
}

// ---------- Completar fotos ----------
export const FOTOS_MINIMO = 3;
export const FOTOS_MAXIMO = 8;
/** Resumen chiquito de una imagen (promedios de 32×32 cuadros) para saber si dos fotos son la misma aunque cambien de tamaño o formato */
export async function huella(archivo: Blob): Promise<number[] | null> {
  try {
    const b = await (window as any).createImageBitmap(archivo);
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const x = c.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
    x.fillStyle = "#fff"; x.fillRect(0, 0, 256, 256); x.imageSmoothingQuality = "high";
    // Las imágenes grandes se achican por mitades, para que el resultado no dependa del tamaño original
    let img: any = b, w = b.width, h = b.height;
    while (w > 512 && h > 512) {
      w = Math.round(w / 2); h = Math.round(h / 2);
      const m = document.createElement("canvas"); m.width = w; m.height = h;
      const y = m.getContext("2d") as CanvasRenderingContext2D;
      y.fillStyle = "#fff"; y.fillRect(0, 0, w, h); y.imageSmoothingQuality = "high"; y.drawImage(img, 0, 0, w, h);
      img = m;
    }
    x.drawImage(img, 0, 0, 256, 256);
    const d = x.getImageData(0, 0, 256, 256).data, r = new Array(32 * 32 * 3).fill(0);
    for (let i = 0; i < 65536; i++) { const k = ((i >> 11) * 32 + ((i & 255) >> 3)) * 3; r[k] += d[i * 4] / 64; r[k + 1] += d[i * 4 + 1] / 64; r[k + 2] += d[i * 4 + 2] / 64; }
    const forma = (b.width / b.height) * 100;
    b.close?.();
    return [forma, ...r];
  } catch { return null; }
}
export const diferencia = (a: number[], b: number[]) => a.slice(1).reduce((s, v, i) => s + Math.abs(v - b[i + 1]), 0) / (a.length - 1);
export const mismaFoto = (a: number[] | null, b: number[] | null) => !!a && !!b && Math.abs(a[0] - b[0]) < 3 && diferencia(a, b) < 1.7;

/** Busca productos en Digicorp por nombre o modelo (buscador público de su página) */
export async function buscarDigicorp(q: string): Promise<{ codigo: string; nombre: string; marca: string; foto: string }[] | null> {
  try {
    const control = new AbortController(), reloj = setTimeout(() => control.abort(), 15000);
    const r = await fetch("/digicorp-buscar", { method: "POST", headers: { "Content-Type": "application/json", "X-Pais": "BO" }, body: JSON.stringify({ q, limit: 24, offset: 0 }), signal: control.signal }).finally(() => clearTimeout(reloj));
    if (!r.ok) return null;
    const d = await r.json(), t = (x) => String(x || "").replace(/\s+/g, " ").trim();
    return (d.items || []).map((x) => ({ codigo: t(x.Codigo_Producto), nombre: t(x.Nombre_Producto_Corto), marca: t(x.Descripcion_Marca_Corto), foto: /^https:/.test(x.Img_Principal_Prod || "") ? x.Img_Principal_Prod : "" })).filter((x) => x.codigo);
  } catch { return null; }
}
