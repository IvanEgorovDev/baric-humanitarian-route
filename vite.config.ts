import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Relative base: the build works from any path (GitHub Pages /<repo>/, a subfolder, or a domain root).
  // Share links with a trailing slash (…/repo/?car=1) so relative data paths resolve correctly.
  base: "",
});
