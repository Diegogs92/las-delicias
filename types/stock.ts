export type StockUnidadMedida = 'l' | 'ml' | 'kg' | 'g' | 'un';

export interface RawMaterial {
    id: string;
    name: string;
    quantity: number;
    unit: string;
    min_stock: number;
    cost: number;
    category?: string | null;
    parametro_catalogo_id?: string | null;
    envase?: string | null;
    cantidad_por_envase?: number | null;
    peso_tamano_por_unidad?: number | null;
    unidad_presentacion?: StockUnidadMedida | null;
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

export interface StockParametroCatalogo {
    id: string;
    producto: string;
    envase?: string | null;
    cantidad?: number | null;
    peso_tamano?: number | null;
    unidad_medida: StockUnidadMedida;
    flag_litros: boolean;
    flag_mililitros: boolean;
    flag_kilos: boolean;
    flag_gramos: boolean;
    activo: boolean;
    source_file: string;
    codigo_barras?: string | null;
    foto_url?: string | null;
    unidad_base?: string | null;
    unidad_transporte?: string | null;
    unidades_por_transporte?: number | null;
    created_at: string;
    updated_at: string;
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
