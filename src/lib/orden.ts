// En qué orden se ven los productos en la tienda. Lo usan la tienda y la página "Orden de la tienda".
//  destacados: ids que van primero al entrar (configuracion.tienda_orden)
//  vitrina (configuracion.tienda_vitrina): { porCategoria, categorias: [nombres], productos: [ids] }
//    porCategoria = después de los primeros, los demás salen agrupados por categoría
//    productos    = lugar de cada producto dentro de su categoría
// Las listas llegan siempre con los más nuevos primero: a igual lugar, se respeta eso.
export type Vitrina = { porCategoria: boolean; categorias: string[]; productos: string[] };
export const SIN_CATEGORIA = "Sin categoría";
export const grupoDe = (p: any): string => (p.esTec ? p.subcategoria || SIN_CATEGORIA : "Tenis");

const textos = (x: any): string[] => (Array.isArray(x) ? x.filter((y) => typeof y === "string") : []);
export const leerVitrina = (v: any): Vitrina => ({ porCategoria: !!v?.porCategoria, categorias: textos(v?.categorias), productos: textos(v?.productos) });

/** Todas las categorías en su orden: las que acomodaste, luego las demás; "Sin categoría" siempre al final */
export function ordenarCategorias(v: Vitrina, propias: string[], productos: any[]): string[] {
  const hay = [...new Set<string>(["Tenis", ...propias, ...productos.map(grupoDe)])].filter((c) => c !== SIN_CATEGORIA);
  const l = [...new Set([...v.categorias.filter((c) => hay.includes(c)), ...hay])];
  return productos.some((p) => grupoDe(p) === SIN_CATEGORIA) ? [...l, SIN_CATEGORIA] : l;
}

const lugares = (l: string[]) => { const m = new Map(l.map((x, i) => [x, i])); return (x: string) => m.get(x) ?? 1e9; };
const porClaves = (l: any[], claves: (p: any) => number[]) =>
  l.map((p) => [p, claves(p)] as [any, number[]]).sort(([, a], [, b]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; }).map(([p]) => p);

/** Dentro de una sola categoría */
export function ordenarEnCategoria(l: any[], destacados: string[], v: Vitrina) {
  const d = lugares(destacados), p = lugares(v.productos);
  return porClaves(l, (x) => [p(x.id), d(x.id)]);
}
/** Al entrar (Todo o Tecnología): los destacados y después los demás */
export function ordenarTodo(l: any[], destacados: string[], v: Vitrina, propias: string[]) {
  const d = lugares(destacados), p = lugares(v.productos), c = lugares(v.porCategoria ? ordenarCategorias(v, propias, l) : []);
  return porClaves(l, (x) => (v.porCategoria ? [d(x.id), c(grupoDe(x)), p(x.id)] : [d(x.id)]));
}
