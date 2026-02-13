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

export type PurchaseOrderStatus = 'OPEN' | 'PARTIAL' | 'RECEIVED' | 'CANCELLED';

export interface RawMaterialSupplier {
    id: string;
    name: string;
    contact_name?: string | null;
    phone?: string | null;
    email?: string | null;
    notes?: string | null;
    active: boolean;
    created_at: string;
    updated_at: string;
}

export interface RawMaterialPurchaseOrder {
    id: string;
    supplier_id: string;
    status: PurchaseOrderStatus;
    expected_date?: string | null;
    notes?: string | null;
    created_by?: string | null;
    created_at: string;
    updated_at: string;
    supplier?: RawMaterialSupplier | null;
}

export interface RawMaterialPurchaseOrderItem {
    id: string;
    purchase_order_id: string;
    material_id: string;
    quantity: number;
    unit_cost: number;
    received_quantity: number;
    notes?: string | null;
    created_at: string;
    material?: RawMaterial | null;
}
