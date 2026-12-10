import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
const nm = (p: string) => path.resolve(__dirname, "node_modules", p);
// The kit lives in ../react; make sure it uses this demo's single copy of React.
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { react: nm("react"), "react-dom": nm("react-dom") }, dedupe: ["react", "react-dom"] },
  server: { fs: { allow: [".."] } },
});
