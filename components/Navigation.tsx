'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { Home, Package, Users, Sun, Moon, Menu, X, PlusCircle, UserCheck, LogOut, Clock8, ChefHat } from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';
import { useAuth } from '@/contexts/AuthContext';
import { useState } from 'react';

export default function Navigation() {
  const pathname = usePathname();
  const { isDark, toggleTheme } = useTheme();
  const { isAdmin, role, logout, userName } = useAuth();
  const roleLabel = role === 'admin' ? 'Administrador' : role === 'user' ? 'Empleado' : null;
  const displayName = userName || roleLabel;
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const isActive = (path: string) => {
    return pathname === path;
  };

  const closeMenu = () => setIsMenuOpen(false);

  return (
    <nav className="sticky top-0 z-40 bg-primary/90 dark:bg-dark-card/85 shadow-lg transition-all duration-300 ease-in-out backdrop-blur-sm supports-[backdrop-filter]:bg-primary/70 supports-[backdrop-filter]:backdrop-blur-lg">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between h-16">
          <Link href="/" className="flex items-center gap-2 md:gap-3 transition-transform duration-300 hover:scale-105" onClick={closeMenu}>
            <Image
              src="/logo-las-delicias.svg"
              alt="Las Delicias Logo"
              width={40}
              height={40}
              className="bg-white dark:bg-dark-bg rounded-full p-1 transition-all duration-300"
            />
            <span className="text-white dark:text-white text-xl md:text-2xl font-bold">Las Delicias</span>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden lg:flex items-center space-x-4">
            <Link
              href="/"
              className={`flex items-center px-4 py-2 rounded-lg transition-all duration-300 ease-in-out ${
                isActive('/')
                  ? 'bg-white text-primary dark:bg-dark-accent dark:text-black shadow-md scale-105'
                  : 'text-white hover:bg-primary-dark hover:shadow-md hover:scale-105'
              }`}
            >
              <Home className="w-5 h-5 mr-2" />
              Inicio
            </Link>

            <Link
              href="/pedidos"
              className={`flex items-center px-4 py-2 rounded-lg transition-all duration-300 ease-in-out ${
                isActive('/pedidos')
                  ? 'bg-white text-primary dark:bg-dark-accent dark:text-black shadow-md scale-105'
                  : 'text-white hover:bg-primary-dark hover:shadow-md hover:scale-105'
              }`}
            >
              <Package className="w-5 h-5 mr-2" />
              Pedidos
            </Link>

            <Link
              href="/nuevos-pedidos"
              className={`flex items-center px-4 py-2 rounded-lg transition-all duration-300 ease-in-out ${
                isActive('/nuevos-pedidos')
                  ? 'bg-white text-primary dark:bg-dark-accent dark:text-black shadow-md scale-105'
                  : 'text-white hover:bg-primary-dark hover:shadow-md hover:scale-105'
              }`}
            >
              <PlusCircle className="w-5 h-5 mr-2" />
              Nuevos Pedidos
            </Link>

            {isAdmin && (
              <Link
                href="/clientes"
                className={`flex items-center px-4 py-2 rounded-lg transition-all duration-300 ease-in-out ${
                  isActive('/clientes')
                    ? 'bg-white text-primary dark:bg-dark-accent dark:text-black shadow-md scale-105'
                    : 'text-white hover:bg-primary-dark hover:shadow-md hover:scale-105'
                }`}
              >
                <Users className="w-5 h-5 mr-2" />
                Clientes
              </Link>
            )}
            <Link
              href="/pedidos-en-espera"
              className={`flex items-center px-4 py-2 rounded-lg transition-all duration-300 ease-in-out ${
                isActive('/pedidos-en-espera')
                  ? 'bg-white text-primary dark:bg-dark-accent dark:text-black shadow-md scale-105'
                  : 'text-white hover:bg-primary-dark hover:shadow-md hover:scale-105'
              }`}
            >
              <Clock8 className="w-5 h-5 mr-2" />
              Pedidos en espera
            </Link>

            <Link
              href="/cocina"
              className={`flex items-center px-4 py-2 rounded-lg transition-all duration-300 ease-in-out ${
                isActive('/cocina')
                  ? 'bg-white text-primary dark:bg-dark-accent dark:text-black shadow-md scale-105'
                  : 'text-white hover:bg-primary-dark hover:shadow-md hover:scale-105'
              }`}
            >
              <ChefHat className="w-5 h-5 mr-2" />
              Cocina
            </Link>

            {isAdmin && (
              <Link
                href="/empleados"
                className={`flex items-center px-4 py-2 rounded-lg transition-all duration-300 ease-in-out ${
                  isActive('/empleados')
                    ? 'bg-white text-primary dark:bg-dark-accent dark:text-black shadow-md scale-105'
                    : 'text-white hover:bg-primary-dark hover:shadow-md hover:scale-105'
                }`}
              >
                <UserCheck className="w-5 h-5 mr-2" />
                Empleados
              </Link>
            )}

            {/* Toggle de modo oscuro */}
            <button
              onClick={toggleTheme}
              className="flex items-center px-4 py-2 rounded-lg transition-all duration-300 ease-in-out text-white hover:bg-primary-dark hover:shadow-md hover:scale-110"
              title={isDark ? 'Modo claro' : 'Modo oscuro'}
            >
              {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>

            {displayName && (
              <span className="px-4 py-2 rounded-lg bg-white text-primary font-semibold dark:bg-dark-accent dark:text-black shadow-md">
                Hola, {displayName}
              </span>
            )}

            {roleLabel && (
              <button
                onClick={logout}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-red-500 text-white font-semibold hover:bg-red-600 transition-all duration-300 hover:shadow-md"
              >
                <LogOut className="w-5 h-5" />
                Cerrar sesión
              </button>
            )}
          </div>

          {/* Mobile Menu Button & Theme Toggle */}
          <div className="flex lg:hidden items-center gap-2">
            <button
              onClick={toggleTheme}
              className="flex items-center p-2 rounded-lg transition-all duration-300 ease-in-out text-white hover:bg-primary-dark"
              title={isDark ? 'Modo claro' : 'Modo oscuro'}
            >
              {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
            {displayName && (
              <span className="px-3 py-1 rounded-lg bg-white text-primary font-semibold dark:bg-dark-accent dark:text-black text-sm">
                {displayName}
              </span>
            )}
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="flex items-center p-2 rounded-lg transition-all duration-300 ease-in-out text-white hover:bg-primary-dark"
            >
              {isMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Menu */}
        {isMenuOpen && (
          <div className="lg:hidden pb-4">
            <div className="flex flex-col space-y-2">
              <Link
                href="/"
                onClick={closeMenu}
                className={`flex items-center px-4 py-3 rounded-lg transition-all duration-300 ease-in-out ${
                  isActive('/')
                    ? 'bg-white text-primary dark:bg-dark-accent dark:text-black shadow-md'
                    : 'text-white hover:bg-primary-dark'
                }`}
              >
                <Home className="w-5 h-5 mr-3" />
                Inicio
              </Link>

              <Link
                href="/pedidos"
                onClick={closeMenu}
                className={`flex items-center px-4 py-3 rounded-lg transition-all duration-300 ease-in-out ${
                  isActive('/pedidos')
                    ? 'bg-white text-primary dark:bg-dark-accent dark:text-black shadow-md'
                    : 'text-white hover:bg-primary-dark'
                }`}
              >
                <Package className="w-5 h-5 mr-3" />
                Pedidos
              </Link>

              <Link
                href="/nuevos-pedidos"
                onClick={closeMenu}
                className={`flex items-center px-4 py-3 rounded-lg transition-all duration-300 ease-in-out ${
                  isActive('/nuevos-pedidos')
                    ? 'bg-white text-primary dark:bg-dark-accent dark:text-black shadow-md'
                    : 'text-white hover:bg-primary-dark'
                }`}
              >
                <PlusCircle className="w-5 h-5 mr-3" />
                Nuevos Pedidos
              </Link>

              {isAdmin && (
                <Link
                  href="/clientes"
                  onClick={closeMenu}
                  className={`flex items-center px-4 py-3 rounded-lg transition-all duración-300 ease-in-out ${
                    isActive('/clientes')
                      ? 'bg-white text-primary dark:bg-dark-accent dark:text-black shadow-md'
                      : 'text-white hover:bg-primary-dark'
                  }`}
                >
                  <Users className="w-5 h-5 mr-3" />
                  Clientes
                </Link>
              )}
              <Link
                href="/pedidos-en-espera"
                onClick={closeMenu}
                className={`flex items-center px-4 py-3 rounded-lg transition-all duration-300 ease-in-out ${
                  isActive('/pedidos-en-espera')
                    ? 'bg-white text-primary dark:bg-dark-accent dark:text-black shadow-md'
                    : 'text-white hover:bg-primary-dark'
                }`}
              >
                <Clock8 className="w-5 h-5 mr-3" />
                Pedidos en espera
              </Link>

              <Link
                href="/cocina"
                onClick={closeMenu}
                className={`flex items-center px-4 py-3 rounded-lg transition-all duration-300 ease-in-out ${
                  isActive('/cocina')
                    ? 'bg-white text-primary dark:bg-dark-accent dark:text-black shadow-md'
                    : 'text-white hover:bg-primary-dark'
                }`}
              >
                <ChefHat className="w-5 h-5 mr-3" />
                Cocina
              </Link>

              {isAdmin && (
                <Link
                  href="/empleados"
                  onClick={closeMenu}
                  className={`flex items-center px-4 py-3 rounded-lg transition-all duration-300 ease-in-out ${
                    isActive('/empleados')
                      ? 'bg-white text-primary dark:bg-dark-accent dark:text-black shadow-md'
                      : 'text-white hover:bg-primary-dark'
                  }`}
                >
                  <UserCheck className="w-5 h-5 mr-3" />
                  Empleados
                </Link>
              )}

              {roleLabel && (
                <div className="flex flex-col gap-3 px-4 py-3 rounded-lg bg-white text-primary font-semibold dark:bg-dark-card dark:text-dark-accent">
                  <span>
                    Sesión: {displayName || roleLabel}
                    {displayName && roleLabel ? ` (${roleLabel})` : ''}
                  </span>
                  <button
                    onClick={() => {
                      closeMenu();
                      logout();
                    }}
                    className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-red-500 text-white font-semibold hover:bg-red-600 transition-all duration-300"
                  >
                    <LogOut className="w-5 h-5" />
                    Cerrar sesión
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </nav>
  );
}
