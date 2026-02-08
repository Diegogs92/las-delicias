import type { Metadata } from "next";
import { Manrope } from "next/font/google";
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

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-manrope",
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
      <body className={manrope.className}>
        <AuthProvider>
          <EmployeePanelProvider>
            <AuthGuard>
              <div className="min-h-screen bg-[var(--color-bg)] dark:bg-dark-bg">
                <div className="flex min-h-screen flex-col">
                  <Navigation />
                  <main className="flex-1 w-full px-3 sm:px-4 md:px-6 py-4 sm:py-6 md:py-10">
                    {children}
                  </main>
                  <Footer />
                </div>
                <ListosFloatingCard />
                <RecordatoriosFloating />
                <SpeedInsights />
              </div>
            </AuthGuard>
          </EmployeePanelProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
