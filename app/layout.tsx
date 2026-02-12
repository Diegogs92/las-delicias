import type { Metadata } from "next";
import { IBM_Plex_Mono, Inter } from "next/font/google";
import "./globals.css";
import Navigation from "@/components/Navigation";
import { AuthProvider } from "@/contexts/AuthContext";
import AuthGuard from "@/components/AuthGuard";
import Footer from "@/components/Footer";
import ListosFloatingCard from "@/components/ListosFloatingCard";
import RecordatoriosFloating from "@/components/RecordatoriosFloating";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { getSeasonalLogo } from "@/lib/seasonalAssets";
import { EmployeePanelProvider } from "@/contexts/EmployeePanelContext";
import PageFrame from "@/components/PageFrame";
import ActionButtonNormalizer from "@/components/ActionButtonNormalizer";
import ModalStyleNormalizer from "@/components/ModalStyleNormalizer";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Las Delicias - Administración",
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
      <body className={`${inter.variable} ${plexMono.variable} font-sans`}>
        <AuthProvider>
          <EmployeePanelProvider>
            <AuthGuard>
              <div className="min-h-screen bg-app-canvas text-app-ink dark:bg-app-canvas-dark dark:text-app-ink-dark">
                <div className="pointer-events-none fixed inset-0 -z-0">
                  <div className="absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(circle_at_top,_rgba(199,122,31,0.16),_transparent_58%)] dark:bg-[radial-gradient(circle_at_top,_rgba(212,164,108,0.22),_transparent_60%)]" />
                  <div className="absolute -left-24 top-40 h-72 w-72 rounded-full bg-amber-200/30 blur-3xl dark:bg-amber-700/20" />
                  <div className="absolute -right-24 top-28 h-80 w-80 rounded-full bg-emerald-200/20 blur-3xl dark:bg-emerald-700/10" />
                </div>
                <div className="relative z-10 flex min-h-screen flex-col">
                  <Navigation />
                  <main className="flex-1 w-full px-3 pb-10 pt-4 sm:px-5 sm:pt-6 lg:px-8">
                    <PageFrame>{children}</PageFrame>
                  </main>
                  <Footer />
                </div>
                <ListosFloatingCard />
                <RecordatoriosFloating />
                <ActionButtonNormalizer />
                <ModalStyleNormalizer />
                <SpeedInsights />
              </div>
            </AuthGuard>
          </EmployeePanelProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
