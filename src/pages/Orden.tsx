// "Orden de la tienda" (solo administradores): elegir qué productos van primero y en qué orden.
// Se guarda en configuracion.tienda_orden (lista de ids); los demás salen después, los más nuevos primero.
import { useState } from "react";
import { ArrowUp, ArrowDown, ArrowUpToLine, GripVertical, Plus, Search, X, CheckCircle2 } from "lucide-react";
import { Btn, Note, PageHead, ProductPhoto, Spinner, useBusy, inputCls } from "../components/ui";
import { bs0, norm } from "../lib/utils";

const seVe = (p) => (p.esTec ? p.enTienda && !p.agotado : p.estado === "Disponible");
const nombre = (p) => `${p.marca} ${p.modelo || ""}`.trim();
const dato = (p) => `${p.codigo} · ${bs0(p.precio)}${p.esTec ? "" : ` · Talla ${String(p.talla).replace(".", ",")}`}`;

export function OrdenTienda({ db, actions }) {
  const guardado = db.config.tiendaOrden;
  const porId = new Map<string, any>(db.todos.map((p) => [p.id, p]));
  // Los eliminados y los tenis vendidos salen solos; los agotados conservan su lugar para cuando vuelvan
  const vigente = (l) => (l || []).filter((id) => { const p = porId.get(id); return p && (p.esTec || (p.estado !== "Vendido" && p.estado !== "Eliminado")); });
  const [borrador, setBorrador] = useState(null); // null = sin cambios
  const [ver, setVer] = useState("Todo");
  const [q, setQ] = useState("");
  const [tope, setTope] = useState(40);
  const [arrastra, setArrastra] = useState(null);
  const [busy, run] = useBusy();
  if (!guardado) return <div className="max-w-3xl"><PageHead title="Orden de la tienda" /><Note tone="rose">Falta un paso: pega en Supabase el archivo <b>supabase/21_actualizacion_orden_tienda.sql</b> y recarga esta página.</Note></div>;

  const orden: string[] = vigente(borrador || guardado);
  const mover = (id, a) => { const l = orden.filter((x) => x !== id); l.splice(Math.max(0, Math.min(l.length, a)), 0, id); setBorrador(l); };
  const quitar = (id) => setBorrador(orden.filter((x) => x !== id));
  const puestos = new Set(orden);
  const resto = db.todos.filter((p) => seVe(p) && !puestos.has(p.id) && (ver === "Todo" || p.esTec === (ver === "Tecnología")) && norm(`${p.codigo} ${nombre(p)} ${p.color || ""} ${p.subcategoria}`).includes(norm(q).trim()))
    .sort((a, b) => String(b.fechaIngreso).localeCompare(String(a.fechaIngreso)) || b.codigo.localeCompare(a.codigo));
  const guardar = () => run(async () => { if (await actions.setConfig({ tiendaOrden: orden })) setBorrador(null); });
  const boton = "w-10 h-10 grid place-items-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-25";

  return (
    <div className="max-w-3xl space-y-4">
      <PageHead title="Orden de la tienda" desc="Elige qué productos ve primero el cliente al entrar. Los demás salen después, los más nuevos primero." />
      <section className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4">
        <h2 className="text-sm font-bold text-slate-900 mb-2">Van primero ({orden.length})</h2>
        {!orden.length && <p className="text-sm text-slate-500 py-4 text-center">Todavía no elegiste ninguno. Toca <b>+ Poner arriba</b> en los productos de abajo.</p>}
        <ol className="space-y-2">
          {orden.map((id, i) => {
            const p = porId.get(id);
            return (
              <li key={id} draggable={!busy} onDragStart={(e) => { setArrastra(id); e.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => setArrastra(null)}
                onDragOver={(e) => { if (!arrastra) return; e.preventDefault(); if (arrastra !== id) mover(arrastra, i); }} onDrop={(e) => e.preventDefault()}
                className={`flex items-center gap-2 rounded-xl border p-2 bg-white ${arrastra === id ? "border-purple-500 opacity-60" : "border-slate-200"}`}>
                <GripVertical size={16} className="hidden sm:block text-slate-400 cursor-grab shrink-0" aria-hidden="true" />
                <span className="w-6 text-center font-extrabold text-purple-700 shrink-0">{i + 1}</span>
                <span className="w-12 h-12 rounded-lg overflow-hidden border border-slate-100 bg-white shrink-0"><ProductPhoto p={p} /></span>
                <span className="flex-1 min-w-0"><span className="block text-sm font-semibold text-slate-900 line-clamp-2">{nombre(p)}</span><span className="block text-xs text-slate-500">{dato(p)}</span>{!seVe(p) && <span className="block text-xs font-semibold text-amber-800">Ahora no se ve en la tienda</span>}</span>
                <span className="grid grid-cols-2 sm:flex shrink-0">
                  <button type="button" className={boton} disabled={busy || i === 0} onClick={() => mover(id, i - 1)} aria-label={`Subir ${nombre(p)}`}><ArrowUp size={18} /></button>
                  <button type="button" className={boton} disabled={busy || i === 0} onClick={() => mover(id, 0)} aria-label={`Poner primero ${nombre(p)}`} title="Poner primero"><ArrowUpToLine size={18} /></button>
                  <button type="button" className={boton} disabled={busy || i === orden.length - 1} onClick={() => mover(id, i + 1)} aria-label={`Bajar ${nombre(p)}`}><ArrowDown size={18} /></button>
                  <button type="button" className={boton} disabled={busy} onClick={() => quitar(id)} aria-label={`Quitar de arriba ${nombre(p)}`} title="Quitar de arriba"><X size={18} /></button>
                </span>
              </li>
            );
          })}
        </ol>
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
              <span className="w-12 h-12 rounded-lg overflow-hidden border border-slate-100 bg-white shrink-0"><ProductPhoto p={p} /></span>
              <span className="flex-1 min-w-0"><span className="block text-sm font-semibold text-slate-900 line-clamp-2">{nombre(p)}</span><span className="block text-xs text-slate-500">{dato(p)}</span></span>
              <Btn size="sm" variant="outline" className="h-10 shrink-0" disabled={busy} onClick={() => setBorrador([...orden, p.id])} aria-label={`Poner arriba ${nombre(p)} ${p.codigo}`}><Plus size={14} /> Poner arriba</Btn>
            </li>
          ))}
        </ul>
        {!resto.length && <p className="py-6 text-center text-sm text-slate-500">No hay más productos con esa búsqueda.</p>}
        {resto.length > tope && <Btn variant="outline" className="w-full" onClick={() => setTope(tope + 60)}>Ver más ({resto.length - tope})</Btn>}
      </section>

      {borrador && (
        <div className="sticky bottom-20 lg:bottom-2 z-10 flex items-center justify-end gap-2 rounded-xl bg-white border border-slate-200 shadow-lg p-2.5">
          <span className="flex-1 text-sm text-slate-600">Cambios sin guardar</span>
          <Btn variant="outline" className="h-11" disabled={busy} onClick={() => setBorrador(null)}>Descartar</Btn>
          <Btn className="h-11 font-bold" disabled={busy} onClick={guardar}>{busy ? <Spinner /> : <CheckCircle2 size={16} />} Guardar orden</Btn>
        </div>
      )}
    </div>
  );
}
