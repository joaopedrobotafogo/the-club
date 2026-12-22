import type { MetadataRoute } from "next";

// Adicionado à tela de início (iPhone e Android), o jogo abre como app, sem a barra do navegador.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/jogo",
    name: "The Club",
    short_name: "The Club",
    description: "Seu jogador, seu clube, sua história no futebol. Fut7 com os amigos.",
    lang: "pt-BR",
    start_url: "/jogo",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#111a2c",
    theme_color: "#111a2c",
    icons: [
      { src: "/icon.png", sizes: "512x512", type: "image/png" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
