import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Igual que en netlify.toml: leer la ficha pública de un producto de Digicorp
  server: { proxy: { "/digicorp-producto": { target: "https://nweb.apidigicorp.com", changeOrigin: true, rewrite: (p) => p.replace("/digicorp-producto", "/api_neweb/api/Producto/producto/publico") }, "/digicorp-imagen": { target: "https://assets.digicorp.com.bo", changeOrigin: true, rewrite: (p) => p.replace("/digicorp-imagen", "/product_assets") }, "/digicorp-buscar": { target: "https://nweb.apidigicorp.com", changeOrigin: true, rewrite: () => "/api_neweb/api/buscador/products/publico" } } },
  build: { chunkSizeWarningLimit: 1500 },
});
