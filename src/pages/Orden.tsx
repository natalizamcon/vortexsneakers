// "Orden de la tienda" (solo administradores): qué productos van primero al entrar, en qué orden van
// las categorías y cómo se acomodan los productos dentro de cada una. Las reglas están en lib/orden.ts.
import { useState } from "react";
import { ArrowUp, ArrowDown, ArrowUpToLine, ChevronDown, GripVertical, Plus, Search, X, CheckCircle2, Tags } from "lucide-react";
import { Btn, Note, PageHead, ProductPhoto, Spinner, useBusy, inputCls } from "../components/ui";
import { CategoriasModal } from "../components/categorias";
import { bs0, norm } from "../lib/utils";
import { grupoDe, leerVitrina, ordenarCategorias, ordenarEnCategoria, SIN_CATEGORIA } from "../lib/orden";

const seVe = (p) => (p.esTec ? p.enTienda && !p.agotado : p.estado === "Disponible");
const nombre = (p) => `${p.marca} ${p.modelo || ""}`.trim();
const dato = (p) => `${p.codigo} · ${bs0(p.precio)}${p.esTec ? "" : ` · Talla ${String(p.talla).replace(".", ",")}`}`;
const mover = (l, x, a) => { const r = l.filter((y) => y !== x); r.splice(Math.max(0, Math.min(r.length, a)), 0, x); return r; };
const boton = "w-10 h-10 grid place-items-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-25";

/** Lista que se acomoda con flechas (o arrastrando en la computadora) */
function Acomodar({ items, clave, titulo, onCambio, onQuitar = null, busy, children, debajo = null }) {
  const [arrastra, setArrastra] = useState(null);
  const claves = items.map(clave);
  return (
    <ol className="space-y-2">
      {items.map((x, i) => {
        const id = claves[i], t = titulo(x);
        return (
          <li key={id} className={`rounded-xl border bg-white ${arrastra === id ? "border-purple-500 opacity-60" : "border-slate-200"}`}
            onDragOver={(e) => { if (!arrastra) return; e.preventDefault(); e.stopPropagation(); if (arrastra !== id) onCambio(mover(claves, arrastra, i)); }} onDrop={(e) => e.preventDefault()}>
            <div draggable={!busy} onDragStart={(e) => { e.stopPropagation(); setArrastra(id); e.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => setArrastra(null)} className="flex items-center gap-2 p-2">
              <GripVertical size={16} className="hidden sm:block text-slate-400 cursor-grab shrink-0" aria-hidden="true" />
              <span className="w-6 text-center font-extrabold text-purple-700 shrink-0">{i + 1}</span>
              {children(x)}
              <span className={`shrink-0 ${onQuitar ? "grid grid-cols-2 sm:flex" : "flex"}`}>
                <button type="button" className={boton} disabled={busy || i === 0} onClick={() => onCambio(mover(claves, id, i - 1))} aria-label={`Subir ${t}`}><ArrowUp size={18} /></button>
                <button type="button" className={boton} disabled={busy || i === 0} onClick={() => onCambio(mover(claves, id, 0))} aria-label={`Poner primero ${t}`} title="Poner primero"><ArrowUpToLine size={18} /></button>
                <button type="button" className={boton} disabled={busy || i === items.length - 1} onClick={() => onCambio(mover(claves, id, i + 1))} aria-label={`Bajar ${t}`}><ArrowDown size={18} /></button>
                {onQuitar && <button type="button" className={boton} disabled={busy} onClick={() => onQuitar(id)} aria-label={`Quitar de arriba ${t}`} title="Quitar de arriba"><X size={18} /></button>}
              </span>
            </div>
            {debajo?.(x)}
          </li>
        );
      })}
    </ol>
  );
}

const DatosProducto = ({ p }) => (
  <>
    <span className="w-12 h-12 rounded-lg overflow-hidden border border-slate-100 bg-white shrink-0"><ProductPhoto p={p} /></span>
    <span className="flex-1 min-w-0"><span className="block text-sm font-semibold text-slate-900 line-clamp-2">{nombre(p)}</span><span className="block text-xs text-slate-500">{dato(p)}</span>{!seVe(p) && <span className="block text-xs font-semibold text-amber-800">Ahora no se ve en la tienda</span>}</span>
  </>
);

export function OrdenTienda({ db, actions }) {
  const cfg = db.config;
  const porId = new Map<string, any>(db.todos.map((p) => [p.id, p]));
  // Los eliminados y los tenis vendidos salen solos; los agotados conservan su lugar para cuando vuelvan
  const sirve = (p) => p && (p.esTec || (p.estado !== "Vendido" && p.estado !== "Eliminado"));
  const vigente = (l) => (l || []).filter((id) => sirve(porId.get(id)));
  const [pestana, setPestana] = useState("primero");
  const [borrador, setBorrador] = useState(null); // { orden?, vitrina? }; null = sin cambios
  const [abierta, setAbierta] = useState("");
  const [verCategorias, setVerCategorias] = useState(false);
  const [ver, setVer] = useState("Todo");
  const [q, setQ] = useState("");
  const [tope, setTope] = useState(40);
  const [busy, run] = useBusy();
  if (!cfg.tiendaOrden || !cfg.vitrina) return <div className="max-w-3xl"><PageHead title="Orden de la tienda" /><Note tone="rose">Falta un paso: pega en Supabase el archivo <b>supabase/22_actualizacion_orden_categorias.sql</b> y recarga esta página. Lo que ya ordenaste no se pierde.</Note></div>;

  const orden: string[] = vigente(borrador?.orden || cfg.tiendaOrden);
  const vitrina = borrador?.vitrina || leerVitrina(cfg.vitrina);
  const cambiar = (c) => setBorrador((b) => ({ ...b, ...c }));
  const setOrden = (l) => cambiar({ orden: l });
  const setVitrina = (c) => cambiar({ vitrina: { ...vitrina, ...c } });

  const nuevosPrimero = [...db.todos].filter(sirve).sort((a, b) => String(b.fechaIngreso).localeCompare(String(a.fechaIngreso)) || b.codigo.localeCompare(a.codigo));
  const puestos = new Set(orden);
  const resto = nuevosPrimero.filter((p) => seVe(p) && !puestos.has(p.id) && (ver === "Todo" || p.esTec === (ver === "Tecnología")) && norm(`${p.codigo} ${nombre(p)} ${p.color || ""} ${p.subcategoria}`).includes(norm(q).trim()));
  const categorias = ordenarCategorias(vitrina, cfg.tecSubcategorias, nuevosPrimero);
  const deCategoria = (c) => ordenarEnCategoria(nuevosPrimero.filter((p) => grupoDe(p) === c && (p.esTec ? p.enTienda : true)), orden, vitrina);
  const acomodarEn = (c, ids) => { const suyos = new Set(ids); setVitrina({ productos: [...vigente(vitrina.productos).filter((id) => !suyos.has(id)), ...ids] }); };

  const guardar = () => run(async () => {
    const c: any = {};
    if (borrador.orden) c.tiendaOrden = orden;
    if (borrador.vitrina) c.vitrina = { ...vitrina, categorias: categorias.filter((x) => x !== SIN_CATEGORIA), productos: vigente(vitrina.productos) };
    if (await actions.setConfig(c)) setBorrador(null);
  });

  return (
    <div className="max-w-3xl space-y-4">
      <PageHead title="Orden de la tienda" desc="Elige qué ve primero el cliente al entrar y cómo se acomoda cada categoría." />
      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-200/60 p-1" role="tablist">
        {[["primero", "Al entrar"], ["categorias", "Por categorías"]].map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={pestana === k} onClick={() => setPestana(k)} className={`rounded-lg py-2.5 text-sm font-bold ${pestana === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"}`}>{l}</button>)}
      </div>

      {pestana === "primero" && (
        <>
          <section className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4">
            <h2 className="text-sm font-bold text-slate-900 mb-2">Van primero ({orden.length})</h2>
            {!orden.length && <p className="text-sm text-slate-500 py-4 text-center">Todavía no elegiste ninguno. Toca <b>+ Poner arriba</b> en los productos de abajo.</p>}
            <Acomodar items={orden.map((id) => porId.get(id))} clave={(p) => p.id} titulo={nombre} onCambio={setOrden} onQuitar={(id) => setOrden(orden.filter((x) => x !== id))} busy={busy}>{(p) => <DatosProducto p={p} />}</Acomodar>
          </section>
          <section className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Los demás productos</h2>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex gap-1.5">{["Todo", "Tenis", "Tecnología"].map((s) => <button key={s} type="button" aria-pressed={ver === s} onClick={() => { setVer(s); setTope(40); }} className={`rounded-lg px-3 py-2 text-[13px] font-semibold ${ver === s ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>{s}</button>)}</div>
              <div className="relative flex-1"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" /><input className={inputCls + " pl-9"} placeholder="Buscar producto o código" aria-label="Buscar producto" value={q} onChange={(e) => { setQ(e.target.value); setTope(40); }} /></div>
            </div>
            <ul className="divide-y divide-slate-100">
              {resto.slice(0, tope).map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-2">
                  <DatosProducto p={p} />
                  <Btn size="sm" variant="outline" className="h-10 shrink-0" disabled={busy} onClick={() => setOrden([...orden, p.id])} aria-label={`Poner arriba ${nombre(p)} ${p.codigo}`}><Plus size={14} /> Poner arriba</Btn>
                </li>
              ))}
            </ul>
            {!resto.length && <p className="py-6 text-center text-sm text-slate-500">No hay más productos con esa búsqueda.</p>}
            {resto.length > tope && <Btn variant="outline" className="w-full" onClick={() => setTope(tope + 60)}>Ver más ({resto.length - tope})</Btn>}
          </section>
        </>
      )}

      {pestana === "categorias" && (
        <>
          <fieldset className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4 text-sm" disabled={busy}>
            <legend className="sr-only">Cómo salen los demás productos</legend>
            <div className="font-bold text-slate-900 mb-1">Al entrar, después de los que van primero, mostrar los demás:</div>
            {[[true, "Agrupados por categoría", "en el orden de abajo"], [false, "Los más nuevos primero", "sin agrupar"]].map(([v, t, d]: any) => (
              <label key={t} className="flex items-center gap-2 py-1.5 cursor-pointer"><input type="radio" name="agrupar" className="w-5 h-5 accent-purple-700" checked={vitrina.porCategoria === v} onChange={() => setVitrina({ porCategoria: v })} /><span><b>{t}</b> <span className="text-slate-500">({d})</span></span></label>
            ))}
          </fieldset>
          <section className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">Categorías</h2>
              <Btn size="sm" variant="outline" className="h-10" disabled={busy} onClick={() => setVerCategorias(true)}><Tags size={14} /> Agregar o eliminar</Btn>
            </div>
            <p className="text-xs text-slate-500">Toca una categoría para acomodar sus productos. Los productos nuevos entran al final de las que ya acomodaste.</p>
            <Acomodar items={categorias} clave={(c) => c} titulo={(c) => c} busy={busy} onCambio={(l) => setVitrina({ categorias: l.filter((c) => c !== SIN_CATEGORIA) })}
              debajo={(c) => abierta === c && (
                <div className="border-t border-slate-200 bg-slate-50 rounded-b-xl p-2">
                  {deCategoria(c).length ? <Acomodar items={deCategoria(c)} clave={(p) => p.id} titulo={nombre} busy={busy} onCambio={(ids) => acomodarEn(c, ids)}>{(p) => <DatosProducto p={p} />}</Acomodar> : <p className="py-3 text-center text-sm text-slate-500">No tiene productos: el cliente no la ve.</p>}
                </div>
              )}>
              {(c) => (
                <button type="button" aria-expanded={abierta === c} onClick={() => setAbierta(abierta === c ? "" : c)} className="flex-1 min-w-0 min-h-11 flex items-center gap-2 text-left">
                  <span className="min-w-0"><span className="block text-sm font-bold text-slate-900 break-words">{c}</span><span className="block text-xs text-slate-500">{deCategoria(c).length} producto{deCategoria(c).length === 1 ? "" : "s"}</span></span>
                  <ChevronDown size={16} className={`shrink-0 text-slate-500 transition-transform ${abierta === c ? "rotate-180" : ""}`} />
                </button>
              )}
            </Acomodar>
          </section>
        </>
      )}

      {borrador && (
        <div className="sticky bottom-20 lg:bottom-2 z-10 flex items-center justify-end gap-2 rounded-xl bg-white border border-slate-200 shadow-lg p-2.5">
          <span className="flex-1 text-sm text-slate-600">Cambios sin guardar</span>
          <Btn variant="outline" className="h-11" disabled={busy} onClick={() => setBorrador(null)}>Descartar</Btn>
          <Btn className="h-11 font-bold" disabled={busy} onClick={guardar}>{busy ? <Spinner /> : <CheckCircle2 size={16} />} Guardar orden</Btn>
        </div>
      )}
      {verCategorias && <CategoriasModal db={db} actions={actions} onClose={() => setVerCategorias(false)} />}
    </div>
  );
}
