import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // só no modo de teste (npm run dev): deixa abrir pelo celular na mesma rede Wi-Fi
  allowedDevOrigins: ["192.168.0.7", "192.168.*.*"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
