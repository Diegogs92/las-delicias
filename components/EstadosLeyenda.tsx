'use client';

import { useState } from 'react';
import { Info, DollarSign, ChefHat, PackageCheck, CheckCheck, XCircle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

/**
 * Los colores de cada estado NO se tokenizan todavía: son la leyenda de los
 * chips de estado que viven en /pedidos, que aún no está migrada. Cuando se
 * rediseñe esa sección, estos colores y los de allá se unifican de una vez.
 * Cambiarlos acá antes dejaría la leyenda mintiendo sobre lo que se ve.
 */
const ESTADOS = [
  {
    nombre: 'Señado',
    icon: DollarSign,
    clases: 'border-yellow-300 bg-yellow-100 text-yellow-800 dark:border-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-200',
    descripcion: 'Pedido registrado con señado, pendiente de preparación',
  },
  {
    nombre: 'En preparación',
    icon: ChefHat,
    clases: 'border-blue-300 bg-blue-100 text-blue-800 dark:border-blue-700 dark:bg-blue-900/30 dark:text-blue-200',
    descripcion: 'Pedido en proceso de elaboración',
  },
  {
    nombre: 'Listo para entregar',
    icon: PackageCheck,
    clases: 'border-purple-300 bg-purple-100 text-purple-800 dark:border-purple-700 dark:bg-purple-900/30 dark:text-purple-200',
    descripcion: 'Pedido terminado, esperando retiro del cliente',
  },
  {
    nombre: 'Entregado',
    icon: CheckCheck,
    clases: 'border-green-300 bg-green-100 text-green-800 dark:border-green-700 dark:bg-green-900/30 dark:text-green-200',
    descripcion: 'Pedido entregado al cliente',
  },
  {
    nombre: 'Cancelado',
    icon: XCircle,
    clases: 'border-red-300 bg-red-100 text-red-800 dark:border-red-700 dark:bg-red-900/30 dark:text-red-200',
    descripcion: 'Pedido anulado',
  },
];

export default function EstadosLeyenda() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 left-1/2 z-9998 -translate-x-1/2 shadow-card"
        title="Ver leyenda de estados"
      >
        <Info />
        Leyenda de estados
      </Button>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Estados de pedidos</DialogTitle>
            <DialogDescription>
              Los pedidos avanzan automáticamente entre estados según su progreso.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[60vh] space-y-2 overflow-y-auto">
            {ESTADOS.map((estado) => {
              const Icon = estado.icon;
              return (
                <div
                  key={estado.nombre}
                  className={`flex items-start gap-3 rounded-md border p-3 ${estado.clases}`}
                >
                  <Icon className="mt-0.5 size-4 shrink-0" />
                  <div className="flex-1">
                    <h4 className="text-sm font-semibold">{estado.nombre}</h4>
                    <p className="mt-0.5 text-xs opacity-80">{estado.descripcion}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
