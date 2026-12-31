// Fotos de la tienda: la primera lleva el logo VORTEX, y todas las que tienen fondo blanco
// llevan logo y un fondo suave y difuminado con los colores de la marca. No cambia el archivo de la foto: solo cómo se ve.
import { useState } from "react";
import { Isotipo } from "./ui";

const FONDO = "radial-gradient(circle at 50% 48%, rgba(255,255,255,.95) 0%, rgba(255,255,255,0) 58%), radial-gradient(circle at 8% 6%, rgba(8,191,197,.3) 0%, rgba(8,191,197,0) 55%), radial-gradient(circle at 94% 96%, rgba(121,40,202,.25) 0%, rgba(121,40,202,0) 58%), #F7F5FD";
const vistas = new Map<string, boolean>(); // para no revisar dos veces la misma foto

/** ¿El borde de la foto es blanco? (se mira en una copia de 32×32) */
function fondoBlanco(img: HTMLImageElement): boolean {
  try {
    const c = document.createElement("canvas"); c.width = c.height = 32;
    const x = c.getContext("2d") as CanvasRenderingContext2D;
    x.fillStyle = "#fff"; x.fillRect(0, 0, 32, 32); x.drawImage(img, 0, 0, 32, 32);
    const d = x.getImageData(0, 0, 32, 32).data;
    let total = 0, blancos = 0;
    for (let i = 0; i < 1024; i++) {
      const f = i >> 5, k = i & 31;
      if (f > 0 && f < 31 && k > 0 && k < 31) continue;
      total++;
      if (Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) >= 240) blancos++;
    }
    return blancos / total >= 0.8;
  } catch { return false; }
}

export function FotoMarca({ url, alt = "", fit = "cover", alto = false, primera = true, mini = false }: { url: string; alt?: string; fit?: string; alto?: boolean; primera?: boolean; mini?: boolean }) {
  const [blanco, setBlanco] = useState(vistas.get(url) || false);
  const [cors, setCors] = useState(true); // si la foto no se deja revisar, se muestra igual, solo con el logo
  return (
    <span className="relative block w-full h-full overflow-hidden" style={{ isolation: "isolate", background: blanco ? FONDO : undefined }} data-fondo={blanco ? "marca" : "original"}>
      <img key={String(cors)} src={url} alt={alt} draggable={false} decoding="async" loading={primera ? "eager" : "lazy"} {...(cors ? { crossOrigin: "anonymous" as const } : {})}
        onLoad={(e) => { if (!cors) return; if (!vistas.has(url)) vistas.set(url, fondoBlanco(e.currentTarget)); setBlanco(!!vistas.get(url)); }}
        onError={() => cors && setCors(false)}
        style={blanco ? { mixBlendMode: "multiply" } : undefined}
        className={`w-full h-full ${blanco || fit === "contain" ? "object-contain" : "object-cover"} pointer-events-none select-none`} />
      {!mini && (primera || blanco) && <LogoFoto alto={alto} />}
    </span>
  );
}

/** alto: un poco más arriba, para no tapar los puntitos de las fotos */
export const LogoFoto = ({ alto = false }) => (
  <span className={`absolute ${alto ? "bottom-5" : "bottom-1.5"} right-1.5 flex items-center gap-1 rounded-md bg-white/80 pl-1 pr-1.5 py-0.5 pointer-events-none`} aria-hidden="true">
    <Isotipo className="w-4 h-4" /><span className="text-[9px] font-extrabold tracking-wide text-slate-900 leading-none">VORTEX</span>
  </span>
);
