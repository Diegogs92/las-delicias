import type { Metadata } from "next";
import "./globals.css";
import Navigation from "@/components/Navigation";
import { AuthProvider } from "@/contexts/AuthContext";
import AuthGuard from "@/components/AuthGuard";
import Footer from "@/components/Footer";
import ListosFloatingCard from "@/components/ListosFloatingCard";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { getSeasonalLogo } from "@/lib/seasonalAssets";

export const metadata: Metadata = {
  title: "Las Delicias - Gestion de Pedidos",
  description: "Sistema de gestion de pedidos de sandwiches",
  icons: {
    icon: getSeasonalLogo(),
    apple: getSeasonalLogo(),
    shortcut: getSeasonalLogo(),
  },
  manifest: "/manifest.webmanifest",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body>
        <AuthProvider>
          <AuthGuard>
            <div className="min-h-screen bg-gradient-to-br from-primary-light/40 via-white to-primary-light/10 dark:from-dark-bg dark:via-black dark:to-dark-card transition-colors">
              <div className="flex min-h-screen flex-col">
                <Navigation />
                <main className="flex-1 w-full px-4 sm:px-8 md:px-12 py-6 sm:py-8 md:py-10 transition-colors">
                  {children}
                </main>
                <Footer />
              </div>
              <ListosFloatingCard />
              <SpeedInsights />
            </div>
          </AuthGuard>
        </AuthProvider>
      </body>
    </html>
  );
}
