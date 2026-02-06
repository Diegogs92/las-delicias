export interface RawMaterial {
    id: string;
    name: string;
    quantity: number;
    unit: string;
    min_stock: number;
    cost: number;
    created_at: string;
    updated_at: string;
}

export type NewRawMaterial = Omit<RawMaterial, 'id' | 'created_at' | 'updated_at'>;
export type UpdateRawMaterial = Partial<NewRawMaterial>;
