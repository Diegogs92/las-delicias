import type { Metadata } from "next";
import { Outfit } from "next/font/google";
import "./globals.css";
import Navigation from "@/components/Navigation";
import { AuthProvider } from "@/contexts/AuthContext";
import AuthGuard from "@/components/AuthGuard";
import Footer from "@/components/Footer";
import ListosFloatingCard from "@/components/ListosFloatingCard";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { getSeasonalLogo } from "@/lib/seasonalAssets";

const outfit = Outfit({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-outfit",
  display: "swap",
});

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
      <body className={outfit.className}>
        <AuthProvider>
          <AuthGuard>
            <div className="min-h-screen bg-gradient-to-br from-primary-light/40 via-white to-primary-light/10 dark:from-dark-bg dark:via-black dark:to-dark-card transition-colors">
              <div className="flex min-h-screen flex-col">
                <Navigation />
                <main className="flex-1 w-full px-3 sm:px-4 md:px-6 py-4 sm:py-6 md:py-10 transition-colors">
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
