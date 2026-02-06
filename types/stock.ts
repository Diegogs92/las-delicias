export interface RawMaterial {
    id: string;
    name: string;
    quantity: number;
    unit: string;
    min_stock: number;
    cost: number;
    category?: string | null;
    created_at: string;
    updated_at: string;
}

export type MovementType = 'IN' | 'OUT' | 'ADJUSTMENT';

export interface StockMovement {
    id: string;
    material_id: string;
    type: MovementType;
    quantity: number;
    reason?: string | null;
    user_id?: string | null;
    created_at: string;
}

export type NewRawMaterial = Omit<RawMaterial, 'id' | 'created_at' | 'updated_at'>;
export type UpdateRawMaterial = Partial<NewRawMaterial>;

export interface StockCategory {
    id: string;
    name: string;
    created_at: string;
}
