import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({ plugins: [react()], base: "./", build: { sourcemap: false, rollupOptions: { input: { app: "index.html", guide: "how-to-use.html" } } } });
