'use client';

import { useState } from 'react';
import { Info, X, DollarSign, ChefHat, PackageCheck, CheckCheck, XCircle } from 'lucide-react';

export default function EstadosLeyenda() {
  const [isOpen, setIsOpen] = useState(false);

  const estados = [
    {
      nombre: 'Señado',
      icon: DollarSign,
      color: 'bg-yellow-100 dark:bg-yellow-900/30',
      textColor: 'text-yellow-800 dark:text-yellow-200',
      borderColor: 'border-yellow-300 dark:border-yellow-700',
      descripcion: 'Pedido registrado con señado, pendiente de preparación'
    },
    {
      nombre: 'En preparación',
      icon: ChefHat,
      color: 'bg-blue-100 dark:bg-blue-900/30',
      textColor: 'text-blue-800 dark:text-blue-200',
      borderColor: 'border-blue-300 dark:border-blue-700',
      descripcion: 'Pedido en proceso de elaboración'
    },
    {
      nombre: 'Listo para entregar',
      icon: PackageCheck,
      color: 'bg-purple-100 dark:bg-purple-900/30',
      textColor: 'text-purple-800 dark:text-purple-200',
      borderColor: 'border-purple-300 dark:border-purple-700',
      descripcion: 'Pedido terminado, esperando retiro del cliente'
    },
    {
      nombre: 'Entregado',
      icon: CheckCheck,
      color: 'bg-green-100 dark:bg-green-900/30',
      textColor: 'text-green-800 dark:text-green-200',
      borderColor: 'border-green-300 dark:border-green-700',
      descripcion: 'Pedido entregado al cliente'
    },
    {
      nombre: 'Cancelado',
      icon: XCircle,
      color: 'bg-red-100 dark:bg-red-900/30',
      textColor: 'text-red-800 dark:text-red-200',
      borderColor: 'border-red-300 dark:border-red-700',
      descripcion: 'Pedido anulado'
    }
  ];

  return (
    <>
      {/* Botón para abrir leyenda */}
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[9998] flex items-center gap-2 bg-gray-600 dark:bg-gray-700 text-white px-4 py-2 rounded-full shadow-lg hover:bg-gray-700 dark:hover:bg-gray-600 transition-all duration-300 hover:scale-105 text-sm font-medium"
        title="Ver leyenda de estados"
      >
        <Info className="w-4 h-4" />
        Leyenda de estados
      </button>

      {/* Modal de leyenda */}
      {isOpen && (
        <div className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-dark-card rounded-xl shadow-2xl max-w-2xl w-full mx-4 overflow-hidden">
            <div className="flex items-center justify-between p-6 border-b dark:border-dark-border bg-gradient-to-r from-primary-light to-primary-medium dark:from-dark-hover dark:to-dark-card">
              <h3 className="text-2xl font-bold text-primary-dark dark:text-white flex items-center gap-2">
                <Info className="w-6 h-6" />
                Estados de Pedidos
              </h3>
              <button
                onClick={() => setIsOpen(false)}
                className="text-primary-dark dark:text-white hover:opacity-70 transition-opacity"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              {estados.map((estado) => {
                const Icon = estado.icon;
                return (
                  <div
                    key={estado.nombre}
                    className={`flex items-start gap-4 p-4 rounded-lg border-2 ${estado.color} ${estado.borderColor} transition-transform hover:scale-[1.02]`}
                  >
                    <div className={`p-2 rounded-full ${estado.color} ${estado.borderColor} border`}>
                      <Icon className={`w-5 h-5 ${estado.textColor}`} />
                    </div>
                    <div className="flex-1">
                      <h4 className={`text-lg font-bold ${estado.textColor} mb-1`}>
                        {estado.nombre}
                      </h4>
                      <p className="text-sm text-gray-700 dark:text-gray-300">
                        {estado.descripcion}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-4 border-t dark:border-dark-border bg-gray-50 dark:bg-dark-hover">
              <p className="text-sm text-gray-600 dark:text-gray-400 text-center">
                Los pedidos avanzan automáticamente entre estados según su progreso
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
