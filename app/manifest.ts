import type { MetadataRoute } from "next";
import { getSeasonalLogo } from "@/lib/seasonalAssets";

export default function manifest(): MetadataRoute.Manifest {
  const icon = getSeasonalLogo();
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
        src: icon,
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
