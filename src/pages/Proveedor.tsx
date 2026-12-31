// Panel "Proveedor" (admin e inventario): subir la lista de Digicorp, comparar precios y stock,
// poner márgenes y aplicar los cambios a la tienda. También "Subir fotos en grupo".
import { useState, useMemo, useRef, useEffect } from "react";
import { Upload, FileSpreadsheet, RotateCcw, Images, Search, AlertTriangle, CheckCircle2, X, Trash2, ChevronDown, Star, Download, Link2, Tags, Copy, Video } from "lucide-react";
import { Btn, Field, Input, Select, Modal, Note, ProductPhoto, Spinner, useBusy, inputCls } from "../components/ui";
import { bs0, bs, ftime, norm, exportarCSV } from "../lib/utils";
import { precioVenta, leerArchivo, detectarColumnas, leerProductos, comparar, asignarFoto, codigosDeLinks, leerLink, elegirSubcategoria, normCodigo, aNumero, ESTADO_TXT, FOTOS_MINIMO, buscarDigicorp } from "../lib/proveedor";
import { buscarRepetidos, masParecido } from "../lib/repetidos";
import { VideosDelPar } from "../components/videos";
import { ElegirCategoria, CategoriasModal } from "../components/categorias";
import type { Estado } from "../lib/proveedor";

const TONO: Record<Estado, string> = {
  sube: "bg-orange-50 text-orange-700", baja: "bg-green-50 text-green-700", nuevo: "bg-cyan-50 text-cyan-700", agotado: "bg-purple-50 text-purple-700",
  vuelve: "bg-green-50 text-green-700", igual: "bg-slate-100 text-slate-500", falta: "bg-amber-50 text-amber-800", sinprecio: "bg-rose-50 text-rose-700",
};
const FILTROS: [string, string][] = [["todos", "Todos"], ["sube", "Subió"], ["baja", "Bajó"], ["nuevo", "Nuevo"], ["agotado", "Agotado"], ["vuelve", "Volvió a haber"], ["falta", "No vino en la lista"], ["sinprecio", "Sin precio"]];
/** Número escrito a mano dentro de un rango; vacío o mal escrito → null */
const enRango = (v, min, max) => { const n = Number(String(v ?? "").replace(",", ".")); return String(v ?? "").trim() === "" || !Number.isFinite(n) ? null : Math.min(max, Math.max(min, n)); };

function Encendido({ on, onClick, disabled = false, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onClick} className={`relative w-11 h-[26px] rounded-full transition-colors disabled:opacity-40 ${on ? "bg-cyan-500" : "bg-slate-300"}`}>
      <span className={`absolute top-[3px] w-5 h-5 rounded-full bg-white shadow transition-all ${on ? "left-[21px]" : "left-[3px]"}`} />
    </button>
  );
}

/** Cuadro de monto: muestra el valor automático y, si escribes otro, queda el tuyo. Vacío = automático */
function Monto({ auto, propio, onCambio, label, disabled = false, entero = false, className = "" }) {
  const [txt, setTxt] = useState(null); // solo mientras se escribe
  const cambiar = (t) => { setTxt(t); const n = aNumero(t); const v = n && n > 0 ? (entero ? Math.max(1, Math.round(n)) : Math.round(n * 100) / 100) : null; onCambio(v === auto ? null : v); };
  return <input inputMode="decimal" value={txt ?? String(propio ?? auto ?? "").replace(".", ",")} disabled={disabled} aria-label={label} placeholder="Bs"
    onFocus={(e) => { setTxt(e.target.value); e.target.select(); }} onBlur={() => setTxt(null)} onChange={(e) => cambiar(e.target.value)}
    className={`h-10 rounded-lg border px-2 text-right text-base vx-num disabled:opacity-50 focus:outline-none focus:border-cyan-500 ${propio != null ? "border-purple-700 bg-purple-50 font-bold" : "border-slate-300 bg-white"} ${className}`} />;
}
const Volver = ({ onClick, label }) => <button type="button" onClick={onClick} className="w-8 h-8 shrink-0 rounded-lg bg-slate-100 grid place-items-center text-slate-600" aria-label={label} title={label}><RotateCcw size={14} /></button>;
/** Antes de guardar: avisa si algún precio puesto a mano queda por debajo de lo que cuesta */
const aceptaPerdida = (filas) => { const m = filas.filter((f) => f.gana != null && f.gana < 0); return !m.length || confirm(`Vas a vender a menos de lo que cuesta: ${m.slice(0, 5).map((f) => f.nombre).join(", ")}${m.length > 5 ? ` y ${m.length - 5} más` : ""}. ¿Guardar igual?`); };

/** Zona para elegir o arrastrar archivos */
function Zona({ onFiles, accept, multiple = false, children, disabled = false }) {
  const [encima, setEncima] = useState(false);
  return (
    <label onDragOver={(e) => { e.preventDefault(); setEncima(true); }} onDragLeave={() => setEncima(false)}
      onDrop={(e) => { e.preventDefault(); setEncima(false); const fs = Array.from(e.dataTransfer.files); if (fs.length && !disabled) onFiles(multiple ? fs : fs.slice(0, 1)); }}
      className={`block flex-1 min-w-0 basis-64 rounded-2xl border-2 border-dashed p-4 text-center text-sm cursor-pointer transition-colors ${encima ? "border-purple-700 bg-purple-100" : "border-purple-400 bg-purple-50/50 hover:bg-purple-50"} ${disabled ? "opacity-50 pointer-events-none" : ""}`}>
      {children}
      <input type="file" className="sr-only" accept={accept} multiple={multiple} disabled={disabled} onChange={(e) => { const fs = Array.from(e.target.files || []); e.target.value = ""; if (fs.length) onFiles(fs); }} />
    </label>
  );
}

export function Proveedor({ db, can, actions, toast, setModal }) {
  const cfg = db.config;
  const inicial = { margen: String(cfg.tecMargen), redondeo: cfg.tecRedondeo, dias: String(cfg.tecDias) };
  const [gen, setGen] = useState(inicial);
  const [archivo, setArchivo] = useState(null); // { nombre, filas, titulos, columnas }
  const [edits, setEdits] = useState({}); // por código del proveedor: { costo, margen, precioFijo, enTienda, aviso, subcategoria }
  const [filtro, setFiltro] = useState("todos");
  const [q, setQ] = useState("");
  const [tope, setTope] = useState(60);
  const [estado, setEstado] = useState("");
  const [resumen, setResumen] = useState(null);
  const [fotosGrupo, setFotosGrupo] = useState(false);
  const [porLink, setPorLink] = useState(false);
  const [verRepetidos, setVerRepetidos] = useState(false);
  const [separados, setSeparados] = useState([]); // códigos de la lista que son "otro producto" aunque el nombre sea igual
  const [verCategorias, setVerCategorias] = useState(false);
  const [buscarPara, setBuscarPara] = useState(null); // producto que se busca en Digicorp
  const [reemplazar, setReemplazar] = useState(true); // al subir una lista: cambiar las fotos de los que tienen menos de 4
  const [busy, run] = useBusy();
  const margenGen = enRango(gen.margen, 0, 500) ?? cfg.tecMargen;
  const subs = cfg.tecSubcategorias;

  const leido = useMemo(() => (archivo && archivo.columnas.codigo >= 0 && archivo.columnas.precio >= 0 ? leerProductos(archivo.filas, archivo.titulos, archivo.columnas) : null), [archivo]);
  const filas = useMemo(() => comparar(leido ? leido.lista : null, db.tec, subs, separados).map((f) => {
    const e: any = edits[f.clave] || {};
    const margen = e.margen !== undefined ? enRango(e.margen, 0, 500) : f.margen;
    const enTienda = e.enTienda ?? f.enTienda, aviso = e.aviso ?? f.aviso;
    const costo = e.costo ?? f.costo;
    const auto = costo == null ? null : precioVenta(costo, margen ?? margenGen, gen.redondeo);
    const precioFijo = e.precioFijo !== undefined ? e.precioFijo : f.precioFijo;
    const precio = costo == null ? null : precioFijo ?? auto;
    // Los productos nuevos agotados o sin precio no se guardan
    const guardable = costo != null && (!!f.id || !f.agotado);
    const omitir = !f.id && !enTienda; // nuevo y apagado: no se guarda
    return { ...f, omitir, costo, costoLista: f.costo, costoPropio: e.costo ?? null, auto, precioFijo, margen, margenTxt: e.margen !== undefined ? e.margen : f.margen == null ? "" : String(f.margen), enTienda, aviso, subcategoria: e.subcategoria ?? f.subcategoria, precio, gana: precio == null ? null : precio - costo, guardable, visible: guardable && enTienda && !f.agotado };
  }), [leido, db.tec, subs, edits, margenGen, gen.redondeo, separados]);
  const repetidos = useMemo(() => buscarRepetidos(db.tec), [db.tec]);
  const seguros = repetidos.filter((x) => x.seguro).length;
  const yaTenias = filas.filter((f) => f.codigoLista).length, dudosos = filas.filter((f) => f.duda && !f.enTienda).length;

  const cuenta = (k) => filas.filter((f) => f.estado === k).length;
  const visibles = filas.filter((f) => f.visible);
  const ganancia = visibles.reduce((a, f) => a + f.gana, 0);
  const faltanFotos = (f) => !!f.id && f.nFotos < FOTOS_MINIMO;
  const lista = filas.filter((f) => (filtro === "todos" || (filtro === "fotos" ? faltanFotos(f) : filtro === "duda" ? !!f.duda : f.estado === filtro)) && norm(`${f.nombre} ${f.codigo} ${f.interno} ${f.subcategoria}`).includes(norm(q)));
  const hayCambios = !!leido || Object.keys(edits).length > 0 || JSON.stringify(gen) !== JSON.stringify(inicial);
  const editar = (clave, cambio) => { setResumen(null); setEdits((e) => ({ ...e, [clave]: { ...e[clave], ...cambio } })); };

  const porReemplazar = leido ? filas.filter((f) => f.id && f.estado !== "falta" && f.nFotos > 0 && f.nFotos < FOTOS_MINIMO) : [];
  const pocasFotos = db.tec.filter((p) => p.fotos < FOTOS_MINIMO);
  const actualizarInfo = () => run(async () => { setResumen(null); const r = await actions.actualizarInfo(db.tec, setEstado); setResumen({ ...r, soloInfo: true }); });
  const completar = () => run(async () => { setResumen(null); const r = await actions.completarFotos(pocasFotos, setEstado); setResumen({ ...r, soloFotos: true }); });

  const abrir = (fs) => run(async () => {
    try {
      const datos = await leerArchivo(fs[0]);
      setArchivo({ nombre: fs[0].name, filas: datos, ...detectarColumnas(datos) });
      setFiltro("todos"); setResumen(null); setTope(60); setSeparados([]);
    } catch (e) { toast(e?.message && !/zip|xml|undefined/i.test(e.message) ? e.message : "No se pudo leer el archivo. Guárdalo otra vez como .xlsx o CSV.", "err"); }
  });
  const descartar = () => { setArchivo(null); setSeparados([]); setEdits({}); setGen(inicial); setFiltro("todos"); setResumen(null); };
  const aplicar = () => run(async () => {
    const cambiarFotos = new Set(reemplazar ? porReemplazar.map((f) => f.clave) : []);
    const enviar = filas.filter((f) => f.guardable && !f.omitir).map((f) => ({ ...f, reemplazarFotos: cambiarFotos.has(f.clave) }));
    // Freno: si casi todo sale agotado, lo más probable es que la columna de stock esté mal elegida
    const mios = filas.filter((f) => f.id && f.estado !== "falta"), agotados = mios.filter((f) => f.agotado);
    if (leido && mios.length >= 4 && agotados.length > mios.length / 2 && !confirm(`${agotados.length} de tus ${mios.length} productos quedarían agotados y ocultos. ¿Está bien elegida la columna de stock?`)) return;
    if (!aceptaPerdida(enviar.filter((f) => f.visible))) return;
    const r = await actions.aplicarProveedor(enviar, { margen: margenGen, redondeo: gen.redondeo, dias: Math.round(enRango(gen.dias, 1, 60) ?? cfg.tecDias) }, setEstado);
    if (!r) return;
    setGen((g) => ({ ...g, margen: String(margenGen), dias: String(Math.round(enRango(g.dias, 1, 60) ?? cfg.tecDias)) }));
    setResumen({ ...r, visibles: visibles.length, ganancia });
    setArchivo(null); setEdits({}); setFiltro("todos");
    toast("Listo: la tienda ya tiene los cambios.");
  });

  return (
    <div className="space-y-4 max-w-6xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="vx-d text-2xl sm:text-3xl font-extrabold text-slate-900 leading-tight">Actualizar desde Digicorp</h1>
          <p className="text-sm text-slate-500 mt-1">{cfg.tecActualizado ? `Última actualización: ${ftime(cfg.tecActualizado)}` : "Todavía no subiste ninguna lista"} · {db.tec.length} producto{db.tec.length === 1 ? "" : "s"} de tecnología</p>
        </div>
        <div className="grid grid-cols-2 sm:flex gap-2">
          <Btn variant="outline" className="h-11" disabled={!db.tec.length} onClick={() => setFotosGrupo(true)}><Images size={16} className="shrink-0" /> <span>Subir fotos<span className="hidden sm:inline"> en grupo</span></span></Btn>
          {can?.admin && <Btn variant="outline" className="h-11" onClick={() => setVerCategorias(true)}><Tags size={16} /> Categorías</Btn>}
          <Btn className="h-11 font-bold col-span-2" disabled={busy} onClick={() => { setResumen(null); setPorLink(true); }}><Link2 size={16} /> Agregar por link</Btn>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {[[cuenta("sube"), "Subieron de precio", "text-orange-700"], [filas.filter((f) => f.estado === "nuevo" && !f.omitir).length, "Productos nuevos", "text-cyan-700"], [filas.filter((f) => f.id && f.agotado).length, "Agotados (se ocultan)", "text-purple-700"]].map(([n, t, c]) => (
          <div key={t} className="bg-white rounded-2xl border border-slate-200 px-4 py-3.5"><div className={`vx-d vx-num text-2xl sm:text-3xl font-extrabold leading-tight ${c}`}>{n}</div><div className="text-xs sm:text-sm text-slate-500">{t}</div></div>
        ))}
        <div className="bg-slate-900 rounded-2xl px-4 py-3.5"><div className="vx-d vx-num text-2xl sm:text-3xl font-extrabold leading-tight text-cyan-500">{bs0(ganancia)}</div><div className="text-xs sm:text-sm text-slate-300">Ganarías vendiendo 1 de cada producto visible</div></div>
      </div>

      <section className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4 space-y-4">
        <div className="flex flex-wrap items-stretch sm:items-end gap-3">
          <Zona onFiles={abrir} accept=".xlsx,.csv,.txt,.tsv" disabled={busy}>
            {archivo ? <><FileSpreadsheet size={20} className="mx-auto text-purple-700 mb-1" /><b className="text-purple-700 break-all">{archivo.nombre}</b><br />Toca para subir otra lista</>
              : <><Upload size={20} className="mx-auto text-purple-700 mb-1" /><b className="text-purple-700">Subir lista del proveedor</b><br />Excel (.xlsx) o CSV. Tócalo o arrastra el archivo.</>}
          </Zona>
          <div className="grid grid-cols-3 gap-2 w-full sm:w-auto sm:max-w-sm items-end">
            <Field label="Margen general (%)"><Input type="number" min="0" max="500" inputMode="decimal" value={gen.margen} onChange={(e) => setGen({ ...gen, margen: e.target.value })} /></Field>
            <Field label="Redondear a"><Select value={gen.redondeo} onChange={(e) => setGen({ ...gen, redondeo: Number(e.target.value) })} options={[1, 5, 10].map((n) => ({ value: n, label: `Bs ${n}` }))} /></Field>
            <Field label="Días de entrega"><Input type="number" min="1" max="60" inputMode="numeric" value={gen.dias} onChange={(e) => setGen({ ...gen, dias: e.target.value })} /></Field>
          </div>
        </div>
        {!archivo && !db.tec.length && (
          <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600 flex flex-wrap items-center justify-between gap-2">
            <span>¿No tienes lista? Usa <b>Agregar por link</b>. Si la tienes: una fila por producto, con código, nombre, descripción, precio, stock y enlaces de fotos (varios separados con |).</span>
            <Btn size="sm" variant="outline" onClick={() => exportarCSV("lista-proveedor-ejemplo", [{ Código: "TF-T23-YW", Nombre: "Audífonos inalámbricos", Descripción: "Bluetooth 5.3 · 30 h", Subcategoría: "Audio", Precio: 232, "Stock CB Pacata": 4, "Stock CB Hipódromo": 0, Fotos: "https://ejemplo.com/1.jpg|https://ejemplo.com/2.jpg" }])}><Download size={14} /> Descargar ejemplo</Btn>
          </div>
        )}

        {archivo && <ElegirColumnas archivo={archivo} setArchivo={setArchivo} leido={leido} />}

        {leido && (yaTenias > 0 || dudosos > 0) && (
          <div className="rounded-xl bg-cyan-50 border border-cyan-100 p-3 text-sm text-slate-800 space-y-1">
            {yaTenias > 0 && <p><b>{yaTenias === 1 ? "1 producto ya lo tenías" : `${yaTenias} productos ya los tenías`} con otro código.</b> No se repiten: solo se actualizan su precio y su stock.</p>}
            {dudosos > 0 && <p><b>{dudosos === 1 ? "1 se parece" : `${dudosos} se parecen`} a otro producto y no se {dudosos === 1 ? "agregará" : "agregarán"}.</b> Si de verdad es distinto, enciéndelo en “En tienda”. <button type="button" className="font-semibold text-purple-700 underline" onClick={() => { setFiltro("duda"); setTope(60); }}>Ver cuáles</button></p>}
          </div>
        )}
        {seguros > 0 && !archivo && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-900 flex flex-wrap items-center justify-between gap-2">
            <span className="flex-1 min-w-52"><b>{seguros === 1 ? "1 producto está repetido" : `${seguros} productos están repetidos`}.</b> Revísalos y quítalos todos de una vez.</span>
            <Btn className="h-11" disabled={busy} onClick={() => setVerRepetidos(true)}><Copy size={16} /> Quitar repetidos</Btn>
          </div>
        )}
        {!seguros && repetidos.length > 0 && !archivo && <p className="text-xs text-slate-500">{repetidos.length === 1 ? "1 producto se parece a otro." : `${repetidos.length} productos se parecen a otros.`} <button type="button" disabled={busy} className="font-semibold text-purple-700 underline py-1" onClick={() => setVerRepetidos(true)}>Revisar</button></p>}
        {porReemplazar.length > 0 && (
          <label className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900 flex items-start gap-3 cursor-pointer">
            <input type="checkbox" className="w-5 h-5 mt-0.5 shrink-0 accent-purple-700" checked={reemplazar} disabled={busy} onChange={(e) => setReemplazar(e.target.checked)} />
            <span><b>Reemplazar las fotos de {porReemplazar.length === 1 ? "1 producto que tiene" : `${porReemplazar.length} productos que tienen`} menos de {FOTOS_MINIMO}.</b> Se suben completas (las de tu lista más las de Digicorp) y se quitan las viejas. Los que ya tienen {FOTOS_MINIMO} o más no se tocan.</span>
          </label>
        )}
        {db.tec.length > 0 && !archivo && (
          <div className="rounded-xl bg-purple-50 p-3 text-sm text-slate-800 flex flex-wrap items-center justify-between gap-2">
            <span className="flex-1 min-w-52"><b>Características completas.</b> Trae de Digicorp la información detallada de tus {db.tec.length} productos. Tu descripción se queda arriba.</span>
            <Btn variant="outline" className="h-11" disabled={busy} onClick={actualizarInfo}>{busy ? <Spinner /> : <RotateCcw size={16} />} Actualizar información</Btn>
          </div>
        )}
        {pocasFotos.length > 0 && !archivo && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900 flex flex-wrap items-center justify-between gap-2">
            <span className="flex-1 min-w-52"><b>{pocasFotos.length === 1 ? "1 producto tiene" : `${pocasFotos.length} productos tienen`} menos de {FOTOS_MINIMO} fotos.</b> Se buscan las que faltan en Digicorp, sin tocar las que ya hay.</span>
            <Btn className="h-11" disabled={busy} onClick={completar}>{busy ? <Spinner /> : <Images size={16} />} Completar fotos</Btn>
          </div>
        )}

        {resumen && <Resumen r={resumen} onCerrar={() => setResumen(null)} onFotos={() => setFotosGrupo(true)} />}

        {filas.length > 0 && (
          <>
            <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
              <div className="flex gap-1.5 overflow-x-auto vx-noscroll sm:flex-wrap flex-1 min-w-0">
                {FILTROS.filter(([k]) => ["todos", "sube", "baja", "nuevo", "agotado"].includes(k) || cuenta(k)).map(([k, l]) => (
                  <button key={k} onClick={() => { setFiltro(k); setTope(60); }} aria-pressed={filtro === k} className={`shrink-0 rounded-lg px-3 py-2 text-[13px] font-semibold ${filtro === k ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>{l}{k !== "todos" && cuenta(k) ? ` (${cuenta(k)})` : ""}</button>
                ))}
                {(filtro === "fotos" || filas.some(faltanFotos)) && <button onClick={() => { setFiltro("fotos"); setTope(60); }} aria-pressed={filtro === "fotos"} className={`shrink-0 rounded-lg px-3 py-2 text-[13px] font-semibold ${filtro === "fotos" ? "bg-slate-900 text-white" : "bg-amber-50 text-amber-800 hover:bg-amber-100"}`}>Faltan fotos ({filas.filter(faltanFotos).length})</button>}
              </div>
              <div className="relative sm:w-56"><Search size={15} className="absolute left-3 top-2.5 text-slate-400 pointer-events-none" /><input className={inputCls + " pl-9"} placeholder="Buscar producto o código" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar en la lista" /></div>
            </div>

            <div>
              <div className={`hidden sm:grid ${COLS} gap-3 px-2 pb-2 text-xs font-semibold text-slate-500 border-b border-slate-200`}><span>Producto</span><span>Proveedor</span><span>Margen</span><span>Tu precio</span><span>Ganas Bs</span><span>En tienda</span></div>
              {lista.slice(0, tope).map((f) => <Fila key={f.clave} f={f} db={db} can={can} p={f.id ? db.tec.find((x) => x.id === f.id) : null} esOtro={() => setSeparados((v) => [...v, f.codigoLista])} actions={actions} buscar={setBuscarPara} ocupado={busy} margenGen={margenGen} editar={editar} abrirFicha={() => setModal({ type: "tec", id: f.id })} />)}
              {!lista.length && <p className="py-8 text-center text-sm text-slate-500">No hay productos con ese filtro.</p>}
              {lista.length > tope && <Btn variant="outline" className="w-full mt-3" onClick={() => setTope(tope + 100)}><ChevronDown size={15} /> Ver más ({lista.length - tope})</Btn>}
            </div>
          </>
        )}

        {(hayCambios || busy) && (
          <div className="sticky bottom-20 lg:bottom-2 z-10 flex flex-wrap items-center justify-end gap-2 rounded-xl bg-white border border-slate-200 shadow-lg p-2.5">
            <span className="flex-1 min-w-40 text-sm text-slate-600 flex items-center gap-2" aria-live="polite">{estado ? <><Spinner /> {estado} No cierres esta página.</> : `${visibles.length} producto${visibles.length === 1 ? "" : "s"} se verá${visibles.length === 1 ? "" : "n"} en la tienda.`}</span>
            <Btn variant="outline" className="h-11" disabled={busy} onClick={descartar}>Descartar</Btn>
            <Btn className="h-11 font-bold" disabled={busy || (!!archivo && !leido)} onClick={aplicar}>{busy ? <Spinner /> : <CheckCircle2 size={16} />} Aplicar cambios a la tienda</Btn>
          </div>
        )}
      </section>
      {verRepetidos && <RepetidosModal pares={repetidos} actions={actions} toast={toast} onClose={() => setVerRepetidos(false)} />}
      {verCategorias && <CategoriasModal db={db} actions={actions} onClose={() => setVerCategorias(false)} />}
      {buscarPara && <BuscarModal p={buscarPara} actions={actions} toast={toast} onClose={() => setBuscarPara(null)} />}
      {porLink && <LinksModal db={db} can={can} actions={actions} toast={toast} onClose={() => setPorLink(false)} onListo={(r) => { setPorLink(false); setResumen(r); }} />}
      {fotosGrupo && <FotosGrupoModal db={db} actions={actions} onClose={() => setFotosGrupo(false)} />}
    </div>
  );
}

/** Repetidos que ya están en la tienda: se elige cuáles quitar y con qué precio se queda el producto */
function RepetidosModal({ pares, actions, toast, onClose }) {
  const [lista] = useState(pares);
  const [marcados, setMarcados] = useState(() => new Set(pares.filter((x) => x.seguro).map((x) => x.sobra.id)));
  const [precio, setPrecio] = useState(""); // "queda" | "nuevo"
  const [estado, setEstado] = useState("");
  const [busy, run] = useBusy();
  const elegidos = lista.filter((x) => marcados.has(x.sobra.id));
  const distinto = elegidos.some((x) => x.sobra.precio !== x.queda.precio);
  const marcar = (id) => setMarcados((v) => { const n = new Set(v); if (!n.delete(id)) n.add(id); return n; });
  const quitar = () => run(async () => {
    if (!confirm(`¿Quitar ${elegidos.length} producto(s) repetido(s)? No se puede deshacer.`)) return;
    const r = await actions.quitarRepetidos(elegidos, distinto && precio === "nuevo", setEstado);
    if (!r) return;
    toast(`Listo: ${r.quitados} repetido(s) quitado(s).${r.ocultos ? ` ${r.ocultos} ya tenía(n) pedidos: quedó oculto.` : ""}${r.errores.length ? ` No se pudo con ${r.errores.join(", ")}: intenta otra vez.` : ""}`, r.errores.length ? "err" : undefined);
    onClose();
  });
  const Foto = ({ p }) => <span className="w-12 h-12 rounded-md overflow-hidden border border-slate-200 bg-white shrink-0"><ProductPhoto p={p} /></span>;
  const filaDe = (x) => (
    <label key={x.sobra.id} className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer ${marcados.has(x.sobra.id) ? "border-rose-300 bg-rose-50" : "border-slate-200"}`}>
      <input type="checkbox" className="w-5 h-5 mt-3 shrink-0 accent-purple-700" checked={marcados.has(x.sobra.id)} disabled={busy} onChange={() => marcar(x.sobra.id)} aria-label={`Quitar ${x.sobra.codigo}`} />
      <span className="flex-1 min-w-0 grid sm:grid-cols-2 gap-2">
        {[["Se quita", x.sobra], ["Se queda", x.queda]].map(([t, p]: any) => (
          <span key={t} className="flex gap-2 min-w-0"><Foto p={p} /><span className="min-w-0 text-xs text-slate-600"><b className={t === "Se quita" ? "text-rose-700" : "text-green-700"}>{t}: {p.codigo}</b> · {bs0(p.precio)} · {p.fotos} foto{p.fotos === 1 ? "" : "s"}<span className="block text-sm text-slate-900 break-words">{p.marca}</span></span></span>
        ))}
      </span>
    </label>
  );
  const seguros = lista.filter((x) => x.seguro), dudas = lista.filter((x) => !x.seguro);
  return (
    <Modal wide title="Quitar repetidos" onClose={() => { if (!busy) onClose(); }} footer={<>
      <Btn variant="ghost" disabled={busy} onClick={onClose}>Cerrar</Btn>
      <Btn disabled={busy || !elegidos.length || (distinto && !precio)} onClick={quitar}>{busy ? <Spinner /> : <Trash2 size={15} />} {busy ? estado || "Quitando…" : `Quitar ${elegidos.length}`}</Btn></>}>
      {distinto && (
        <fieldset className="rounded-xl border border-purple-300 bg-purple-50 p-3 text-sm" disabled={busy}>
          <legend className="font-bold text-slate-900 px-1">¿Con qué precio se quedan?</legend>
          {[["queda", "El que ya tenían", "el precio de “Se queda”"], ["nuevo", "El de la última lista", "el precio de “Se quita”"]].map(([k, t, d]) => (
            <label key={k} className="flex items-center gap-2 py-1.5 cursor-pointer"><input type="radio" name="precio-repetidos" className="w-5 h-5 accent-purple-700" checked={precio === k} onChange={() => setPrecio(k)} /><span><b>{t}</b> <span className="text-slate-600">({d})</span></span></label>
          ))}
        </fieldset>
      )}
      <p className="text-xs text-slate-500">Se queda el que tiene video o más fotos, con su código y sus características. Los que ya tuvieron pedidos no se borran: se ocultan.</p>
      {seguros.length > 0 && <div className="space-y-2"><h3 className="text-sm font-bold text-slate-900">Repetidos ({seguros.length})</h3>{seguros.map(filaDe)}</div>}
      {dudas.length > 0 && <div className="space-y-2"><h3 className="text-sm font-bold text-slate-900">No es seguro: marca solo los que sean el mismo ({dudas.length})</h3>{dudas.map(filaDe)}</div>}
    </Modal>
  );
}

const COLS = "sm:grid-cols-[minmax(0,1fr)_96px_126px_126px_80px_62px]";

/** Fotos de un producto en su misma fila: cuántas tiene, subir más sin cambiar nombres, o buscarlas en Digicorp */
function FotosFila({ p, actions, buscar, abrirFicha, ocupado }) {
  const [subiendo, run] = useBusy();
  const [encima, setEncima] = useState(false);
  const [estadoVideo, setEstadoVideo] = useState("");
  const [conVideo, runVideo] = useBusy();
  const subirVideo = (fs) => runVideo(async () => { await actions.addVideos(p.id, fs, setEstadoVideo); setEstadoVideo(""); });
  const pocas = p.fotos < FOTOS_MINIMO;
  const subir = (fs) => { const imgs = fs.filter((x) => /^image\//.test(x.type) || /\.(jpe?g|png|webp|heic)$/i.test(x.name)); if (imgs.length && !subiendo) run(async () => { await actions.addPhotos(p.id, imgs); }); };
  return (
    <div className={`mt-1.5 flex flex-wrap items-center gap-1.5 rounded-lg ${encima ? "ring-2 ring-purple-500 bg-purple-50" : ""}`} onDragOver={(e) => { e.preventDefault(); setEncima(true); }} onDragLeave={() => setEncima(false)} onDrop={(e) => { e.preventDefault(); setEncima(false); subir(Array.from(e.dataTransfer.files)); }}>
      {p.photos.slice(0, 5).map((x) => <button key={x.id} type="button" onClick={abrirFicha} className="w-9 h-9 rounded-md overflow-hidden border border-slate-200 bg-white" aria-label={`Ver fotos de ${p.marca}`}><img src={x.url} alt="" loading="lazy" className="w-full h-full object-contain" /></button>)}
      {p.fotos > 5 && <span className="text-xs text-slate-500">+{p.fotos - 5}</span>}
      <label className={`h-9 inline-flex items-center gap-1 rounded-md border-2 border-dashed px-2.5 text-xs font-bold cursor-pointer ${pocas ? "border-amber-400 bg-amber-50 text-amber-900" : "border-slate-300 text-slate-600"} ${subiendo || ocupado ? "opacity-50 pointer-events-none" : ""}`}>
        {subiendo ? <Spinner /> : <Images size={14} />} {subiendo ? "Subiendo…" : "+ Fotos"}
        <input type="file" accept="image/*" multiple className="sr-only" aria-label={`Subir fotos de ${p.marca}`} disabled={subiendo || ocupado} onChange={(e) => { const fs = Array.from(e.target.files || []); e.target.value = ""; subir(fs); }} />
      </label>
      <label className={`h-9 inline-flex items-center gap-1 rounded-md border-2 border-dashed border-slate-300 px-2.5 text-xs font-bold text-slate-600 cursor-pointer ${conVideo || ocupado ? "opacity-50 pointer-events-none" : ""}`}>
        {conVideo ? <Spinner /> : <Video size={14} />} {conVideo ? estadoVideo || "Subiendo…" : `+ Video${p.videos.length ? ` (${p.videos.length})` : ""}`}
        <input type="file" accept="video/*" multiple className="sr-only" aria-label={`Subir videos de ${p.marca}`} disabled={conVideo || ocupado} onChange={(e) => { const fs = Array.from(e.target.files || []).slice(0, 3); e.target.value = ""; if (fs.length) subirVideo(fs); }} />
      </label>
      <button type="button" disabled={subiendo || ocupado} onClick={() => buscar(p)} className="h-9 inline-flex items-center gap-1 rounded-md bg-purple-50 text-purple-700 px-2.5 text-xs font-bold disabled:opacity-50" aria-label={`Buscar ${p.marca} en Digicorp`}><Search size={13} /> Buscar en Digicorp</button>
      {pocas && <span className="text-[11px] font-semibold text-amber-800">{p.fotos ? `Tiene ${p.fotos}` : "Sin fotos"} · mínimo {FOTOS_MINIMO}</span>}
    </div>
  );
}

/** Buscar un producto en Digicorp por nombre: al elegirlo se corrige el código y se traen sus fotos */
function BuscarModal({ p, actions, toast, onClose }) {
  const [q, setQ] = useState(p.marca);
  const [res, setRes] = useState(undefined); // undefined = sin buscar, null = falló
  const [estado, setEstado] = useState("");
  const [busy, run] = useBusy();
  const buscar = (texto) => run(async () => { setEstado("Buscando…"); setRes(await buscarDigicorp(texto.trim())); setEstado(""); });
  useEffect(() => { buscar(p.marca); }, []);
  const elegir = (x) => run(async () => {
    const r = await actions.usarDeDigicorp(p, x.codigo, setEstado);
    if (!r) return;
    const quedan = r.pocas.length ? ` Quedó con ${r.pocas[0].n}: Digicorp no tiene más.` : "";
    toast(r.otro ? `Fotos agregadas: ${r.copiadas}. Ojo: ${r.otro.codigo} ya tiene ese código, parecen repetidos.` : `${p.codigo}: código corregido y ${r.copiadas} foto(s) agregada(s).${quedan}`);
    onClose();
  });
  return (
    <Modal wide title={`Buscar en Digicorp · ${p.codigo}`} onClose={() => { if (!busy) onClose(); }} footer={<Btn variant="ghost" disabled={busy} onClick={onClose}>Cerrar</Btn>}>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) buscar(q); }}><Input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Nombre o modelo" /><Btn type="submit" disabled={busy || !q.trim()}><Search size={15} /> Buscar</Btn></form>
      <p className="text-xs text-slate-500">Toca el que sea igual al tuyo: se corrige el código y se traen sus fotos y características. Si no aparece, prueba solo con la marca y el modelo (ej.: Havit M9078).</p>
      {estado && <p className="text-sm text-slate-600 flex items-center gap-2" aria-live="polite"><Spinner /> {estado}</p>}
      {res === null && <Note tone="rose">No se pudo buscar en Digicorp. Intenta otra vez.</Note>}
      {res && !res.length && <Note>No se encontró nada con ese nombre.</Note>}
      {res && res.length > 0 && <div className={`grid grid-cols-2 sm:grid-cols-4 gap-2 ${busy ? "opacity-50" : ""}`}>
        {res.map((x) => <button key={x.codigo} type="button" disabled={busy} onClick={() => elegir(x)} className="text-left rounded-xl border border-slate-200 p-2 hover:border-purple-500 min-w-0">
          <div className="aspect-square rounded-lg bg-white overflow-hidden mb-1.5">{x.foto && <img src={x.foto} alt="" loading="lazy" className="w-full h-full object-contain" />}</div>
          <div className="text-xs font-semibold text-slate-900 line-clamp-2">{x.nombre}</div><div className="text-[11px] text-slate-500 break-all">{x.codigo}</div>
        </button>)}
      </div>}
    </Modal>
  );
}

function Fila({ f, db, can, p, esOtro, actions, buscar, ocupado, margenGen, editar, abrirFicha }) {
  const bloqueado = !f.guardable || f.agotado;
  const L = ({ children }) => <span className="sm:hidden block text-[11px] font-semibold text-slate-500">{children}</span>;
  return (
    <div className={`grid grid-cols-2 ${COLS} gap-x-3 gap-y-2 items-center px-1 sm:px-2 py-3 border-b border-slate-200 text-sm ${bloqueado && !f.id ? "opacity-60" : ""}`}>
      <div className="col-span-2 sm:col-span-1 min-w-0">
        {f.id ? <button className="font-bold text-left text-slate-900 hover:text-purple-700 hover:underline break-words" onClick={abrirFicha}>{f.nombre}</button> : <span className="font-bold text-slate-900 break-words">{f.nombre}</span>}
        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
          <span className="text-xs text-slate-500">{f.interno ? `${f.interno} · ` : ""}{f.codigo}</span>
          <span className={`text-[11px] font-bold rounded-md px-2 py-0.5 ${TONO[f.estado]}`}>{ESTADO_TXT[f.estado]}</span>
          {f.guardable && <ElegirCategoria chica valor={f.subcategoria} onCambio={(v) => editar(f.clave, { subcategoria: v })} db={db} actions={actions} can={can} label={`Categoría de ${f.nombre}`} />}
          {f.guardable && <button type="button" aria-pressed={f.aviso} aria-label={`Aviso bajo pedido de ${f.nombre}`} onClick={() => editar(f.clave, { aviso: !f.aviso })} title="Elige si el cliente ve el aviso “Bajo pedido”" className={`text-[11px] font-semibold rounded-md border px-2 py-1 ${f.aviso ? "bg-purple-700 border-purple-700 text-white" : "bg-white border-slate-300 text-slate-600 hover:border-purple-400"}`}>Bajo pedido: {f.aviso ? "se ve" : "oculto"}</button>}
        </div>
        {f.codigoLista && <div className="mt-1 text-xs font-semibold text-cyan-700">Ya lo tenías: no se repite (en tu lista es {f.codigoLista}). <button type="button" className="underline text-slate-600" onClick={esOtro} aria-label={`${f.nombre} es otro producto`}>Es otro producto</button></div>}
        {f.duda && <div className="mt-1 text-xs font-semibold text-rose-700 flex items-start gap-1"><AlertTriangle size={13} className="shrink-0 mt-0.5" /> Se parece a {f.duda.codigo} ({f.duda.marca}). {f.enTienda ? "Se agregará como producto nuevo." : "No se agrega. Si es distinto, enciéndelo en “En tienda”."}</div>}
        {p && <FotosFila p={p} actions={actions} buscar={buscar} abrirFicha={abrirFicha} ocupado={ocupado} />}
      </div>
      <div className="vx-num"><L>Proveedor</L><Monto auto={f.costoLista} propio={f.costoPropio} disabled={f.agotado && !f.id} label={`Precio del proveedor de ${f.nombre}`} className="w-[88px]" onCambio={(v) => editar(f.clave, { costo: v })} />{f.antes != null && f.costo != null && f.antes !== f.costo && <span className="block text-[11px] text-slate-500 line-through mt-0.5">{bs(f.antes)}</span>}</div>
      <div><L>Margen</L>
        <div className="flex items-center gap-1">
          <input type="number" min="0" max="500" inputMode="decimal" value={f.margenTxt} placeholder={String(margenGen)} disabled={!f.guardable} onChange={(e) => editar(f.clave, { margen: e.target.value, precioFijo: null })} aria-label={`Margen de ${f.nombre}`}
            className={`w-[72px] h-10 rounded-lg border px-2 text-right text-base disabled:opacity-50 focus:outline-none focus:border-cyan-500 ${f.margen != null ? "border-purple-700 bg-purple-50 font-bold" : "border-slate-300"}`} /><span>%</span>
          {f.margen != null && <Volver label="Volver al margen general" onClick={() => editar(f.clave, { margen: "" })} />}
        </div>
        {f.guardable && <span className={`block text-[11px] mt-0.5 ${f.margen != null ? "text-purple-700 font-bold" : "text-slate-500"}`}>{f.precioFijo != null ? "No se usa" : f.margen != null ? "Propio" : "General"}</span>}
      </div>
      <div><L>Tu precio</L>
        <div className="flex items-center gap-1"><Monto entero auto={f.auto} propio={f.precioFijo} disabled={!f.guardable} label={`Tu precio de ${f.nombre}`} className="w-[84px] font-bold" onCambio={(v) => editar(f.clave, { precioFijo: v })} />{f.precioFijo != null && <Volver label="Volver al precio automático" onClick={() => editar(f.clave, { precioFijo: null })} />}</div>
        {f.guardable && <span className={`block text-[11px] mt-0.5 ${f.precioFijo != null ? "text-purple-700 font-bold" : "text-slate-500"}`}>{f.precioFijo == null ? "Automático" : f.antes != null && f.antes !== f.costo ? "A mano: revísalo" : "A mano"}</span>}
      </div>
      <div className={`vx-num font-bold ${f.gana < 0 ? "text-rose-600" : "text-green-700"}`}><L>Ganas Bs</L>{f.gana == null ? "—" : `${f.gana < 0 ? "" : "+"}${bs(f.gana).replace(/,00$/, "")}`}</div>
      <div className="col-span-2 sm:col-span-1 flex items-center justify-between"><L>En tienda</L><Encendido on={f.visible} disabled={bloqueado} label={`Mostrar ${f.nombre} en la tienda`} onClick={() => editar(f.clave, { enTienda: !f.enTienda })} /></div>
    </div>
  );
}

/** Qué columna del archivo es cada dato */
function ElegirColumnas({ archivo, setArchivo, leido }) {
  const { filas, titulos, columnas: c } = archivo;
  const ancho = Math.max(...filas.slice(0, 50).map((f) => f.length));
  const nombre = (i) => String(filas[titulos][i] ?? "").trim() || `Columna ${i + 1}`;
  const cols = Array.from({ length: ancho }, (_, i) => i).filter((i) => filas.slice(titulos, titulos + 50).some((f) => String(f[i] ?? "") !== ""));
  const ejemplo = (i) => (i < 0 ? "" : String(filas.slice(titulos + 1).find((f) => String(f[i] ?? "") !== "")?.[i] ?? ""));
  const poner = (k, v) => setArchivo({ ...archivo, columnas: { ...c, [k]: v } });
  const uno = (k, label, obligatorio = false) => (
    <Field key={k} label={label + (obligatorio ? " *" : "")} hint={c[k] >= 0 ? `Ej.: ${ejemplo(c[k]).slice(0, 40)}` : obligatorio ? "Elige la columna" : "Opcional"}>
      <Select value={c[k]} onChange={(e) => poner(k, Number(e.target.value))} options={[{ value: -1, label: "— Ninguna —" }, ...cols.map((i) => ({ value: i, label: nombre(i) }))]} />
    </Field>
  );
  const varias = (k, label, ayuda) => (
    <div>
      <div className="text-xs font-medium text-slate-600 mb-1">{label}</div>
      <div className="flex flex-wrap gap-1.5">{cols.map((i) => { const on = c[k].includes(i); return <button key={i} type="button" aria-pressed={on} onClick={() => poner(k, on ? c[k].filter((x) => x !== i) : [...c[k], i])} className={`text-xs rounded-full border px-2.5 py-1.5 font-medium ${on ? "bg-purple-700 border-purple-700 text-white" : "bg-white border-slate-300 text-slate-600"}`}>{nombre(i)}</button>; })}</div>
      <p className="text-xs text-slate-500 mt-1">{ayuda}</p>
    </div>
  );
  const soloCbba = c.stock.length > 0 && c.stock.every((i) => /pacata|hipodromo|cochabamba|cbba|\bcb\b/.test(norm(nombre(i))));
  return (
    <details open className="rounded-xl border border-slate-200 p-3">
      <summary className="cursor-pointer text-sm font-semibold text-slate-900">Revisa las columnas de tu archivo</summary>
      <div className="mt-3 space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">{uno("codigo", "Código del proveedor", true)}{uno("nombre", "Nombre")}{uno("descripcion", "Descripción")}{uno("precio", "Precio (Bs)", true)}{uno("subcategoria", "Categoría")}</div>
        {varias("stock", "Stock en Cochabamba", "Marca CB Pacata y CB Hipódromo: se suman. Si dan 0, el producto queda agotado.")}
        {varias("fotos", "Fotos (enlaces)", "Puede ser una o varias columnas. Varias fotos en una celda van separadas con |.")}
        {!c.stock.length && <Note tone="rose">No elegiste la columna de stock: todos saldrían como agotados.</Note>}
        {c.stock.length > 0 && !soloCbba && <Note tone="rose">Revisa que “{c.stock.map(nombre).join(", ")}” sea el stock de Cochabamba y no el de otra ciudad.</Note>}
        {leido && <p className="text-xs text-slate-600"><b>{leido.lista.length}</b> productos leídos.{leido.sinCodigo > 0 && ` ${leido.sinCodigo} fila(s) sin código no se usan.`}{leido.repetidos.length > 0 && ` Códigos repetidos (se usa el primero): ${[...new Set(leido.repetidos)].slice(0, 8).join(", ")}.`}</p>}
      </div>
    </details>
  );
}

function Resumen({ r, onCerrar, onFotos }) {
  return (
    <div className="rounded-xl bg-cyan-50 border border-cyan-200 p-3 text-sm text-cyan-900 space-y-2">
      <div className="flex items-start gap-2"><CheckCircle2 size={17} className="shrink-0 mt-0.5" />
        {r.soloInfo ? <span className="flex-1"><b>Listo: {r.info.actualizados} producto{r.info.actualizados === 1 ? "" : "s"} con características completas.</b> {r.copiadas > 0 && `${r.copiadas} foto${r.copiadas === 1 ? "" : "s"} nueva${r.copiadas === 1 ? "" : "s"}. `}{r.info.errores > 0 && `${r.info.errores} no se pudieron guardar: intenta otra vez.`}</span> : r.soloFotos ? <span className="flex-1"><b>{r.copiadas ? `Listo: ${r.copiadas} foto${r.copiadas === 1 ? "" : "s"} nueva${r.copiadas === 1 ? "" : "s"}.` : "No se encontraron fotos nuevas."}</b></span> : <span className="flex-1"><b>Listo: {r.visibles} producto{r.visibles === 1 ? "" : "s"} {r.link ? "por link" : `visible${r.visibles === 1 ? "" : "s"}`} en la tienda.</b> {r.nuevos > 0 && `${r.nuevos} nuevo${r.nuevos === 1 ? "" : "s"}. `}{r.agotados > 0 && `${r.agotados} agotado${r.agotados === 1 ? "" : "s"} (ocultos). `}{r.reemplazados > 0 && `${r.reemplazados} con fotos reemplazadas. `}{r.copiadas > 0 && `${r.copiadas} foto${r.copiadas === 1 ? "" : "s"} copiada${r.copiadas === 1 ? "" : "s"}. `}Ganancia si vendes 1 de cada uno: {bs0(r.ganancia)}.</span>}
        <button onClick={onCerrar} aria-label="Cerrar aviso"><X size={16} /></button></div>
      {r.fallidas.length > 0 && (
        <div className="rounded-lg bg-white border border-amber-300 p-2.5 text-amber-900">
          <div className="font-semibold flex items-center gap-1.5"><AlertTriangle size={15} /> {r.fallidas.length === 1 ? "1 foto no se pudo copiar" : `${r.fallidas.length} fotos no se pudieron copiar`}</div>
          <ul className="mt-1.5 max-h-48 overflow-y-auto space-y-1 text-xs">{r.fallidas.map((x, i) => <li key={i}><b>{x.codigo}</b> {x.nombre}: {x.motivo}. <a href={x.url} target="_blank" rel="noreferrer" className="underline font-semibold">Abrir foto</a></li>)}</ul>
          <p className="text-xs mt-2">Ábrelas, guárdalas con el código como nombre (ej.: <b>{r.fallidas[0].codigo}.jpg</b>) y súbelas todas juntas.</p>
          <Btn size="sm" variant="outline" className="mt-2" onClick={onFotos}><Images size={14} /> Subir fotos en grupo</Btn>
        </div>
      )}
      {(r.info?.noEncontrados.length > 0 || r.info?.sinInfo.length > 0) && (
        <div className="rounded-lg bg-white border border-amber-300 p-2.5 text-amber-900 text-xs space-y-1.5 max-h-56 overflow-y-auto">
          {r.info.noEncontrados.length > 0 && <p><b>El código no existe en Digicorp ({r.info.noEncontrados.length}):</b> {r.info.noEncontrados.map((x) => `${x.nombre} (${x.codigo})`).join(", ")}. Abajo, en cada uno, toca <b>Buscar en Digicorp</b> y elige el correcto.</p>}
          {r.info.sinInfo.length > 0 && <p><b>Digicorp no publicó características ({r.info.sinInfo.length}):</b> {r.info.sinInfo.map((x) => x.nombre).join(", ")}.</p>}
        </div>
      )}
      {r.pocas?.length > 0 && (
        <div className="rounded-lg bg-white border border-amber-300 p-2.5 text-amber-900">
          <div className="font-semibold flex items-center gap-1.5"><AlertTriangle size={15} /> {r.pocas.length === 1 ? "1 producto quedó" : `${r.pocas.length} productos quedaron`} con menos de {FOTOS_MINIMO} fotos</div>
          <ul className="mt-1.5 max-h-48 overflow-y-auto space-y-1 text-xs">{r.pocas.map((x) => <li key={x.id}><b>{x.codigo}</b> {x.nombre}: tiene {x.n}, {x.motivo}.</li>)}</ul>
          <p className="text-xs mt-2">Abajo, en cada producto, toca <b>+ Fotos</b> para subirlas tú o <b>Buscar en Digicorp</b> si el código no es el correcto.</p>
        </div>
      )}
    </div>
  );
}

/** Pegar links de Digicorp: trae código, nombre, descripción y fotos; el precio se escribe a mano */
function LinksModal({ db, can, actions, toast, onClose, onListo }) {
  const cfg = db.config;
  const [texto, setTexto] = useState("");
  const [filas, setFilas] = useState([]);
  const [malos, setMalos] = useState([]);
  const [estado, setEstado] = useState("");
  const [busy, run] = useBusy();
  const buscar = () => run(async () => {
    const r = codigosDeLinks(texto);
    setMalos(r.malos);
    const nuevos = r.codigos.filter((c) => !filas.some((f) => f.clave === normCodigo(c)));
    const faltan = nuevos.slice(0, 50), leidos = [];
    if (nuevos.length > 50) toast("Se leen 50 links por vez. Los demás quedan en el cuadro.", "err");
    let hechos = 0;
    // De a 4 a la vez, para no cargar la página del proveedor
    const cola = faltan.map((c, i) => [c, i] as [string, number]);
    await Promise.all([0, 1, 2, 3].map(async () => {
      while (cola.length) {
        const [c, i] = cola.shift();
        leidos[i] = await leerLink(c);
        setEstado(`Leyendo ${++hechos} de ${faltan.length}…`);
      }
    }));
    setEstado("");
    setFilas((v) => [...v, ...leidos.map((d) => {
      const p = db.tec.find((x) => normCodigo(x.provCodigo) === normCodigo(d.codigo));
      return {
        clave: normCodigo(d.codigo), id: p?.id || null, codigo: p?.provCodigo || d.codigo, interno: p?.codigo || "", nombre: p?.marca || d.nombre, descripcion: p?.descripcion || d.descripcion,
        subcategoria: p?.subcategoria || elegirSubcategoria({ subcategoria: "", nombre: d.nombre, descripcion: d.descripcion }, cfg.tecSubcategorias),
        fotos: d.fotos, nFotos: p?.fotos || 0, margen: p?.margen ?? null, precioFijo: p?.precioFijo ?? null, aviso: p?.aviso ?? false, dias: p?.diasEntrega ?? null, enTienda: p?.enTienda ?? true, agotado: false,
        costoTxt: p ? String(p.provPrecio).replace(".", ",") : "", leido: d.ok, porLink: true, fotosListas: !d.ok || (!p?.fotos && d.fotos.length > 0),
      };
    }).filter((f, i, a) => !v.some((x) => x.clave === f.clave) && a.findIndex((x) => x.clave === f.clave) === i)]);
    setTexto([...r.malos, ...nuevos.slice(50)].join("\n"));
  });
  const cambiar = (clave, c) => setFilas((v) => v.map((f) => (f.clave === clave ? { ...f, ...c } : f)));
  const costoDe = (f) => { const n = aNumero(f.costoTxt); return n && n > 0 ? n : null; };
  const autoDe = (f) => precioVenta(costoDe(f), f.margen ?? cfg.tecMargen, cfg.tecRedondeo);
  const listas = filas.filter((f) => costoDe(f) && f.nombre.trim());
  const guardar = () => run(async () => {
    const enviar = listas.map((f) => ({ ...f, costo: costoDe(f), nombre: f.nombre.trim(), gana: (f.precioFijo ?? autoDe(f)) - costoDe(f) }));
    if (!aceptaPerdida(enviar)) return;
    const r = await actions.aplicarProveedor(enviar, { margen: cfg.tecMargen, redondeo: cfg.tecRedondeo, dias: cfg.tecDias }, setEstado);
    if (!r) return;
    toast(enviar.length === 1 ? "Listo: producto guardado." : `Listo: ${enviar.length} productos guardados.`);
    onListo({ ...r, link: true, visibles: enviar.filter((f) => f.enTienda).length, ganancia: enviar.reduce((a, f) => a + f.gana, 0) });
  });
  const cerrar = () => { if (!busy && (!filas.length || confirm("Los productos de esta ventana todavía no se guardaron. ¿Cerrar igual?"))) onClose(); };
  return (
    <Modal wide title="Agregar por link" onClose={cerrar} footer={<><Btn variant="ghost" disabled={busy} onClick={cerrar}>Cerrar</Btn><Btn disabled={busy || !filas.length || listas.length < filas.length} onClick={guardar}>{busy && filas.length ? <Spinner /> : <CheckCircle2 size={15} />} {busy && estado ? estado : `Agregar ${filas.length || ""} a la tienda`}</Btn></>}>
      <Field label="Pega los links de Digicorp, uno por línea">
        <textarea className={inputCls} rows={4} value={texto} disabled={busy} onChange={(e) => setTexto(e.target.value)} placeholder={"https://www.digicorp.com.bo/producto/TF-T23-YW\nhttps://www.digicorp.com.bo/producto/CCK02252"} />
      </Field>
      <Btn className="w-full h-11" variant={filas.length ? "outline" : "primary"} disabled={busy || !texto.trim()} onClick={buscar}>{busy ? <Spinner /> : <Search size={15} />} {busy && estado ? estado : "Buscar productos"}</Btn>
      {malos.length > 0 && <Note tone="rose">{malos.length === 1 ? "Este link no es" : "Estos links no son"} de un producto de Digicorp: <span className="break-all">{malos.join(", ")}</span></Note>}
      {filas.length > 0 && <Note>Escribe el <b>precio del proveedor</b> que ves con tu cuenta de Digicorp y revisa que haya stock en Cochabamba: el link no trae esos dos datos.</Note>}
      {filas.map((f) => {
        const costo = costoDe(f), auto = costo ? autoDe(f) : null, precio = costo ? f.precioFijo ?? auto : null;
        return (
          <div key={f.clave} className="rounded-xl border border-slate-200 p-3 space-y-3">
            <div className="flex gap-3 items-start">
              <div className="w-16 h-16 rounded-lg overflow-hidden shrink-0 border border-slate-100 bg-white">{f.fotos[0] ? <img src={f.fotos[0]} alt="" className="w-full h-full object-contain" /> : <ProductPhoto p={{ esTec: true, subcategoria: f.subcategoria, marca: f.nombre, photos: [] }} />}</div>
              <div className="flex-1 min-w-0">
                {f.id ? <div className="text-sm font-bold text-slate-900 break-words">{f.nombre}</div> : <Input value={f.nombre} maxLength={160} aria-label={`Nombre de ${f.codigo}`} placeholder="Escribe el nombre" onChange={(e) => cambiar(f.clave, { nombre: e.target.value })} />}
                <div className="text-xs text-slate-500 mt-1 break-all">{f.codigo} · {f.fotos.length} foto{f.fotos.length === 1 ? "" : "s"}{f.id ? ` · Ya lo tienes (${f.interno}): se actualiza el precio` : ""}</div>
                {!f.leido && <div className="text-xs text-amber-800 mt-1">No se encontró en Digicorp. Revisa el link{f.id ? "." : ", o escribe tú el nombre."}</div>}
              </div>
              <button disabled={busy} onClick={() => setFilas((v) => v.filter((x) => x.clave !== f.clave))} className="w-9 h-9 grid place-items-center text-slate-400 hover:text-rose-600 shrink-0" aria-label={`Quitar ${f.codigo}`}><X size={16} /></button>
            </div>
            {(() => { const r = f.id ? null : masParecido(f.nombre, db.tec); return r && <p className="text-xs font-semibold text-rose-700 flex items-start gap-1"><AlertTriangle size={13} className="shrink-0 mt-0.5" /> {r.tipo === "igual" ? "Ya lo tienes" : "Se parece a uno que tienes"}: {r.p.codigo} ({r.p.marca}). Si es el mismo, quítalo de aquí con la X.</p>; })()}
            {f.descripcion && <p className="text-xs text-slate-500 line-clamp-2">{f.descripcion}</p>}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
              <Field label="Precio Digicorp (Bs)"><Input inputMode="decimal" value={f.costoTxt} aria-label={`Precio del proveedor de ${f.codigo}`} placeholder="Ej.: 232" onChange={(e) => cambiar(f.clave, { costoTxt: e.target.value })} /></Field>
              <Field label="Categoría"><ElegirCategoria valor={f.subcategoria} onCambio={(v) => cambiar(f.clave, { subcategoria: v })} db={db} actions={actions} can={can} label={`Categoría de ${f.codigo}`} /></Field>
              <Field label={f.precioFijo != null ? "Tu precio (a mano)" : "Tu precio (Bs)"}><div className="flex items-center gap-1"><Monto entero auto={auto} propio={f.precioFijo} disabled={!costo} label={`Tu precio de ${f.codigo}`} className="w-full min-w-0 font-bold" onCambio={(v) => cambiar(f.clave, { precioFijo: v })} />{f.precioFijo != null && <Volver label="Volver al precio automático" onClick={() => cambiar(f.clave, { precioFijo: null })} />}</div></Field>
              <div className={`h-10 flex items-center justify-center rounded-lg bg-slate-900 px-2 text-sm font-semibold ${precio && precio < costo ? "text-rose-300" : "text-cyan-300"}`}>{precio ? `${precio < costo ? "Pierdes" : "Ganas"} ${bs0(Math.abs(precio - costo))}` : "—"}</div>
            </div>
          </div>
        );
      })}
    </Modal>
  );
}

/** Subir muchas fotos: cada una se asigna sola por el código del proveedor en su nombre */
function FotosGrupoModal({ db, actions, onClose }) {
  const [files, setFiles] = useState([]);
  const [estado, setEstado] = useState("");
  const [fin, setFin] = useState(null);
  const [busy, run] = useBusy();
  const { grupos, sinDueno } = useMemo(() => {
    const g = new Map(), sin = [];
    files.forEach((file) => {
      const a = asignarFoto(file.name, db.tec);
      if (!a) { sin.push(file); return; }
      if (!g.has(a.p.id)) g.set(a.p.id, { p: a.p, fotos: [] });
      g.get(a.p.id).fotos.push({ file, orden: a.orden });
    });
    g.forEach((x) => x.fotos.sort((a, b) => a.orden - b.orden || a.file.name.localeCompare(b.file.name)));
    return { grupos: [...g.values()], sinDueno: sin };
  }, [files, db.tec]);
  const n = grupos.reduce((a, x) => a + x.fotos.length, 0);
  const agregar = (fs) => { setFin(null); setFiles((v) => [...v, ...fs.filter((f) => !v.some((x) => x.name === f.name && x.size === f.size))]); };
  const subir = () => run(async () => {
    const r = await actions.subirFotosGrupo(grupos.flatMap((x) => x.fotos.map((f) => ({ p: x.p, file: f.file }))), setEstado);
    setFin(r); setFiles([]);
  });
  const cerrar = () => { if (!busy) onClose(); };
  return (
    <Modal wide title="Subir fotos en grupo" onClose={cerrar} footer={<><Btn variant="ghost" disabled={busy} onClick={cerrar}>Cerrar</Btn><Btn disabled={busy || !n} onClick={subir}>{busy ? <Spinner /> : <Upload size={15} />} {estado || `Subir ${n || ""} foto${n === 1 ? "" : "s"}`}</Btn></>}>
      <div className="flex"><Zona onFiles={agregar} accept="image/*" multiple disabled={busy}><Images size={22} className="mx-auto text-purple-700 mb-1" /><b className="text-purple-700">Arrastra aquí tus fotos o tócalo para elegirlas</b><br />El nombre debe ser el código del proveedor: <b>TF-T23-YW.jpg</b>. Para la segunda foto: <b>TF-T23-YW-2.jpg</b>.</Zona></div>
      {fin && <Note tone={fin.fallidas.length ? "rose" : "teal"}>{fin.n} foto{fin.n === 1 ? "" : "s"} subida{fin.n === 1 ? "" : "s"}.{fin.fallidas.length > 0 && ` No se pudieron subir: ${fin.fallidas.map((x) => `${x.archivo} (${x.motivo})`).join(", ")}.`}</Note>}
      {sinDueno.length > 0 && <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"><b>{sinDueno.length === 1 ? "1 foto no coincide" : `${sinDueno.length} fotos no coinciden`} con ningún código</b> y no se {sinDueno.length === 1 ? "subirá" : "subirán"}. Cámbiales el nombre y agrégalas otra vez: <span className="break-all">{sinDueno.map((f) => f.name).join(", ")}</span></div>}
      {grupos.length > 0 && <div className="rounded-xl border border-slate-200 divide-y divide-slate-100">
        {grupos.map(({ p, fotos }) => (
          <div key={p.id} className="flex items-center gap-3 p-2.5">
            <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0"><ProductPhoto p={p} /></div>
            <div className="flex-1 min-w-0 text-sm"><div className="font-semibold truncate">{p.marca}</div><div className="text-xs text-slate-500 break-all">{p.provCodigo} · {fotos.map((f) => f.file.name).join(", ")}</div>{p.fotos > 0 && <div className="text-xs text-amber-700">Ya tiene {p.fotos} foto{p.fotos === 1 ? "" : "s"}: estas se agregan al final.</div>}</div>
            <span className="text-xs font-semibold text-cyan-700 shrink-0">{fotos.length} foto{fotos.length === 1 ? "" : "s"}</span>
          </div>
        ))}
      </div>}
    </Modal>
  );
}

/** Ficha de un producto de tecnología: datos y fotos */
export function TecModal({ db, can, id, actions, onClose }) {
  const p = db.tec.find((x) => x.id === id);
  const [t, setT] = useState(() => (p ? { codigo: p.provCodigo, nombre: p.marca, descripcion: p.descripcion, subcategoria: p.subcategoria, costo: String(p.provPrecio), margen: p.margen == null ? "" : String(p.margen), precioFijo: p.precioFijo, dias: p.diasEntrega == null ? "" : String(p.diasEntrega), enTienda: p.enTienda, agotado: p.agotado, aviso: p.aviso } : null));
  const [busy, run] = useBusy();
  const entrada = useRef(null);
  if (!p || !t) return null;
  const costo = enRango(t.costo, 0, 1e7), margen = enRango(t.margen, 0, 500);
  const auto = costo ? precioVenta(costo, margen ?? db.config.tecMargen, db.config.tecRedondeo) : null;
  const precio = costo ? t.precioFijo ?? auto : 0;
  const set = (k) => (e) => setT({ ...t, [k]: e.target.value });
  const portada = (f) => run(async () => { await actions.reorderPhotos(p.id, [f.id, ...p.photos.filter((x) => x.id !== f.id).map((x) => x.id)], true); });
  return (
    <Modal wide title={`${p.codigo} · ${p.marca}`} onClose={onClose} footer={<>
      <Btn variant="danger" className="mr-auto" disabled={busy} onClick={() => run(async () => { if (confirm(`¿Eliminar ${p.marca}? Si ya tuvo pedidos, solo se oculta.`) && await actions.eliminarTec(p)) onClose(); })}><Trash2 size={15} /> Eliminar</Btn>
      <Btn variant="ghost" onClick={onClose}>Cerrar</Btn>
      <Btn disabled={busy || !t.nombre.trim() || !t.codigo.trim() || !costo} onClick={() => run(async () => { if (aceptaPerdida([{ nombre: t.nombre, gana: precio - costo }]) && await actions.guardarTec(p.id, { ...t, costo, margen, dias: t.dias === "" ? "" : Math.round(enRango(t.dias, 1, 60)) })) onClose(); })}>{busy ? <Spinner /> : null} Guardar</Btn></>}>
      <div>
        <div className="text-xs font-semibold text-slate-700 mb-1.5">Fotos ({p.fotos}) · la primera es la portada</div>
        <div className="flex flex-wrap gap-2">
          {p.photos.map((f, i) => (
            <div key={f.id} className="relative w-20 h-20 rounded-lg overflow-hidden border border-slate-200 bg-white">
              <img src={f.url} alt={`Foto ${i + 1}`} className="w-full h-full object-contain" />
              <button disabled={busy} onClick={() => run(async () => { if (confirm("¿Eliminar esta foto?")) await actions.deletePhoto(f, p.codigo); })} className="absolute top-0.5 right-0.5 w-6 h-6 rounded-full bg-slate-900/70 text-white grid place-items-center" aria-label={`Eliminar foto ${i + 1}`}><X size={13} /></button>
              {i > 0 && <button disabled={busy} onClick={() => portada(f)} className="absolute bottom-0.5 left-0.5 w-6 h-6 rounded-full bg-white/90 text-purple-700 grid place-items-center" aria-label={`Usar foto ${i + 1} como portada`} title="Usar como portada"><Star size={13} /></button>}
            </div>
          ))}
          <button disabled={busy} onClick={() => entrada.current?.click()} className="w-20 h-20 rounded-lg border-2 border-dashed border-purple-400 text-purple-700 text-xs font-semibold grid place-items-center">{busy ? <Spinner /> : "+ Foto"}</button>
          <input ref={entrada} type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { const fs = Array.from(e.target.files || []); e.target.value = ""; if (fs.length) run(async () => { await actions.addPhotos(p.id, fs); }); }} />
        </div>
      </div>
      <VideosDelPar p={p} actions={actions} can={{ inv: true }} />
      <Field label="Nombre"><Input value={t.nombre} maxLength={160} onChange={set("nombre")} /></Field>
      <Field label="Descripción"><textarea className={inputCls} rows={6} maxLength={10000} value={t.descripcion} onChange={set("descripcion")} /></Field>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <Field label="Código del proveedor"><Input value={t.codigo} onChange={set("codigo")} /></Field>
        <Field label="Categoría"><ElegirCategoria valor={t.subcategoria} onCambio={(v) => setT((x) => ({ ...x, subcategoria: v }))} db={db} actions={actions} can={can} /></Field>
        <Field label="Precio del proveedor (Bs)"><Input type="number" inputMode="decimal" value={t.costo} onChange={set("costo")} /></Field>
        <Field label="Margen propio (%)" hint={`Vacío = general (${db.config.tecMargen}%)`}><Input type="number" inputMode="decimal" value={t.margen} placeholder={String(db.config.tecMargen)} onChange={(e) => setT({ ...t, margen: e.target.value, precioFijo: null })} /></Field>
        <Field label="Días de entrega" hint={`Vacío = general (${db.config.tecDias})`}><Input type="number" inputMode="numeric" value={t.dias} placeholder={String(db.config.tecDias)} onChange={set("dias")} /></Field>
        <Field label="Tu precio (Bs)" hint={precio ? `${t.precioFijo != null ? "A mano" : "Automático"} · ${precio < costo ? "Pierdes" : "Ganas"} ${bs(Math.abs(precio - costo))}` : ""}><div className="flex items-center gap-1"><Monto entero auto={auto} propio={t.precioFijo} disabled={!costo} label="Tu precio" className="w-full min-w-0 font-bold" onCambio={(v) => setT((x) => ({ ...x, precioFijo: v }))} />{t.precioFijo != null && <Volver label="Volver al precio automático" onClick={() => setT({ ...t, precioFijo: null })} />}</div></Field>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm font-medium text-slate-700">
        <span className="flex items-center gap-2"><Encendido on={t.enTienda} label="Mostrar en la tienda" onClick={() => setT({ ...t, enTienda: !t.enTienda })} /> Mostrar en la tienda</span>
        <span className="flex items-center gap-2"><Encendido on={t.agotado} label="Agotado en el proveedor" onClick={() => setT({ ...t, agotado: !t.agotado })} /> Agotado en el proveedor</span>
        <span className="flex items-center gap-2"><Encendido on={t.aviso} label="Mostrar el aviso Bajo pedido" onClick={() => setT({ ...t, aviso: !t.aviso })} /> Mostrar “Bajo pedido”</span>
      </div>
      {t.agotado && t.enTienda && <Note>Mientras esté agotado no se ve en la tienda. Vuelve solo cuando la lista traiga stock.</Note>}
    </Modal>
  );
}
