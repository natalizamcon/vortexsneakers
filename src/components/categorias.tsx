// Categorías de tecnología: elegir una, crear otra ahí mismo y administrarlas (solo administradores).
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Btn, Input, Modal, Spinner, useBusy, inputCls } from "./ui";
import { norm } from "../lib/utils";
import { SUGERIDAS } from "../lib/proveedor";

const NUEVA = "__nueva__";
const limpia = (t) => String(t || "").replace(/\s+/g, " ").trim().slice(0, 60);

/** Agrega una categoría (si ya existe con otras mayúsculas, usa esa). Devuelve el nombre, o "" si no se pudo */
async function crearCategoria(texto, db, actions) {
  const nombre = limpia(texto), subs = db.config.tecSubcategorias;
  if (!nombre) return "";
  const ya = subs.find((s) => norm(s) === norm(nombre));
  if (ya) return ya;
  return (await actions.setConfig({ tecSubcategorias: [...subs, nombre] })) ? nombre : "";
}

/** Lista para elegir categoría; el administrador ve además "+ Nueva categoría…" */
export function ElegirCategoria({ valor, onCambio, db, actions, can, chica = false, label = "Categoría" }) {
  const [creando, run] = useBusy();
  const opciones = [...new Set<string>([...db.config.tecSubcategorias, valor].filter(Boolean))];
  const cambiar = (v) => {
    if (v !== NUEVA) return onCambio(v);
    const t = prompt("Nombre de la nueva categoría:");
    if (limpia(t)) run(async () => { const n = await crearCategoria(t, db, actions); if (n) onCambio(n); });
  };
  return (
    <select value={valor} disabled={creando} onChange={(e) => cambiar(e.target.value)} aria-label={label}
      className={chica ? `text-xs rounded-md border bg-white px-1 py-0.5 max-w-36 ${valor ? "border-slate-200 text-slate-600" : "border-amber-300 text-amber-800"}` : inputCls}>
      <option value="">Elige categoría</option>
      {opciones.map((s) => <option key={s} value={s}>{s}</option>)}
      {can?.admin && <option value={NUEVA}>+ Nueva categoría…</option>}
    </select>
  );
}

/** Ver, agregar y quitar categorías (se usa en Proveedor y en Configuración) */
export function EditorCategorias({ db, actions }) {
  const [texto, setTexto] = useState("");
  const [busy, run] = useBusy();
  const subs = db.config.tecSubcategorias;
  const usan = (s) => db.tec.filter((p) => p.subcategoria === s).length;
  const tiene = (t) => subs.some((s) => norm(s) === norm(limpia(t)));
  const agregar = (t) => run(async () => { if (await crearCategoria(t, db, actions)) setTexto(""); });
  const [borrar, setBorrar] = useState(null); // categoría que se va a eliminar
  const [destino, setDestino] = useState("");
  // También las que ya no están en la lista pero algún producto todavía usa: así se pueden eliminar del todo
  const todas = [...new Set<string>([...subs, ...db.tec.map((p) => p.subcategoria).filter(Boolean)])];
  const pedirBorrar = (s) => { setDestino(""); setBorrar(s); };
  const eliminar = () => run(async () => { if (await actions.eliminarCategoria(borrar, destino)) setBorrar(null); });
  const ideas = [...new Set([...SUGERIDAS.map(([, s]) => s), "Gaming"])].filter((s) => !tiene(s));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {todas.map((s) => <span key={s} className="inline-flex items-center gap-1 rounded-lg bg-slate-100 pl-3 text-sm font-medium text-slate-800">{s} <span className="text-xs text-slate-500">({usan(s)})</span><button type="button" disabled={busy} onClick={() => pedirBorrar(s)} className="w-10 h-10 grid place-items-center text-rose-600 hover:bg-rose-50 rounded-lg" aria-label={`Eliminar categoría ${s}`} title="Eliminar"><Trash2 size={15} /></button></span>)}
        {!todas.length && <span className="text-sm text-slate-500">No tienes categorías. Agrega una abajo.</span>}
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (limpia(texto) && !tiene(texto) && !busy) agregar(texto); }}>
        <Input placeholder="Nueva categoría (ej.: Gaming)" aria-label="Nueva categoría" maxLength={60} value={texto} onChange={(e) => setTexto(e.target.value)} />
        <Btn type="submit" disabled={busy || !limpia(texto) || tiene(texto)}>{busy ? <Spinner /> : null} Agregar</Btn>
      </form>
      {limpia(texto) && tiene(texto) && <p className="text-xs text-amber-800">Esa categoría ya existe.</p>}
      {borrar && (
        <Modal title={`Eliminar “${borrar}”`} onClose={() => { if (!busy) setBorrar(null); }} footer={<><Btn variant="ghost" disabled={busy} onClick={() => setBorrar(null)}>Cancelar</Btn><Btn variant="danger" disabled={busy} onClick={eliminar}>{busy ? <Spinner /> : <Trash2 size={15} />} Eliminar categoría</Btn></>}>
          {usan(borrar) ? (
            <label className="block text-sm text-slate-700">{usan(borrar) === 1 ? "1 producto la usa" : `${usan(borrar)} productos la usan`}. No se borran: ¿a qué categoría pasan?
              <select className={inputCls + " mt-2"} value={destino} disabled={busy} onChange={(e) => setDestino(e.target.value)} aria-label="Pasar los productos a"><option value="">Dejarlos sin categoría</option>{todas.filter((s) => s !== borrar).map((s) => <option key={s} value={s}>{s}</option>)}</select>
            </label>
          ) : <p className="text-sm text-slate-700">Ningún producto la usa.</p>}
        </Modal>
      )}
      {ideas.length > 0 && <div><div className="text-xs text-slate-500 mb-1.5">Ideas: toca para agregar</div><div className="flex flex-wrap gap-2">
        {ideas.map((s) => <button key={s} type="button" disabled={busy} onClick={() => agregar(s)} className="h-9 inline-flex items-center gap-1 rounded-lg border border-dashed border-purple-400 px-2.5 text-sm font-medium text-purple-700 disabled:opacity-50"><Plus size={14} /> {s}</button>)}
      </div></div>}
    </div>
  );
}

export const CategoriasModal = ({ db, actions, onClose }) => (
  <Modal title="Categorías de tecnología" onClose={onClose} footer={<Btn onClick={onClose}>Listo</Btn>}>
    <EditorCategorias db={db} actions={actions} />
    <p className="text-xs text-slate-500">El número dice cuántos productos la usan. El cliente solo ve las categorías que tienen productos.</p>
  </Modal>
);
