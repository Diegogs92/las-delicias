import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import Sidebar from "@/components/Sidebar";
import { AuthProvider } from "@/contexts/AuthContext";
import AuthGuard from "@/components/AuthGuard";
import Footer from "@/components/Footer";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { getSeasonalLogo } from "@/lib/seasonalAssets";
import { EmployeePanelProvider } from "@/contexts/EmployeePanelContext";
import ActionButtonNormalizer from "@/components/ActionButtonNormalizer";
import ModalStyleNormalizer from "@/components/ModalStyleNormalizer";
import TiendaVirtualOrdersFloating from "@/components/TiendaVirtualOrdersFloating";
import AgenteChat from "@/components/agente/AgenteChat";
import SalonUserGuard from "@/components/SalonUserGuard";

// Allo (Josh Puckett, SIL OFL 1.1, licencia en public/fonts/allo/OFL.txt): la
// Inter redondeada. Es la familia única del panel; la tienda pública la carga
// por su lado en app/tienda-virtual/layout.tsx y la toma por `--font-allo`.
const allo = localFont({
  src: [
    { path: "../public/fonts/allo/Allo-Regular.woff2", weight: "400", style: "normal" },
    { path: "../public/fonts/allo/Allo-Medium.woff2", weight: "500", style: "normal" },
    { path: "../public/fonts/allo/Allo-SemiBold.woff2", weight: "600", style: "normal" },
    { path: "../public/fonts/allo/Allo-Bold.woff2", weight: "700", style: "normal" },
    { path: "../public/fonts/allo/Allo-ExtraBold.woff2", weight: "800", style: "normal" },
  ],
  variable: "--font-sans",
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Las Delicias - Panel Operativo",
  description: "Sistema de gestion de pedidos de sandwiches",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Las Delicias",
  },
  icons: {
    icon: getSeasonalLogo(),
    apple: getSeasonalLogo(),
    shortcut: getSeasonalLogo(),
  },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
    { media: "(prefers-color-scheme: dark)", color: "#0f172a" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="bg-app-canvas">
      <body
        className={`${allo.variable} ${plexMono.variable} font-sans bg-app-canvas text-app-ink dark:bg-app-canvas-dark dark:text-app-ink-dark`}
      >
        <AuthProvider>
          <EmployeePanelProvider>
            <AuthGuard>
              <SalonUserGuard>
                <div className="safe-top min-h-screen">
                <Sidebar />
                {/* Main content area offset by sidebar */}
                <div className="sidebar-offset flex min-h-screen flex-col">
                  <main className="flex-1 w-full px-3 pb-8 pt-14 sm:px-6 sm:pb-10 sm:pt-4 lg:px-8 lg:pt-4">
                    {children}
                  </main>
                  <Footer />
                </div>
                <TiendaVirtualOrdersFloating />
                <AgenteChat />
                <ActionButtonNormalizer />
                <ModalStyleNormalizer />
                <SpeedInsights />
                </div>
              </SalonUserGuard>
            </AuthGuard>
          </EmployeePanelProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
