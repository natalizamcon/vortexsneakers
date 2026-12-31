// ¿Dos productos de tecnología son el mismo, aunque tengan otro código? Se decide por el nombre:
// tipo, marca, modelo, medidas y color. "igual" = seguro; "parecido" = que lo decida una persona.
import { norm } from "./utils";

const lista = (t: string) => new Set(t.split(" "));
const RELLENO = lista("con para tipo del los las de la el y a en por full hd pulgada pulgadas usb al o");
const COLORES = lista("negro blanco azul rojo rosa verde gris dorado plateado morado purpura amarillo naranja cyan celeste cafe beige lila black white blue red pink green");
const MARCAS = lista("havit ugreen jbl tapo dahua dimax forza tolsen yaber kingsons maono transformers xiaomi samsung logitech tplink baseus anker sony lenovo hp dell asus kingston sandisk hikvision ezviz redragon philips lg epson canon apple huawei motorola");
const VARIANTES = lista("pro plus max lite mini ultra se");
const SINONIMOS: Record<string, string> = { auriculare: "audifono", auricular: "audifono", headset: "audifono", earbud: "audifono", altavoz: "parlante", powerbank: "power", negra: "negro", blanca: "blanco", roja: "rojo", dorada: "dorado", plateada: "plateado", black: "negro", white: "blanco", blue: "azul", red: "rojo", pink: "rosa", green: "verde", reloj: "smartwatch" };
const MEDIDA = /^(\d+(?:\.\d+)?)(w|mp|k|mah|gb|tb|g|d|v|hz|ghz|cm|mm|ml|m)$/;

function partes(nombre: string) {
  const r = { tipo: "", palabras: new Set<string>(), modelos: new Set<string>(), marcas: new Set<string>(), colores: new Set<string>(), variantes: new Set<string>(), medidas: new Map<string, Set<string>>() };
  const medida = (u: string, v: string) => { if (!r.medidas.has(u)) r.medidas.set(u, new Set()); r.medidas.get(u).add(v); };
  const t = norm(nombre).replace(/(\d)\.(\d{3})(?!\d)/g, "$1$2").replace(/(\d),(\d)/g, "$1.$2").replace(/(\d)\s+(mah|gb|tb|mp|w)\b/g, "$1$2").replace(/tp-link/g, "tplink");
  for (let w of t.split(/[^a-z0-9.]+/)) {
    w = w.replace(/^\.+|\.+$/g, "");
    if (!w || RELLENO.has(w)) continue;
    const m = w.match(MEDIDA);
    if (m) { medida(m[2], m[1]); continue; }
    if (/^[\d.]+$/.test(w)) { medida("numero", w); continue; }
    if (/^\d+(x\d+)+(cm)?$/.test(w)) { medida("tamano", w.replace("cm", "")); continue; }
    if (/\d/.test(w)) { r.modelos.add(w); continue; }
    if (w.length < 2) continue;
    if (w.length > 4) w = w.replace(/s$/, "");
    w = SINONIMOS[w] || w;
    if (COLORES.has(w)) { r.colores.add(w); continue; }
    if (VARIANTES.has(w)) r.variantes.add(w);
    if (MARCAS.has(w)) r.marcas.add(w);
    if (!r.tipo) r.tipo = w;
    r.palabras.add(w);
  }
  return r;
}
const comunes = (a: Set<string>, b: Set<string>) => [...a].filter((x) => b.has(x)).length;
const chocan = (a?: Set<string>, b?: Set<string>) => !!a?.size && !!b?.size && !comunes(a, b);

/** nota: más alta = más parecido (para elegir entre varios) */
export function relacion(uno: string, otro: string): { tipo: "igual" | "parecido"; nota: number } | null {
  const limpio = (t) => norm(t).replace(/[^a-z0-9]+/g, " ").trim();
  if (limpio(uno) && limpio(uno) === limpio(otro)) return { tipo: "igual", nota: 3 };
  const a = partes(uno), b = partes(otro);
  // Otra marca, otro color u otra medida: no es el mismo
  if (chocan(a.marcas, b.marcas) || chocan(a.colores, b.colores)) return null;
  for (const [u, v] of a.medidas) if (chocan(v, b.medidas.get(u))) return null;
  const c = comunes(a.palabras, b.palabras), chico = Math.min(a.palabras.size, b.palabras.size);
  const nota = c / (a.palabras.size + b.palabras.size - c || 1);
  const mismoColor = !a.colores.size === !b.colores.size;
  const mismaVariante = comunes(a.variantes, b.variantes) === Math.max(a.variantes.size, b.variantes.size);
  if (a.modelos.size && b.modelos.size) {
    const m = comunes(a.modelos, b.modelos);
    if (m < Math.min(a.modelos.size, b.modelos.size)) return null;
    if (!c) return null;
    return { tipo: a.tipo === b.tipo && mismoColor && mismaVariante ? "igual" : "parecido", nota: 1 + nota };
  }
  if (!a.modelos.size && !b.modelos.size && c >= 2 && nota >= 0.8 && mismoColor && mismaVariante) return { tipo: "igual", nota };
  return c >= 2 && c / chico >= 0.65 ? { tipo: "parecido", nota } : null;
}

/** El producto más parecido de una lista (primero los "igual") */
export function masParecido(nombre: string, productos: any[]): { p: any; tipo: "igual" | "parecido" } | null {
  let mejor = null;
  for (const p of productos) {
    const r = relacion(nombre, p.marca);
    if (!r) continue;
    const nota = r.nota + (r.tipo === "igual" ? 10 : 0);
    if (!mejor || nota > mejor.nota) mejor = { p, tipo: r.tipo, nota };
  }
  return mejor && { p: mejor.p, tipo: mejor.tipo };
}

/** Productos repetidos que ya están en la tienda. Se queda el que tiene video o más fotos (si empatan, el más antiguo) */
export function buscarRepetidos(tec: any[]): { queda: any; sobra: any; seguro: boolean }[] {
  const orden = tec.filter((p) => p.enTienda).sort((a, b) => (b.videos?.length || 0) - (a.videos?.length || 0) || b.fotos - a.fotos || a.codigo.localeCompare(b.codigo, "es", { numeric: true }));
  const quedan = [], pares = [], conPar = new Set();
  for (const p of orden) {
    const m = masParecido(p.marca, quedan);
    if (m?.tipo === "igual") { pares.push({ queda: m.p, sobra: p, seguro: true }); conPar.add(m.p.id); }
    else quedan.push(p);
  }
  // Dudosos: solo entre los que no tienen ya su repetido seguro
  const solos = quedan.filter((p) => !conPar.has(p.id)), usados = new Set();
  solos.forEach((p, i) => {
    const m = masParecido(p.marca, solos.slice(0, i).filter((x) => !usados.has(x.id)));
    if (m) { pares.push({ queda: m.p, sobra: p, seguro: false }); usados.add(p.id); }
  });
  return pares.sort((a, b) => Number(b.seguro) - Number(a.seguro) || a.sobra.codigo.localeCompare(b.sobra.codigo, "es", { numeric: true }));
}
