// Tienda en línea de VORTEX SNEAKERS: catálogo público, cuenta de cliente y pedidos.
// Aquí NUNCA se leen tablas internas: todo llega de funciones que solo devuelven datos de compra.
import { useState, useEffect, useMemo, useCallback, useRef, useLayoutEffect } from "react";
import {
  ShoppingBag, Search, X, ZoomIn, Check, Plus, Trash2, Store, Truck, Package, Clock, LogOut, User,
  CheckCircle2, AlertTriangle, Timer, ChevronRight, ChevronLeft, MapPin, Ruler, RefreshCw, QrCode, Download, Eye, ArrowLeft, Upload, Camera, FileText, Play,
} from "lucide-react";
import { supabase, fotoUrl, mensajeError, comprimirImagen, BUCKET_COMPROBANTES } from "../lib/supabase";
import { bs0, fcm, colorHex, norm, ftime, fdate, DEPARTAMENTOS, EN_CAMINO, MOTIVO_SIN_STOCK } from "../lib/utils";
import { Logo, Isotipo, Btn, Field, Input, Select, inputCls, Modal, PasswordInput, ProductPhoto, Spinner, Pill, useBusy } from "../components/ui";
import { PhotoViewer } from "../components/photos";
import { leerVitrina, ordenarCategorias, ordenarEnCategoria, ordenarTodo } from "../lib/orden";
import { fijarAvisoSalir, usePaginaAtras, registrarPasos, alturaActual } from "../lib/atras";
import { VideoThumb, VideoPlayer } from "../components/videos";
import { Carrusel } from "../components/carrusel";
import { FotoMarca } from "../components/marca";
import { MapaPaqueteria, PAQUETERIA_INICIAL } from "../components/mapa";

const BOLSA_KEY = "vx-bolsa";
const ENTREGA_KEY = "vx-entrega";
const leer = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

// Tres formas de recibir el pedido (la tienda solo si está activa en Configuración)
const ENTREGAS = [
  { k: "cochabamba", titulo: "Recoger en paquetería", desc: "En Cochabamba. Eliges la paquetería.", icon: Package },
  { k: "tienda", titulo: "Recoger en nuestra tienda", desc: "En Cochabamba. Sin costo de envío.", icon: Store },
  { k: "envio", titulo: "Envío a otro departamento", desc: "Por encomienda. Pagas el envío al recoger.", icon: Truck },
];
const entregasDe = (cfg) => ENTREGAS.filter((e) => e.k !== "tienda" || cfg.tienda);
const ZONAS = ["Cercado", "Sacaba", "Quillacollo", "Tiquipaya", "Colcapirhua", "Vinto", "Sipe Sipe", ...DEPARTAMENTOS];

// Tecnología bajo pedido: textos que se repiten
const AVISO_PEDIDO = "Pagas, confirmamos que está disponible y te avisamos. Si no hay, te devolvemos el dinero.";
const nDias = (d) => `${d} día${Number(d) === 1 ? "" : "s"}`;
const nombreDe = (p) => `${p.marca} ${p.modelo || ""}`.trim();
/** "2 pares", "1 producto": se dice "par" solo si todo son tenis */
const cuantos = (ps) => (ps.some((p) => p.esTec) ? `${ps.length} producto${ps.length === 1 ? "" : "s"}` : `${ps.length} par${ps.length === 1 ? "" : "es"}`);
const EtiquetaTipo = ({ p }) => <span className="rounded-md px-[7px] py-[3px] text-[10px] font-bold leading-tight" style={p.esTec ? { background: "#7928CA", color: "#fff" } : { background: "#08BFC5", color: "#10142C" }}>{p.esTec ? `Bajo pedido · ${nDias(p.dias)}` : "Único"}</span>;

/** Convierte un par del catálogo público al formato que usan las fotos de la app */
const aPar = (x) => ({
  ...x, precio: Number(x.precio) || 0, talla: Number(x.talla), cm: x.cm == null ? null : Number(x.cm),
  estadoFisico: x.estado_fisico, hex: colorHex(x.color), esTec: x.tipo === "Tecnología", aviso: !!x.aviso, // aviso: el dueño eligió mostrar "Bajo pedido"
  photos: (x.fotos || []).map((ruta) => ({ id: ruta, url: fotoUrl(ruta) })),
  videos: (x.videos || []).map((v) => ({ id: v.ruta, url: fotoUrl(v.ruta), portadaUrl: v.portada ? fotoUrl(v.portada) : "", duracion: v.duracion })),
});

export function Tienda({ cuenta, onCuentaCambio, vistaPrevia = false, onSalirVista = () => {} }) {
  // En la vista previa del equipo, la lista de pares se guarda aparte para no mezclarla
  const llaveBolsa = vistaPrevia ? BOLSA_KEY + "-vista" : BOLSA_KEY;
  const [catalogo, setCat] = useState(null);
  const [cfgLista, setCfgLista] = useState(false);
  const cat = cfgLista ? catalogo : null; // se espera la configuración para que los productos no cambien de lugar
  const [error, setError] = useState("");
  const [cfg, setCfg] = useState({ destinos: DEPARTAMENTOS, vigencia_horas: 48, whatsapp: "62035357", paqueteria: "", paqueterias: [PAQUETERIA_INICIAL], tienda: null, subcategorias: [], orden: [], vitrina: leerVitrina(null) });
  const [vista, setVista] = useState("catalogo");
  const [seccion, setSeccion] = useState("Todo"); // Todo | Tenis | Tecnología
  const [sub, setSub] = useState("Todas");
  const [q, setQ] = useState("");
  const [talla, setTalla] = useState("");
  const [medida, setMedida] = useState("");
  const [categoria, setCategoria] = useState("Todas");
  const [orden, setOrden] = useState("tienda"); // "tienda" = el orden que eligieron los administradores
  const [bolsa, setBolsa] = useState(() => leer(llaveBolsa, []));
  const [detalle, setDetalle] = useState(null);
  const [visor, setVisor] = useState(null);
  const [bolsaAbierta, setBolsaAbierta] = useState(false);
  const [directo, setDirecto] = useState(null); // "Lo compro": comprar solo ese par
  const [auth, setAuth] = useState(null); // { modo, motivo }
  const [cuentaAbierta, setCuentaAbierta] = useState(false);
  const [destacar, setDestacar] = useState("");
  const [toasts, setToasts] = useState([]);

  const toast = useCallback((msg, tone = "ok") => {
    const id = Math.random();
    setToasts((t) => [...t, { id, msg, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "err" ? 6500 : 3800);
  }, []);
  // Botón "atrás" del celular: vuelve al catálogo en vez de salir de la tienda
  useEffect(() => { fijarAvisoSalir((t) => toast(t)); }, [toast]);
  // Recuerda cada paso (sección, filtros, búsqueda, pedidos) con la altura de la página, para volver justo ahí
  const lugar = { vista, seccion, sub, q, talla, medida, categoria, orden };
  const clave = JSON.stringify({ ...lugar, q: !!q }); // escribir en el buscador cuenta como un solo paso
  const previos = useRef([]), ultimo = useRef({ clave, lugar }), volverA = useRef(null);
  useLayoutEffect(() => {
    if (ultimo.current.clave !== clave) {
      if (volverA.current != null) { window.scrollTo(0, volverA.current); volverA.current = null; }
      else { previos.current = [...previos.current, { lugar: ultimo.current.lugar, y: alturaActual() }].slice(-20); registrarPasos(); }
    }
    ultimo.current = { clave, lugar };
  });
  usePaginaAtras(() => {
    const p = previos.current.pop();
    if (p) {
      volverA.current = p.y;
      setVista(p.lugar.vista); setSeccion(p.lugar.seccion); setSub(p.lugar.sub); setQ(p.lugar.q); setTalla(p.lugar.talla); setMedida(p.lugar.medida); setCategoria(p.lugar.categoria); setOrden(p.lugar.orden);
      return true;
    }
    if (vista !== "catalogo") { setVista("catalogo"); window.scrollTo(0, 0); return true; }
    if (vistaPrevia) { onSalirVista(); return true; }
    return false;
  }, () => previos.current.length || (vista !== "catalogo" ? 1 : 0));

  const cargar = useCallback(async () => {
    const { data, error } = await supabase.rpc("catalogo_publico");
    if (error) { setError(mensajeError(error)); return; }
    setError("");
    const pares = (data || []).map(aPar);
    setCat(pares);
    // Si algún par de la bolsa ya se vendió o lo apartó otra persona, se quita
    setBolsa((b) => {
      const quedan = b.filter((id) => pares.some((p) => p.id === id));
      if (quedan.length < b.length) toast(`${b.length - quedan.length === 1 ? "Un producto de tu carrito ya no está" : `${b.length - quedan.length} productos de tu carrito ya no están`} disponible${b.length - quedan.length === 1 ? "" : "s"}. Lo quitamos de tu lista.`, "err");
      return quedan;
    });
  }, [toast]);

  useEffect(() => {
    cargar();
    supabase.rpc("tienda_config").then(({ data }) => { if (data) setCfg({ destinos: data.destinos?.length ? data.destinos : DEPARTAMENTOS, vigencia_horas: data.vigencia_horas || 48, whatsapp: data.whatsapp || "62035357", paqueteria: data.paqueteria || "", paqueterias: Array.isArray(data.paqueterias) ? data.paqueterias : [PAQUETERIA_INICIAL], tienda: data.tienda || null, subcategorias: data.tec_subcategorias || [], orden: Array.isArray(data.orden) ? data.orden : [], vitrina: leerVitrina(data.vitrina) }); }).then(() => setCfgLista(true), () => setCfgLista(true));
    const t = setInterval(cargar, 60000);
    const vis = () => { if (document.visibilityState === "visible") cargar(); };
    document.addEventListener("visibilitychange", vis);
    // Al volver de iniciar sesión para enviar el pedido, se abre la bolsa otra vez
    try {
      const v = !vistaPrevia && sessionStorage.getItem("vx-abrir-bolsa");
      if (v) { sessionStorage.removeItem("vx-abrir-bolsa"); if (v.startsWith("d:")) setDirecto(v.slice(2)); else setBolsaAbierta(true); }
    } catch {}
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", vis); };
  }, [cargar]);
  useEffect(() => guardar(llaveBolsa, bolsa), [bolsa, llaveBolsa]);

  const tenis = useMemo(() => (cat || []).filter((p) => !p.esTec), [cat]);
  const tec = useMemo(() => (cat || []).filter((p) => p.esTec), [cat]);
  // Las pestañas aparecen solo cuando hay tecnología: sin ella, la tienda se ve igual que siempre
  const hayTec = tec.length > 0;
  const verSeccion = hayTec ? seccion : "Tenis";
  const subcategorias = useMemo(() => { const usadas = new Set(tec.map((p) => p.subcategoria).filter(Boolean)); return ["Todas", ...ordenarCategorias(cfg.vitrina, cfg.subcategorias, tec).filter((s) => usadas.has(s))]; }, [tec, cfg.subcategorias, cfg.vitrina]);
  const verSub = subcategorias.includes(sub) ? sub : "Todas";
  const irASeccion = (s) => { setSeccion(s); setSub("Todas"); setTalla(""); setMedida(""); setCategoria("Todas"); };
  const tallas = useMemo(() => [...new Set<number>(tenis.map((p) => p.talla))].sort((a, b) => a - b), [tenis]);
  const medidas = useMemo(() => [...new Set<number>(tenis.filter((p) => p.cm != null && p.cm !== "").map((p) => Number(p.cm)))].sort((a, b) => a - b), [tenis]);
  const categorias = useMemo(() => ["Todas", ...new Set(tenis.map((p) => p.categoria).filter(Boolean))], [tenis]);
  const lista = useMemo(() => {
    // "27cm" → "27 cm"; "27,5" → "27.5"
    const palabras = norm(q).replace(/(\d),(\d)/g, "$1.$2").replace(/(\d)\s*(cm|centimetros?)\b/g, "$1 cm").split(/\s+/).filter(Boolean);
    const pideCm = palabras.some((w) => /^(cm|centimetros?|medida)$/.test(w));
    const pideTalla = palabras.includes("talla");
    const numeros = palabras.filter((w) => /^\d+(\.\d+)?$/.test(w));
    // "27" encuentra 27 y 27,5 cm; "27,5" solo 27,5
    const cmCoincide = (w, cm) => cm != null && (w.includes(".") ? cm === Number(w) : cm >= Number(w) && cm < Number(w) + 1);
    const textos = palabras.filter((w) => !/^\d+(\.\d+)?$/.test(w) && !/^(cm|centimetros?|medida|talla)$/.test(w));
    let l = (cat || []).filter((p) => {
      if (verSeccion !== "Todo" && p.esTec !== (verSeccion === "Tecnología")) return false;
      if (p.esTec) {
        // La tecnología se busca por nombre, descripción, subcategoría y código
        const td = norm(`${p.codigo} ${p.marca} ${p.descripcion} ${p.subcategoria}`);
        return (verSub === "Todas" || p.subcategoria === verSub) && norm(q).split(/\s+/).filter(Boolean).every((w) => td.includes(w));
      }
      const t = norm(`${p.codigo} ${p.marca} ${p.modelo} ${p.color} ${p.categoria}`);
      const cm = p.cm == null || p.cm === "" ? null : Number(p.cm);
      const tl = Number(p.talla);
      const numOk = numeros.every((w) => (pideCm ? cmCoincide(w, cm) : pideTalla ? tl === Number(w) : tl === Number(w) || cmCoincide(w, cm) || t.split(/\s+/).includes(w)));
      const cmOk = !pideCm || cm != null;
      return textos.every((w) => t.includes(w)) && numOk && cmOk && (!talla || String(p.talla) === talla) && (!medida || Number(p.cm) === Number(medida)) && (categoria === "Todas" || p.categoria === categoria);
    });
    if (orden === "tienda") l = verSeccion === "Tenis" || (verSeccion === "Tecnología" && verSub !== "Todas") ? ordenarEnCategoria(l, cfg.orden, cfg.vitrina) : ordenarTodo(l, cfg.orden, cfg.vitrina, cfg.subcategorias);
    if (orden === "menor") l = [...l].sort((a, b) => a.precio - b.precio);
    if (orden === "mayor") l = [...l].sort((a, b) => b.precio - a.precio);
    return l;
  }, [cat, q, talla, medida, categoria, orden, verSeccion, verSub, cfg.orden, cfg.vitrina, cfg.subcategorias]);
  const filtrando = !!(q || talla || medida || categoria !== "Todas" || (verSeccion === "Tecnología" && verSub !== "Todas"));
  const limpiar = () => { setQ(""); setTalla(""); setMedida(""); setCategoria("Todas"); setSub("Todas"); };
  const enSeccion = verSeccion === "Todo" ? (cat || []).length : verSeccion === "Tenis" ? tenis.length : tec.length;
  const filtrosTenis = verSeccion === "Tenis";

  const enBolsa = (id) => bolsa.includes(id);
  // El par "vuela" hasta el carrito de arriba, para que se vea dónde quedó
  const carritoRef = useRef(null);
  const [latido, setLatido] = useState(0);
  const volarAlCarrito = (desde) => {
    const destino = carritoRef.current;
    const lento = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!desde || !destino || lento || !desde.animate) { setLatido((n) => n + 1); return; }
    const a = desde.getBoundingClientRect(), b = destino.getBoundingClientRect();
    const lado = Math.min(a.width, a.height, 140);
    const clon = desde.cloneNode(true) as HTMLElement;
    Object.assign(clon.style, { position: "fixed", left: `${a.left + (a.width - lado) / 2}px`, top: `${a.top + (a.height - lado) / 2}px`, width: `${lado}px`, height: `${lado}px`,
      margin: "0", zIndex: "60", pointerEvents: "none", borderRadius: "16px", overflow: "hidden", objectFit: "cover", boxShadow: "0 10px 25px rgba(16,20,44,.25)" });
    document.body.appendChild(clon);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    const anim = clon.animate([
      { transform: "translate(0,0) scale(1)", opacity: 1 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 40}px) scale(.55)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(.12)`, opacity: 0.3 },
    ], { duration: 750, easing: "cubic-bezier(.5,0,.3,1)" });
    anim.onfinish = () => { clon.remove(); setLatido((n) => n + 1); };
  };
  const alternar = (p, origen = null) => {
    if (enBolsa(p.id)) { setBolsa(bolsa.filter((x) => x !== p.id)); toast("Lo quitamos de tu carrito."); return; }
    if (bolsa.length >= 5) { toast(hayTec ? "Puedes pedir hasta 5 productos a la vez." : "Puedes pedir hasta 5 pares a la vez.", "err"); return; }
    setBolsa([...bolsa, p.id]);
    volarAlCarrito(origen);
    toast("Listo, está en tu carrito (arriba, en la bolsa).");
  };
  // Foto de la tarjeta desde donde sale volando el par
  const fotoDe = (e) => { const art = e.currentTarget.closest("article"); return art?.querySelector("img") || art?.querySelector(".vx-photo") || e.currentTarget; };
  const comprarYa = (p) => setDirecto(p.id); // el detalle queda debajo: atrás vuelve a él
  const enBolsaLista = (cat || []).filter((p) => bolsa.includes(p.id));
  const hayBarra = bolsa.length > 0 && !bolsaAbierta && !directo;
  const irAlInicio = () => {
    setDetalle(null); setVisor(null); setBolsaAbierta(false); setDirecto(null);
    setVista("catalogo"); setSeccion("Todo"); limpiar();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const salir = async () => { setCuentaAbierta(false); await supabase.auth.signOut(); };
  const pDetalle = detalle && (cat || []).find((p) => p.id === detalle);

  return (
    <div className="vx min-h-[100dvh] flex flex-col bg-slate-50 text-slate-800">
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 vx-safe-t">
        {vistaPrevia && (
          <div className="vx-grad text-white">
            <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2 flex items-center gap-2 text-sm">
              <Eye size={16} className="shrink-0" />
              <span className="flex-1 leading-tight"><b>Vista de cliente.</b> <span className="hidden sm:inline">Así ven la tienda tus clientes. Puedes navegar y armar un pedido de prueba, pero no se envía.</span><span className="sm:hidden">Así la ven tus clientes.</span></span>
              <button onClick={onSalirVista} className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-white text-purple-800 font-semibold px-3 py-1.5 text-xs sm:text-sm"><ArrowLeft size={14} /> Volver al sistema</button>
            </div>
          </div>
        )}
        <div className="max-w-6xl mx-auto h-16 px-3 sm:px-6 flex items-center gap-2">
          <button onClick={irAlInicio} aria-label="Ir al inicio"><Logo /></button>
          <nav className="ml-auto flex items-center gap-1 sm:gap-2">
            {cuenta && (
              <button onClick={() => { setVista(vista === "pedidos" ? "catalogo" : "pedidos"); window.scrollTo(0, 0); }} aria-label="Mis pedidos" className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-sm font-medium ${vista === "pedidos" ? "bg-purple-50 text-purple-700" : "text-slate-600 hover:bg-slate-100"}`}><Package size={19} /><span className="hidden sm:inline">Mis pedidos</span></button>
            )}
            <button ref={carritoRef} onClick={() => setBolsaAbierta(true)} className={`relative inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold hover:bg-slate-100 ${bolsa.length ? "text-purple-700" : "text-slate-800"}`} aria-label={`Mi carrito, ${cuantos(enBolsaLista)}`}>
              <span key={latido} className={latido ? "vx-latido inline-flex" : "inline-flex"}><ShoppingBag size={21} /></span><span className="hidden sm:inline">Mi carrito</span>
              {bolsa.length > 0 && <span key={"n" + latido} className={`absolute top-0 left-6 sm:static min-w-5 h-5 px-1 rounded-full bg-purple-700 text-white text-xs leading-5 text-center ${latido ? "vx-latido" : ""}`}>{bolsa.length}</span>}
            </button>
            {cuenta ? (
              <button onClick={() => setCuentaAbierta(true)} className="w-9 h-9 rounded-full vx-grad text-white grid place-items-center text-xs font-bold" aria-label="Mi cuenta">
                {cuenta.nombre.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase()}
              </button>
            ) : (
              <Btn size="sm" onClick={() => (vistaPrevia ? toast("En la vista de cliente no se puede ingresar. Aquí el cliente crea su cuenta o entra.") : setAuth({ modo: "entrar" }))}>Ingresar</Btn>
            )}
          </nav>
        </div>
      </header>

      {vista === "pedidos" && cuenta ? (
        <MisPedidos onVolver={() => setVista("catalogo")} toast={toast} recargarCatalogo={cargar} cfg={cfg} destacar={destacar} />
      ) : (
        <>
          <section className="bg-slate-900 text-white relative overflow-hidden">
            <div className="absolute -right-10 -bottom-16 w-72 h-72 opacity-25 pointer-events-none"><Isotipo className="w-full h-full" /></div>
            <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-9">
              <h1 className="vx-d text-xl sm:text-4xl font-extrabold leading-tight">Lo que buscas, al mejor precio.</h1>
              {/* Cómo comprar: 3 pasos */}
              <ol className="mt-3 sm:mt-4 grid grid-cols-3 gap-2 max-w-2xl" aria-label="Cómo comprar">
                {[[ShoppingBag, "Elige"], [QrCode, "Paga con QR"], [Package, "Recíbelo"]].map(([I, t]: any, i) => (
                  <li key={t} className="rounded-xl bg-white/10 px-2.5 py-2 sm:px-3 sm:py-2.5">
                    <div className="flex items-center gap-1.5 text-cyan-300"><span className="text-[11px] font-bold">{i + 1}</span><I size={15} /></div>
                    <div className="text-xs sm:text-sm font-semibold text-white mt-0.5 leading-tight">{t}</div>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          <main className="w-full min-w-0 max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-5 pb-8">
            {hayTec && (
              <div className="mb-2.5 space-y-2">
                <div className="flex gap-1.5 overflow-x-auto vx-noscroll" role="tablist" aria-label="Qué quieres ver">
                  {["Todo", "Tenis", "Tecnología"].map((s) => <button key={s} type="button" role="tab" aria-selected={seccion === s} onClick={() => irASeccion(s)} className={`shrink-0 rounded-full border-[1.5px] px-4 py-2 text-sm font-semibold transition-colors ${seccion === s ? "bg-slate-900 border-slate-900 text-white" : "bg-white border-slate-200 text-slate-900 hover:border-slate-400"}`}>{s}</button>)}
                </div>
                {seccion === "Tecnología" && subcategorias.length > 2 && (
                  <div className="flex gap-1.5 overflow-x-auto vx-noscroll" role="radiogroup" aria-label="Subcategoría">
                    {subcategorias.map((s) => <button key={s} type="button" role="radio" aria-checked={verSub === s} onClick={() => setSub(s)} className={`shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${verSub === s ? "bg-cyan-50 text-cyan-700" : "bg-slate-200/60 text-slate-600 hover:bg-slate-200"}`}>{s}</button>)}
                  </div>
                )}
              </div>
            )}
            {/* Buscar y filtrar */}
            <div>
              <div className="relative">
                <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input type="search" className={inputCls + " pl-10 h-11 text-base sm:text-sm"} placeholder={!hayTec || seccion === "Tenis" ? "Busca marca, modelo o cm (ej.: Nike 27)" : seccion === "Todo" ? "Buscar audífonos, mouse, tenis…" : "Buscar audífonos, mouse, cargador…"} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar en el catálogo" />
                {q && <button className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700" onClick={() => setQ("")} aria-label="Borrar búsqueda"><X size={16} /></button>}
              </div>
            </div>
            <div className="mt-2 space-y-2.5 min-w-0">
              {filtrosTenis && tallas.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-slate-600 mb-1">Talla</div>
                  <div className="flex gap-1.5 overflow-x-auto vx-noscroll -mx-3 px-3 sm:mx-0 sm:px-0 sm:flex-wrap" role="radiogroup" aria-label="Filtrar por talla">
                    {["", ...tallas.map(String)].map((t) => (
                      <button key={t || "todas"} type="button" role="radio" aria-checked={talla === t} onClick={() => setTalla(t)}
                        className={`shrink-0 min-w-11 h-9 px-3 rounded-full border text-sm font-medium transition-colors ${talla === t ? "bg-slate-900 border-slate-900 text-white" : "bg-white border-slate-300 text-slate-700 hover:border-slate-400"}`}>
                        {t ? t.replace(".", ",") : "Todas"}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className={`grid gap-2 sm:max-w-xl ${filtrosTenis ? "grid-cols-3" : "grid-cols-2"}`}>
                {filtrosTenis && <label className="block min-w-0"><span className="text-xs font-semibold text-slate-600">Medida</span>
                  <Select value={medida} onChange={(e) => setMedida(e.target.value)} options={[{ value: "", label: "Todas" }, ...medidas.map((m) => ({ value: String(m), label: `${String(m).replace(".", ",")} cm` }))]} aria-label="Filtrar por centímetros" />
                </label>}
                {filtrosTenis && <label className="block min-w-0"><span className="text-xs font-semibold text-slate-600">Para</span>
                  <Select value={categoria} onChange={(e) => setCategoria(e.target.value)} options={categorias.map((c) => ({ value: c, label: c === "Todas" ? "Todos" : c }))} aria-label="Categoría" />
                </label>}
                <label className="block min-w-0"><span className="text-xs font-semibold text-slate-600">Ordenar</span>
                  <Select value={orden} onChange={(e) => setOrden(e.target.value)} options={[...(cfg.orden.length || cfg.vitrina.porCategoria || cfg.vitrina.productos.length ? [{ value: "tienda", label: "Recomendados" }, { value: "recientes", label: "Más nuevos" }] : [{ value: "tienda", label: "Más nuevos" }]), { value: "menor", label: "Menor precio" }, { value: "mayor", label: "Mayor precio" }]} aria-label="Ordenar" />
                </label>
              </div>
              {cat && (
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  {filtrosTenis ? <span className="flex items-center gap-1"><Ruler size={13} className="text-cyan-600" /> Las tallas varían según la marca: guíate por los <b className="text-slate-700">cm</b>.</span> : <span />}
                  {filtrando && <span className="shrink-0"><b className="text-slate-800">{lista.length}</b> de {enSeccion} · <button className="font-semibold text-purple-700 underline" onClick={limpiar}>Limpiar</button></span>}
                </div>
              )}
            </div>
            <div className="h-4" />

            {error ? (
              <div className="rounded-xl border border-rose-200 bg-white p-6 text-center">
                <p className="text-sm text-rose-700">{error}</p>
                <Btn variant="outline" className="mt-3" onClick={cargar}><RefreshCw size={15} /> Reintentar</Btn>
              </div>
            ) : !cat ? (
              <div className="py-20 flex justify-center text-slate-500"><span className="flex items-center gap-2 text-sm"><Spinner /> Cargando el catálogo…</span></div>
            ) : !lista.length ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white py-14 px-4 text-center">
                <p className="text-sm text-slate-600">{cat.length ? (hayTec ? "No hay nada con esos filtros." : "No hay pares con esos filtros.") : "Estamos preparando pares nuevos. Vuelve pronto."}</p>
                {cat.length > 0 && <Btn variant="outline" className="mt-3" onClick={() => { limpiar(); setSeccion("Todo"); }}>Ver todo el catálogo</Btn>}
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                {lista.map((p) => (
                  <article key={p.id} className="bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col">
                    <div className="relative aspect-square vx-photo">
                      <div className="absolute inset-0"><Carrusel marca fotos={p.photos} alt={nombreDe(p)} onTap={() => setDetalle(p.id)} vacio={<button className="w-full h-full" onClick={() => setDetalle(p.id)} aria-label={`Ver ${p.marca} ${p.modelo}`}><ProductPhoto p={p} /></button>} /></div>
                      {p.videos.length > 0 && <span className="absolute top-2 right-2 pointer-events-none flex items-center gap-1 text-xs font-semibold text-white bg-slate-900/75 rounded-md px-2 py-0.5"><Play size={11} className="fill-white" /> Video</span>}
                      {hayTec && (!p.esTec || p.aviso) && <span className="absolute top-1.5 left-1.5 pointer-events-none flex"><EtiquetaTipo p={p} /></span>}
                      {enBolsa(p.id) && <span className={`absolute ${hayTec ? "bottom-2" : "top-2"} left-2 pointer-events-none flex items-center gap-1 text-xs font-semibold bg-slate-900 text-white rounded-md px-2 py-0.5`}><Check size={12} /> En tu carrito</span>}
                    </div>
                    <button className="text-left px-2.5 sm:px-3 pt-2 flex-1 min-w-0" onClick={() => setDetalle(p.id)}>
                      <div className="vx-d vx-num text-base sm:text-lg font-bold text-slate-900 leading-tight">{bs0(p.precio)}</div>
                      <div className={`text-sm font-medium text-slate-800 ${p.esTec ? "line-clamp-2 leading-snug" : "truncate"}`}>{p.marca} {p.modelo}</div>
                      {p.esTec ? <div className="mt-0.5 text-[11px] text-slate-500 truncate">{p.codigo}{p.descripcion ? ` · ${p.descripcion.split("\n")[0]}` : ""}</div> : <div className="mt-1 flex flex-wrap gap-1">
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">Talla {String(p.talla).replace(".", ",")}</span>
                        {p.cm ? <span className="rounded-md bg-cyan-50 px-1.5 py-0.5 text-[11px] font-semibold text-cyan-800">{fcm(p.cm)}</span> : null}
                      </div>}
                    </button>
                    <div className="p-2 sm:p-3 pt-2 space-y-1.5">
                      <button onClick={() => comprarYa(p)} className="w-full h-10 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-sm font-semibold">{p.aviso ? "Pedir" : "Lo compro"}</button>
                      <button onClick={(e) => alternar(p, enBolsa(p.id) ? null : fotoDe(e))} aria-pressed={enBolsa(p.id)}
                        className={`w-full h-9 rounded-lg border text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors ${enBolsa(p.id) ? "border-cyan-500 bg-cyan-50 text-cyan-800" : "border-slate-300 text-slate-700 hover:bg-slate-50"}`}>
                        {enBolsa(p.id) ? <><Check size={15} /> En tu carrito</> : <><ShoppingBag size={15} /> Añadir al carrito</>}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </main>
        </>
      )}

      <footer className="mt-auto border-t border-slate-200 bg-white">
        <div className={`max-w-6xl mx-auto px-4 sm:px-6 py-5 ${hayBarra ? "pb-28" : "pb-8"} sm:pb-6 flex flex-col sm:flex-row gap-2 justify-between text-xs text-slate-500`}>
          <span className="flex items-center gap-1"><MapPin size={12} /> VORTEX Tienda virtual · Cochabamba, Bolivia{cfg.whatsapp ? ` · WhatsApp ${cfg.whatsapp}` : ""}</span>
          {!cuenta && !vistaPrevia && <button className="text-left sm:text-right underline" onClick={() => setAuth({ modo: "entrar", motivo: "Si eres parte del equipo, entra con tu correo de trabajo." })}>¿Eres parte del equipo? Ingresa aquí</button>}
        </div>
      </footer>

      {/* Barra inferior en el celular */}
      {bolsa.length > 0 && !bolsaAbierta && !directo && (
        <div className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-3 pt-3 pb-3 vx-safe-b">
          <button onClick={() => setBolsaAbierta(true)} className="w-full flex items-center justify-center gap-2 rounded-xl py-3.5 mb-1 text-[15px] font-bold shadow-lg active:scale-[.99] transition" style={{ background: "#08BFC5", color: "#10142C" }}>
            <ShoppingBag size={18} /> Ver mi carrito · {cuantos(enBolsaLista)} · {bs0(enBolsaLista.reduce((a, p) => a + p.precio, 0))}
          </button>
        </div>
      )}

      {pDetalle && <DetallePar p={pDetalle} entregas={entregasDe(cfg)} enBolsa={enBolsa(pDetalle.id)} onAlternar={() => alternar(pDetalle)} onComprar={() => comprarYa(pDetalle)} onFotos={(i) => setVisor({ ...pDetalle, start: i })} onClose={() => setDetalle(null)} />}
      {visor && <PhotoViewer urls={visor.photos.map((f) => f.url)} start={visor.start || 0} title={`${visor.marca} ${visor.modelo}`} onClose={() => setVisor(null)} />}
      {(bolsaAbierta || directo) && (
        <Bolsa
          directo={!!directo}
          pares={directo ? (cat || []).filter((p) => p.id === directo) : (cat || []).filter((p) => bolsa.includes(p.id))} cfg={cfg} cuenta={cuenta}
          onQuitar={(id) => (directo ? setDirecto(null) : setBolsa(bolsa.filter((x) => x !== id)))}
          onClose={() => { setBolsaAbierta(false); setDirecto(null); }}
          onNecesitaCuenta={() => { if (vistaPrevia) { toast("Vista de cliente: aquí el cliente crearía su cuenta y enviaría el pedido. No se envió nada."); return; } try { sessionStorage.setItem("vx-abrir-bolsa", directo ? "d:" + directo : "1"); } catch {} setBolsaAbierta(false); setDirecto(null); setAuth({ modo: "crear", motivo: "Para comprar, crea tu cuenta o ingresa. Tu carrito sigue guardado." }); }}
          onEnviado={(pedido) => { if (directo) setBolsa(bolsa.filter((x) => x !== directo)); else setBolsa([]); setBolsaAbierta(false); setDirecto(null); setDetalle(null); const ped = String(pedido).split(","); setDestacar(ped[0]); setVista("pedidos"); window.scrollTo(0, 0); toast(ped.length > 1 ? `Se crearon 2 pedidos: ${ped.join(" y ")}. Paga cada uno con su QR y sube su comprobante.` : `Pedido ${ped[0]} creado. Ahora paga con el QR y sube tu comprobante.`); cargar(); }}
          onError={async (msg) => { toast(msg, "err"); await cargar(); }}
        />
      )}
      {auth && <Acceso modo={auth.modo} motivo={auth.motivo} onClose={() => { setAuth(null); try { sessionStorage.removeItem("vx-abrir-bolsa"); } catch {} }} />}
      {cuentaAbierta && cuenta && <MiCuenta cuenta={cuenta} onClose={() => setCuentaAbierta(false)} onSalir={salir} onGuardado={(c) => { onCuentaCambio(c); toast("Datos guardados."); }} onPedidos={() => { setCuentaAbierta(false); setVista("pedidos"); }} />}

      <div className="fixed bottom-20 sm:bottom-4 left-3 right-3 sm:left-auto sm:right-4 z-50 space-y-2 sm:max-w-sm" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`flex gap-2 items-start rounded-xl px-4 py-3 shadow-lg text-sm text-white ${t.tone === "err" ? "bg-rose-600" : "bg-slate-900"}`}>
            {t.tone === "err" ? <AlertTriangle size={16} className="shrink-0 mt-0.5" /> : <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-cyan-300" />}{t.msg}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Foto grande del detalle: entera (sin recortar) y quieta. Se cambia con flechas, miniaturas o pasando el dedo. */
function FotoFija({ fotos, i, setI, alt, onTap, vacio }) {
  const n = fotos.length;
  const toque = useRef(null);
  if (!n) return <div className="relative aspect-square rounded-xl overflow-hidden vx-photo">{vacio}</div>;
  const actual = Math.min(i, n - 1);
  const ir = (d) => setI((actual + d + n) % n);
  const inicio = (e) => { const t = e.touches[0]; toque.current = { x: t.clientX, y: t.clientY, movio: false }; };
  const fin = (e) => {
    const a = toque.current; toque.current = null;
    if (!a) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - a.x, dy = t.clientY - a.y;
    // Deslizar de lado = otra foto; tocar sin mover = ampliar
    if (n > 1 && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) { e.preventDefault(); ir(dx < 0 ? 1 : -1); }
  };
  return (
    <div className="relative aspect-square rounded-xl overflow-hidden vx-photo select-none" style={{ touchAction: "pan-y" }} onTouchStart={inicio} onTouchEnd={fin}>
      <button type="button" onClick={onTap} className="absolute inset-0 w-full h-full" aria-label={`Ampliar foto ${actual + 1} de ${n} de ${alt}`}>
        <FotoMarca key={fotos[actual].url} url={fotos[actual].url} alt={alt} fit="contain" primera={actual === 0} />
      </button>
      <span className="absolute top-2 right-2 pointer-events-none flex items-center gap-1 text-xs font-semibold bg-white text-slate-800 rounded-md px-2 py-1 shadow"><ZoomIn size={13} /> Toca para ampliar</span>
      {n > 1 && (
        <>
          <button type="button" onClick={() => ir(-1)} className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 shadow grid place-items-center text-slate-800" aria-label="Foto anterior"><ChevronLeft size={20} /></button>
          <button type="button" onClick={() => ir(1)} className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 shadow grid place-items-center text-slate-800" aria-label="Foto siguiente"><ChevronRight size={20} /></button>
          <span className="absolute bottom-2 left-1/2 -translate-x-1/2 pointer-events-none rounded-full bg-slate-900/70 text-white text-xs font-semibold px-2.5 py-0.5">{actual + 1} / {n}</span>
        </>
      )}
    </div>
  );
}

/** Descripción: corta a la vista; las características completas se abren con "Ver características" */
function Descripcion({ texto }) {
  const [abierta, setAbierta] = useState(false);
  const k = texto.search(/(^|\n)Características\n/);
  const corta = (k < 0 ? texto : texto.slice(0, k)).trim(), car = k < 0 ? "" : texto.slice(k).trim().replace(/^Características\n/, "");
  const lineas = car.split("\n").map((l) => l.trim()).filter(Boolean);
  return (
    <div className="text-sm text-slate-600 leading-relaxed space-y-3">
      {corta && <p className="whitespace-pre-line">{corta}</p>}
      {car && <button type="button" aria-expanded={abierta} onClick={() => setAbierta(!abierta)} className="w-full flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2.5 font-semibold text-slate-900">{abierta ? "Ocultar características" : "Ver características"} <ChevronRight size={16} className={`transition-transform ${abierta ? "-rotate-90" : "rotate-90"}`} /></button>}
      {car && abierta && <div className="space-y-1.5">
        {lineas.map((l, i) => l.startsWith("• ") ? <div key={i} className="flex gap-2"><span className="text-purple-700" aria-hidden="true">•</span><span className="min-w-0 break-words">{l.slice(2)}</span></div>
          : l.length < 90 && lineas[i + 1]?.startsWith("• ") ? <h4 key={i} className="font-bold text-slate-900 pt-2">{l}</h4> : <p key={i} className="break-words">{l}</p>)}
      </div>}
    </div>
  );
}

function DetallePar({ p, entregas, enBolsa, onAlternar, onComprar, onFotos, onClose }) {
  const [i, setI] = useState(0);
  const [video, setVideo] = useState(null);
  return (
    <Modal wide title={nombreDe(p)} onClose={onClose} footer={<><Btn variant="outline" onClick={onAlternar}>{enBolsa ? <><Trash2 size={15} /> Quitar del carrito</> : <><Plus size={15} /> Añadir al carrito</>}</Btn><Btn onClick={onComprar}><ShoppingBag size={15} /> {p.aviso ? "Pedir ahora" : "Lo compro"}</Btn></>}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="min-w-0">
          <FotoFija fotos={p.photos} i={i} setI={setI} alt={`${p.marca} ${p.modelo}`} onTap={() => onFotos(i)} vacio={<ProductPhoto p={p} />} />
          {(p.photos.length > 1 || p.videos.length > 0) && (
            <div className="flex gap-2 mt-2 overflow-x-auto vx-noscroll">
              {p.videos.map((v) => <VideoThumb key={v.id} v={v} onClick={() => setVideo(v)} className="w-20 h-14 shrink-0 rounded-lg" />)}
              {p.photos.length > 1 && p.photos.map((f, n) => (
                <button key={f.id} onClick={() => setI(n)} className={`w-16 h-14 shrink-0 rounded-lg overflow-hidden border-2 ${n === i ? "border-purple-700" : "border-transparent"}`} aria-label={`Foto ${n + 1}`}>
                  <FotoMarca url={f.url} mini primera={n === 0} />
                </button>
              ))}
            </div>
          )}
          {p.videos.length > 0 && <button onClick={() => setVideo(p.videos[0])} className="mt-2 w-full flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"><Play size={15} className="fill-slate-800" /> Ver video{p.videos.length > 1 ? `s (${p.videos.length})` : ""}</button>}
          {video && <VideoPlayer url={video.url} title={`${p.marca} ${p.modelo}`} onClose={() => setVideo(null)} />}
        </div>
        <div className="space-y-4 min-w-0">
          <div>
            <div className="vx-d vx-num text-3xl font-extrabold text-slate-900">{bs0(p.precio)}</div>
            {!p.esTec && <div className="text-xs text-slate-500 mt-1">Código {p.codigo} · par único</div>}
          </div>
          {p.esTec && (
            <>
              <div className="flex flex-wrap gap-1.5">{[p.codigo, p.subcategoria, "Nuevo, sellado"].filter(Boolean).map((t) => <span key={t} className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800">{t}</span>)}</div>
              {!p.aviso ? <div className="flex gap-2 items-center text-sm text-slate-600"><Truck size={16} className="shrink-0 text-purple-700" /> Entrega en {nDias(p.dias)} hábil{Number(p.dias) === 1 ? "" : "es"}</div> : <div className="flex gap-2.5 items-start rounded-xl bg-purple-50 px-3 py-2.5 text-[13px] text-slate-900"><Timer size={18} className="shrink-0 mt-0.5 text-purple-700" /><div><b>Bajo pedido: llega en {nDias(p.dias)} hábil{Number(p.dias) === 1 ? "" : "es"}.</b><br />{AVISO_PEDIDO}</div></div>}
            </>
          )}
          {!p.esTec && <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            {[["Talla", String(p.talla).replace(".", ",")], ["Largo", fcm(p.cm) || "—"], ["Color", p.color], ["Estado", p.estadoFisico], ["Para", p.categoria]].map(([k, v]) => (
              <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd className="font-semibold text-slate-900">{v}</dd></div>
            ))}
          </dl>}
          {p.descripcion && <Descripcion texto={p.descripcion} />}
          <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 space-y-1.5">
            <div className="text-xs font-semibold text-slate-800">Cómo lo recibes</div>
            {entregas.map(({ k, titulo, icon: I }) => <div key={k} className="flex gap-2"><I size={14} className="shrink-0 text-purple-700" /> {titulo}</div>)}
            <div className="flex gap-2 pt-1.5 border-t border-slate-200"><QrCode size={14} className="shrink-0 text-purple-700" /> Pagas con QR y subes tu comprobante.{p.esTec ? "" : " Se lo lleva quien pague primero."}</div>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function Bolsa({ directo = false, pares, cfg, cuenta, onQuitar, onClose, onNecesitaCuenta, onEnviado, onError }) {
  // Se recuerda la última forma de entrega elegida (más rápido la próxima vez)
  const previa = leer(ENTREGA_KEY, {});
  const entregas = entregasDe(cfg);
  const [modoElegido, setModo] = useState(previa.modo || "cochabamba");
  const modo = entregas.some((e) => e.k === modoElegido) ? modoElegido : "cochabamba";
  const [destino, setDestino] = useState(previa.destino || "");
  const [otroDestino, setOtroDestino] = useState("");
  const [recibe, setRecibe] = useState(cuenta?.nombre || "");
  const [ci, setCi] = useState("");
  const paqs = cfg.paqueterias || [];
  const [paqId, setPaqId] = useState(previa.paqId || paqs[0]?.id || "");
  const paqElegida = paqs.find((x) => x.id === paqId) || paqs[0] || null;
  const [nota, setNota] = useState("");
  const [verNota, setVerNota] = useState(false);
  const [busy, run] = useBusy();
  const total = pares.reduce((a, p) => a + p.precio, 0);
  const deTec = pares.filter((p) => p.esTec), deTenis = pares.filter((p) => !p.esTec);
  const mixto = deTec.length > 0 && deTenis.length > 0;
  const suma = (l) => l.reduce((a, p) => a + p.precio, 0);
  const destinoFinal = destino === "__otro" ? otroDestino.trim() : destino;
  const pideCi = modo !== "tienda";
  const falta = !pares.length ? "Agrega al menos un par." : modo === "envio" && !destinoFinal ? "Elige a dónde lo enviamos (paso 2)." : cuenta && !recibe.trim() ? "Escribe el nombre de quien recoge (paso 3)." : cuenta && pideCi && ci.trim().length < 4 ? "Escribe el carnet (CI) de quien recoge (paso 3)." : "";
  useEffect(() => { guardar(ENTREGA_KEY, { modo, paqId, destino: destino === "__otro" ? "" : destino }); }, [modo, paqId, destino]);
  const enviar = () => run(async () => {
    if (!cuenta) { onNecesitaCuenta(); return; }
    const { data, error } = await supabase.rpc("cliente_pedir", {
      p_productos: pares.map((p) => p.id), p_tipo: "Compra",
      p_envio: { modo, destino: modo === "envio" ? destinoFinal : "Cochabamba", recibe, ci: pideCi ? ci : "", paqueteria: modo === "cochabamba" ? paqElegida?.id || "" : "" },
      p_nota: nota,
    });
    if (error) { onError(mensajeError(error)); return; }
    onEnviado(data);
  });
  return (
    <Modal wide title={directo ? (deTec.length ? (deTec[0].aviso ? "Pedir este producto" : "Comprar este producto") : "Comprar este par") : `Mi carrito${pares.length ? ` (${pares.length})` : ""}`} onClose={onClose} footer={pares.length ? (
      <div className="w-full space-y-2">
        {falta && <p className="text-xs text-amber-700 flex items-center gap-1"><AlertTriangle size={13} className="shrink-0" /> {falta}</p>}
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0"><div className="text-[11px] text-slate-500 leading-none">Total</div><div className="vx-d vx-num text-xl font-extrabold text-slate-900 leading-tight">{bs0(total)}</div></div>
          <Btn variant="ghost" className="hidden sm:inline-flex" onClick={onClose}>{directo ? "Cancelar" : "Seguir viendo"}</Btn>
          <Btn className="h-11 px-5 text-base" disabled={busy || !!falta} onClick={enviar}>{busy ? <Spinner /> : <ShoppingBag size={16} />} {cuenta ? "Comprar" : "Continuar"}</Btn>
        </div>
      </div>
    ) : <Btn variant="outline" onClick={onClose}>Ver el catálogo</Btn>}>
      {!pares.length ? (
        <div className="py-8 text-center text-sm text-slate-500">
          <ShoppingBag size={32} className="mx-auto text-slate-300 mb-2" />
          Tu carrito está vacío. Toca <b>Añadir al carrito</b> en los pares que te gusten, o <b>Lo compro</b> para comprar uno directo.
        </div>
      ) : (
        <>
          <Paso n={1} titulo={deTec.length ? (directo ? "Tu producto" : "Tus productos") : directo ? "Tu par" : "Tus pares"}>
            {mixto && <div className="rounded-xl bg-purple-50 px-3 py-2.5 text-sm text-slate-900"><b>Se harán 2 pedidos, con un pago cada uno:</b> tenis {bs0(suma(deTenis))} y tecnología {bs0(suma(deTec))}.</div>}
            <div className="rounded-xl border border-slate-200 divide-y divide-slate-100">
              {pares.map((p) => (
                <div key={p.id} className="flex items-center gap-3 p-2.5">
                  <div className="w-14 h-14 rounded-lg overflow-hidden vx-photo shrink-0"><ProductPhoto p={p} /></div>
                  <div className="flex-1 min-w-0"><div className="text-sm font-semibold truncate">{p.marca} {p.modelo}</div><div className="text-xs text-slate-500">{p.esTec ? `${p.aviso ? "Bajo pedido · llega" : "Llega"} en ${nDias(p.dias)}` : <>Talla {String(p.talla).replace(".", ",")}{p.cm ? ` · ${fcm(p.cm)}` : ""} · {p.color}</>}</div></div>
                  <span className="vx-num text-sm font-semibold">{bs0(p.precio)}</span>
                  <button className="w-9 h-9 grid place-items-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50" onClick={() => onQuitar(p.id)} aria-label={`Quitar ${p.marca} ${p.modelo}`}><Trash2 size={16} /></button>
                </div>
              ))}
            </div>
          </Paso>

          <Paso n={2} titulo="¿Cómo lo recibes?">
            <div className="space-y-2" role="radiogroup" aria-label="Forma de entrega">
              {entregas.map(({ k, titulo, desc, icon: I }) => {
                const on = modo === k;
                return (
                  <div key={k} className={`rounded-xl border transition-colors ${on ? "border-purple-700 ring-1 ring-purple-700 bg-purple-50/40" : "border-slate-200"}`}>
                    <button type="button" role="radio" aria-checked={on} onClick={() => setModo(k)} className="w-full flex items-center gap-3 p-3 text-left">
                      <span className={`w-5 h-5 rounded-full border-2 grid place-items-center shrink-0 ${on ? "border-purple-700" : "border-slate-300"}`}>{on && <span className="w-2.5 h-2.5 rounded-full bg-purple-700" />}</span>
                      <I size={20} className={`shrink-0 ${on ? "text-purple-700" : "text-slate-400"}`} />
                      <span className="flex-1 min-w-0"><span className="block text-sm font-semibold text-slate-900">{titulo}</span><span className="block text-xs text-slate-500">{desc}</span></span>
                    </button>
                    {on && k === "cochabamba" && (
                      <div className="px-3 pb-3 space-y-2">
                        {paqs.length > 1 && (
                          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Paquetería">
                            {paqs.map((x) => <button key={x.id} type="button" role="radio" aria-checked={paqElegida?.id === x.id} onClick={() => setPaqId(x.id)} className={`h-9 px-3 rounded-full text-sm font-medium border ${paqElegida?.id === x.id ? "bg-purple-700 text-white border-purple-700" : "bg-white text-slate-700 border-slate-300"}`}>{x.nombre}</button>)}
                          </div>
                        )}
                        {paqElegida && <MapaPaqueteria p={paqElegida} alto={160} />}
                      </div>
                    )}
                    {on && k === "tienda" && cfg.tienda && (
                      <div className="px-3 pb-3">
                        <div className="rounded-lg bg-white border border-slate-200 px-3 py-2.5 text-sm space-y-1">
                          <div className="font-semibold text-slate-900 flex items-center gap-1.5"><MapPin size={14} className="text-purple-700" />{cfg.tienda.nombre}{cfg.tienda.zona ? ` · ${cfg.tienda.zona}` : ""}</div>
                          {cfg.tienda.indicaciones && <div className="text-xs text-slate-600">{cfg.tienda.indicaciones}</div>}
                          <div className="text-xs text-slate-500">Te mostramos la dirección exacta y el mapa en <b>Mis pedidos</b> cuando pagues.</div>
                        </div>
                      </div>
                    )}
                    {on && k === "envio" && (
                      <div className="px-3 pb-3 grid sm:grid-cols-2 gap-3">
                        <Field label="¿A dónde lo enviamos?">
                          <Select value={destino} onChange={(e) => setDestino(e.target.value)} options={[{ value: "", label: "Elige el lugar" }, ...cfg.destinos.filter((d) => d !== "Cochabamba").map((d) => ({ value: d, label: d })), { value: "__otro", label: "Otra ciudad o provincia" }]} />
                        </Field>
                        {destino === "__otro" && <Field label="Escribe el lugar"><Input value={otroDestino} maxLength={80} placeholder="Ej.: Punata, Montero, Riberalta" onChange={(e) => setOtroDestino(e.target.value)} /></Field>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Paso>

          <Paso n={3} titulo="¿Quién lo recoge?">
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Nombre completo"><Input value={recibe} maxLength={100} autoComplete="name" placeholder="Como figura en su carnet" onChange={(e) => setRecibe(e.target.value)} /></Field>
              <Field label={pideCi ? "Carnet de identidad (CI)" : "Carnet (CI) · opcional"} hint={pideCi ? "Te lo pedirán al recoger." : null}><Input value={ci} maxLength={30} inputMode="text" placeholder="Ej.: 1234567 CB" onChange={(e) => setCi(e.target.value)} /></Field>
            </div>
            {verNota || nota ? (
              <Field label="Nota para nosotros (opcional)"><Input value={nota} maxLength={300} placeholder="Algo que debamos saber" onChange={(e) => setNota(e.target.value)} /></Field>
            ) : (
              <button type="button" className="text-sm font-semibold text-purple-700 flex items-center gap-1" onClick={() => setVerNota(true)}><Plus size={15} /> Agregar una nota</button>
            )}
          </Paso>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 space-y-1.5">
            <div className="flex gap-2"><QrCode size={15} className="shrink-0 text-purple-700" /><span><b>Después de comprar</b> pagas con QR y subes tu comprobante en <b>Mis pedidos</b>.</span></div>
            <div className="flex gap-2"><Clock size={15} className="shrink-0 text-purple-700" /><span>{deTenis.length > 0 && <>Cada par es único: <b>se lo lleva quien pague primero</b>.</>}{modo === "envio" ? " La encomienda se paga al recoger." : ""}{deTenis.length === 0 && modo !== "envio" ? <>Llega en <b>{nDias(Math.max(...deTec.map((p) => Number(p.dias))))} hábiles</b> desde que confirmamos.</> : null}</span></div>
            {deTec.some((p) => p.aviso) && <div className="flex gap-2"><Timer size={15} className="shrink-0 text-purple-700" /><span><b>Tecnología bajo pedido:</b> {AVISO_PEDIDO}</span></div>}
          </div>
          {!cuenta && <div className="rounded-xl bg-cyan-50 p-3 text-sm text-cyan-900 flex gap-2"><User size={16} className="shrink-0 mt-0.5" /> Para comprar, crea tu cuenta o ingresa. Tu carrito sigue guardado.</div>}
          <Contacto cfg={cfg} pedido="" mensaje={`Hola VORTEX SNEAKERS, tengo una duda sobre ${pares.map((p) => `${p.marca} ${p.modelo} (${p.codigo})`).join(", ")}.`} texto="¿Tienes alguna duda? Escríbenos" />
        </>
      )}
    </Modal>
  );
}

function Acceso({ modo: modoInicial, motivo, onClose }) {
  const [modo, setModo] = useState(modoInicial || "entrar");
  const [f, setF] = useState({ nombre: "", email: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, run] = useBusy();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const entrar = () => run(async () => {
    setErr("");
    const { error } = await supabase.auth.signInWithPassword({ email: f.email.trim(), password: f.password });
    if (error) setErr(mensajeError(error));
  });
  const crear = () => run(async () => {
    setErr("");
    const { error } = await supabase.rpc("registrar_cuenta_cliente", {
      // Solo nombre, correo y contraseña: el celular se puede agregar después en "Mi cuenta"
      p_email: f.email.trim(), p_password: f.password, p_nombre: f.nombre.trim(), p_telefono: "", p_zona: "", p_direccion: "",
    });
    if (error) { setErr(mensajeError(error)); return; }
    const r = await supabase.auth.signInWithPassword({ email: f.email.trim(), password: f.password });
    if (r.error) setErr(mensajeError(r.error));
  });
  const okEntrar = f.email.trim() && f.password;
  const okCrear = okEntrar && f.nombre.trim() && f.password.length >= 6;
  const crearModo = modo === "crear";
  return (
    <Modal title={crearModo ? "Crear mi cuenta" : "Ingresar"} onClose={onClose} footer={
      crearModo
        ? <Btn className="w-full h-11 text-base" disabled={busy || !okCrear} onClick={crear}>{busy ? <Spinner /> : null} Crear mi cuenta</Btn>
        : <Btn className="w-full h-11 text-base" disabled={busy || !okEntrar} onClick={entrar}>{busy ? <Spinner /> : null} Ingresar</Btn>
    }>
      <form onSubmit={(e) => { e.preventDefault(); crearModo ? okCrear && crear() : okEntrar && entrar(); }} className="space-y-4">
        <div className="grid grid-cols-2 gap-1 bg-slate-100 rounded-lg p-1" role="tablist">
          {[["crear", "Soy nuevo"], ["entrar", "Ya tengo cuenta"]].map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={modo === k} onClick={() => { setModo(k); setErr(""); }} className={`text-sm py-2 rounded-md ${modo === k ? "bg-white shadow-sm font-semibold text-slate-900" : "text-slate-500"}`}>{l}</button>)}
        </div>
        {motivo && <p className="text-sm text-slate-600">{motivo}</p>}
        {crearModo && <p className="text-sm text-slate-600">Solo 3 datos y listo. No te enviamos códigos.</p>}
        {crearModo && <Field label="Tu nombre"><Input value={f.nombre} autoComplete="name" placeholder="Ej.: Ana Rojas" onChange={set("nombre")} /></Field>}
        <Field label="Correo"><Input type="email" inputMode="email" autoComplete={crearModo ? "email" : "username"} placeholder="tucorreo@gmail.com" value={f.email} onChange={set("email")} /></Field>
        <Field label={crearModo ? "Crea una contraseña (mínimo 6 letras o números)" : "Contraseña"}>
          <PasswordInput value={f.password} onChange={set("password")} autoComplete={crearModo ? "new-password" : "current-password"} />
        </Field>
        {crearModo && f.password.length > 0 && f.password.length < 6 && <p className="text-xs text-amber-700">Te faltan {6 - f.password.length} para llegar a 6.</p>}
        {err && <p className="text-sm text-rose-600 flex gap-2"><AlertTriangle size={16} className="shrink-0 mt-0.5" />{err}</p>}
        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
}

function MiCuenta({ cuenta, onClose, onSalir, onGuardado, onPedidos }) {
  const [f, setF] = useState({ nombre: cuenta.nombre, zona: cuenta.zona, direccion: cuenta.direccion, telefono: cuenta.telefono || "" });
  const [busy, run] = useBusy();
  const [err, setErr] = useState("");
  const guardarDatos = () => run(async () => {
    setErr("");
    const { error } = await supabase.rpc("cliente_actualizar", { p_nombre: f.nombre, p_zona: f.zona, p_direccion: f.direccion });
    if (error) { setErr(mensajeError(error)); return; }
    let telefono = cuenta.telefono || "";
    if (f.telefono.trim() !== telefono) {
      const r = await supabase.rpc("cliente_cambiar_celular", { p_telefono: f.telefono });
      if (r.error) { setErr(mensajeError(r.error)); return; }
      telefono = r.data || "";
    }
    onGuardado({ ...cuenta, ...f, telefono });
    onClose();
  });
  return (
    <Modal title="Mi cuenta" onClose={onClose} footer={<>
      <Btn variant="ghost" onClick={onSalir}><LogOut size={15} /> Cerrar sesión</Btn>
      <Btn disabled={busy || !f.nombre.trim()} onClick={guardarDatos}>{busy ? <Spinner /> : null} Guardar</Btn>
    </>}>
      <button onClick={onPedidos} className="w-full flex items-center justify-between rounded-xl border border-slate-200 px-3 py-3 text-sm font-semibold hover:bg-slate-50">Mis pedidos <ChevronRight size={16} className="text-slate-400" /></button>
      <Field label="Nombre completo"><Input value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} /></Field>
      <div className="text-sm min-w-0"><div className="text-xs text-slate-500">Correo</div><div className="font-medium truncate">{cuenta.email}</div></div>
      <Field label="Celular (WhatsApp) · opcional" hint="Así te avisamos por WhatsApp cuando tu pedido esté listo."><Input type="tel" inputMode="tel" autoComplete="tel" placeholder="7xxxxxxx" value={f.telefono} onChange={(e) => setF({ ...f, telefono: e.target.value })} /></Field>
      <Field label="Ciudad o zona">
        <input className={inputCls} list="vx-zonas-cuenta" value={f.zona} onChange={(e) => setF({ ...f, zona: e.target.value })} />
        <datalist id="vx-zonas-cuenta">{ZONAS.map((z) => <option key={z} value={z} />)}</datalist>
      </Field>
      <Field label="Dirección"><Input value={f.direccion} onChange={(e) => setF({ ...f, direccion: e.target.value })} /></Field>
      {err && <p className="text-sm text-rose-600">{err}</p>}
    </Modal>
  );
}

const textoEntrega = (e) => {
  if (!e?.entrega) return "";
  if (e.modo === "cochabamba") return `Recojo en ${e.transportista || "paquetería de Cochabamba"}`;
  if (e.modo === "tienda") return `${e.transportista || "Recojo en tienda"} (Cochabamba)`;
  if (e.entrega === "Recojo en punto") return "Recoges en tienda (Cochabamba)";
  if (e.entrega === "Delivery Cochabamba") return `Envío a: ${e.direccion}`;
  return `Envío a ${e.destino}${e.transportista ? ` por ${e.transportista}` : ""}`;
};
const ETAPAS_LISTO = ["Listo para entregar", "Enviado", "Entregado"];

/** Estado de un pedido completo (todos sus pares) para mostrar el seguimiento */
function estadoPedido(items) {
  const porPagar = items.filter((x) => x.estado === "Por pagar");
  const libres = porPagar.filter((x) => x.disponible);
  const apartados = items.filter((x) => x.estado === "Activa"); // con comprobante en revisión
  const conVenta = items.find((x) => x.venta && x.venta.estado === "Activa");
  const v = conVenta?.venta || null;
  const comp = items.find((x) => x.comprobante)?.comprobante || null;
  const cancelado = !porPagar.length && !apartados.length && !v;
  const tec = items.some((x) => x.bajo_pedido), aviso = items.some((x) => x.par.aviso);
  const punto = items.find((x) => x.punto)?.punto || null; // dirección de la tienda (solo si ya pagó)
  return { porPagar, libres, apartados, v, comp, cancelado, punto, tec, aviso, envio: items[0].envio || {}, vence: porPagar[0]?.vence };
}

/** Un paso numerado del proceso de compra */
function Paso({ n, titulo, children }) {
  return (
    <section className="space-y-2.5">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900"><span className="w-6 h-6 rounded-full bg-slate-900 text-white grid place-items-center text-xs">{n}</span>{titulo}</h3>
      {children}
    </section>
  );
}

const waTienda = (tel, texto) => `https://wa.me/${String(tel).startsWith("591") || String(tel).startsWith("+") ? String(tel).replace("+", "") : "591" + tel}?text=${encodeURIComponent(texto)}`;
function Contacto({ cfg, pedido, texto = "¿Tienes dudas? Escríbenos", mensaje = "" }) {
  if (!cfg?.whatsapp) return null;
  return (
    <a href={waTienda(cfg.whatsapp, mensaje || `Hola VORTEX SNEAKERS, les escribo por mi pedido ${pedido}.`)} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-2 rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2.5 text-sm text-cyan-900 hover:bg-cyan-100">
      <span>{texto} por WhatsApp: <b>{cfg.whatsapp}</b></span><ChevronRight size={16} />
    </a>
  );
}

function Seguimiento({ est }) {
  const { v, comp, envio, tec, aviso } = est;
  const enCbba = envio.modo === "cochabamba";
  const enTienda = envio.modo === "tienda";
  const etapa = v?.entrega || "";
  const pasos = [
    { t: "Pedido recibido", ok: true },
    { t: v ? "Pago aprobado" : comp?.estado === "En revisión" ? "Pago en revisión" : "Pago", ok: !!v, sub: !v ? (comp?.estado === "En revisión" ? (aviso ? "Confirmando que haya" : "Estamos verificando") : "Esperando tu pago") : "" },
    tec && !aviso ? { t: "Preparando", ok: ETAPAS_LISTO.includes(etapa) || v?.entrega === "Entregado", sub: "" }
    : tec ? { t: EN_CAMINO, ok: ["Preparando", ...ETAPAS_LISTO].includes(etapa), sub: !v ? "" : etapa === EN_CAMINO ? "Ya viene" : ["Preparando", ...ETAPAS_LISTO].includes(etapa) ? "" : "Lo estamos pidiendo" }
    : { t: "Preparando", ok: enTienda ? ["Preparando", ...ETAPAS_LISTO].includes(etapa) : ETAPAS_LISTO.includes(etapa) },
    enTienda
      ? { t: "Listo para recoger", ok: ETAPAS_LISTO.includes(etapa), sub: "" }
      : { t: enCbba ? "En la paquetería" : "Enviado", ok: etapa === "Enviado" || etapa === "Entregado", sub: v?.fecha_envio && !(etapa === "Enviado" || etapa === "Entregado") ? `Fecha: ${fdate(v.fecha_envio)}` : "" },
    { t: enCbba || enTienda ? "Recogido" : "Entregado", ok: etapa === "Entregado" },
  ];
  const actual = pasos.findIndex((p) => !p.ok);
  return (
    <ol className="flex items-start px-2 pt-4 pb-3" aria-label="Seguimiento del pedido">
      {pasos.map((p, i) => (
        <li key={i} className="flex-1 flex flex-col items-center text-center relative" aria-current={i === actual ? "step" : undefined}>
          {i > 0 && <span className={`absolute top-3 right-1/2 w-full h-0.5 ${p.ok || i === actual ? "bg-cyan-500" : "bg-slate-200"}`} />}
          <span className={`relative z-10 w-6 h-6 rounded-full grid place-items-center text-xs font-bold ${p.ok ? "bg-cyan-500 text-white" : i === actual ? "bg-purple-700 text-white" : "bg-slate-200 text-slate-500"}`}>{p.ok ? <Check size={13} /> : i + 1}</span>
          <span className={`text-[11px] sm:text-xs mt-1 leading-tight px-0.5 ${i === actual ? "font-semibold text-slate-900" : "text-slate-500"}`}>{p.t}</span>
          {p.sub && <span className="text-[10px] sm:text-[11px] text-purple-700 leading-tight mt-0.5">{p.sub}</span>}
        </li>
      ))}
    </ol>
  );
}

// Sube un archivo a la carpeta privada del cliente y devuelve su ruta (o un mensaje de error)
async function subirArchivoComprobante(file, pedido) {
  const { data: u } = await supabase.auth.getUser();
  const uid = u?.user?.id;
  if (!uid) return { error: "Vuelve a iniciar sesión e inténtalo otra vez." };
  const esImagen = /^image\/(jpeg|png|webp)$/.test(file.type);
  const blob: any = esImagen && file.size > 1.5 * 1024 * 1024 ? await comprimirImagen(file, 1800, 0.85) : file;
  if (blob.size > 8 * 1024 * 1024) return { error: `“${file.name}” es muy pesado (máximo 8 MB). Sube una captura de pantalla.` };
  const ext = blob !== file ? "jpg" : (String(file.name || "").split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const ruta = `${uid}/${pedido}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const up = await supabase.storage.from(BUCKET_COMPROBANTES).upload(ruta, blob, { contentType: blob.type || file.type || "image/jpeg", upsert: false });
  if (up.error) return { error: "No se pudo subir el comprobante. Revisa tu conexión e inténtalo otra vez." };
  return { ruta };
}

function Miniatura({ file, onQuitar }) {
  const [vista, setVista] = useState("");
  useEffect(() => { if (!/^image\//.test(file.type)) return; const u = URL.createObjectURL(file); setVista(u); return () => URL.revokeObjectURL(u); }, [file]);
  return (
    <div className="relative w-16 h-16 rounded-lg bg-slate-50 border border-slate-200 grid place-items-center overflow-hidden shrink-0">
      {vista ? <img src={vista} alt={file.name} className="w-full h-full object-cover" /> : <FileText size={22} className="text-slate-400" />}
      {onQuitar && <button onClick={onQuitar} className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-slate-900/70 text-white grid place-items-center" aria-label={`Quitar ${file.name}`}><X size={12} /></button>}
    </div>
  );
}

function BotonesArchivo({ onFiles, varios = true }) {
  const elegir = (e) => { const fs = Array.from(e.target.files || []) as File[]; e.target.value = ""; if (fs.length) onFiles(fs); };
  return (
    <div className="flex flex-wrap gap-2">
      <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"><Camera size={15} /> Tomar foto<input type="file" accept="image/*" capture="environment" className="sr-only" onChange={elegir} /></label>
      <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"><Upload size={15} /> {varios ? "Elegir capturas o PDF" : "Elegir captura o PDF"}<input type="file" accept="image/*,application/pdf" multiple={varios} className="sr-only" onChange={elegir} /></label>
    </div>
  );
}

function SubirComprobante({ pedido, total, varios = false, tec = false, aviso = false, toast, onListo }) {
  const [files, setFiles] = useState([]);
  const [monto, setMonto] = useState(total ? String(total) : "");
  const [busy, run] = useBusy();
  const agregar = (fs) => setFiles((a) => [...a, ...fs].slice(0, 6));
  const enviar = () => run(async () => {
    const rutas = [];
    for (const f of files) {
      const r = await subirArchivoComprobante(f, pedido);
      if (r.error) { if (rutas.length) await supabase.storage.from(BUCKET_COMPROBANTES).remove(rutas); toast(r.error, "err"); return; }
      rutas.push(r.ruta);
    }
    const { data: res, error } = await supabase.rpc("cliente_subir_comprobante", { p_pedido: pedido, p_rutas: rutas, p_monto: monto === "" ? null : Number(monto) });
    if (error) { await supabase.storage.from(BUCKET_COMPROBANTES).remove(rutas); toast(mensajeError(error), "err"); return; }
    if (res?.perdidos > 0) toast(res.apartados ? `Recibimos tu pago. ${res.perdidos === 1 ? "Un par lo pagó" : `${res.perdidos} pares los pagó`} otra persona antes; te contactaremos por la diferencia.` : "Recibimos tu pago, pero otra persona pagó antes esos pares. Te contactaremos para devolverte tu dinero.", "err");
    else toast(aviso ? "¡Listo! Recibimos tu pago. Confirmamos que esté disponible y te avisamos." : tec ? "¡Listo! Te avisamos cuando verifiquemos el pago." : "¡Listo! Tus pares quedaron apartados. Te avisamos cuando verifiquemos el pago.");
    setFiles([]);
    onListo();
  });
  return (
    <div className="rounded-xl border border-slate-200 p-3 space-y-2.5">
      <div className="text-xs text-slate-600">Una captura o foto del pago hecho en tu banco.</div>
      {varios &&<p className="text-xs text-slate-600">Si pagaste con varios QR, sube <b>un comprobante por cada pago</b> (hasta 6).</p>}
      <div className="flex flex-wrap gap-2 items-center">
        {files.map((f, i) => <Miniatura key={i + f.name} file={f} onQuitar={() => setFiles(files.filter((_, j) => j !== i))} />)}
        {!files.length && <div className="w-16 h-16 rounded-lg bg-slate-50 border border-slate-200 grid place-items-center"><Upload size={22} className="text-slate-300" /></div>}
      </div>
      {files.length < 6 && <BotonesArchivo onFiles={agregar} />}
      {files.length > 0 && <div className="text-xs text-slate-500">{files.length} comprobante{files.length === 1 ? "" : "s"} listo{files.length === 1 ? "" : "s"} para enviar. Puedes agregar más.</div>}
      <div className="flex items-end gap-2">
        <div className="flex-1"><Field label={varios ? "Total que pagaste (Bs)" : "Monto que pagaste (Bs)"}><Input type="number" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} /></Field></div>
        <Btn disabled={busy || !files.length} onClick={enviar}>{busy ? <Spinner /> : <Upload size={15} />} Enviar{files.length > 1 ? ` (${files.length})` : ""}</Btn>
      </div>
    </div>
  );
}

// Mientras el pago está en revisión: agregar un comprobante que faltó
function AgregarComprobante({ pedido, toast, onListo }) {
  const [abierto, setAbierto] = useState(false);
  const [file, setFile] = useState(null);
  const [busy, run] = useBusy();
  const enviar = () => run(async () => {
    const r = await subirArchivoComprobante(file, pedido);
    if (r.error) { toast(r.error, "err"); return; }
    const { error } = await supabase.rpc("cliente_agregar_comprobante", { p_pedido: pedido, p_ruta: r.ruta, p_monto: null });
    if (error) { await supabase.storage.from(BUCKET_COMPROBANTES).remove([r.ruta]); toast(mensajeError(error), "err"); return; }
    toast("Agregamos tu comprobante al pago en revisión.");
    setFile(null); setAbierto(false); onListo();
  });
  if (!abierto) return <button className="text-sm font-semibold text-purple-700 flex items-center gap-1" onClick={() => setAbierto(true)}><Plus size={15} /> Agregar otro comprobante</button>;
  return (
    <div className="rounded-xl border border-slate-200 p-3 space-y-2.5">
      <div className="text-sm font-semibold text-slate-900">Agregar otro comprobante</div>
      <div className="flex items-center gap-3">{file ? <Miniatura file={file} onQuitar={() => setFile(null)} /> : <BotonesArchivo varios={false} onFiles={(fs) => setFile(fs[0])} />}</div>
      <div className="flex justify-end gap-2"><Btn size="sm" variant="ghost" onClick={() => { setAbierto(false); setFile(null); }}>Cancelar</Btn><Btn size="sm" disabled={busy || !file} onClick={enviar}>{busy ? <Spinner /> : null} Enviar</Btn></div>
    </div>
  );
}

function MisPedidos({ onVolver, toast, recargarCatalogo, cfg, destacar = "" }) {
  const [lista, setLista] = useState(null);
  const [qrAbierto, setQrAbierto] = useState(null);
  const [err, setErr] = useState("");
  const [busy, run] = useBusy();
  const cargar = useCallback(async () => {
    const { data, error } = await supabase.rpc("cliente_mis_pedidos");
    if (error) { setErr(mensajeError(error)); return; }
    setErr(""); setLista(data || []);
  }, []);
  useEffect(() => { cargar(); const t = setInterval(cargar, 60000); return () => clearInterval(t); }, [cargar]);
  const grupos = useMemo(() => {
    const o = new Map();
    (lista || []).forEach((x) => { const k = x.pedido || x.reserva; if (!o.has(k)) o.set(k, []); o.get(k).push(x); });
    return [...o.entries()];
  }, [lista]);
  const cancelar = (x) => run(async () => {
    if (!confirm(`¿Quitar ${x.par.marca} ${x.par.modelo} de tu pedido?`)) return;
    const { error } = await supabase.rpc("cliente_cancelar", { p_reserva: x.reserva });
    if (error) { toast(mensajeError(error), "err"); return; }
    toast("Listo, lo quitamos de tu pedido.");
    await cargar(); recargarCatalogo();
  });
  const subido = async () => { await cargar(); recargarCatalogo(); };
  return (
    <main className="w-full min-w-0 max-w-3xl mx-auto px-3 sm:px-6 py-6 pb-8">
      <div className="flex items-center justify-between mb-4">
        <h1 className="vx-d text-2xl font-bold text-slate-900">Mis pedidos</h1>
        <Btn variant="outline" size="sm" onClick={onVolver}>Ver catálogo</Btn>
      </div>
      {err ? <p className="text-sm text-rose-600">{err}</p> : !lista ? (
        <div className="py-16 flex justify-center text-slate-500"><span className="flex items-center gap-2 text-sm"><Spinner /> Cargando tus pedidos…</span></div>
      ) : !grupos.length ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white py-14 px-4 text-center">
          <p className="text-sm text-slate-600">Todavía no hiciste pedidos.</p>
          <Btn className="mt-3" onClick={onVolver}>Ver el catálogo</Btn>
        </div>
      ) : (
        <div className="space-y-4">
          {grupos.map(([k, items]) => {
            const est = estadoPedido(items);
            const { v, comp, porPagar, libres, apartados } = est;
            const saldo = v ? Math.max(0, Number(v.total) - Number(v.pagado)) : 0;
            const porCobrar = libres.reduce((a, x) => a + Number(x.par.precio || 0), 0);
            const enRevision = comp?.estado === "En revisión" && apartados.length > 0;
            const rechazado = est.cancelado && comp?.estado === "Rechazado";
            const sinStock = rechazado && est.tec && String(comp.motivo || "").startsWith(MOTIVO_SIN_STOCK);
            return (
              <section key={k} ref={(el) => { if (el && k === destacar) setTimeout(() => el.scrollIntoView({ block: "start" }), 50); }} className={`bg-white rounded-xl border overflow-hidden ${k === destacar ? "border-purple-400 ring-2 ring-purple-200" : "border-slate-200"}`}>
                <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div><div className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">Pedido {k}{est.aviso && <span className="rounded-md bg-purple-700 text-white text-[10px] font-bold px-1.5 py-0.5">Bajo pedido</span>}</div><div className="text-xs text-slate-500">{fdate(items[0].creado)}</div></div>
                  <div className="text-xs text-slate-600 flex items-center gap-1"><MapPin size={12} />{textoEntrega(est.envio)}</div>
                </div>
                {est.cancelado ? (
                  <div className="px-4 py-2.5 text-sm text-slate-600 bg-slate-50 flex items-center gap-2"><Pill tone="Cancelada">Cancelado</Pill>{!rechazado && items[0].obs && <span className="text-xs">{items[0].obs}</span>}</div>
                ) : <Seguimiento est={est} />}
                {!est.cancelado && est.envio.modo === "cochabamba" && est.envio.transportista && (
                  <details className="mx-4 mb-3 group">
                    <summary className="cursor-pointer list-none text-sm font-semibold text-purple-700 flex items-center gap-1"><MapPin size={14} /> Dónde recoger: {est.envio.transportista}</summary>
                    <MapaPaqueteria className="mt-2" alto={170} p={{ nombre: est.envio.transportista, direccion: est.envio.paq_dir, mapa: est.envio.paq_mapa, lat: est.envio.paq_lat, lng: est.envio.paq_lng }} />
                  </details>
                )}
                {!est.cancelado && est.envio.modo === "tienda" && (
                  <div className="mx-4 mb-3">
                    {est.punto ? (
                      <>
                        <div className="text-sm font-semibold text-slate-900 mb-1.5 flex items-center gap-1"><Store size={14} className="text-purple-700" /> Dónde recoger tu pedido</div>
                        <MapaPaqueteria alto={170} p={{ ...est.punto, esTienda: true }} />
                      </>
                    ) : (
                      <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 flex gap-1.5"><Store size={14} className="shrink-0 text-purple-700" /> Recoges en nuestra tienda. Te mostramos la dirección exacta aquí cuando subas tu comprobante.</p>
                    )}
                  </div>
                )}
                {v && (v.fecha_envio || v.guia) && est.envio.modo !== "tienda" && (
                  <div className="mx-4 mb-3 rounded-lg bg-cyan-50 px-3 py-2 text-sm text-cyan-900 flex flex-wrap gap-x-4 gap-y-0.5">
                    {v.fecha_envio && <span><Truck size={13} className="inline -mt-0.5 mr-1" />{est.envio.modo === "cochabamba" ? "Lo dejamos en la paquetería el" : "Fecha de envío:"} <b>{fdate(v.fecha_envio)}</b></span>}
                    {v.guia && <span>N.º de guía: <b>{v.guia}</b></span>}
                  </div>
                )}
                <div className="divide-y divide-slate-100 border-t border-slate-100">
                  {items.map((x) => {
                    const vendido = x.estado === "Por pagar" && !x.disponible;
                    return (
                      <div key={x.reserva} className="flex items-center gap-3 p-3">
                        <div className={`w-14 h-14 rounded-lg overflow-hidden vx-photo shrink-0 ${x.estado === "Cancelada" || vendido ? "opacity-50" : ""}`}>
                          <ProductPhoto p={{ codigo: x.par.codigo, marca: x.par.marca, modelo: x.par.modelo, esTec: x.bajo_pedido, subcategoria: x.par.subcategoria, hex: colorHex(x.par.color), photos: x.par.foto ? [{ id: x.par.foto, url: fotoUrl(x.par.foto) }] : [] }} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className={`text-sm font-semibold truncate ${x.estado === "Cancelada" || vendido ? "text-slate-400 line-through" : ""}`}>{x.par.marca} {x.par.modelo}</div>
                          <div className="text-xs text-slate-500">{x.bajo_pedido ? `Llega en ${nDias(x.par.dias)}` : `Talla ${String(x.par.talla).replace(".", ",")}${x.par.cm ? ` · ${fcm(x.par.cm)}` : ""}`} · {bs0(x.par.precio)}</div>
                          {vendido && <div className="text-xs text-rose-600 font-medium">{x.bajo_pedido ? "Se agotó. No lo pagues." : "Ya lo compró otra persona. No lo pagues."}</div>}
                          {x.estado === "Cancelada" && x.obs && !rechazado && !est.cancelado && <div className="text-xs text-rose-600">{x.obs}</div>}
                        </div>
                        {x.estado === "Por pagar" && <Btn size="sm" variant="ghost" disabled={busy} onClick={() => cancelar(x)}>Quitar</Btn>}
                      </div>);
                  })}
                </div>
                {v && v.estado !== "Anulada" && (
                  <div className="px-4 py-3 bg-slate-50 text-sm vx-num flex flex-wrap gap-x-6 gap-y-1">
                    <span>Total <b>{bs0(v.total)}</b></span><span>Pagado <b className="text-cyan-700">{bs0(v.pagado)}</b></span>{saldo > 0 && <span>Falta pagar <b className="text-rose-600">{bs0(saldo)}</b></span>}
                  </div>
                )}
                <div className="px-4 py-3 border-t border-slate-100 space-y-3 empty:hidden">
                  {enRevision && <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 text-sm text-amber-900 flex gap-2"><Clock size={16} className="shrink-0 mt-0.5" /><span><b>Pago en revisión.</b> {est.aviso ? "Estamos confirmando que esté disponible y te avisamos. Si no hay, te devolvemos el dinero." : est.tec ? "Te avisamos cuando lo verifiquemos." : "Tus pares ya están apartados."}</span></div>}
                  {enRevision && (comp.n || 0) < 6 && <AgregarComprobante pedido={k} toast={toast} onListo={cargar} />}
                  {sinStock && <div className="rounded-xl bg-purple-50 border border-purple-200 px-3 py-2.5 text-sm text-slate-900 flex gap-2"><RefreshCw size={16} className="shrink-0 mt-0.5 text-purple-700" /><span><b>No está disponible: te devolvemos tu dinero.</b> El proveedor ya no tiene este producto. Escríbenos para coordinar la devolución.</span></div>}
                  {rechazado && !sinStock && <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2.5 text-sm text-rose-800 flex gap-2"><AlertTriangle size={16} className="shrink-0 mt-0.5" /><span><b>Pago no aprobado:</b> {comp.motivo}.</span></div>}
                  {v && comp?.estado === "Aprobado" && <div className="rounded-xl bg-cyan-50 border border-cyan-200 px-3 py-2.5 text-sm text-cyan-900 flex gap-2"><CheckCircle2 size={16} className="shrink-0 mt-0.5" /><span><b>¡Pago aprobado!</b> {est.tec && v.entrega !== "Entregado" ? "Tu producto está confirmado. " : ""}{est.envio.modo === "tienda" ? "Aquí verás cuándo está listo para recoger." : "Aquí verás tu envío."}</span></div>}
                  {(enRevision || rechazado || (v && comp)) && <Contacto cfg={cfg} pedido={k} texto={rechazado ? "Escríbenos" : "¿Dudas sobre tu pedido? Escríbenos"} />}
                  {porPagar.length > 0 && !enRevision && (libres.length ? (
                    <>
                      <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 text-sm text-amber-900">
                        <div className="font-semibold flex items-center gap-1.5"><AlertTriangle size={15} className="shrink-0" /> Falta tu pago</div>
                        <div className="text-xs mt-0.5">{est.tec ? "" : "Se lo lleva quien pague primero. "}Paga antes del <b>{ftime(est.vence)}</b>.</div>
                      </div>
                      <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900"><span className="w-6 h-6 rounded-full bg-slate-900 text-white grid place-items-center text-xs">1</span>Paga con QR</h4>
                      {(() => {
                        const qt = libres[0]?.qr_total;
                        const sinQr = libres.some((x) => !x.qr);
                        if (qt && (libres.length > 1 || sinQr)) return (
                          <>
                            <button onClick={() => setQrAbierto({ ruta: qt.ruta, monto: qt.monto, nombre: qt.nombre, pares: libres.map((x) => x.par), tec: est.tec, total: Number(qt.total), todo: true })} className="w-full flex items-center gap-3 rounded-xl bg-purple-700 hover:bg-purple-800 text-white px-3 py-3 text-left">
                              <span className="w-10 h-10 rounded-lg bg-white grid place-items-center text-purple-700 shrink-0"><QrCode size={22} /></span>
                              <span className="flex-1 min-w-0"><span className="block text-sm font-semibold">Pagar todo con un QR · {bs0(qt.total)}</span><span className="block text-xs text-purple-100">{libres.length > 1 ? `Los ${libres.length} ${est.tec ? "productos" : "pares"} en un solo pago` : est.tec ? "Paga tu producto con este QR" : "Paga tu par con este QR"}</span></span>
                              <ChevronRight size={18} />
                            </button>
                            {libres.length > 1 && !sinQr && <details className="text-sm"><summary className="cursor-pointer text-xs font-semibold text-slate-600 py-1">O paga cada {est.tec ? "producto" : "par"} por separado</summary><div className="pt-2"><PagosQr items={libres} onAbrir={setQrAbierto} /></div></details>}
                          </>
                        );
                        return <PagosQr items={libres} onAbrir={setQrAbierto} />;
                      })()}
                      <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900 pt-1"><span className="w-6 h-6 rounded-full bg-slate-900 text-white grid place-items-center text-xs">2</span>Sube tu comprobante</h4>
                      <SubirComprobante pedido={k} total={porCobrar} varios={new Set(libres.map((x) => x.qr?.ruta || x.reserva)).size > 1} tec={est.tec} aviso={est.aviso} toast={toast} onListo={subido} />
                    </>
                  ) : (
                    <p className="text-sm text-rose-700">{est.tec ? "Los productos de este pedido se agotaron. Quítalos y elige otros en el catálogo." : "Los pares de este pedido ya los compró otra persona. Quítalos y elige otros en el catálogo."}</p>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
      {qrAbierto && <PagarQr qr={qrAbierto} onClose={() => setQrAbierto(null)} toast={toast} />}
    </main>
  );
}

// Junta los pares de un pedido que usan el mismo QR (por ejemplo, dos pares de Bs 180 → un solo QR)
function PagosQr({ items, onAbrir }) {
  const qrs = new Map();
  items.filter((x) => x.qr && x.qr.ruta).forEach((x) => {
    const k = x.qr.ruta;
    if (!qrs.has(k)) qrs.set(k, { ...x.qr, pares: [] });
    qrs.get(k).pares.push(x.par);
  });
  if (!qrs.size) return null;
  return (
    <div className="space-y-2">
      {[...qrs.values()].map((q) => (
        <button key={q.ruta} onClick={() => onAbrir(q)} className="w-full flex items-center gap-3 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 px-3 py-2.5 text-left">
          <span className="w-10 h-10 rounded-lg bg-white grid place-items-center text-purple-700 shrink-0"><QrCode size={22} /></span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-semibold text-purple-900">Pagar con QR{q.monto ? ` · ${bs0(q.monto)}` : ""}</span>
            <span className="block text-xs text-purple-800 truncate">{q.pares.length === 1 ? `${q.pares[0].marca} ${q.pares[0].modelo}` : `Para ${q.pares.length} ${items.some((x) => x.bajo_pedido) ? "productos: paga una vez por cada uno" : "pares: paga una vez por cada par"}`}</span>
          </span>
          <ChevronRight size={18} className="text-purple-700" />
        </button>
      ))}
    </div>
  );
}

function PagarQr({ qr, onClose, toast }) {
  const url = fotoUrl(qr.ruta);
  const [busy, run] = useBusy();
  const descargar = () => run(async () => {
    try {
      const b = await (await fetch(url)).blob();
      const u = URL.createObjectURL(b);
      const a = document.createElement("a"); a.href = u; a.download = `QR-VORTEX${qr.monto ? "-" + Math.round(qr.monto) : ""}.${(b.type.split("/")[1] || "png").replace("jpeg", "jpg")}`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
    } catch { toast("No se pudo descargar. Mantén presionada la imagen para guardarla.", "err"); }
  });
  const n = qr.pares.length;
  return (
    <Modal title="Pagar con QR" onClose={onClose} footer={<><Btn variant="ghost" onClick={onClose}>Cerrar</Btn><Btn disabled={busy} onClick={descargar}>{busy ? <Spinner /> : <Download size={15} />} Guardar QR</Btn></>}>
      <div className="rounded-xl bg-white border border-slate-200 p-3"><img src={url} alt="Código QR para pagar" className="w-full h-auto" /></div>
      {qr.todo ? (
        qr.monto ? <div className="text-center"><div className="text-xs text-slate-500">Monto a pagar ({n === 1 ? (qr.tec ? "tu producto" : "tu par") : `los ${n} ${qr.tec ? "productos" : "pares"}`})</div><div className="vx-d text-3xl font-bold text-slate-900">{bs0(qr.monto)}</div></div>
          : <div className="text-center"><div className="text-xs text-slate-500">Escribe en tu banco el total{n > 1 ? ` de los ${n} ${qr.tec ? "productos" : "pares"}` : ""}</div><div className="vx-d text-3xl font-bold text-slate-900">{bs0(qr.total)}</div></div>
      ) : qr.monto ? (
        <div className="text-center"><div className="text-xs text-slate-500">Monto a pagar{n > 1 ? " por cada par" : ""}</div><div className="vx-d text-3xl font-bold text-slate-900">{bs0(qr.monto)}</div>{n > 1 && <div className="text-xs text-slate-500">Son {n} pares: paga {n} veces o un total de <b>{bs0(qr.monto * n)}</b> si tu banco permite cambiar el monto.</div>}</div>
      ) : (
        <div className="text-center text-sm text-slate-600">Escribe en tu banco el monto: <b>{qr.pares.map((p) => bs0(p.precio)).join(" + ")}</b></div>
      )}
      <ol className="text-sm text-slate-700 space-y-1.5 list-decimal pl-5">
        <li>Abre la app de tu banco y elige <b>Pagar con QR</b>.</li>
        <li>Escanea este código o súbelo desde tu galería (toca <b>Guardar QR</b>).</li>
        <li>Guarda la captura del comprobante y súbela en tu pedido, en el paso <b>2. Sube tu comprobante</b>.</li>
      </ol>
    </Modal>
  );
}
