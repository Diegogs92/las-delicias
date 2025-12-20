'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Sandwich } from 'lucide-react';

const LIMITE_SANDWICHES = 15000;
const FECHA_LIMITE = '2025-12-31';

export default function ContadorSandwiches() {
  const [totalSandwiches, setTotalSandwiches] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void fetchTotalSandwiches();
  }, []);

  const fetchTotalSandwiches = async () => {
    try {
      setLoading(true);
      
      // Obtener todos los pedidos con sus sandwiches
      const { data: pedidos, error } = await supabase
        .from('pedidos')
        .select('sandwiches(*)')
        .neq('estado_pedido', 'Cancelado');

      if (error) throw error;

      // Calcular total de sandwiches
      const total = (pedidos as any[])?.reduce((sum, pedido) => {
        const sandwichesPedido = pedido.sandwiches?.reduce(
          (subSum: number, sandwich: any) => subSum + Number(sandwich.cantidad ?? 0),
          0
        ) ?? 0;
        return sum + sandwichesPedido;
      }, 0) ?? 0;

      setTotalSandwiches(total);
    } catch (err) {
      console.error('Error fetching total sandwiches:', err);
    } finally {
      setLoading(false);
    }
  };

  // Verificar si aún aplica el límite
  const fechaActual = new Date();
  const fechaLimite = new Date(FECHA_LIMITE);
  const limiteActivo = fechaActual <= fechaLimite;

  if (!limiteActivo) return null; // No mostrar después del 31/12/2025

  const porcentaje = (totalSandwiches / LIMITE_SANDWICHES) * 100;
  const porcentajeLimitado = Math.min(porcentaje, 100);
  
  // Colores progresivos según el porcentaje
  const getColor = () => {
    if (porcentaje >= 100) return 'bg-red-600';
    if (porcentaje >= 90) return 'bg-orange-600';
    if (porcentaje >= 75) return 'bg-yellow-600';
    return 'bg-green-600';
  };

  const getTextColor = () => {
    if (porcentaje >= 100) return 'text-red-600';
    if (porcentaje >= 90) return 'text-orange-600';
    if (porcentaje >= 75) return 'text-yellow-600';
    return 'text-green-600';
  };

  return (
    <div className="mb-8">
      <div className="card bg-gradient-to-r from-primary-light to-primary-medium/80 dark:from-dark-card dark:to-dark-hover">
        <div className="flex items-center mb-4">
          <Sandwich className="w-8 h-8 text-primary dark:text-dark-accent mr-3" />
          <h2 className="text-2xl font-bold text-primary-dark dark:text-white">
            Capacidad de Producción {new Date().getFullYear()}
          </h2>
        </div>
        
        {loading ? (
          <div className="space-y-3 animate-pulse">
            <div className="flex items-center justify-between gap-4">
              <div className="h-4 w-40 rounded bg-gray-200 dark:bg-gray-700" />
              <div className="h-8 w-36 rounded bg-gray-300 dark:bg-gray-600" />
            </div>
            <div className="h-8 w-full rounded-full bg-gray-200 dark:bg-gray-700" />
            <div className="mx-auto h-4 w-64 rounded bg-gray-200 dark:bg-gray-700" />
          </div>
        ) : (
          <div>
            <div className="flex justify-between items-center mb-2">
              <span className="text-sm font-semibold text-primary-dark dark:text-dark-text-secondary">
                Sandwiches pedidos
              </span>
              <span className={`text-2xl font-bold ${getTextColor()} dark:opacity-90`}>
                {totalSandwiches.toLocaleString('es-AR')} / {LIMITE_SANDWICHES.toLocaleString('es-AR')}
              </span>
            </div>
            
            {/* Barra de progreso */}
            <div className="w-full h-8 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden relative">
              <div
                className={`h-full ${getColor()} transition-all duration-700 ease-out relative`}
                style={{ width: `${porcentajeLimitado}%` }}
              >
                <div className="absolute inset-0 bg-white/20 animate-pulse"></div>
              </div>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-sm font-bold text-white drop-shadow-lg">
                  {porcentaje.toFixed(1)}%
                </span>
              </div>
            </div>
            
            <div className="mt-3 text-center">
              {porcentaje >= 100 ? (
                <p className="text-sm font-semibold text-red-600 dark:text-red-400">
                  ⚠️ Capacidad máxima alcanzada. No se pueden tomar más pedidos hasta el 31/12/2025.
                </p>
              ) : porcentaje >= 90 ? (
                <p className="text-sm font-semibold text-orange-600 dark:text-orange-400">
                  ⚠️ Acercándose al límite: {(LIMITE_SANDWICHES - totalSandwiches).toLocaleString('es-AR')} sandwiches disponibles
                </p>
              ) : (
                <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                  Quedan {(LIMITE_SANDWICHES - totalSandwiches).toLocaleString('es-AR')} sandwiches disponibles hasta el 31/12/2025
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
