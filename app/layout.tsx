import type { Metadata } from "next";
import "./globals.css";
import Navigation from "@/components/Navigation";
import { AuthProvider } from "@/contexts/AuthContext";
import AuthGuard from "@/components/AuthGuard";
import Footer from "@/components/Footer";
import ListaEsperaGlobal from "@/components/ListaEsperaGlobal";

export const metadata: Metadata = {
  title: "Las Delicias - Gestión de Pedidos",
  description: "Sistema de gestión de pedidos de sandwiches",
  icons: {
    icon: '/lasdelicias-logo.svg',
    apple: '/lasdelicias-logo.svg',
  },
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
            <div className="min-h-screen bg-white/90 dark:bg-black/70 backdrop-blur-sm transition-colors">
              <div className="flex min-h-screen flex-col">
                <Navigation />
                <main className="container mx-auto w-full flex-1 px-3 sm:px-4 md:px-6 py-4 sm:py-6 md:py-8 max-w-7xl bg-white/90 dark:bg-black/70 rounded-2xl shadow-xl">
                  {children}
                </main>
                <Footer />
              </div>
              <ListaEsperaGlobal />
            </div>
          </AuthGuard>
        </AuthProvider>
      </body>
    </html>
  );
}
