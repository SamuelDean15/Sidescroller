import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Relative paths let the game work both at a GitHub Pages project URL
  // and when previewed locally.
  base: "./"
});
