// Botón "atrás" del celular (y del navegador) dentro de la app: siempre retrocede UN paso.
// Cada paso (ventana abierta, página o filtro) tiene su propia entrada en el historial, creada cuando
// la persona toca la pantalla. No se crean al retroceder: Chrome ignora las entradas sin un toque y se
// saldría de la app. En el inicio hay que presionar atrás dos veces para salir.
import { useEffect, useRef } from "react";

type Fn = () => void;
type Pagina = { atras: () => boolean; pasos: () => number };
const capas: Fn[] = [];         // ventanas abiertas (la última es la de arriba)
const paginas: Pagina[] = [];   // quién maneja "atrás" entre páginas (la última manda)
let avisar: (t: string) => void = () => {};
let urlActual = "";
let ultimoAtras = 0;
let iniciado = false;
let nivel = 0;                  // en qué entrada del historial estamos (0 = la primera de la app)

const nivelDe = (s: any) => (s && typeof s.vxNivel === "number" ? s.vxNivel : 0);
const pasos = () => capas.length + paginas.reduce((a, p) => a + p.pasos(), 0);
const crearHasta = (n: number) => {
  if (!iniciado) return;
  try { while (nivel < n) { window.history.pushState({ vxNivel: nivel + 1 }, "", urlActual); nivel++; } } catch {}
};
/** Deja en el historial una entrada por cada paso, más una para avisar antes de salir */
export const registrarPasos = () => crearHasta(pasos() + 1);

export function iniciarAtras() {
  if (iniciado || typeof window === "undefined") return;
  iniciado = true;
  urlActual = window.location.pathname + window.location.search;
  nivel = nivelDe(window.history.state);
  try { window.history.scrollRestoration = "manual"; window.history.replaceState({ vxNivel: nivel }, "", urlActual); } catch {}
  window.addEventListener("click", () => setTimeout(registrarPasos, 0), true);
  window.addEventListener("popstate", (e) => {
    const antes = nivel;
    nivel = nivelDe(e.state);
    try { window.history.replaceState({ vxNivel: nivel }, "", urlActual); } catch {}
    if (nivel > antes) return; // botón "adelante": no hay nada que rehacer
    const capa = capas[capas.length - 1];
    if (capa) { capa(); setTimeout(() => crearHasta(pasos()), 0); return; } // si la ventana no se dejó cerrar, sigue protegida
    if (paginas[paginas.length - 1]?.atras()) { setTimeout(() => crearHasta(pasos()), 0); return; }
    const ahora = Date.now();
    if (ahora - ultimoAtras < 2500) { window.history.go(-(nivel + 1)); return; }
    ultimoAtras = ahora;
    avisar("Presiona atrás otra vez para salir");
  });
}

/** Mensaje que se muestra al pedir confirmación para salir */
export function fijarAvisoSalir(f: (t: string) => void) { avisar = f; }

/** La app cambió de página: actualiza la dirección que se ve arriba */
export function cambiarUrl(ruta: string) {
  urlActual = ruta;
  try { window.history.replaceState({ vxNivel: nivel }, "", ruta); } catch {}
}

/** Mientras `activo` sea verdadero, el botón atrás llama a `cerrar` (para ventanas, menús, visores…) */
export function useAtras(activo: any, cerrar: Fn) {
  const ref = useRef(cerrar);
  ref.current = cerrar;
  useEffect(() => {
    if (!activo) return;
    const f = () => ref.current();
    capas.push(f);
    registrarPasos();
    return () => { const i = capas.lastIndexOf(f); if (i >= 0) capas.splice(i, 1); };
  }, [!!activo]);
}

/** Atrás entre páginas: `atras` devuelve verdadero si se encargó; `pasos` dice cuántas veces podría hacerlo */
export function usePaginaAtras(atras: () => boolean, cuantos: () => number) {
  const ref = useRef({ atras, cuantos });
  ref.current = { atras, cuantos };
  useEffect(() => {
    const p = { atras: () => ref.current.atras(), pasos: () => ref.current.cuantos() };
    paginas.push(p);
    return () => { const i = paginas.lastIndexOf(p); if (i >= 0) paginas.splice(i, 1); };
  }, []);
}

/** Altura de la página aunque haya una ventana abierta (que la deja fija) */
let altura = 0;
if (typeof window !== "undefined") window.addEventListener("scroll", () => { if (!document.documentElement.classList.contains("vx-bloqueado")) altura = window.scrollY; }, { passive: true });
export const alturaActual = () => altura;
