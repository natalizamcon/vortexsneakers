// Categorías de tecnología: elegir una, crear otra ahí mismo y administrarlas (solo administradores).
import { useState } from "react";
import { Plus, X } from "lucide-react";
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
  const quitar = (s) => {
    const n = usan(s);
    if (confirm(n ? `${n} producto(s) usan “${s}”. Si la quitas, la seguirán teniendo hasta que les pongas otra. ¿Quitar?` : `¿Quitar “${s}”?`)) run(async () => { await actions.setConfig({ tecSubcategorias: subs.filter((x) => x !== s) }); });
  };
  const ideas = [...new Set([...SUGERIDAS.map(([, s]) => s), "Gaming"])].filter((s) => !tiene(s));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {subs.map((s) => <span key={s} className="inline-flex items-center gap-1 rounded-lg bg-slate-100 pl-3 text-sm font-medium text-slate-800">{s} <span className="text-xs text-slate-500">({usan(s)})</span><button type="button" disabled={busy} onClick={() => quitar(s)} className="w-9 h-9 grid place-items-center text-slate-400 hover:text-rose-600" aria-label={`Quitar categoría ${s}`}><X size={14} /></button></span>)}
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (limpia(texto) && !tiene(texto) && !busy) agregar(texto); }}>
        <Input placeholder="Nueva categoría (ej.: Gaming)" aria-label="Nueva categoría" maxLength={60} value={texto} onChange={(e) => setTexto(e.target.value)} />
        <Btn type="submit" disabled={busy || !limpia(texto) || tiene(texto)}>{busy ? <Spinner /> : null} Agregar</Btn>
      </form>
      {limpia(texto) && tiene(texto) && <p className="text-xs text-amber-800">Esa categoría ya existe.</p>}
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
