import { useState, useMemo, useEffect, useRef } from "react";
import { LayoutDashboard, Package, Truck, Users, ShoppingBag, Wallet, BarChart3, Shield, Settings, Search, Plus, X, Menu, Bell, LogOut, LayoutGrid, List, Clock, CheckCircle2, AlertTriangle, Boxes, Receipt, History, Camera, Phone, MapPin, Lock, Download, FileText, Layers, UserPlus, CreditCard, Ban, Upload, ChevronRight, Eye, EyeOff, Building2, CalendarDays, BellRing, ChevronLeft, Pencil, Trash2, MoreHorizontal, KeyRound, Printer, RefreshCw, ImagePlus, UserCog, Star } from "lucide-react";
import { AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { C, pad2, isoLocal, NOW, TODAY, tick, addDays, diffDays, bs, bs0, fdate, sum, ftime, COLORS, ESTADOS_PEDIDO, DEPARTAMENTOS, TIPOS_EVENTO, RECORDATORIOS, MESES, DIAS, DIAS_LARGO, evDate, fechaLarga, recLabel, agendaEvents, reminderState, TIPOS_ENTREGA, GASTO_CATS, saleTotal, saleCost, paidOf, payState, lotTotal, pCost, computeMetrics, MARCAS, colorHex, ROLES, ACCESO, permisos, exportarCSV } from "../lib/utils";
import { Isotipo, Logo, Sneaker, Btn, PILL, Pill, Panel, Field, inputCls, Input, Select, Modal, Stat, PageHead, MRow, Table, Td, Note, ProductPhoto, useBusy, Spinner, PasswordInput } from "../components/ui";
import { MapaPaqueteria, PAQUETERIA_INICIAL, RECOJO_TIENDA_INICIAL, coordsDeEnlace } from "../components/mapa";
import { VERSION } from "../version";

export function Activity({ db, userName }) {
  const [u, setU] = useState("todos");
  const list = db.audit.filter((a) => u === "todos" || a.user === u).sort((a, b) => b.ts.localeCompare(a.ts));
  return (
    <div>
      <PageHead title="Actividad" route="/actividad" desc="Registro de quién hizo qué y cuándo (últimas 800 acciones). Nadie puede editarlo ni borrarlo.">
        <div className="w-56"><Select value={u} onChange={(e) => setU(e.target.value)} options={[{ value: "todos", label: "Todos los usuarios" }, ...db.users.map((x) => ({ value: x.id, label: x.nombre }))]} /></div>
      </PageHead>
      <Panel>
        {!list.length && <p className="text-sm text-slate-400 text-center py-8">Todavía no hay actividad registrada.</p>}
        <ol className="relative border-l-2 border-slate-200 ml-2 space-y-4">
          {list.map((a) => (
            <li key={a.id} className="ml-5">
              <span className={`absolute -left-2 w-3 h-3 rounded-full ring-4 ring-white ${db.users.findIndex((x) => x.id === a.user) % 2 ? "bg-purple-500" : "bg-cyan-500"}`} />
              <div className="text-sm"><span className="font-medium">{userName(a.user)}</span> · {a.accion} <span className="font-medium">{a.entidad}</span></div>
              <div className="text-xs text-slate-500">{a.detalle} · {ftime(a.ts)}</div>
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}

export function ConfigPage({ db, actions }) {
  const [canal, setCanal] = useState("");
  const [met, setMet] = useState("");
  const [dest, setDest] = useState("");
  const cfg = db.config;
  return (
    <div>
      <PageHead title="Configuración" route="/configuracion" desc={`Listas y reglas que el sistema usa en todos los módulos. Versión de la app: ${VERSION}`} />
      <div className="mb-4"><TiendaConfig cfg={cfg} actions={actions} /></div>
      <div className="mb-4"><TecConfig db={db} cfg={cfg} actions={actions} /></div>
      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title="Canales de venta">
          <div className="flex flex-wrap gap-2 mb-3">{cfg.canales.map((c) => <Chip key={c} tone="Activa" onRemove={() => { if (confirm(`¿Quitar “${c}”?`)) actions.setConfig({ canales: cfg.canales.filter((x) => x !== c) }); }}>{c}</Chip>)}</div>
          <div className="flex gap-2"><Input placeholder="Nuevo canal (ej.: Marketplace)" value={canal} onChange={(e) => setCanal(e.target.value)} /><Btn disabled={!canal} onClick={async () => { if (await actions.setConfig({ canales: [...cfg.canales, canal.trim()] })) setCanal(""); }}>Agregar</Btn></div>
        </Panel>
        <Panel title="Destinos de encomienda" sub="Los 9 departamentos vienen cargados; agrega provincias u otros lugares">
          <div className="flex flex-wrap gap-2 mb-3">{cfg.destinos.map((c) => <Chip key={c} tone={DEPARTAMENTOS.includes(c) ? "Americano" : "Coreano"} onRemove={() => { if (confirm(`¿Quitar “${c}”?`)) actions.setConfig({ destinos: cfg.destinos.filter((x) => x !== c) }); }}>{c}</Chip>)}</div>
          <div className="flex gap-2"><Input placeholder="Nuevo destino (ej.: Montero)" value={dest} onChange={(e) => setDest(e.target.value)} /><Btn disabled={!dest.trim()} onClick={async () => { if (await actions.addDestino(dest.trim())) setDest(""); }}>Agregar</Btn></div>
        </Panel>
        <Panel title="Métodos de pago">
          <div className="flex flex-wrap gap-2 mb-3">{cfg.metodos.map((c) => <Chip key={c} tone="Disponible" onRemove={() => { if (confirm(`¿Quitar “${c}”?`)) actions.setConfig({ metodos: cfg.metodos.filter((x) => x !== c) }); }}>{c}</Chip>)}</div>
          <div className="flex gap-2"><Input placeholder="Nuevo método (ej.: Tigo Money)" value={met} onChange={(e) => setMet(e.target.value)} /><Btn disabled={!met} onClick={async () => { if (await actions.setConfig({ metodos: [...cfg.metodos, met.trim()] })) setMet(""); }}>Agregar</Btn></div>
        </Panel>
        <Panel title="Reglas de operación">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Vigencia de reservas por defecto"><Select value={cfg.vigenciaHoras} onChange={(e) => actions.setConfig({ vigenciaHoras: Number(e.target.value) })} options={[24, 48, 72].map((h) => ({ value: h, label: `${h} horas` }))} /></Field>
            <Field label="Baja rotación desde"><Select value={cfg.diasBajaRotacion} onChange={(e) => actions.setConfig({ diasBajaRotacion: Number(e.target.value) })} options={[15, 30, 45, 60].map((d) => ({ value: d, label: `${d} días` }))} /></Field>
          </div>
        </Panel>
        <Panel title="Identidad visual">
          <div className="flex gap-3">{[["Turquesa", C.teal], ["Lila", C.lila], ["Blanco", "#ffffff"], ["Gris", C.gray], ["Tinta", C.ink]].map(([n, h]) => <div key={n} className="text-center"><div className="w-12 h-12 rounded-xl border border-slate-200" style={{ background: h }} /><div className="text-xs text-slate-500 mt-1">{n}</div></div>)}</div>
        </Panel>
      </div>
    </div>
  );
}

/** Tecnología bajo pedido: margen general, redondeo, días y subcategorías */
function TecConfig({ db, cfg, actions }) {
  const [margen, setMargen] = useState(String(cfg.tecMargen));
  const [dias, setDias] = useState(String(cfg.tecDias));
  const [red, setRed] = useState(cfg.tecRedondeo);
  const [sub, setSub] = useState("");
  const [busy, run] = useBusy();
  const m = Number(margen), d = Number(dias);
  const mal = margen.trim() === "" || !(m >= 0 && m <= 500) || !(Number.isInteger(d) && d >= 1 && d <= 60);
  const cambios = m !== cfg.tecMargen || d !== cfg.tecDias || red !== cfg.tecRedondeo;
  const subs = cfg.tecSubcategorias;
  const quitar = (s) => {
    const n = db.tec.filter((p) => p.subcategoria === s).length;
    if (confirm(n ? `${n} producto(s) usan “${s}”. Si la quitas, la seguirán teniendo hasta que les pongas otra. ¿Quitar?` : `¿Quitar “${s}”?`)) actions.setConfig({ tecSubcategorias: subs.filter((x) => x !== s) });
  };
  const nueva = sub.trim().slice(0, 60);
  return (
    <Panel title="Tecnología bajo pedido" sub="Precio de venta = precio del proveedor + margen, redondeado hacia arriba">
      <div className="grid lg:grid-cols-2 gap-4">
        <div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Margen general (%)"><Input type="number" min="0" max="500" inputMode="decimal" value={margen} onChange={(e) => setMargen(e.target.value)} /></Field>
            <Field label="Redondear a"><Select value={red} onChange={(e) => setRed(Number(e.target.value))} options={[1, 5, 10].map((n) => ({ value: n, label: `Bs ${n}` }))} /></Field>
            <Field label="Días de entrega"><Input type="number" min="1" max="60" inputMode="numeric" value={dias} onChange={(e) => setDias(e.target.value)} /></Field>
          </div>
          <div className="flex items-center justify-between gap-3 mt-3">
            <p className="text-xs text-slate-500">{mal ? "Revisa los números: margen de 0 a 500 y días de 1 a 60." : "Al guardar se recalculan los precios, menos en los productos con margen propio (esos solo cambian de redondeo)."}</p>
            <Btn disabled={busy || mal || !cambios} onClick={() => run(async () => { await actions.setConfig({ tecMargen: m, tecDias: d, tecRedondeo: red }); })}>{busy ? <Spinner /> : null} Guardar</Btn>
          </div>
        </div>
        <div>
          <div className="text-xs font-medium text-slate-600 mb-1.5">Subcategorías</div>
          <div className="flex flex-wrap gap-2 mb-3">{subs.map((s) => <Chip key={s} tone="Activa" onRemove={() => quitar(s)}>{s}</Chip>)}</div>
          <div className="flex gap-2"><Input placeholder="Nueva subcategoría (ej.: Gaming)" value={sub} onChange={(e) => setSub(e.target.value)} /><Btn disabled={!nueva || subs.some((s) => s.toLowerCase() === nueva.toLowerCase())} onClick={async () => { if (await actions.setConfig({ tecSubcategorias: [...subs, nueva] })) setSub(""); }}>Agregar</Btn></div>
        </div>
      </div>
    </Panel>
  );
}

export function SearchModal({ db, onClose, setDrawer, setModal, can }) {
  const [q, setQ] = useState("");
  const s = q.toLowerCase();
  const ps = q ? db.products.filter((p) => `${p.codigo} ${p.marca} ${p.modelo}`.toLowerCase().includes(s)).slice(0, 6) : [];
  const ts = q && can?.inv ? db.tec.filter((p) => `${p.codigo} ${p.provCodigo} ${p.marca}`.toLowerCase().includes(s)).slice(0, 6) : [];
  const cs = q ? db.clients.filter((c) => `${c.nombre} ${c.telefono}`.toLowerCase().includes(s)).slice(0, 4) : [];
  return (
    <Modal title="Buscar" onClose={onClose}>
      <Input autoFocus placeholder="V012, Nike, María, 7123…" value={q} onChange={(e) => setQ(e.target.value)} />
      {ps.length > 0 && <div><div className="text-xs text-slate-500 mb-1">Pares</div>{ps.map((p) => <button key={p.id} onClick={() => { onClose(); setDrawer(p.id); }} className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-slate-50 text-left"><span className="w-10 h-8 rounded overflow-hidden vx-photo shrink-0"><ProductPhoto p={p} /></span><span className="text-sm flex-1"><b>{p.codigo}</b> {p.marca} {p.modelo} · T{p.talla}</span><Pill>{p.estado}</Pill></button>)}</div>}
      {ts.length > 0 && <div><div className="text-xs text-slate-500 mb-1">Tecnología</div>{ts.map((p) => <button key={p.id} onClick={() => { onClose(); setModal({ type: "tec", id: p.id }); }} className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-slate-50 text-left"><span className="w-10 h-8 rounded overflow-hidden shrink-0"><ProductPhoto p={p} /></span><span className="text-sm flex-1 min-w-0 truncate"><b>{p.codigo}</b> {p.marca} · {p.provCodigo}</span></button>)}</div>}
      {cs.length > 0 && <div><div className="text-xs text-slate-500 mb-1">Clientes</div>{cs.map((c) => <button key={c.id} onClick={() => { onClose(); setModal({ type: "clientDetail", id: c.id }); }} className="w-full flex justify-between p-2 rounded-lg hover:bg-slate-50 text-sm"><span>{c.nombre}</span><span className="text-slate-500">{c.telefono}</span></button>)}</div>}
      {q && !ps.length && !ts.length && !cs.length && <p className="text-sm text-slate-400">Sin resultados para “{q}”.</p>}
    </Modal>
  );
}

export const Chip = ({ children, tone, onRemove }) => (
  <span className="inline-flex items-center gap-1">
    <Pill tone={tone}>{children}</Pill>
    {onRemove && <button className="text-slate-300 hover:text-rose-500" aria-label={`Quitar ${children}`} onClick={onRemove}><X size={13} /></button>}
  </span>
);

export const PERMS = [
  ["Dashboard e indicadores financieros", "✓", "—", "—"], ["Agenda", "✓", "✓", "✓"], ["Inventario: ver", "✓", "✓", "✓"],
  ["Inventario: crear, editar y fotos", "✓", "—", "✓"], ["Compras y lotes", "✓", "—", "✓"], ["Proveedor (tecnología)", "✓", "—", "✓"], ["Reservas", "✓", "✓", "—"],
  ["Ventas y pagos", "✓", "✓", "—"], ["Anular ventas", "✓", "—", "—"], ["Pedidos y entregas", "✓", "✓", "✓"],
  ["Clientes", "✓", "✓", "—"], ["Finanzas y gastos", "✓", "—", "—"], ["Reportes", "✓", "—", "—"], ["Usuarios, actividad y configuración", "✓", "—", "—"],
];

export function UsersPage({ db, setModal, me }) {
  const activos = db.users.filter((u) => u.activo);
  const sinAcceso = db.users.filter((u) => !u.activo);
  const Fila = ({ u }) => (
    <div className={`flex items-center gap-3 py-3 ${u.activo ? "" : "opacity-60"}`}>
      <div className="w-10 h-10 rounded-full vx-grad text-white grid place-items-center text-xs font-bold shrink-0">{(u.nombre || "?").split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase()}</div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold truncate">{u.nombre}{u.id === me && <span className="text-xs font-normal text-slate-500"> (tú)</span>}</div>
        <div className="text-xs text-slate-500 truncate">{u.email}</div>
      </div>
      <Pill tone={u.activo ? (u.rolKey === "admin" ? "Activa" : "Disponible") : "Cancelada"}>{u.activo ? u.rol : "Sin acceso"}</Pill>
      <button className="p-2 rounded-md text-slate-500 hover:bg-slate-100" aria-label={`Editar ${u.nombre}`} onClick={() => setModal({ type: "user", edit: u })}><UserCog size={16} /></button>
    </div>
  );
  return (
    <div>
      <PageHead title="Usuarios y permisos" route="/usuarios" desc="Crea aquí las cuentas de tus socios, vendedores o encargados. Cada uno entra con su correo y contraseña.">
        <Btn onClick={() => setModal({ type: "user" })}><UserPlus size={15} /> Crear usuario</Btn>
      </PageHead>
      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <Panel title={`Usuarios con acceso (${activos.length})`}>
          <div className="divide-y divide-slate-100 -my-3">{activos.map((u) => <Fila key={u.id} u={u} />)}</div>
          {sinAcceso.length > 0 && <>
            <div className="text-xs font-semibold text-slate-500 mt-5 mb-1">Sin acceso ({sinAcceso.length})</div>
            <div className="divide-y divide-slate-100">{sinAcceso.map((u) => <Fila key={u.id} u={u} />)}</div>
          </>}
        </Panel>
        <Panel title="Qué puede hacer cada rol">
          <Table head={["Módulo", "Administrador", "Vendedor", "Inventario"]}>
            {PERMS.map((r) => <tr key={r[0]}><Td className="whitespace-normal">{r[0]}</Td>{r.slice(1).map((v, i) => <Td key={i} className={v === "✓" ? "text-cyan-600 font-semibold text-center" : "text-slate-300 text-center"}>{v}</Td>)}</tr>)}
          </Table>
          <p className="text-xs text-slate-500 mt-3">Estas reglas también están protegidas en la base de datos: aunque alguien intente saltarse la pantalla, no podrá hacer lo que su rol no permite.</p>
        </Panel>
      </div>
    </div>
  );
}

export function UserModal({ onClose, actions, edit = null, me }) {
  const [u, setU] = useState(edit ? { nombre: edit.nombre, email: edit.email, rol: edit.rolKey, activo: edit.activo, password: "" } : { nombre: "", email: "", rol: "vendedor", activo: true, password: "" });
  const [pw, setPw] = useState("");
  const [busy, run] = useBusy();
  const soyYo = edit && edit.id === me;
  const emailOk = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(u.email.trim());
  const roles = Object.entries(ROLES).map(([value, label]) => ({ value, label }));
  if (edit) {
    return (
      <Modal title={`Editar ${edit.nombre}`} onClose={onClose} footer={<><Btn variant="ghost" onClick={onClose}>Cerrar</Btn><Btn disabled={busy || !u.nombre.trim()} onClick={() => run(async () => { if (await actions.updateUser(edit.id, u)) onClose(); })}>{busy ? <Spinner /> : null} Guardar cambios</Btn></>}>
        <div className="text-sm text-slate-500">{edit.email}</div>
        <Field label="Nombre"><Input value={u.nombre} onChange={(e) => setU({ ...u, nombre: e.target.value })} /></Field>
        <Field label="Rol" hint={soyYo ? "No puedes quitarte tu propio rol de administrador." : null}><Select value={u.rol} disabled={soyYo} onChange={(e) => setU({ ...u, rol: e.target.value })} options={roles} /></Field>
        <label className={`flex items-center gap-2 text-sm ${soyYo ? "opacity-50" : ""}`}>
          <input type="checkbox" className="w-4 h-4 accent-purple-700" checked={u.activo} disabled={soyYo} onChange={(e) => setU({ ...u, activo: e.target.checked })} />
          Puede entrar al sistema
        </label>
        <div className="rounded-xl border border-slate-200 p-3 space-y-2">
          <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5"><KeyRound size={14} /> Cambiar su contraseña</div>
          <div className="flex gap-2">
            <div className="flex-1"><PasswordInput value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Nueva contraseña (mín. 6)" autoComplete="new-password" /></div>
            <Btn variant="outline" disabled={busy || pw.length < 6} onClick={() => run(async () => { if (await actions.setUserPassword(edit.id, pw)) setPw(""); })}>Cambiar</Btn>
          </div>
        </div>
      </Modal>
    );
  }
  return (
    <Modal title="Crear usuario" onClose={onClose} footer={<><Btn variant="ghost" onClick={onClose}>Cerrar</Btn><Btn disabled={busy || !u.nombre.trim() || !emailOk || u.password.length < 6} onClick={() => run(async () => { if (await actions.createUser({ ...u, email: u.email.trim() })) onClose(); })}>{busy ? <Spinner /> : null} Crear usuario</Btn></>}>
      <Field label="Nombre"><Input value={u.nombre} placeholder="Ej.: María Rojas" onChange={(e) => setU({ ...u, nombre: e.target.value })} /></Field>
      <Field label="Correo (con este entrará)"><Input type="email" inputMode="email" autoComplete="off" value={u.email} onChange={(e) => setU({ ...u, email: e.target.value })} /></Field>
      <Field label="Contraseña" hint="Mínimo 6 caracteres. Compártela con la persona; luego puede cambiarla desde su menú."><PasswordInput value={u.password} onChange={(e) => setU({ ...u, password: e.target.value })} autoComplete="new-password" /></Field>
      <Field label="Rol"><Select value={u.rol} onChange={(e) => setU({ ...u, rol: e.target.value })} options={roles} /></Field>
      <Note tone="teal">La cuenta queda lista al instante: no hace falta confirmar el correo ni entrar a Supabase.</Note>
    </Modal>
  );
}

export function MyPasswordModal({ onClose, actions }) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [busy, run] = useBusy();
  const ok = a.length >= 6 && a === b;
  return (
    <Modal title="Cambiar mi contraseña" onClose={onClose} footer={<><Btn variant="ghost" onClick={onClose}>Cerrar</Btn><Btn disabled={busy || !ok} onClick={() => run(async () => { if (await actions.changeMyPassword(a)) onClose(); })}>{busy ? <Spinner /> : null} Cambiar contraseña</Btn></>}>
      <Field label="Nueva contraseña"><PasswordInput value={a} onChange={(e) => setA(e.target.value)} autoComplete="new-password" /></Field>
      <Field label="Repite la nueva contraseña" hint={b && a !== b ? "No coinciden." : null}><PasswordInput value={b} onChange={(e) => setB(e.target.value)} autoComplete="new-password" /></Field>
    </Modal>
  );
}

// Datos que ven los clientes de la tienda en línea: WhatsApp y las 3 formas de recibir el pedido
const redondear = (n) => Math.round(n * 1e6) / 1e6;
const tienePunto = (x) => x && x.lat != null && x.lng != null && x.lat !== "" && x.lng !== "";

/** Interruptor grande y claro (sí / no) */
function Interruptor({ on, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={!!on} onClick={() => onChange(!on)} className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
      <span className={`relative w-10 h-6 rounded-full transition-colors ${on ? "bg-cyan-500" : "bg-slate-300"}`}>
        <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
      </span>
      {label}
    </button>
  );
}

/** Ubicación en el mapa: enlace de Google Maps o "estoy aquí" */
function CamposMapa({ x, onCambio, ubicando, onUbicar, queEs }) {
  return (
    <div className="space-y-2">
      <Field label="Ubicación en Google Maps (opcional)" hint="En Google Maps busca el lugar → Compartir → Copiar enlace, y pégalo aquí.">
        <Input value={x.mapa || ""} placeholder="https://maps.app.goo.gl/…" onChange={(e) => onCambio("mapa", e.target.value)} />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <Btn size="sm" variant="outline" disabled={ubicando} onClick={onUbicar}>{ubicando ? <Spinner /> : <MapPin size={14} />} Estoy en {queEs}: usar mi ubicación</Btn>
        {tienePunto(x) && <span className="text-xs text-slate-500">Punto guardado <button className="underline" onClick={() => { onCambio("lat", null); onCambio("lng", null); }}>quitar</button></span>}
      </div>
    </div>
  );
}

/** Cabecera de cada forma de entrega */
function Forma({ n, icon: I, titulo, desc, derecha = null, children }) {
  return (
    <section className="rounded-xl border border-slate-200 overflow-hidden">
      <div className="flex items-start gap-3 px-3 sm:px-4 py-3 bg-slate-50 border-b border-slate-200">
        <span className="w-8 h-8 rounded-lg bg-white border border-slate-200 grid place-items-center text-purple-700 shrink-0"><I size={17} /></span>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-slate-900"><span className="text-slate-400 mr-1">{n}.</span>{titulo}</div>
          <p className="text-xs text-slate-500">{desc}</p>
        </div>
        {derecha}
      </div>
      <div className="p-3 sm:p-4 space-y-3">{children}</div>
    </section>
  );
}

function TiendaConfig({ cfg, actions }) {
  const [wa, setWa] = useState(cfg.whatsapp || "");
  const inicial = () => (cfg.paqueterias && cfg.paqueterias.length ? cfg.paqueterias : [PAQUETERIA_INICIAL]).map((x) => ({ ...x }));
  const [paqs, setPaqs] = useState(inicial);
  const [tienda, setTienda] = useState(() => ({ ...RECOJO_TIENDA_INICIAL, ...(cfg.recojoTienda || {}) }));
  const [abierta, setAbierta] = useState(""); // paquetería que se está editando
  const [ubicando, setUbicando] = useState("");
  const [busy, run] = useBusy();
  const cambios = wa !== (cfg.whatsapp || "") || JSON.stringify(paqs) !== JSON.stringify(cfg.paqueterias || [])
    || JSON.stringify(tienda) !== JSON.stringify({ ...RECOJO_TIENDA_INICIAL, ...(cfg.recojoTienda || {}) });

  // Si pegan un enlace de Google Maps con coordenadas, se usan para el mapa
  const conCampo = (x, campo, v) => {
    const n = { ...x, [campo]: v };
    if (campo === "mapa") { const c = coordsDeEnlace(v); if (c) { n.lat = c.lat; n.lng = c.lng; } }
    return n;
  };
  const cambiar = (id, campo, v) => setPaqs((a) => a.map((x) => (x.id === id ? conCampo(x, campo, v) : x)));
  const cambiarTienda = (campo, v) => setTienda((t) => conCampo(t, campo, v));
  const agregar = () => { const id = `paq-${Date.now()}`; setPaqs((a) => [...a, { id, nombre: "", direccion: "", mapa: "", lat: null, lng: null, activa: true }]); setAbierta(id); };
  const quitar = (id) => { if (confirm("¿Quitar esta paquetería de la lista?")) setPaqs((a) => a.filter((x) => x.id !== id)); };
  const ubicar = (clave, poner) => {
    if (!navigator.geolocation) { alert("Este equipo no permite saber la ubicación."); return; }
    setUbicando(clave);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setUbicando(""); poner(redondear(pos.coords.latitude), redondear(pos.coords.longitude)); },
      () => { setUbicando(""); alert("No se pudo obtener la ubicación. Revisa que la app tenga permiso de ubicación."); },
      { enableHighAccuracy: true, timeout: 15000 });
  };
  const recorta = (v, n) => String(v || "").trim().slice(0, n);
  const faltaTienda = tienda.activa && !String(tienda.direccion || "").trim() ? "Escribe la dirección exacta de tu tienda para poder mostrarla." : "";
  const guardar = () => run(async () => {
    if (faltaTienda) { alert(faltaTienda); return; }
    await actions.setConfig({
      whatsapp: wa,
      paqueterias: paqs.filter((x) => x.nombre.trim()).map((x) => ({ ...x, nombre: recorta(x.nombre, 60), direccion: recorta(x.direccion, 150), mapa: recorta(x.mapa, 500) })),
      recojoTienda: { ...tienda, nombre: recorta(tienda.nombre, 60) || "Recojo en tienda", zona: recorta(tienda.zona, 80), direccion: recorta(tienda.direccion, 150), mapa: recorta(tienda.mapa, 500), indicaciones: recorta(tienda.indicaciones, 200), activa: !!tienda.activa },
    });
  });
  const activas = paqs.filter((x) => x.activa !== false && x.nombre.trim()).length;

  return (
    <Panel title="Tienda en línea: contacto y formas de entrega" sub="Esto es lo que ven tus clientes al comprar y en sus pedidos">
      <div className="space-y-4">
        <Field label="WhatsApp de contacto" hint="Aparece al comprar y en los pedidos de los clientes."><Input type="tel" inputMode="tel" placeholder="Ej.: 71234567" value={wa} onChange={(e) => setWa(e.target.value)} /></Field>

        <div className="grid lg:grid-cols-2 gap-4 items-start">
          {/* 1. Paqueterías */}
          <Forma n={1} icon={Package} titulo="Recoger en paquetería" desc={`En Cochabamba. ${activas === 1 ? "1 paquetería visible" : `${activas} paqueterías visibles`} en la tienda.`}>
            {paqs.map((x) => {
              const editando = abierta === x.id || !x.nombre.trim();
              return (
                <div key={x.id} className={`rounded-lg border ${x.activa !== false ? "border-slate-200" : "border-dashed border-slate-300 bg-slate-50"}`}>
                  <div className="flex items-start gap-2 p-2.5">
                    <MapPin size={16} className={`mt-0.5 shrink-0 ${x.activa !== false ? "text-purple-700" : "text-slate-400"}`} />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">{x.nombre || "Nueva paquetería"}</div>
                      <div className="text-xs text-slate-500 truncate">{x.direccion || "Sin dirección"}{tienePunto(x) || x.mapa ? " · con mapa" : ""}</div>
                      {x.activa === false && <div className="text-xs text-amber-700">Oculta en la tienda</div>}
                    </div>
                    <button className="text-xs font-semibold text-purple-700 px-2 py-1 rounded hover:bg-purple-50 shrink-0" onClick={() => setAbierta(editando && x.nombre.trim() ? "" : x.id)}>{editando && x.nombre.trim() ? "Listo" : <><Pencil size={12} className="inline -mt-0.5" /> Editar</>}</button>
                  </div>
                  {editando && (
                    <div className="border-t border-slate-100 p-2.5 space-y-2.5">
                      <Field label="Nombre"><Input value={x.nombre} maxLength={60} placeholder="Ej.: MARKET B" onChange={(e) => cambiar(x.id, "nombre", e.target.value)} /></Field>
                      <Field label="Dirección (en palabras)"><Input value={x.direccion || ""} maxLength={150} placeholder="Ej.: Av. Heroínas entre Ayacucho y Junín" onChange={(e) => cambiar(x.id, "direccion", e.target.value)} /></Field>
                      <CamposMapa x={x} queEs="la paquetería" ubicando={ubicando === x.id} onCambio={(c, v) => cambiar(x.id, c, v)}
                        onUbicar={() => ubicar(x.id, (lat, lng) => setPaqs((a) => a.map((y) => (y.id === x.id ? { ...y, lat, lng } : y))))} />
                      {(x.nombre || x.direccion) && <MapaPaqueteria p={x} alto={150} />}
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <Interruptor on={x.activa !== false} onChange={(v) => cambiar(x.id, "activa", v)} label="Mostrar en la tienda" />
                        <button className="text-xs font-semibold text-rose-600 flex items-center gap-1" onClick={() => quitar(x.id)}><Trash2 size={13} /> Quitar</button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            <Btn variant="outline" className="w-full" onClick={agregar}><Plus size={15} /> Agregar paquetería</Btn>
          </Forma>

          {/* 2. Recojo en la tienda (domicilio) */}
          <Forma n={2} icon={Building2} titulo="Recoger en nuestra tienda" desc="Tu domicilio. Sin costo de envío."
            derecha={<Interruptor on={!!tienda.activa} onChange={(v) => cambiarTienda("activa", v)} label={<span className="sr-only sm:not-sr-only">{tienda.activa ? "Visible" : "Oculta"}</span>} />}>
            {!tienda.activa && <p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-2.5 py-2">Está oculta: los clientes no ven esta opción. Llena los datos y actívala.</p>}
            <Field label="Nombre que ve el cliente"><Input value={tienda.nombre || ""} maxLength={60} placeholder="Ej.: Recojo en tienda VORTEX" onChange={(e) => cambiarTienda("nombre", e.target.value)} /></Field>
            <Field label="Zona o referencia (pública)" hint="Lo ve cualquier persona antes de comprar. Ej.: Zona Sarco, cerca de la plaza."><Input value={tienda.zona || ""} maxLength={80} placeholder="Ej.: Zona Sarco" onChange={(e) => cambiarTienda("zona", e.target.value)} /></Field>
            <Field label="Dirección exacta (privada)" hint="Solo la ve el cliente después de pagar su pedido."><Input value={tienda.direccion || ""} maxLength={150} placeholder="Calle, número y referencia" onChange={(e) => cambiarTienda("direccion", e.target.value)} /></Field>
            <Field label="Indicaciones para recoger"><Input value={tienda.indicaciones || ""} maxLength={200} placeholder="Ej.: De lunes a sábado, de 15:00 a 19:00. Avísanos antes por WhatsApp." onChange={(e) => cambiarTienda("indicaciones", e.target.value)} /></Field>
            <CamposMapa x={tienda} queEs="la tienda" ubicando={ubicando === "tienda"} onCambio={cambiarTienda}
              onUbicar={() => ubicar("tienda", (lat, lng) => setTienda((t) => ({ ...t, lat, lng })))} />
            {(tienda.direccion || tienePunto(tienda)) && <MapaPaqueteria p={{ ...tienda, esTienda: true }} alto={150} />}
            {faltaTienda && <p className="text-xs text-rose-600">{faltaTienda}</p>}
          </Forma>
        </div>

        {/* 3. Encomienda */}
        <Forma n={3} icon={Truck} titulo="Envío a otro departamento" desc="Por encomienda. El cliente paga el envío al recoger en su ciudad.">
          <p className="text-xs text-slate-600">Siempre está disponible. Los lugares a los que envías se eligen en <b>Destinos de encomienda</b>, más abajo.</p>
        </Forma>

        <div className={`sticky bottom-2 z-10 flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 ${cambios ? "bg-slate-900 text-white shadow-lg" : "bg-slate-50 text-slate-500"}`}>
          <span className="text-sm">{cambios ? "Tienes cambios sin guardar" : "Todo guardado"}</span>
          <Btn variant={cambios ? "lila" : "outline"} disabled={!cambios || busy} onClick={guardar}>{busy ? <Spinner /> : <CheckCircle2 size={15} />} Guardar</Btn>
        </div>
      </div>
    </Panel>
  );
}
