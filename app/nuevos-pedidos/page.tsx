'use client';

import { useState } from 'react';
import { PlusCircle } from 'lucide-react';
import PedidoForm from '@/components/PedidoForm';

export default function NuevosPedidosPage() {
  const [formKey, setFormKey] = useState(0);

  const resetForm = () => {
    setFormKey((prev) => prev + 1);
  };

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex items-center gap-3 mb-8">
        <PlusCircle className="w-10 h-10 text-primary dark:text-dark-accent" />
        <div>
          <h1 className="text-4xl font-bold text-primary-dark dark:text-dark-text">Nuevo Pedido</h1>
          <p className="text-primary-dark dark:text-dark-text-secondary">
            Completa el formulario para registrar un nuevo pedido sin salir de esta pantalla.
          </p>
        </div>
      </div>

      <PedidoForm
        key={formKey}
        pedido={null}
        onSuccess={resetForm}
        onCancel={resetForm}
      />
    </div>
  );
}
