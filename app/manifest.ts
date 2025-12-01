import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Las Delicias",
    short_name: "Las Delicias",
    description: "Sistema de gestion de pedidos de sandwiches",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#F5A603",
    icons: [
      {
        src: "/logo-las-delicias.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
