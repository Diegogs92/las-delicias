'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowDownLeft, ArrowUpRight, Moon, Package, Pencil, Printer, ScanBarcode, Search, Sun, Tablet, Trash2, X } from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/useToast';
import type { RawMaterial, MovementType, StockParametroCatalogo, StockUnidadMedida } from '@/types/stock';
import ModalPortal from '@/components/ModalPortal';
import ConfirmationModal from '@/components/ConfirmationModal';

function BarcodeDisplay({ code }: { code: string }) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  useEffect(() => {
    if (!svgRef.current || !code.trim()) return;
    import('jsbarcode').then(({ default: JsBarcode }) => {
      try {
        JsBarcode(svgRef.current, code.trim(), {
          format: 'CODE128',
          displayValue: true,
          fontSize: 14,
          margin: 10,
          width: 2,
          height: 60,
        });
      } catch { /* invalid code */ }
    });
  }, [code]);
  return <svg ref={svgRef} className="max-w-full" />;
}

type QuickMovementType = 'IN' | 'OUT';
type StockViewFilter = 'WITH_STOCK' | 'WITHOUT_STOCK' | 'ALL';
type StockMainTab = 'RESUMEN' | 'MOVIMIENTOS' | 'DESTINOS' | 'CATALOGO';

interface MovementRow {
  id: string;
  material_id: string;
  type: MovementType;
  quantity: number;
  reason?: string | null;
  user_id?: string | null;
  created_at: string;
  material?: {
    name?: string | null;
    unit?: string | null;
  } | null;
}

interface MovementCatalogMaterial {
  catalog_id: string;
  material_id: string | null;
  name: string;
  envase?: string | null;
  unidad_base?: string | null;
  unidad_transporte?: string | null;
  cantidad_por_envase?: number | null;
  peso_tamano_por_unidad?: number | null;
  unidad_presentacion?: string | null;
  codigo_barras?: string | null;
  foto_url?: string | null;
  quantity: number;
  unit: string;
}

interface DestinationMovementRow {
  material_id: string;
  type: MovementType;
  quantity: number;
  reason?: string | null;
}

interface StockEmployeeOption {
  id: string;
  nombre: string;
  apellido?: string | null;
}

interface StockDestinationRow {
  id: string;
  nombre: string;
  activo: boolean;
  created_at: string;
  updated_at: string;
}

interface DestinationMaterialRow {
  catalogId: string;
  materialName: string;
  quantity: number;
  unit: string;
  envase?: string | null;
  unidad_base?: string | null;
  unidad_transporte?: string | null;
  cantidadPorEnvase?: number | null;
  pesoTamanoPorUnidad?: number | null;
  unidadPresentacion?: string | null;
}

const DEFAULT_STOCK_DESTINATIONS = ['Sangucheria', 'Pasteleria', 'Cantina', 'Fanzolato'];

export default function StockPage() {
  const { isAdmin, isDeveloper, userName } = useAuth();
  const { showToast, ToastContainer } = useToast();
  const { isDark, toggleTheme } = useTheme();

  const playSuccessSound = useCallback((type: 'IN' | 'OUT' = 'IN') => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const notes = type === 'IN' ? [523.25, 659.25, 783.99] : [783.99, 659.25, 523.25];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = 'sine';
        osc.frequency.value = freq;
        const start = ctx.currentTime + i * 0.12;
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(0.18, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
        osc.start(start);
        osc.stop(start + 0.2);
      });
    } catch {
      // Web Audio API no disponible
    }
  }, []);
  const canManageStockConfig = isAdmin || isDeveloper;
  const searchParams = useSearchParams();
  const isTabletMode = searchParams.get('tablet') === 'true';

  useEffect(() => {
    const html = document.documentElement;
    if (isTabletMode) {
      html.setAttribute('data-tablet-mode', 'true');
      html.setAttribute('data-sidebar-hidden', 'true');
    }
    return () => {
      html.removeAttribute('data-tablet-mode');
      html.removeAttribute('data-sidebar-hidden');
    };
  }, [isTabletMode]);

  const [materials, setMaterials] = useState<RawMaterial[]>([]);
  const [catalog, setCatalog] = useState<StockParametroCatalogo[]>([]);
  const [destinations, setDestinations] = useState<StockDestinationRow[]>([]);
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [destinationMovements, setDestinationMovements] = useState<DestinationMovementRow[]>([]);
  const [employees, setEmployees] = useState<StockEmployeeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState<StockViewFilter>('WITH_STOCK');
  const [activeMainTab, setActiveMainTab] = useState<StockMainTab>('RESUMEN');

  const [movementType, setMovementType] = useState<QuickMovementType | null>(null);
  const [showMovementModal, setShowMovementModal] = useState(false);
  const [selectedMaterialId, setSelectedMaterialId] = useState('');
  const [movementSearch, setMovementSearch] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [quantity, setQuantity] = useState('');
  const [movementDate, setMovementDate] = useState(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });
  const [movementEmployeeId, setMovementEmployeeId] = useState('');
  const [movementEmployeeSearch, setMovementEmployeeSearch] = useState('');
  const [movementDestinationId, setMovementDestinationId] = useState('');
  const [saving, setSaving] = useState(false);
  const [editingMovementId, setEditingMovementId] = useState<string | null>(null);
  const [modalStep, setModalStep] = useState(1);
  const [movementActionId, setMovementActionId] = useState<string | null>(null);
  const [movementToDelete, setMovementToDelete] = useState<MovementRow | null>(null);

  const [destinationDraftName, setDestinationDraftName] = useState('');
  const [destinationEditId, setDestinationEditId] = useState('');
  const [destinationEditName, setDestinationEditName] = useState('');
  const [savingDestination, setSavingDestination] = useState(false);

  const [catalogDraftMode, setCatalogDraftMode] = useState<'CREATE' | 'EDIT'>('CREATE');
  const [catalogDraftId, setCatalogDraftId] = useState('');
  const [catalogDraftName, setCatalogDraftName] = useState('');
  const [catalogDraftEnvase, setCatalogDraftEnvase] = useState('');
  const [catalogDraftUnidadTransporte, setCatalogDraftUnidadTransporte] = useState('');
  const [catalogDraftCantidad, setCatalogDraftCantidad] = useState('');
  const [catalogDraftPesoTamano, setCatalogDraftPesoTamano] = useState('');
  const [catalogDraftUnidad, setCatalogDraftUnidad] = useState<StockUnidadMedida>('un');
  const [catalogDraftCodigoBarras, setCatalogDraftCodigoBarras] = useState('');
  const [savingCatalogDraft, setSavingCatalogDraft] = useState(false);
  const [showCatalogModal, setShowCatalogModal] = useState(false);
  const [catalogDraftFotoUrl, setCatalogDraftFotoUrl] = useState('');
  const [catalogDraftFotoFile, setCatalogDraftFotoFile] = useState<File | null>(null);
  const [showEnvaseDropdown, setShowEnvaseDropdown] = useState(false);

  const [barcodeAssignEntryId, setBarcodeAssignEntryId] = useState<string | null>(null);
  const [barcodeAssignValue, setBarcodeAssignValue] = useState('');
  const [savingBarcodeAssign, setSavingBarcodeAssign] = useState(false);

  const generateEAN13 = (): string => {
    const digits = Array.from({ length: 12 }, () => Math.floor(Math.random() * 10));
    const sum = digits.reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 1 : 3), 0);
    const check = (10 - (sum % 10)) % 10;
    return [...digits, check].join('');
  };

  const printBarcode = (code: string, productName: string) => {
    import('jsbarcode').then(({ default: JsBarcode }) => {
      const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      try {
        JsBarcode(svgEl, code, { format: 'CODE128', displayValue: true, fontSize: 14, margin: 10, width: 2, height: 60 });
      } catch { return; }
      const svgContent = svgEl.outerHTML;
      const win = window.open('', '_blank', 'width=400,height=300');
      if (!win) return;
      win.document.write(`<!DOCTYPE html>
<html>
<head>
  <title>Etiqueta: ${productName}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; padding: 16px; }
    .label { display: flex; flex-direction: column; align-items: center; gap: 6px; border: 1px solid #ccc; border-radius: 8px; padding: 16px 24px; }
    .name { font-size: 14px; font-weight: 700; text-align: center; color: #111; }
    svg { display: block; }
    @media print { body { margin: 0; } }
  </style>
</head>
<body>
  <div class="label">
    <p class="name">${productName}</p>
    ${svgContent}
  </div>
  <script>window.onload = () => { window.print(); }<\/script>
</body>
</html>`);
      win.document.close();
    });
  };

  const formatDecimal = useCallback((value: number) => {
    if (!Number.isFinite(value)) return '';
    const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
    const fixed = Number.isInteger(rounded)
      ? String(rounded)
      : rounded.toFixed(2).replace(/\.?0+$/, '');
    return fixed.replace('.', ',');
  }, []);

  const formatStockPresentation = useCallback(({
    envase,
    cantidad,
    pesoTamano,
    unidad,
  }: {
    envase?: string | null;
    cantidad?: number | null;
    pesoTamano?: number | null;
    unidad?: string | null;
  }) => {
    const envaseLabel = (envase || '').trim();
    const hasCantidad = typeof cantidad === 'number' && Number.isFinite(cantidad);
    const hasPeso = typeof pesoTamano === 'number' && Number.isFinite(pesoTamano);
    const unitLabel = (unidad || '').trim();

    let detail = '';
    if (hasCantidad && hasPeso) {
      detail = `${formatDecimal(Number(cantidad))} x ${formatDecimal(Number(pesoTamano))}${unitLabel ? ` ${unitLabel}` : ''}`;
    } else if (hasPeso) {
      detail = `${formatDecimal(Number(pesoTamano))}${unitLabel ? ` ${unitLabel}` : ''}`;
    } else if (hasCantidad) {
      detail = `${formatDecimal(Number(cantidad))} un`;
    } else if (unitLabel) {
      detail = unitLabel;
    }

    if (envaseLabel && detail) return `${envaseLabel} - ${detail}`;
    return envaseLabel || detail || null;
  }, [formatDecimal]);

  const formatEnvaseLabel = useCallback((envase: string, amount: number) => {
    const normalized = envase.trim().toLowerCase();
    if (!normalized) return '';

    const isSingular = Math.abs(amount - 1) < 0.000001;
    if (isSingular) return normalized;
    if (normalized.endsWith('z')) return `${normalized.slice(0, -1)}ces`;
    if (normalized.endsWith('s')) return normalized;
    return `${normalized}s`;
  }, []);

  const formatStockLabel = useCallback(({
    quantity,
    unit,
    envase,
    cantidadPorEnvase,
    pesoTamanoPorUnidad,
    unidadPresentacion,
  }: {
    quantity: number;
    unit?: string | null;
    envase?: string | null;
    cantidadPorEnvase?: number | null;
    pesoTamanoPorUnidad?: number | null;
    unidadPresentacion?: string | null;
  }) => {
    const safeQuantity = Number(quantity || 0);
    const envaseLabel = (envase || '').trim();
    const hasCantidadPorEnvase = typeof cantidadPorEnvase === 'number' && Number.isFinite(cantidadPorEnvase);
    const hasPesoPorUnidad = typeof pesoTamanoPorUnidad === 'number' && Number.isFinite(pesoTamanoPorUnidad);
    const unitLabel = (unidadPresentacion || unit || '').trim();

    if (envaseLabel && hasPesoPorUnidad) {
      const envasesText = `${formatDecimal(safeQuantity)} ${formatEnvaseLabel(envaseLabel, safeQuantity)}`;
      const totalBase = safeQuantity * Number(pesoTamanoPorUnidad) * (hasCantidadPorEnvase ? Number(cantidadPorEnvase) : 1);
      const totalText = `${formatDecimal(totalBase)}${unitLabel ? ` ${unitLabel}` : ''}`.trim();
      return `${envasesText} - ${totalText}`;
    }

    if (!envaseLabel && hasCantidadPorEnvase && hasPesoPorUnidad) {
      const totalUnidades = safeQuantity * Number(cantidadPorEnvase);
      return `${formatDecimal(totalUnidades)} x ${formatDecimal(Number(pesoTamanoPorUnidad))}${unitLabel ? ` ${unitLabel}` : ''}`.trim();
    }

    if (!envaseLabel && hasCantidadPorEnvase) {
      const totalUnidades = safeQuantity * Number(cantidadPorEnvase);
      return `${formatDecimal(totalUnidades)} un`;
    }

    return `${formatDecimal(safeQuantity)}${unitLabel ? ` ${unitLabel}` : ''}`.trim();
  }, [formatDecimal, formatEnvaseLabel]);

  const formatProjectedStockLabel = useCallback(({
    quantity,
    unit,
    cantidadPorEnvase,
    pesoTamanoPorUnidad,
    unidadPresentacion,
  }: {
    quantity: number;
    unit?: string | null;
    cantidadPorEnvase?: number | null;
    pesoTamanoPorUnidad?: number | null;
    unidadPresentacion?: string | null;
  }) => {
    const safeQuantity = Number(quantity || 0);
    const hasCantidadPorEnvase = typeof cantidadPorEnvase === 'number' && Number.isFinite(cantidadPorEnvase);
    const hasPesoPorUnidad = typeof pesoTamanoPorUnidad === 'number' && Number.isFinite(pesoTamanoPorUnidad);
    const unitLabel = (unidadPresentacion || unit || '').trim();

    if (hasPesoPorUnidad) {
      const factor = hasCantidadPorEnvase ? Number(cantidadPorEnvase) : 1;
      const totalBase = safeQuantity * Number(pesoTamanoPorUnidad) * factor;
      return `${formatDecimal(totalBase)}${unitLabel ? ` ${unitLabel}` : ''}`.trim();
    }

    if (hasCantidadPorEnvase) {
      const totalUnits = safeQuantity * Number(cantidadPorEnvase);
      return `${formatDecimal(totalUnits)} un`;
    }

    return `${formatDecimal(safeQuantity)}${unitLabel ? ` ${unitLabel}` : ''}`.trim();
  }, [formatDecimal]);

  const formatEnvasesLabel = useCallback(({
    quantity,
    envase,
    unidadBase,
    cantidadPorEnvase,
    pesoTamanoPorUnidad,
    unidadPresentacion,
    unit,
  }: {
    quantity: number;
    envase?: string | null;
    unidadBase?: string | null;
    cantidadPorEnvase?: number | null;
    pesoTamanoPorUnidad?: number | null;
    unidadPresentacion?: string | null;
    unit?: string | null;
  }) => {
    const safeN = Math.max(0, Number(quantity || 0));
    const N = formatDecimal(safeN);
    const pluralizeEnvase = (label: string, n: number) => {
      if (n <= 1) return label.toLowerCase();
      const lower = label.toLowerCase();
      const lastChar = lower[lower.length - 1];
      return /[aeiouáéíóú]/.test(lastChar) ? `${lower}s` : `${lower}es`;
    };
    const envaseLabel = envase ? pluralizeEnvase(envase, safeN) : null;
    const hasCantidad = typeof cantidadPorEnvase === 'number' && Number.isFinite(cantidadPorEnvase) && cantidadPorEnvase > 1;
    const hasPeso = typeof pesoTamanoPorUnidad === 'number' && Number.isFinite(pesoTamanoPorUnidad);
    const unitLabel = (unidadPresentacion || unit || '').trim();

    const parts: string[] = [`${N}${envaseLabel ? ` ${envaseLabel}` : ''}`];
    if (hasCantidad) {
      const baseLabel = unidadBase ? ` ${pluralizeEnvase(unidadBase, Number(cantidadPorEnvase))}` : '';
      parts.push(`${formatDecimal(Number(cantidadPorEnvase))}${baseLabel}`);
    }
    if (hasPeso) parts.push(`${formatDecimal(Number(pesoTamanoPorUnidad))}${unitLabel ? ` ${unitLabel}` : ''}`);

    return parts.join(' de ');
  }, [formatDecimal]);

  const parseQuantityValue = (value: string) => {
    const parsed = Number(value.replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const formatQuantityValue = (value: number) => {
    const safe = Math.max(0, Math.round(value * 100) / 100);
    return Number.isInteger(safe) ? String(safe) : safe.toString();
  };

  const buildMovementDateTimeIso = (dateValue: string) => {
    const [year, month, day] = dateValue.split('-').map(Number);
    if (!year || !month || !day) return new Date().toISOString();

    const now = new Date();
    const movement = new Date(year, month - 1, day, now.getHours(), now.getMinutes(), now.getSeconds(), 0);
    return movement.toISOString();
  };

  const getTodayIsoDate = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const formatDateInputFromDateTime = (value?: string | null) => {
    const raw = String(value || '').trim();
    if (!raw) return getTodayIsoDate();
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) {
      const [datePart] = raw.split('T');
      return /^\d{4}-\d{2}-\d{2}$/.test(datePart) ? datePart : getTodayIsoDate();
    }
    const year = parsed.getFullYear();
    const month = String(parsed.getMonth() + 1).padStart(2, '0');
    const day = String(parsed.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const getMovementDelta = (type: QuickMovementType, movementQuantity: number) => {
    return type === 'IN' ? movementQuantity : -movementQuantity;
  };

  const formatDateForReason = (dateValue: string) => {
    const [year, month, day] = dateValue.split('-');
    if (!year || !month || !day) return dateValue;
    return `${day}/${month}/${year}`;
  };

  const normalizeText = useCallback((value?: string | null) => {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }, []);

  const parseDestinationDataFromReason = useCallback((reason?: string | null) => {
    const reasonText = String(reason || '');
    const destinationIdMatch = reasonText.match(/destinoid:\s*([0-9a-f-]{36})/i);
    const destinationNameMatch = reasonText.match(/destino:\s*([^|]+)/i);
    return {
      destinationId: destinationIdMatch?.[1]?.trim() || null,
      destinationName: destinationNameMatch?.[1]?.trim() || null,
    };
  }, []);

  const parseEmployeeFromReason = useCallback((reason?: string | null) => {
    const reasonText = String(reason || '');
    const regex = /empleado:\s*([^|]+)/i;
    const match = reasonText.match(regex);
    return match?.[1]?.trim() || null;
  }, []);

  const formatMovementType = useCallback((type: MovementType) => {
    if (type === 'IN') return 'Ingreso';
    if (type === 'OUT') return 'Egreso';
    return 'Ajuste';
  }, []);

  const formatMovementDate = useCallback((isoDate: string) => {
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) return '-';
    return new Intl.DateTimeFormat('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(date);
  }, []);

  const formatEmployeeName = useCallback((employee?: StockEmployeeOption | null) => {
    if (!employee) return '';
    const apellido = (employee.apellido || '').trim();
    const nombre = (employee.nombre || '').trim();
    if (apellido && nombre) return `${apellido} ${nombre}`;
    return apellido || nombre || 'Empleado';
  }, []);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [materialsRes, movementsRes, catalogRes, employeesRes, destinationMovementsRes, destinationsRes] = await Promise.all([
        (supabase as any).from('raw_materials').select('*').order('name', { ascending: true }),
        (supabase as any)
          .from('stock_movements')
          .select('id, material_id, type, quantity, reason, user_id, created_at, material:raw_materials(name, unit)')
          .order('created_at', { ascending: false })
          .limit(100),
        (supabase as any)
          .from('stock_parametros_catalogo')
          .select('*')
          .eq('activo', true)
          .order('producto', { ascending: true }),
        (supabase as any)
          .from('empleados')
          .select('id, nombre, apellido')
          .order('apellido', { ascending: true })
          .order('nombre', { ascending: true }),
        (supabase as any)
          .from('stock_movements')
          .select('material_id, type, quantity, reason')
          .ilike('reason', '%Destino:%'),
        (supabase as any)
          .from('stock_destinations')
          .select('*')
          .eq('activo', true)
          .order('nombre', { ascending: true }),
      ]);

      if (materialsRes.error) throw materialsRes.error;
      if (movementsRes.error) throw movementsRes.error;
      if (catalogRes.error) throw catalogRes.error;

      setMaterials((materialsRes.data || []) as RawMaterial[]);
      setMovements((movementsRes.data || []) as MovementRow[]);
      setCatalog((catalogRes.data || []) as StockParametroCatalogo[]);

      if (destinationsRes.error) {
        console.error('Error loading stock destinations:', destinationsRes.error);
        const fallbackDestinations = DEFAULT_STOCK_DESTINATIONS.map((nombre) => ({
          id: normalizeText(nombre) || nombre,
          nombre,
          activo: true,
          created_at: '',
          updated_at: '',
        }));
        setDestinations(fallbackDestinations as StockDestinationRow[]);
      } else {
        const destinationRows = (destinationsRes.data || []) as StockDestinationRow[];
        if (destinationRows.length > 0) {
          setDestinations(destinationRows);
        } else {
          const fallbackDestinations = DEFAULT_STOCK_DESTINATIONS.map((nombre) => ({
            id: normalizeText(nombre) || nombre,
            nombre,
            activo: true,
            created_at: '',
            updated_at: '',
          }));
          setDestinations(fallbackDestinations as StockDestinationRow[]);
        }
      }

      if (destinationMovementsRes.error) {
        console.error('Error loading destination stock summary:', destinationMovementsRes.error);
        setDestinationMovements([]);
      } else {
        setDestinationMovements((destinationMovementsRes.data || []) as DestinationMovementRow[]);
      }
      if (employeesRes.error) {
        console.error('Error loading employees for stock movement:', employeesRes.error);
        setEmployees([]);
      } else {
        setEmployees((employeesRes.data || []) as StockEmployeeOption[]);
      }
    } catch (error) {
      console.error('Error loading stock data:', error);
      showToast('No se pudo cargar stock.', 'error');
    } finally {
      setLoading(false);
    }
  }, [normalizeText, showToast]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);


  const movementCatalogMaterials = useMemo<MovementCatalogMaterial[]>(() => {
    const materialByCatalogId = new Map<string, RawMaterial>();
    materials.forEach((material) => {
      const catalogId = String(material.parametro_catalogo_id || '').trim();
      if (!catalogId || materialByCatalogId.has(catalogId)) return;
      materialByCatalogId.set(catalogId, material);
    });

    return catalog.map((entry) => {
      const linkedMaterial = materialByCatalogId.get(entry.id);
      const unitFromCatalog = String(entry.unidad_medida || 'un');
      return {
        catalog_id: entry.id,
        material_id: linkedMaterial?.id ?? null,
        name: linkedMaterial?.name || entry.producto,
        unidad_base: entry.unidad_base ?? null,
        unidad_transporte: entry.unidad_transporte ?? null,
        envase: linkedMaterial?.envase ?? entry.unidad_transporte ?? entry.unidad_base ?? null,
        cantidad_por_envase: linkedMaterial?.cantidad_por_envase ?? entry.unidades_por_transporte ?? entry.cantidad ?? null,
        peso_tamano_por_unidad: linkedMaterial?.peso_tamano_por_unidad ?? entry.peso_tamano ?? null,
        unidad_presentacion: linkedMaterial?.unidad_presentacion ?? unitFromCatalog,
        codigo_barras: entry.codigo_barras ?? null,
        foto_url: entry.foto_url ?? null,
        quantity: Number(linkedMaterial?.quantity || 0),
        unit: linkedMaterial?.unit || unitFromCatalog,
      };
    });
  }, [catalog, materials]);

  const stockSummary = useMemo(() => {
    const total = movementCatalogMaterials.length;
    const withStock = movementCatalogMaterials.filter((material) => Number(material.quantity || 0) > 0).length;
    const withoutStock = total - withStock;
    return { total, withStock, withoutStock };
  }, [movementCatalogMaterials]);

  const destinationById = useMemo(() => {
    const map = new Map<string, StockDestinationRow>();
    destinations.forEach((destination) => {
      map.set(destination.id, destination);
    });
    return map;
  }, [destinations]);

  const destinationIdByNormalizedName = useMemo(() => {
    const map = new Map<string, string>();
    destinations.forEach((destination) => {
      const normalizedName = normalizeText(destination.nombre);
      if (normalizedName) {
        map.set(normalizedName, destination.id);
      }
    });
    return map;
  }, [destinations, normalizeText]);

  const resolveMovementDestinationId = useCallback((reason?: string | null) => {
    const destinationData = parseDestinationDataFromReason(reason);
    if (destinationData.destinationId && destinationById.has(destinationData.destinationId)) {
      return destinationData.destinationId;
    }
    if (destinationData.destinationName) {
      const normalizedName = normalizeText(destinationData.destinationName);
      if (normalizedName && destinationIdByNormalizedName.has(normalizedName)) {
        return destinationIdByNormalizedName.get(normalizedName) || null;
      }
    }
    return null;
  }, [destinationById, destinationIdByNormalizedName, normalizeText, parseDestinationDataFromReason]);

  const resolveMovementDestinationName = useCallback((reason?: string | null) => {
    const destinationData = parseDestinationDataFromReason(reason);
    if (destinationData.destinationId && destinationById.has(destinationData.destinationId)) {
      return destinationById.get(destinationData.destinationId)?.nombre || null;
    }
    if (destinationData.destinationName) {
      const normalizedName = normalizeText(destinationData.destinationName);
      if (normalizedName && destinationIdByNormalizedName.has(normalizedName)) {
        const resolvedId = destinationIdByNormalizedName.get(normalizedName) || '';
        return destinationById.get(resolvedId)?.nombre || destinationData.destinationName;
      }
      return destinationData.destinationName;
    }
    return null;
  }, [destinationById, destinationIdByNormalizedName, normalizeText, parseDestinationDataFromReason]);

  const materialById = useMemo(() => {
    const map = new Map<string, MovementCatalogMaterial>();
    movementCatalogMaterials.forEach((material) => {
      if (!material.material_id) return;
      map.set(material.material_id, material);
    });
    return map;
  }, [movementCatalogMaterials]);

  const destinationMaterialBalances = useMemo(() => {
    const balances = new Map<string, Map<string, number>>();
    destinations.forEach((destination) => {
      balances.set(destination.id, new Map<string, number>());
    });

    destinationMovements.forEach((movement) => {
      const destinationId = resolveMovementDestinationId(movement.reason);
      if (!destinationId || !balances.has(destinationId)) return;
      const material = materialById.get(movement.material_id);
      if (!material) return;

      const quantity = Number(movement.quantity || 0);
      if (!Number.isFinite(quantity) || quantity <= 0) return;
      const delta = movement.type === 'OUT' ? quantity : movement.type === 'IN' ? -quantity : 0;
      if (!delta) return;

      const destinationBalance = balances.get(destinationId);
      if (!destinationBalance) return;
      const current = Number(destinationBalance.get(material.catalog_id) || 0);
      destinationBalance.set(material.catalog_id, current + delta);
    });

    return balances;
  }, [destinationMovements, destinations, materialById, resolveMovementDestinationId]);

  const destinationStockSummary = useMemo(() => {
    return destinations.map((destination) => {
      const destinationBalance = destinationMaterialBalances.get(destination.id);
      let total = 0;
      if (destinationBalance) {
        destinationBalance.forEach((value) => {
          if (value > 0) total += value;
        });
      }
      return {
        destinationId: destination.id,
        destinationName: destination.nombre,
        total: Math.max(0, total),
      };
    });
  }, [destinationMaterialBalances, destinations]);

  const destinationProductRows = useMemo(() => {
    const rows = new Map<string, DestinationMaterialRow[]>();
    destinations.forEach((destination) => {
      const destinationBalance = destinationMaterialBalances.get(destination.id);
      const products: DestinationMaterialRow[] = [];
      if (destinationBalance) {
        destinationBalance.forEach((value, catalogId) => {
          if (value <= 0) return;
          const material = movementCatalogMaterials.find((item) => item.catalog_id === catalogId);
          if (!material) return;
          products.push({
            catalogId: material.catalog_id,
            materialName: material.name,
            quantity: value,
            unit: material.unit,
            envase: material.envase,
            cantidadPorEnvase: material.cantidad_por_envase,
            pesoTamanoPorUnidad: material.peso_tamano_por_unidad,
            unidadPresentacion: material.unidad_presentacion,
          });
        });
      }
      products.sort((a, b) => a.materialName.localeCompare(b.materialName, 'es'));
      rows.set(destination.id, products);
    });
    return rows;
  }, [destinationMaterialBalances, destinations, movementCatalogMaterials]);

  const catalogStockWarnings = useMemo(() => {
    const warnings = new Map<string, string[]>();
    movementCatalogMaterials.forEach((material) => {
      const withoutStockInDestinations = destinations
        .filter((destination) => {
          const destinationBalance = destinationMaterialBalances.get(destination.id);
          const quantity = Number(destinationBalance?.get(material.catalog_id) || 0);
          return quantity <= 0;
        })
        .map((destination) => destination.nombre);
      warnings.set(material.catalog_id, withoutStockInDestinations);
    });
    return warnings;
  }, [destinationMaterialBalances, destinations, movementCatalogMaterials]);

  const envaseOptions = useMemo(() => {
    const values = new Set<string>();
    catalog.forEach((entry) => {
      const envase = String(entry.unidad_base || '').trim();
      if (envase) values.add(envase);
    });
    return Array.from(values).sort((a, b) => a.localeCompare(b, 'es'));
  }, [catalog]);

  const filteredMaterials = useMemo(() => {
    const term = search.trim().toLowerCase();
    let base = movementCatalogMaterials;

    if (stockFilter === 'WITH_STOCK') {
      base = base.filter((material) => Number(material.quantity || 0) > 0);
    } else if (stockFilter === 'WITHOUT_STOCK') {
      base = base.filter((material) => Number(material.quantity || 0) <= 0);
    }

    if (!term) return base;

    return base.filter((material) => {
      const presentation =
        formatStockPresentation({
          envase: material.envase,
          cantidad: material.cantidad_por_envase,
          pesoTamano: material.peso_tamano_por_unidad,
          unidad: material.unidad_presentacion,
        }) || '';
      return (
        material.name.toLowerCase().includes(term) ||
        presentation.toLowerCase().includes(term)
      );
    });
  }, [movementCatalogMaterials, search, stockFilter, formatStockPresentation]);

  const movementSelectableMaterials = useMemo(
    () =>
      movementType === 'OUT'
        ? movementCatalogMaterials.filter((material) => Number(material.quantity || 0) > 0)
        : movementCatalogMaterials,
    [movementCatalogMaterials, movementType]
  );

  const filteredMovementMaterials = useMemo(() => {
    const term = movementSearch.trim().toLowerCase();
    if (!term) {
      return [];
    }
    return movementSelectableMaterials.filter((material) => {
      const presentation =
        formatStockPresentation({
          envase: material.envase,
          cantidad: material.cantidad_por_envase,
          pesoTamano: material.peso_tamano_por_unidad,
          unidad: material.unidad_presentacion,
        }) || '';
      return (
        material.name.toLowerCase().includes(term) ||
        presentation.toLowerCase().includes(term)
      );
    });
  }, [movementSelectableMaterials, movementSearch, formatStockPresentation]);

  const selectedMaterial = useMemo(
    () => movementCatalogMaterials.find((m) => m.catalog_id === selectedMaterialId) || null,
    [movementCatalogMaterials, selectedMaterialId]
  );

  const selectedMovementEmployee = useMemo(
    () => employees.find((employee) => employee.id === movementEmployeeId) || null,
    [employees, movementEmployeeId]
  );

  const selectedMovementDestination = useMemo(
    () => destinations.find((destination) => destination.id === movementDestinationId) || null,
    [destinations, movementDestinationId]
  );
  const editingMovement = useMemo(
    () => movements.find((movement) => movement.id === editingMovementId) || null,
    [editingMovementId, movements]
  );

  const filteredMovementEmployees = useMemo(() => {
    const term = movementEmployeeSearch.trim().toLowerCase();
    if (!term) return [];
    const base = employees.filter((employee) => formatEmployeeName(employee).toLowerCase().includes(term));
    return base.slice(0, 5);
  }, [employees, movementEmployeeSearch, formatEmployeeName]);

  const defaultIngresoEmployee = useMemo(() => {
    return (
      employees.find((employee) => normalizeText(formatEmployeeName(employee)) === 'villagra luis') ||
      employees.find((employee) => {
        const normalized = normalizeText(`${employee.apellido || ''} ${employee.nombre || ''}`);
        return normalized.includes('villagra') && normalized.includes('luis');
      }) ||
      null
    );
  }, [employees, formatEmployeeName, normalizeText]);

  const resolveMovementEmployeeId = useCallback((movement: MovementRow) => {
    const movementUserId = String(movement.user_id || '').trim();
    if (movementUserId && employees.some((employee) => employee.id === movementUserId)) {
      return movementUserId;
    }

    const employeeLabel = parseEmployeeFromReason(movement.reason);
    const normalizedLabel = normalizeText(employeeLabel || '');
    if (!normalizedLabel) return '';

    const exactMatch = employees.find(
      (employee) => normalizeText(formatEmployeeName(employee)) === normalizedLabel
    );
    if (exactMatch?.id) return exactMatch.id;

    const flexibleMatch = employees.find((employee) => {
      const normalizedEmployee = normalizeText(formatEmployeeName(employee));
      return normalizedEmployee.includes(normalizedLabel) || normalizedLabel.includes(normalizedEmployee);
    });
    return flexibleMatch?.id || '';
  }, [employees, formatEmployeeName, normalizeText, parseEmployeeFromReason]);

  const handleMovementEmployeeSearchChange = (value: string) => {
    setMovementEmployeeSearch(value);
    const normalized = value.trim().toLowerCase();
    if (!normalized) {
      setMovementEmployeeId('');
      return;
    }
    const exact = employees.find((employee) => formatEmployeeName(employee).toLowerCase() === normalized);
    setMovementEmployeeId(exact ? exact.id : '');
  };

  const pickMovementEmployee = (employee: StockEmployeeOption) => {
    setMovementEmployeeId(employee.id);
    setMovementEmployeeSearch(formatEmployeeName(employee));
  };

  const handleMovementSearchChange = (value: string) => {
    setMovementSearch(value);
    const normalized = value.trim().toLowerCase();
    if (!normalized) {
      setSelectedMaterialId('');
      return;
    }
    const exact = movementSelectableMaterials.find((material) => material.name.toLowerCase() === normalized);
    setSelectedMaterialId(exact ? exact.catalog_id : '');
  };

  const pickMovementMaterial = (material: MovementCatalogMaterial) => {
    setSelectedMaterialId(material.catalog_id);
    setMovementSearch(material.name);
  };

  const handleBarcodeScan = (code: string) => {
    const trimmed = code.trim();
    if (!trimmed) return;
    const match = movementSelectableMaterials.find(
      (m) => m.codigo_barras && m.codigo_barras === trimmed
    );
    if (match) {
      pickMovementMaterial(match);
      showToast(`${match.name} seleccionado.`, 'success');
    } else {
      showToast('No se encontro materia prima con ese codigo de barras.', 'error');
    }
    setBarcodeInput('');
  };

  const isMovementSetupComplete = !!movementDate && !!movementEmployeeId;

  const projectedStockState = useMemo(() => {
    if (!selectedMaterial || !movementType) return null;

    const currentQuantity = Number(selectedMaterial.quantity || 0);
    const movementQuantity = parseQuantityValue(quantity);
    const safeMovementQuantity = Number.isFinite(movementQuantity) ? Math.max(0, movementQuantity) : 0;
    const rawProjectedQuantity =
      movementType === 'OUT'
        ? currentQuantity - safeMovementQuantity
        : currentQuantity + safeMovementQuantity;

    return {
      isNegative: movementType === 'OUT' && rawProjectedQuantity < 0,
      displayQuantity: Math.max(0, rawProjectedQuantity),
    };
  }, [movementType, quantity, selectedMaterial]);

  const projectedDestinationState = useMemo(() => {
    if (!selectedMaterial || movementType !== 'OUT' || !movementDestinationId) return null;
    const currentDestinationBalance = Number(
      destinationMaterialBalances.get(movementDestinationId)?.get(selectedMaterial.catalog_id) || 0
    );
    const movementQuantity = parseQuantityValue(quantity);
    const safeMovementQuantity = Number.isFinite(movementQuantity) ? Math.max(0, movementQuantity) : 0;
    const nombre = selectedMovementDestination?.nombre || '';
    const normalized = nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const labelMap: Record<string, string> = {
      sangucheria: 'la sanguchería',
      pasteleria: 'la pastelería',
      cantina: 'la cantina',
    };
    const destinationLabel = labelMap[normalized] ?? nombre;
    return {
      currentQuantity: Math.max(0, currentDestinationBalance),
      projectedQuantity: Math.max(0, currentDestinationBalance + safeMovementQuantity),
      destinationName: nombre,
      destinationLabel,
    };
  }, [movementType, quantity, selectedMaterial, movementDestinationId, destinationMaterialBalances, selectedMovementDestination]);

  const openMovementModal = (type: QuickMovementType, preselectedCatalogId?: string) => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');

    setEditingMovementId(null);
    setMovementType(type);
    setSelectedMaterialId(preselectedCatalogId || '');
    setMovementSearch('');
    setBarcodeInput('');
    setQuantity('');
    setMovementDate(`${year}-${month}-${day}`);
    const defaultEmployee = defaultIngresoEmployee;
    setMovementEmployeeId(defaultEmployee?.id || '');
    setMovementEmployeeSearch(defaultEmployee ? formatEmployeeName(defaultEmployee) : '');
    setMovementDestinationId('');
    setModalStep(preselectedCatalogId ? 1 : 1);
    setShowMovementModal(true);
  };

  const startMovementEdit = (movement: MovementRow) => {
    if (movement.type !== 'IN' && movement.type !== 'OUT') {
      showToast('Solo se pueden editar ingresos o egresos manuales.', 'error');
      return;
    }

    const catalogMaterial = movementCatalogMaterials.find(
      (material) => material.material_id === movement.material_id
    );
    if (!catalogMaterial) {
      showToast('No se encontro la materia prima en el catalogo para editar este movimiento.', 'error');
      return;
    }

    const employeeId = resolveMovementEmployeeId(movement);
    const employeeFromId = employeeId
      ? employees.find((employee) => employee.id === employeeId) || null
      : null;
    const destinationId =
      movement.type === 'OUT'
        ? resolveMovementDestinationId(movement.reason) || ''
        : '';

    setEditingMovementId(movement.id);
    setMovementType(movement.type);
    setSelectedMaterialId(catalogMaterial.catalog_id);
    setMovementSearch(catalogMaterial.name);
    setBarcodeInput('');
    setQuantity(formatQuantityValue(Number(movement.quantity || 0)));
    setMovementDate(formatDateInputFromDateTime(movement.created_at));
    setMovementEmployeeId(employeeId || '');
    setMovementEmployeeSearch(
      employeeFromId
        ? formatEmployeeName(employeeFromId)
        : parseEmployeeFromReason(movement.reason) || ''
    );
    setMovementDestinationId(destinationId);
    setModalStep(1);
    setShowMovementModal(true);
  };

  const movementDeleteMessage = useMemo(() => {
    if (!movementToDelete) return '';
    const movementTypeLabel = formatMovementType(movementToDelete.type).toLowerCase();
    const qty = `${formatDecimal(Number(movementToDelete.quantity || 0))}${movementToDelete.material?.unit ? ` ${movementToDelete.material.unit}` : ''}`;
    const materialName = movementToDelete.material?.name || 'materia prima';
    const destinationName =
      movementToDelete.type === 'OUT'
        ? resolveMovementDestinationName(movementToDelete.reason) || '-'
        : 'Depósito';
    return `¿Estás seguro de eliminar el ${movementTypeLabel} de ${qty} de ${materialName} a ${destinationName}? Esta acción actualizará el stock.`;
  }, [movementToDelete, formatMovementType, formatDecimal, resolveMovementDestinationName]);

  const requestDeleteMovement = (movement: MovementRow) => {
    if (movement.type !== 'IN' && movement.type !== 'OUT') {
      showToast('Solo se pueden eliminar ingresos o egresos manuales.', 'error');
      return;
    }
    setMovementToDelete(movement);
  };

  const deleteMovement = async () => {
    const movement = movementToDelete;
    if (!movement) return;

    const material = materials.find((row) => row.id === movement.material_id);
    if (!material) {
      showToast('No se encontro la materia prima para revertir el stock.', 'error');
      return;
    }

    const currentQuantity = Number(material.quantity || 0);
    const movementQuantity = Number(movement.quantity || 0);
    const newQuantity =
      movement.type === 'IN'
        ? currentQuantity - movementQuantity
        : currentQuantity + movementQuantity;

    if (!Number.isFinite(newQuantity) || newQuantity < 0) {
      showToast('No se puede eliminar: la operacion dejaria stock negativo.', 'error');
      return;
    }

    setMovementActionId(movement.id);
    try {
      const { error: updateError } = await (supabase as any)
        .from('raw_materials')
        .update({ quantity: newQuantity })
        .eq('id', movement.material_id);
      if (updateError) throw updateError;

      const { error: deleteError } = await (supabase as any)
        .from('stock_movements')
        .delete()
        .eq('id', movement.id);

      if (deleteError) {
        await (supabase as any)
          .from('raw_materials')
          .update({ quantity: currentQuantity })
          .eq('id', movement.material_id);
        throw deleteError;
      }

      if (editingMovementId === movement.id) {
        setShowMovementModal(false);
        setMovementType(null);
        setEditingMovementId(null);
      }

      showToast('Movimiento eliminado correctamente.', 'success');
      await fetchData();
    } catch (error) {
      console.error('Error deleting stock movement:', error);
      showToast('No se pudo eliminar el movimiento.', 'error');
    } finally {
      setMovementActionId(null);
      setMovementToDelete(null);
    }
  };

  useEffect(() => {
    if (!showMovementModal) return;
    if (movementEmployeeId) return;
    if (!defaultIngresoEmployee) return;
    setMovementEmployeeId(defaultIngresoEmployee.id);
    setMovementEmployeeSearch(formatEmployeeName(defaultIngresoEmployee));
  }, [
    defaultIngresoEmployee,
    formatEmployeeName,
    movementEmployeeId,
    showMovementModal,
  ]);

  const closeMovementModal = () => {
    if (saving) return;
    setShowMovementModal(false);
    setMovementType(null);
    setEditingMovementId(null);
  };

  const adjustMovementQuantity = (step: number, direction: 1 | -1) => {
    const current = parseQuantityValue(quantity);
    let next = current + step * direction;
    if (movementType === 'OUT' && selectedMaterial) {
      next = Math.min(next, Number(selectedMaterial.quantity || 0));
    }
    setQuantity(formatQuantityValue(next));
  };

  const submitMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movementType) return;

    const selectedCatalogMaterial = selectedMaterial;
    const qty = parseQuantityValue(quantity);
    const isEditingMovement = Boolean(editingMovementId);

    if (!selectedCatalogMaterial) {
      showToast('Selecciona una materia prima.', 'error');
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      showToast('Ingresa una cantidad válida.', 'error');
      return;
    }
    if (!movementDate) {
      showToast('Selecciona la fecha del movimiento.', 'error');
      return;
    }
    if (!movementEmployeeId) {
      showToast('Selecciona el empleado que realiza el movimiento.', 'error');
      return;
    }
    if (!selectedMovementEmployee) {
      showToast('El empleado seleccionado no es valido.', 'error');
      return;
    }
    if (movementType === 'OUT') {
      if (!movementDestinationId) {
        showToast('Selecciona el destino del egreso.', 'error');
        return;
      }
      if (!selectedMovementDestination) {
        showToast('El destino seleccionado no es valido.', 'error');
        return;
      }
    }

    let targetMaterialId = selectedCatalogMaterial.material_id;
    let currentQuantity = Number(selectedCatalogMaterial.quantity || 0);

    setSaving(true);
    try {
      if (!targetMaterialId) {
        const { data: existingRows, error: existingError } = await (supabase as any)
          .from('raw_materials')
          .select('id, quantity')
          .eq('parametro_catalogo_id', selectedCatalogMaterial.catalog_id)
          .order('created_at', { ascending: true })
          .limit(1);
        if (existingError) throw existingError;

        const existingMaterial = (existingRows || [])[0];
        if (existingMaterial?.id) {
          targetMaterialId = String(existingMaterial.id);
          currentQuantity = Number(existingMaterial.quantity || 0);
        } else {
          const { data: createdMaterial, error: createMaterialError } = await (supabase as any)
            .from('raw_materials')
            .insert([{
              parametro_catalogo_id: selectedCatalogMaterial.catalog_id,
              name: selectedCatalogMaterial.name,
              unit: selectedCatalogMaterial.unit || 'un',
              quantity: 0,
              min_stock: 0,
              cost: 0,
            }])
            .select('id, quantity')
            .single();
          if (createMaterialError) throw createMaterialError;
          targetMaterialId = String(createdMaterial.id);
          currentQuantity = Number(createdMaterial.quantity || 0);
        }
      }

      const reasonText =
        movementType === 'IN'
          ? `Ingreso manual | Empleado: ${formatEmployeeName(selectedMovementEmployee)} | Fecha: ${formatDateForReason(movementDate)}`
          : `Egreso manual | Destino: ${selectedMovementDestination?.nombre || '-'} | DestinoId: ${selectedMovementDestination?.id || '-'} | Empleado: ${formatEmployeeName(selectedMovementEmployee)} | Fecha: ${formatDateForReason(movementDate)}`;
      const createdAtValue = buildMovementDateTimeIso(movementDate);

      if (isEditingMovement) {
        if (!editingMovement) {
          showToast('No se encontro el movimiento a editar. Recarga la pantalla e intenta nuevamente.', 'error');
          return;
        }

        if (editingMovement.type !== 'IN' && editingMovement.type !== 'OUT') {
          showToast('Solo se pueden editar ingresos o egresos manuales.', 'error');
          return;
        }

        const oldMovementType = editingMovement.type;
        const oldMovementQty = Number(editingMovement.quantity || 0);
        const oldMaterialId = String(editingMovement.material_id || '').trim();

        if (!oldMaterialId) {
          showToast('No se pudo resolver el material original del movimiento.', 'error');
          return;
        }

        const targetMaterialCurrentQty = Number(
          materials.find((material) => material.id === targetMaterialId)?.quantity ?? currentQuantity
        );
        if (!Number.isFinite(targetMaterialCurrentQty)) {
          showToast('No se pudo calcular el stock actual del material.', 'error');
          return;
        }

        const nextRawMaterialUpdates = new Map<string, number>();

        if (oldMaterialId === targetMaterialId) {
          const nextQuantity =
            targetMaterialCurrentQty -
            getMovementDelta(oldMovementType, oldMovementQty) +
            getMovementDelta(movementType, qty);

          if (!Number.isFinite(nextQuantity) || nextQuantity < 0) {
            showToast('No hay stock suficiente para guardar los cambios del movimiento.', 'error');
            return;
          }

          nextRawMaterialUpdates.set(targetMaterialId, nextQuantity);
        } else {
          const { data: oldMaterialRow, error: oldMaterialError } = await (supabase as any)
            .from('raw_materials')
            .select('id, quantity')
            .eq('id', oldMaterialId)
            .single();
          if (oldMaterialError) throw oldMaterialError;

          const oldMaterialCurrentQty = Number(oldMaterialRow?.quantity || 0);
          const oldMaterialNextQty = oldMaterialCurrentQty - getMovementDelta(oldMovementType, oldMovementQty);
          const targetMaterialNextQty = targetMaterialCurrentQty + getMovementDelta(movementType, qty);

          if (!Number.isFinite(oldMaterialNextQty) || oldMaterialNextQty < 0) {
            showToast('No se puede editar: quedaria stock negativo en el material original.', 'error');
            return;
          }
          if (!Number.isFinite(targetMaterialNextQty) || targetMaterialNextQty < 0) {
            showToast('No hay stock suficiente para ese egreso.', 'error');
            return;
          }

          nextRawMaterialUpdates.set(oldMaterialId, oldMaterialNextQty);
          nextRawMaterialUpdates.set(targetMaterialId, targetMaterialNextQty);
        }

        const { error: updateMovementError } = await (supabase as any)
          .from('stock_movements')
          .update({
            material_id: targetMaterialId,
            type: movementType,
            quantity: qty,
            reason: reasonText,
            user_id: movementEmployeeId || userName || null,
            created_at: createdAtValue,
          })
          .eq('id', editingMovement.id);
        if (updateMovementError) throw updateMovementError;

        for (const [materialId, nextQuantity] of nextRawMaterialUpdates.entries()) {
          const { error: updateError } = await (supabase as any)
            .from('raw_materials')
            .update({ quantity: nextQuantity })
            .eq('id', materialId);
          if (updateError) throw updateError;
        }

        playSuccessSound(movementType);
        showToast('Movimiento actualizado correctamente.', 'success');
      } else {
        if (movementType === 'OUT' && qty > currentQuantity) {
          showToast('No hay stock suficiente para ese egreso.', 'error');
          return;
        }

        const newQuantity =
          movementType === 'IN'
            ? currentQuantity + qty
            : currentQuantity - qty;

        const { error: movementError } = await (supabase as any).from('stock_movements').insert([
          {
            material_id: targetMaterialId,
            type: movementType,
            quantity: qty,
            reason: reasonText,
            user_id: movementEmployeeId || userName || null,
            created_at: createdAtValue,
          },
        ]);
        if (movementError) throw movementError;

        const { error: updateError } = await (supabase as any)
          .from('raw_materials')
          .update({ quantity: newQuantity })
          .eq('id', targetMaterialId);
        if (updateError) throw updateError;

        playSuccessSound(movementType);
        showToast(
          movementType === 'IN' ? 'Ingreso registrado correctamente.' : 'Egreso registrado correctamente.',
          'success'
        );
      }

      closeMovementModal();
      await fetchData();
    } catch (error) {
      console.error('Error saving stock movement:', error);
      showToast(isEditingMovement ? 'No se pudo actualizar el movimiento.' : 'No se pudo registrar el movimiento.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const parseOptionalDecimal = (value: string) => {
    const trimmed = value.trim().replace(',', '.');
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return null;
    return parsed;
  };

  const buildUnitFlags = (unidad: StockUnidadMedida) => {
    return {
      flag_litros: unidad === 'l',
      flag_mililitros: unidad === 'ml',
      flag_kilos: unidad === 'kg',
      flag_gramos: unidad === 'g',
    };
  };

  const resetCatalogDraft = () => {
    setShowCatalogModal(false);
    setCatalogDraftMode('CREATE');
    setCatalogDraftId('');
    setCatalogDraftName('');
    setCatalogDraftEnvase('');
    setCatalogDraftUnidadTransporte('');
    setCatalogDraftCantidad('');
    setCatalogDraftPesoTamano('');
    setCatalogDraftUnidad('un');
    setCatalogDraftCodigoBarras('');
    setCatalogDraftFotoUrl('');
    setCatalogDraftFotoFile(null);
  };

  const startCatalogEdit = (entry: StockParametroCatalogo) => {
    setCatalogDraftMode('EDIT');
    setCatalogDraftId(entry.id);
    setCatalogDraftName(entry.producto || '');
    setCatalogDraftEnvase(entry.unidad_base || '');
    setCatalogDraftUnidadTransporte(entry.unidad_transporte || '');
    setCatalogDraftCantidad(
      entry.unidades_por_transporte !== null && entry.unidades_por_transporte !== undefined
        ? String(entry.unidades_por_transporte)
        : entry.cantidad !== null && entry.cantidad !== undefined
          ? String(entry.cantidad)
          : ''
    );
    setCatalogDraftPesoTamano(entry.peso_tamano !== null && entry.peso_tamano !== undefined ? String(entry.peso_tamano) : '');
    setCatalogDraftUnidad(entry.unidad_medida || 'un');
    setCatalogDraftCodigoBarras(entry.codigo_barras || '');
    setCatalogDraftFotoUrl(entry.foto_url || '');
    setCatalogDraftFotoFile(null);
    setShowCatalogModal(true);
  };

  const saveCatalogDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageStockConfig) return;

    const producto = catalogDraftName.trim();
    if (!producto) {
      showToast('Ingresa el nombre del producto.', 'error');
      return;
    }

    const cantidad = parseOptionalDecimal(catalogDraftCantidad);
    if (catalogDraftCantidad.trim() && (cantidad === null || cantidad < 0)) {
      showToast('Cantidad por envase invalida.', 'error');
      return;
    }

    const pesoTamano = parseOptionalDecimal(catalogDraftPesoTamano);
    if (catalogDraftPesoTamano.trim() && (pesoTamano === null || pesoTamano < 0)) {
      showToast('Peso/tamano invalido.', 'error');
      return;
    }

    setSavingCatalogDraft(true);
    let fotoUrlFinal = catalogDraftFotoUrl || null;
    if (catalogDraftFotoFile) {
      const fileExt = catalogDraftFotoFile.name.split('.').pop() ?? 'jpg';
      const filePath = `producto_${Date.now()}.${fileExt}`;
      const { error: uploadError } = await supabase.storage
        .from('stock-catalogo-fotos')
        .upload(filePath, catalogDraftFotoFile, { upsert: true });
      if (uploadError) {
        showToast('No se pudo subir la foto.', 'error');
        setSavingCatalogDraft(false);
        return;
      }
      const { data: urlData } = supabase.storage.from('stock-catalogo-fotos').getPublicUrl(filePath);
      fotoUrlFinal = urlData.publicUrl;
    }

    const unidadTransporte = catalogDraftUnidadTransporte.trim() || null;
    const unidadBase = catalogDraftEnvase.trim() || null;
    const payload = {
      producto,
      unidad_base: unidadBase,
      unidad_transporte: unidadTransporte,
      unidades_por_transporte: cantidad ? Number(cantidad) : null,
      cantidad,
      peso_tamano: pesoTamano,
      unidad_medida: catalogDraftUnidad,
      codigo_barras: catalogDraftCodigoBarras.trim() || null,
      foto_url: fotoUrlFinal,
      ...buildUnitFlags(catalogDraftUnidad),
    };

    try {
      if (catalogDraftMode === 'CREATE') {
        const { error } = await (supabase as any)
          .from('stock_parametros_catalogo')
          .insert([
            {
              ...payload,
              activo: true,
              source_file: 'Carga manual',
            },
          ]);
        if (error) throw error;
        showToast('Producto agregado al catalogo.', 'success');
      } else {
        const { error } = await (supabase as any)
          .from('stock_parametros_catalogo')
          .update(payload)
          .eq('id', catalogDraftId);
        if (error) throw error;
        showToast('Producto de catalogo actualizado.', 'success');
      }

      resetCatalogDraft();
      await fetchData();
    } catch (error) {
      console.error('Error saving catalog product:', error);
      showToast('No se pudo guardar el producto del catalogo.', 'error');
    } finally {
      setSavingCatalogDraft(false);
    }
  };

  const disableCatalogProduct = async (entry: StockParametroCatalogo) => {
    if (!canManageStockConfig) return;
    const confirmed = window.confirm(`Quitar "${entry.producto}" del catalogo activo?`);
    if (!confirmed) return;

    try {
      const { error } = await (supabase as any)
        .from('stock_parametros_catalogo')
        .update({ activo: false })
        .eq('id', entry.id);
      if (error) throw error;
      showToast('Producto removido del catalogo activo.', 'success');
      if (catalogDraftId === entry.id) {
        resetCatalogDraft();
      }
      await fetchData();
    } catch (error) {
      console.error('Error removing catalog product:', error);
      showToast('No se pudo quitar el producto.', 'error');
    }
  };

  const saveBarcodeAssign = async () => {
    if (!barcodeAssignEntryId) return;
    const code = barcodeAssignValue.trim();
    if (!code) {
      showToast('Escanea o ingresa el codigo de barras.', 'error');
      return;
    }
    setSavingBarcodeAssign(true);
    try {
      const { error } = await (supabase as any)
        .from('stock_parametros_catalogo')
        .update({ codigo_barras: code })
        .eq('id', barcodeAssignEntryId);
      if (error) throw error;
      showToast('Codigo de barras asignado.', 'success');
      setBarcodeAssignEntryId(null);
      setBarcodeAssignValue('');
      await fetchData();
    } catch (error) {
      console.error('Error assigning barcode:', error);
      showToast('No se pudo guardar el codigo.', 'error');
    } finally {
      setSavingBarcodeAssign(false);
    }
  };

  const createDestination = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageStockConfig) return;
    const nombre = destinationDraftName.trim();
    if (!nombre) {
      showToast('Ingresa el nombre del destino.', 'error');
      return;
    }

    setSavingDestination(true);
    try {
      const { error } = await (supabase as any).from('stock_destinations').insert([{ nombre }]);
      if (error) throw error;
      setDestinationDraftName('');
      showToast('Destino agregado.', 'success');
      await fetchData();
    } catch (error) {
      console.error('Error creating stock destination:', error);
      showToast('No se pudo agregar el destino.', 'error');
    } finally {
      setSavingDestination(false);
    }
  };

  const startDestinationEdit = (destination: StockDestinationRow) => {
    setDestinationEditId(destination.id);
    setDestinationEditName(destination.nombre);
  };

  const cancelDestinationEdit = () => {
    setDestinationEditId('');
    setDestinationEditName('');
  };

  const saveDestinationEdit = async (destinationId: string) => {
    if (!canManageStockConfig) return;
    const nombre = destinationEditName.trim();
    if (!nombre) {
      showToast('Ingresa un nombre valido para el destino.', 'error');
      return;
    }
    setSavingDestination(true);
    try {
      const { error } = await (supabase as any)
        .from('stock_destinations')
        .update({ nombre })
        .eq('id', destinationId);
      if (error) throw error;
      showToast('Destino actualizado.', 'success');
      cancelDestinationEdit();
      await fetchData();
    } catch (error) {
      console.error('Error updating stock destination:', error);
      showToast('No se pudo actualizar el destino.', 'error');
    } finally {
      setSavingDestination(false);
    }
  };

  const disableDestination = async (destination: StockDestinationRow) => {
    if (!canManageStockConfig) return;
    const confirmed = window.confirm(`Quitar destino "${destination.nombre}"?`);
    if (!confirmed) return;

    setSavingDestination(true);
    try {
      const { error } = await (supabase as any)
        .from('stock_destinations')
        .update({ activo: false })
        .eq('id', destination.id);
      if (error) throw error;
      showToast('Destino quitado.', 'success');
      if (movementDestinationId === destination.id) {
        setMovementDestinationId('');
      }
      if (destinationEditId === destination.id) {
        cancelDestinationEdit();
      }
      await fetchData();
    } catch (error) {
      console.error('Error removing stock destination:', error);
      showToast('No se pudo quitar el destino.', 'error');
    } finally {
      setSavingDestination(false);
    }
  };

  return (
    <div className="app-module module-stock mx-auto w-full max-w-screen-2xl space-y-5 text-slate-900 dark:text-white [&_section]:shadow-md">
      <ToastContainer />
        {isTabletMode && (
          <div className="fixed right-4 top-4 z-40 flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
              aria-label="Cambiar tema"
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-500" />}
            </button>
            <a
              href="/stock"
              className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <X className="h-3.5 w-3.5" />
              Salir de vista de tablet
            </a>
          </div>
        )}

        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Package className="h-5 w-5 text-primary dark:text-dark-accent" />
              <h1 className="text-2xl font-black text-slate-900 dark:text-white sm:text-3xl">Stock</h1>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Ingreso y egreso de materia prima.
            </p>
          </div>
          {!isTabletMode && (
            <a
              href="/stock?tablet=true"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Tablet className="h-4 w-4" />
              Vista de tablet
            </a>
          )}
        </header>

        <section className="grid gap-4 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => openMovementModal('IN')}
            className="group flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-3xl border-[3px] border-emerald-500 bg-emerald-50 text-emerald-900 shadow-lg transition active:scale-[0.98] active:bg-emerald-200 hover:bg-emerald-100 dark:border-emerald-500 dark:bg-emerald-950 dark:text-emerald-200 dark:hover:bg-emerald-900"
          >
            <ArrowDownLeft className="h-10 w-10 stroke-[2.5]" />
            <span className="text-3xl font-black tracking-wider">INGRESO</span>
            <span className="text-xs font-semibold uppercase tracking-widest opacity-60">Registrar entrada</span>
          </button>
          <button
            type="button"
            onClick={() => openMovementModal('OUT')}
            className="group flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-3xl border-[3px] border-rose-500 bg-rose-50 text-rose-900 shadow-lg transition active:scale-[0.98] active:bg-rose-200 hover:bg-rose-100 dark:border-rose-500 dark:bg-rose-950 dark:text-rose-200 dark:hover:bg-rose-900"
          >
            <ArrowUpRight className="h-10 w-10 stroke-[2.5]" />
            <span className="text-3xl font-black tracking-wider">EGRESO</span>
            <span className="text-xs font-semibold uppercase tracking-widest opacity-60">Registrar salida</span>
          </button>
        </section>

        <section className="w-full rounded-2xl border-2 border-slate-300 bg-white p-2 shadow-md dark:border-slate-600 dark:bg-slate-900">
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { id: 'RESUMEN' as const, label: 'Resumen' },
              { id: 'MOVIMIENTOS' as const, label: 'Movimientos' },
              { id: 'DESTINOS' as const, label: 'Destinos' },
              { id: 'CATALOGO' as const, label: 'Catálogo' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveMainTab(tab.id)}
                className={`min-h-[64px] rounded-xl text-base font-black uppercase tracking-wider transition ${
                  activeMainTab === tab.id
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </section>

        {activeMainTab === 'RESUMEN' && (
        <>
        <section className="flex flex-col rounded-xl border-2 border-slate-300 bg-white p-4 shadow-md dark:border-slate-600 dark:bg-slate-900">
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-slate-600 dark:text-slate-300">
            STOCK POR DESTINO
          </p>
          {destinationStockSummary.length === 0 ? (
            <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              NO HAY DESTINOS ACTIVOS.
            </div>
          ) : (
            <div className="mt-3 grid flex-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" style={{ gridAutoRows: '1fr' }}>
              {destinationStockSummary.map((destinationSummary) => {
                const products = destinationProductRows.get(destinationSummary.destinationId) || [];
                return (
                  <div
                    key={destinationSummary.destinationId}
                    className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4 dark:border-slate-700 dark:bg-slate-800/50"
                  >
                    {/* Vista normal */}
                    <div className="flex h-full flex-col items-center justify-center gap-3 transition-opacity duration-200 group-hover:opacity-20">
                      <p className="text-lg font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                        {destinationSummary.destinationName.toUpperCase()}
                      </p>
                      <p className="text-8xl font-black leading-none text-slate-900 dark:text-white">
                        {formatDecimal(destinationSummary.total)}
                      </p>
                      <p className="text-sm font-bold uppercase tracking-widest text-slate-400">ÍTEMS EN STOCK</p>
                    </div>
                    {/* Vista hover: lista de productos */}
                    <div className="absolute inset-0 flex flex-col overflow-y-auto rounded-2xl bg-[#c77a1f]/85 p-4 opacity-0 transition-opacity duration-200 group-hover:opacity-100 dark:bg-slate-700/85">
                      <p className="mb-2 text-xs font-black uppercase tracking-widest text-white/70">
                        {destinationSummary.destinationName.toUpperCase()}
                      </p>
                      {products.length === 0 ? (
                        <p className="text-xs font-bold uppercase text-white/50">SIN STOCK</p>
                      ) : (
                        <ul className="space-y-1.5">
                          {products.map((product) => (
                            <li key={product.catalogId} className="flex items-baseline justify-between gap-2">
                              <span className="text-xs font-bold uppercase text-white/80">{product.materialName.toUpperCase()}</span>
                              <span className="shrink-0 text-sm font-black text-white">
                                {formatDecimal(product.quantity)}{product.unit ? ` ${product.unit}` : ''}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
        </>
        )}

        {activeMainTab === 'MOVIMIENTOS' && (
        <section className="rounded-xl border-2 border-slate-300 bg-white p-4 shadow-md dark:border-slate-600 dark:bg-slate-900">
          <h2 className="text-sm font-black uppercase tracking-[0.14em] text-slate-700 dark:text-slate-200">Movimientos</h2>
          {movements.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">Todavia no hay movimientos registrados.</p>
          ) : (
            <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/60">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold text-slate-600 dark:text-slate-300">Fecha</th>
                    <th className="px-3 py-2 text-left font-semibold text-slate-600 dark:text-slate-300">Tipo de movimiento</th>
                    <th className="px-3 py-2 text-left font-semibold text-slate-600 dark:text-slate-300">Cantidad</th>
                    <th className="px-3 py-2 text-left font-semibold text-slate-600 dark:text-slate-300">Materia prima</th>
                    <th className="px-3 py-2 text-left font-semibold text-slate-600 dark:text-slate-300">Destino</th>
                    <th className="px-3 py-2 text-left font-semibold text-slate-600 dark:text-slate-300">Empleado</th>
                    <th className="px-3 py-2 text-left font-semibold text-slate-600 dark:text-slate-300">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.map((movement) => {
                    const destination = resolveMovementDestinationName(movement.reason);
                    const employeeFromUserId = movement.user_id
                      ? employees.find((employee) => employee.id === movement.user_id) || null
                      : null;
                    const employee = employeeFromUserId
                      ? formatEmployeeName(employeeFromUserId)
                      : parseEmployeeFromReason(movement.reason);
                    const qty = `${formatDecimal(Number(movement.quantity || 0))}${movement.material?.unit ? ` ${movement.material.unit}` : ''}`;
                    const canEditOrDelete = movement.type === 'IN' || movement.type === 'OUT';
                    const isActionRunning = movementActionId === movement.id;

                    return (
                      <tr key={movement.id} className="border-t border-slate-200 dark:border-slate-700">
                        <td className="px-3 py-2 text-slate-700 dark:text-slate-200">{formatMovementDate(movement.created_at)}</td>
                        <td className="px-3 py-2 text-slate-700 dark:text-slate-200">{formatMovementType(movement.type)}</td>
                        <td className="px-3 py-2 font-semibold text-slate-900 dark:text-white">{qty}</td>
                        <td className="px-3 py-2 text-slate-700 dark:text-slate-200">{movement.material?.name || '-'}</td>
                        <td className="px-3 py-2 text-slate-700 dark:text-slate-200">{destination || '-'}</td>
                        <td className="px-3 py-2 text-slate-700 dark:text-slate-200">{employee || '-'}</td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => startMovementEdit(movement)}
                              disabled={!canEditOrDelete || saving || isActionRunning}
                              className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-300 bg-white px-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => requestDeleteMovement(movement)}
                              disabled={!canEditOrDelete || saving || isActionRunning}
                              className="inline-flex h-8 items-center gap-1 rounded-md border border-rose-300 bg-rose-50 px-2 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-700/60 dark:bg-rose-900/20 dark:text-rose-200 dark:hover:bg-rose-900/30"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              {isActionRunning ? 'Eliminando...' : 'Eliminar'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
        )}

        {activeMainTab === 'DESTINOS' && (
          <section className="space-y-3 rounded-xl border-2 border-slate-300 bg-white p-4 shadow-md dark:border-slate-600 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-black uppercase tracking-[0.14em] text-slate-700 dark:text-slate-200">Destinos</h2>
              {canManageStockConfig && (
                <form onSubmit={createDestination} className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                  <input
                    type="text"
                    value={destinationDraftName}
                    onChange={(e) => setDestinationDraftName(e.target.value)}
                    placeholder="Nuevo destino..."
                    className="h-10 min-w-[220px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    disabled={savingDestination}
                    className="h-10 rounded-lg border border-primary bg-primary px-3 text-sm font-bold text-white hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Agregar destino
                  </button>
                </form>
              )}
            </div>

            {destinations.length === 0 ? (
              <p className="text-sm text-slate-500">No hay destinos activos.</p>
            ) : (
              <div className="grid gap-3 xl:grid-cols-2">
                {destinations.map((destination) => {
                  const products = destinationProductRows.get(destination.id) || [];
                  const total = destinationStockSummary.find((item) => item.destinationId === destination.id)?.total || 0;
                  const isEditing = destinationEditId === destination.id;

                  return (
                    <div
                      key={destination.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/40"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          {isEditing ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={destinationEditName}
                                onChange={(e) => setDestinationEditName(e.target.value)}
                                className="h-9 min-w-[220px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                              />
                              <button
                                type="button"
                                disabled={savingDestination}
                                onClick={() => saveDestinationEdit(destination.id)}
                                className="h-9 rounded-lg border border-emerald-300 bg-emerald-100 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-200 disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                Guardar
                              </button>
                              <button
                                type="button"
                                onClick={cancelDestinationEdit}
                                className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <>
                              <p className="text-lg font-black text-slate-900 dark:text-white">{destination.nombre}</p>
                              <p className="text-sm text-slate-500 dark:text-slate-400">
                                Stock total asignado: <span className="font-bold text-slate-800 dark:text-slate-200">{formatDecimal(total)}</span>
                              </p>
                            </>
                          )}
                        </div>
                        {canManageStockConfig && !isEditing && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => startDestinationEdit(destination)}
                              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => disableDestination(destination)}
                              className="rounded-lg border border-rose-300 bg-rose-100 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-200"
                            >
                              Quitar
                            </button>
                          </div>
                        )}
                      </div>

                      {products.length === 0 ? (
                        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Sin productos con stock en este destino.</p>
                      ) : (
                        <div className="mt-3 space-y-2">
                          {products.map((product) => (
                            <div
                              key={`${destination.id}-${product.catalogId}`}
                              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900/50"
                            >
                              <p className="font-semibold text-slate-900 dark:text-white">{product.materialName}</p>
                              <p className="text-slate-500 dark:text-slate-400">
                                {formatStockLabel({
                                  quantity: product.quantity,
                                  unit: product.unit,
                                  envase: product.envase,
                                  cantidadPorEnvase: product.cantidadPorEnvase,
                                  pesoTamanoPorUnidad: product.pesoTamanoPorUnidad,
                                  unidadPresentacion: product.unidadPresentacion,
                                })}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {activeMainTab === 'CATALOGO' && (
          <section className="space-y-3 rounded-xl border-2 border-slate-300 bg-white p-4 shadow-md dark:border-slate-600 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-black uppercase tracking-[0.14em] text-slate-700 dark:text-slate-200">Catálogo</h2>
              {canManageStockConfig && (
                <button
                  type="button"
                  onClick={() => { resetCatalogDraft(); setShowCatalogModal(true); }}
                  className="h-10 rounded-lg border border-primary bg-primary px-4 text-sm font-bold text-white hover:bg-primary/90"
                >
                  Nuevo producto
                </button>
              )}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar materia prima..."
                className="h-14 w-full rounded-2xl border-2 border-slate-200 bg-slate-50 py-2 pl-12 pr-4 text-base text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'WITH_STOCK' as const, label: `Con stock`, count: stockSummary.withStock },
                { id: 'WITHOUT_STOCK' as const, label: `Sin stock`, count: stockSummary.withoutStock },
                { id: 'ALL' as const, label: `Todos`, count: stockSummary.total },
              ].map((filter) => (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => setStockFilter(filter.id)}
                  className={`flex min-h-[52px] flex-col items-center justify-center rounded-xl border-2 text-sm font-bold transition ${
                    stockFilter === filter.id
                      ? 'border-primary bg-primary text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <span>{filter.label}</span>
                  <span className={`text-xs font-black ${stockFilter === filter.id ? 'opacity-80' : 'text-slate-400'}`}>{filter.count}</span>
                </button>
              ))}
            </div>

            {loading ? (
              <div className="py-10 text-center text-sm text-slate-500">Cargando materias primas...</div>
            ) : filteredMaterials.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">No hay materias primas para mostrar.</div>
            ) : (
              <div className="space-y-2">
                {filteredMaterials.map((material) => {
                  const stockLabel = formatProjectedStockLabel({
                    quantity: Number(material.quantity || 0),
                    unit: material.unit,
                    cantidadPorEnvase: material.cantidad_por_envase,
                    pesoTamanoPorUnidad: material.peso_tamano_por_unidad,
                    unidadPresentacion: material.unidad_presentacion,
                  });
                  const warnings = catalogStockWarnings.get(material.catalog_id) || [];
                  const catalogEntry = catalog.find((entry) => entry.id === material.catalog_id);

                  return (
                    <div
                      key={material.catalog_id}
                      className="rounded-2xl border border-slate-200 bg-white px-4 py-4 dark:border-slate-700 dark:bg-slate-800/40"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          {catalogEntry?.foto_url ? (
                            <img
                              src={catalogEntry.foto_url}
                              alt={material.name}
                              className="h-16 w-16 shrink-0 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                            />
                          ) : (
                            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-700">
                              <Package className="h-7 w-7 text-slate-300 dark:text-slate-500" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <p className="text-lg font-black text-slate-900 dark:text-white">{catalogEntry?.producto || material.name}</p>
                            {(catalogEntry?.unidad_transporte || catalogEntry?.unidad_base) && (() => {
                              const envaseColors = [
                                'bg-blue-600 text-white dark:bg-blue-500',
                                'bg-violet-600 text-white dark:bg-violet-500',
                                'bg-amber-500 text-white dark:bg-amber-500',
                                'bg-teal-600 text-white dark:bg-teal-500',
                                'bg-rose-600 text-white dark:bg-rose-500',
                                'bg-indigo-600 text-white dark:bg-indigo-500',
                                'bg-orange-600 text-white dark:bg-orange-500',
                                'bg-cyan-600 text-white dark:bg-cyan-500',
                              ];
                              const colorKey = catalogEntry.unidad_transporte || catalogEntry.unidad_base || '';
                              const idx = envaseOptions.indexOf(colorKey) % envaseColors.length;
                              const color = envaseColors[Math.max(0, idx)];
                              const unidadTransporte = catalogEntry.unidad_transporte;
                              const unidadBase = catalogEntry.unidad_base || '';
                              const unidadesPorTransporte = catalogEntry.unidades_por_transporte ?? catalogEntry.cantidad;
                              const pesoTamano = catalogEntry.peso_tamano;
                              const unidadMedida = catalogEntry.unidad_medida;

                              // formato completo: "PACK DE 4 BOTELLAS DE 5 L"
                              const parts: string[] = [];
                              if (unidadTransporte) parts.push(unidadTransporte);
                              else if (unidadBase) parts.push(unidadBase);
                              if (unidadTransporte && unidadesPorTransporte && unidadBase) {
                                const n = Number(unidadesPorTransporte);
                                const lower = unidadBase.toLowerCase();
                                const lastChar = lower[lower.length - 1];
                                const plural = n > 1
                                  ? (/[aeiouáéíóú]/.test(lastChar) ? `${lower}s` : `${lower}es`)
                                  : lower;
                                parts.push(`DE ${unidadesPorTransporte} ${plural}`);
                              }
                              if (pesoTamano && unidadMedida) parts.push(`DE ${pesoTamano} ${unidadMedida.toUpperCase()}`);

                              return (
                                <span className={`rounded-md px-2 py-0.5 text-xs font-bold uppercase tracking-wide ${color}`}>
                                  {parts.join(' ')}
                                </span>
                              );
                            })()}
                          </div>
                          <p className="mt-0.5 text-2xl font-black text-slate-700 dark:text-slate-200">
                            {stockLabel || '—'}
                          </p>
                          {warnings.length === 0 ? (
                            <p className="mt-1 text-xs font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                              ✓ Con stock en todos los destinos
                            </p>
                          ) : (
                            <p className="mt-1 text-xs font-bold uppercase tracking-wide text-rose-600 dark:text-rose-400">
                              ✗ Sin stock en: {warnings.join(', ')}
                            </p>
                          )}
                          {catalogEntry?.codigo_barras ? (
                            <p className="mt-1 flex items-center gap-1 text-xs text-slate-400 dark:text-slate-500">
                              <ScanBarcode className="h-3.5 w-3.5" />
                              {catalogEntry.codigo_barras}
                            </p>
                          ) : (
                            <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-amber-500 dark:text-amber-400">
                              <ScanBarcode className="h-3.5 w-3.5" />
                              Sin código de barras
                            </p>
                          )}
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openMovementModal('IN', material.catalog_id)}
                            className="flex min-h-[48px] items-center gap-1.5 rounded-xl border-2 border-emerald-300 bg-emerald-50 px-4 text-sm font-black text-emerald-800 transition active:scale-95 hover:bg-emerald-100 dark:border-emerald-700/60 dark:bg-emerald-900/20 dark:text-emerald-300"
                          >
                            <ArrowDownLeft className="h-4 w-4" />
                            Ingresar
                          </button>
                          <button
                            type="button"
                            disabled={Number(material.quantity || 0) <= 0}
                            onClick={() => openMovementModal('OUT', material.catalog_id)}
                            className="flex min-h-[48px] items-center gap-1.5 rounded-xl border-2 border-rose-300 bg-rose-50 px-4 text-sm font-black text-rose-800 transition active:scale-95 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-rose-700/60 dark:bg-rose-900/20 dark:text-rose-300"
                          >
                            <ArrowUpRight className="h-4 w-4" />
                            Egresar
                          </button>
                          {canManageStockConfig && catalogEntry && (
                            <>
                              {!catalogEntry.codigo_barras ? (
                                <button
                                  type="button"
                                  onClick={() => { setBarcodeAssignEntryId(catalogEntry.id); setBarcodeAssignValue(''); }}
                                  className="flex min-h-[48px] items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-700 transition hover:bg-amber-100 dark:border-amber-700/60 dark:bg-amber-950 dark:text-amber-300 dark:hover:bg-amber-900"
                                >
                                  <ScanBarcode className="h-4 w-4" />
                                  Asignar código
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => { setBarcodeAssignEntryId(catalogEntry.id); setBarcodeAssignValue(catalogEntry.codigo_barras!); }}
                                  className="flex min-h-[48px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-600 transition hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                  <Printer className="h-4 w-4" />
                                  Etiqueta
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => startCatalogEdit(catalogEntry)}
                                className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-600 transition hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => disableCatalogProduct(catalogEntry)}
                                className="min-h-[48px] rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-600 transition hover:bg-rose-100"
                              >
                                Quitar
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      {showMovementModal && movementType && (() => {
        const totalSteps = movementType === 'IN' ? 3 : 4;
        const isLastStep = modalStep === totalSteps;
        const stepLabelsIN = ['Fecha y empleado', 'Materia prima', 'Cantidad'];
        const stepLabelsOUT = ['Fecha y empleado', 'Materia prima', 'Destino', 'Cantidad'];
        const stepLabels = movementType === 'IN' ? stepLabelsIN : stepLabelsOUT;
        const currentStepLabel = stepLabels[modalStep - 1];
        const isDestinationStep = movementType === 'OUT' && modalStep === 3;
        const isQuantityStep = movementType === 'IN' ? modalStep === 3 : modalStep === 4;

        const isStepValid = (() => {
          if (modalStep === 1) return Boolean(movementDate && movementEmployeeId);
          if (modalStep === 2) return Boolean(selectedMaterialId);
          if (isDestinationStep) return Boolean(movementDestinationId);
          return true;
        })();

        const handleNext = () => setModalStep((s) => s + 1);
        const handleBack = () => {
          if (modalStep === 1) closeMovementModal();
          else setModalStep((s) => s - 1);
        };

        const accentColor = movementType === 'IN' ? 'emerald' : 'rose';

        return (
          <ModalPortal>
            <div
              className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
              onClick={closeMovementModal}
            >
              <div
                className="flex max-h-[90dvh] min-h-0 w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Header */}
                <div className={`flex items-center justify-between px-6 py-5 ${
                  movementType === 'IN'
                    ? 'bg-emerald-50 dark:bg-emerald-900/20'
                    : 'bg-rose-50 dark:bg-rose-900/20'
                }`}>
                  <div className="flex items-center gap-3">
                    {movementType === 'IN'
                      ? <ArrowDownLeft className="h-8 w-8 text-emerald-700 dark:text-emerald-300" />
                      : <ArrowUpRight className="h-8 w-8 text-rose-700 dark:text-rose-300" />
                    }
                    <div>
                      <h3 className={`text-2xl font-black ${movementType === 'IN' ? 'text-emerald-800 dark:text-emerald-200' : 'text-rose-800 dark:text-rose-200'}`}>
                        {editingMovementId
                          ? `Editar ${movementType === 'IN' ? 'ingreso' : 'egreso'}`
                          : movementType === 'IN' ? 'INGRESO' : 'EGRESO'}
                      </h3>
                      <p className="text-xs font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                        Paso {modalStep} de {totalSteps} — {currentStepLabel}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={closeMovementModal}
                    className="rounded-full p-3 text-slate-500 hover:bg-black/10 dark:text-slate-400"
                  >
                    <X className="h-6 w-6" />
                  </button>
                </div>

                {/* Progress bar */}
                <div className="flex gap-1.5 px-6 py-3">
                  {Array.from({ length: totalSteps }).map((_, i) => (
                    <div
                      key={i}
                      className={`h-1.5 flex-1 rounded-full transition-all ${
                        i < modalStep
                          ? movementType === 'IN'
                            ? 'bg-emerald-500'
                            : 'bg-rose-500'
                          : 'bg-slate-200 dark:bg-slate-700'
                      }`}
                    />
                  ))}
                </div>

                {/* Body */}
                <form onSubmit={submitMovement} className="flex min-h-0 flex-1 flex-col">
                  <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">

                    {/* STEP 1: Fecha y empleado */}
                    {modalStep === 1 && (
                      <div className="space-y-4">
                        <div>
                          <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-slate-500">
                            Fecha
                          </label>
                          <input
                            type="date"
                            value={movementDate}
                            onChange={(e) => setMovementDate(e.target.value)}
                            className="h-14 w-full rounded-2xl border-2 border-slate-200 bg-white px-4 text-base font-semibold text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div className="relative">
                          <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-slate-500">
                            Empleado
                          </label>
                          <input
                            type="text"
                            value={movementEmployeeSearch}
                            onChange={(e) => handleMovementEmployeeSearchChange(e.target.value)}
                            placeholder="Nombre o apellido..."
                            className="h-14 w-full rounded-2xl border-2 border-slate-200 bg-white px-4 text-base text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          />
                          {employees.length > 0 && movementEmployeeSearch.trim().length > 0 && movementEmployeeId === '' && (
                            <div className="absolute left-0 right-0 top-full z-20 mt-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                              {filteredMovementEmployees.length === 0 ? (
                                <p className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">Sin resultados.</p>
                              ) : (
                                filteredMovementEmployees.map((employee) => {
                                  const employeeName = formatEmployeeName(employee);
                                  return (
                                    <button
                                      key={employee.id}
                                      type="button"
                                      onClick={() => pickMovementEmployee(employee)}
                                      className="w-full rounded-lg px-4 py-3 text-left text-base font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                                    >
                                      {employeeName}
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          )}
                          {employees.length === 0 && (
                            <p className="mt-2 text-sm text-slate-500">No hay empleados disponibles.</p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* STEP 2: Materia prima */}
                    {modalStep === 2 && (
                      <div className="space-y-4">
                        {selectedMaterial ? (
                          <div className={`rounded-2xl border-2 p-4 ${
                            movementType === 'IN'
                              ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-700/60 dark:bg-emerald-900/20'
                              : 'border-rose-300 bg-rose-50 dark:border-rose-700/60 dark:bg-rose-900/20'
                          }`}>
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-3 min-w-0">
                                {selectedMaterial.foto_url ? (
                                  <img
                                    src={selectedMaterial.foto_url}
                                    alt={selectedMaterial.name}
                                    className="h-14 w-14 shrink-0 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                                  />
                                ) : (
                                  <Package className={`h-6 w-6 shrink-0 ${movementType === 'IN' ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`} />
                                )}
                                <div className="min-w-0">
                                  <p className="truncate text-xl font-black text-slate-900 dark:text-white">{selectedMaterial.name}</p>
                                  <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                                    Stock actual: {formatEnvasesLabel({
                                      quantity: Number(selectedMaterial.quantity || 0),
                                      unit: selectedMaterial.unit,
                                      envase: selectedMaterial.envase,
                                      unidadBase: selectedMaterial.unidad_base,
                                      cantidadPorEnvase: selectedMaterial.cantidad_por_envase,
                                      pesoTamanoPorUnidad: selectedMaterial.peso_tamano_por_unidad,
                                      unidadPresentacion: selectedMaterial.unidad_presentacion,
                                    })}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => { setSelectedMaterialId(''); setMovementSearch(''); }}
                                className="shrink-0 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-600 transition hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                              >
                                Cambiar
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-4">
                            <div>
                              <label className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-500">
                                <ScanBarcode className="h-4 w-4" />
                                Código de barras
                              </label>
                              <input
                                type="text"
                                value={barcodeInput}
                                onChange={(e) => setBarcodeInput(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleBarcodeScan(barcodeInput);
                                  }
                                }}
                                placeholder="Escanear o escribir el código..."
                                autoFocus
                                className="h-14 w-full rounded-2xl border-2 border-slate-200 bg-white px-4 text-base text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                              />
                            </div>
                            <div className="flex items-center gap-3">
                              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
                              <span className="text-xs font-bold uppercase tracking-widest text-slate-400">o buscar por nombre</span>
                              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
                            </div>
                            <div>
                              <div className="relative">
                                <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                                <input
                                  type="text"
                                  value={movementSearch}
                                  onChange={(e) => handleMovementSearchChange(e.target.value)}
                                  placeholder="Escribí el nombre de la materia prima..."
                                  className="h-14 w-full rounded-2xl border-2 border-slate-200 bg-white py-2 pl-12 pr-4 text-base text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                                />
                              </div>
                              {movementSearch.trim().length > 0 && (
                                <div className="mt-2 space-y-1.5">
                                  {filteredMovementMaterials.length === 0 ? (
                                    <p className="px-2 py-3 text-sm text-slate-500 dark:text-slate-400">
                                      Sin resultados para &quot;{movementSearch}&quot;.
                                    </p>
                                  ) : (
                                    filteredMovementMaterials.slice(0, 6).map((material) => (
                                      <button
                                        key={material.catalog_id}
                                        type="button"
                                        onClick={() => pickMovementMaterial(material)}
                                        className="flex w-full items-center gap-3 rounded-2xl border-2 border-slate-200 bg-white px-4 py-3 text-left transition active:scale-[0.98] hover:border-primary/40 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
                                      >
                                        {material.foto_url ? (
                                          <img src={material.foto_url} alt={material.name} className="h-12 w-12 shrink-0 rounded-lg object-cover border border-slate-200 dark:border-slate-700" />
                                        ) : (
                                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-700">
                                            <Package className="h-5 w-5 text-slate-400" />
                                          </div>
                                        )}
                                        <div className="min-w-0 flex-1">
                                          <span className="block truncate text-base font-bold text-slate-800 dark:text-white">{material.name}</span>
                                          {material.codigo_barras && (
                                            <span className="flex items-center gap-1 text-xs text-slate-400 dark:text-slate-500">
                                              <ScanBarcode className="h-3 w-3" />
                                              {material.codigo_barras}
                                            </span>
                                          )}
                                        </div>
                                      </button>
                                    ))
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* STEP 3 EGRESO: Destino */}
                    {isDestinationStep && (
                      <div className="space-y-4">
                        <p className="text-xs font-bold uppercase tracking-widest text-slate-500">
                          ¿A dónde va esta materia prima?
                        </p>
                        {destinations.length === 0 ? (
                          <p className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
                            No hay destinos configurados.
                          </p>
                        ) : (
                          <div className="grid grid-cols-2 gap-3">
                            {destinations.map((destination) => (
                              <button
                                key={destination.id}
                                type="button"
                                onClick={() => setMovementDestinationId(destination.id)}
                                className={`min-h-[80px] rounded-2xl border-2 text-base font-black transition active:scale-95 ${
                                  movementDestinationId === destination.id
                                    ? 'border-rose-500 bg-rose-500 text-white shadow-lg'
                                    : 'border-slate-200 bg-white text-slate-700 hover:border-rose-300 hover:bg-rose-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                                }`}
                              >
                                {destination.nombre}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* LAST STEP: Cantidad */}
                    {isQuantityStep && (
                      <div className="space-y-3">
                        {/* Quantity stepper */}
                        <div>
                          <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-slate-500">Cantidad</label>
                          <div className="grid grid-cols-3 gap-2">
                            <button
                              type="button"
                              onClick={() => adjustMovementQuantity(1, -1)}
                              className="h-16 w-full rounded-2xl border-2 border-slate-300 bg-white text-4xl font-black text-slate-700 transition active:scale-95 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                              aria-label="Disminuir cantidad"
                            >
                              −
                            </button>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              required
                              value={quantity}
                              onChange={(e) => setQuantity(e.target.value)}
                              placeholder="0"
                              className="h-16 w-full rounded-2xl border-2 border-slate-200 bg-white px-0 text-center text-3xl font-black text-slate-800 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                            />
                            <button
                              type="button"
                              onClick={() => adjustMovementQuantity(1, 1)}
                              className="h-16 w-full rounded-2xl border-2 border-slate-300 bg-white text-4xl font-black text-slate-700 transition active:scale-95 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                              aria-label="Aumentar cantidad"
                            >
                              +
                            </button>
                          </div>
                          <div className={`mt-2 grid gap-2 ${movementType === 'OUT' ? 'grid-cols-5' : 'grid-cols-4'}`}>
                            {[1, 5, 10, 20].map((step) => (
                              <button
                                key={step}
                                type="button"
                                onClick={() => adjustMovementQuantity(step, 1)}
                                className="h-10 w-full rounded-xl border-2 border-slate-200 bg-white text-sm font-black text-slate-700 transition active:scale-95 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                +{step}
                              </button>
                            ))}
                            {movementType === 'OUT' && (
                              <button
                                type="button"
                                disabled={!selectedMaterial}
                                onClick={() =>
                                  selectedMaterial
                                    ? setQuantity(formatQuantityValue(Number(selectedMaterial.quantity || 0)))
                                    : null
                                }
                                className="h-10 w-full rounded-xl border-2 border-rose-300 bg-rose-100 text-sm font-black text-rose-800 transition active:scale-95 hover:bg-rose-200 disabled:opacity-40 dark:border-rose-800/60 dark:bg-rose-900/30 dark:text-rose-300"
                              >
                                Todo
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Projected stock */}
                        {selectedMaterial && projectedStockState && (
                          <div className={`rounded-2xl px-4 py-3 text-sm font-semibold ${
                            projectedStockState.isNegative
                              ? 'bg-rose-50 text-rose-700 dark:bg-rose-900/20 dark:text-rose-300'
                              : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300'
                          }`}>
                            {projectedStockState.isNegative && <span className="mr-1">⚠</span>}
                            En depósito quedarán:{' '}
                            <span className="font-black">
                              {formatEnvasesLabel({
                                quantity: projectedStockState.displayQuantity,
                                envase: selectedMaterial.envase,
                                unidadBase: selectedMaterial.unidad_base,
                                cantidadPorEnvase: selectedMaterial.cantidad_por_envase,
                                pesoTamanoPorUnidad: selectedMaterial.peso_tamano_por_unidad,
                                unidadPresentacion: selectedMaterial.unidad_presentacion,
                                unit: selectedMaterial.unit,
                              })}
                            </span>
                          </div>
                        )}
                        {selectedMaterial && movementType === 'OUT' && projectedDestinationState && (
                          <div className="rounded-2xl bg-sky-50 px-4 py-3 text-sm font-semibold text-sky-700 dark:bg-sky-900/20 dark:text-sky-300">
                            En {projectedDestinationState.destinationLabel} quedarán:{' '}
                            <span className="font-black">
                              {formatEnvasesLabel({
                                quantity: projectedDestinationState.projectedQuantity,
                                envase: selectedMaterial.envase,
                                unidadBase: selectedMaterial.unidad_base,
                                cantidadPorEnvase: selectedMaterial.cantidad_por_envase,
                                pesoTamanoPorUnidad: selectedMaterial.peso_tamano_por_unidad,
                                unidadPresentacion: selectedMaterial.unidad_presentacion,
                                unit: selectedMaterial.unit,
                              })}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                  </div>

                  {/* Footer */}
                  <div className="shrink-0 border-t border-slate-200 bg-white px-6 py-4 dark:border-slate-700 dark:bg-slate-900">
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={handleBack}
                        className="flex h-14 items-center justify-center gap-1 rounded-2xl border-2 border-slate-200 bg-slate-50 px-5 text-base font-bold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                      >
                        {modalStep === 1 ? 'Cancelar' : '← Atrás'}
                      </button>
                      {isLastStep ? (
                        <button
                          type="submit"
                          disabled={saving || !selectedMaterial || !quantity || Number(quantity) <= 0}
                          className={`h-14 flex-1 rounded-2xl text-lg font-black text-white shadow-sm transition active:scale-[0.98] disabled:opacity-50 ${
                            movementType === 'IN' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                          }`}
                        >
                          {saving
                            ? 'Guardando...'
                            : editingMovementId
                              ? 'Guardar cambios'
                              : movementType === 'IN'
                                ? '✓ Confirmar ingreso'
                                : '✓ Confirmar egreso'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleNext}
                          disabled={!isStepValid}
                          className={`h-14 flex-1 rounded-2xl text-lg font-black text-white shadow-sm transition active:scale-[0.98] disabled:opacity-40 ${
                            movementType === 'IN' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                          }`}
                        >
                          Siguiente →
                        </button>
                      )}
                    </div>
                  </div>
                </form>
              </div>
            </div>
          </ModalPortal>
        );
      })()}

      {barcodeAssignEntryId && (() => {
        const entry = catalog.find((c) => c.id === barcodeAssignEntryId);
        const hasCode = barcodeAssignValue.trim().length > 0;
        const alreadyHadCode = Boolean(entry?.codigo_barras);
        return (
          <ModalPortal>
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
              <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
                <p className="text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Código de barras</p>
                <p className="mt-1 text-lg font-black text-slate-900 dark:text-white">{entry?.producto || '—'}</p>

                <div className="mt-4 space-y-3">
                  {alreadyHadCode ? (
                    /* Vista de solo lectura: barcode renderizado */
                    <div className="flex flex-col items-center overflow-hidden rounded-2xl border border-slate-200 bg-white py-4 dark:border-slate-700 dark:bg-slate-800">
                      <BarcodeDisplay code={barcodeAssignValue} />
                    </div>
                  ) : (
                    /* Vista de edición: input + botón Generar */
                    <>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={barcodeAssignValue}
                          onChange={(e) => setBarcodeAssignValue(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') void saveBarcodeAssign(); }}
                          autoFocus
                          placeholder="Escanea o escribe el código"
                          className="h-12 min-w-0 flex-1 rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 text-sm text-slate-800 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => setBarcodeAssignValue(generateEAN13())}
                          className="h-12 shrink-0 rounded-2xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-600 transition hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                        >
                          Generar
                        </button>
                      </div>
                      {hasCode && (
                        <div className="flex flex-col items-center overflow-hidden rounded-2xl border border-slate-200 bg-white py-4 dark:border-slate-700 dark:bg-slate-800">
                          <BarcodeDisplay code={barcodeAssignValue} />
                        </div>
                      )}
                    </>
                  )}
                </div>

                <div className="mt-4 flex flex-col gap-2">
                  {hasCode && (
                    <button
                      type="button"
                      onClick={() => printBarcode(barcodeAssignValue.trim(), entry?.producto || '')}
                      className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-slate-50 text-sm font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Printer className="h-4 w-4" />
                      Imprimir etiqueta
                    </button>
                  )}
                  {alreadyHadCode ? (
                    <button
                      type="button"
                      onClick={() => { setBarcodeAssignEntryId(null); setBarcodeAssignValue(''); }}
                      className="h-12 w-full rounded-2xl border border-slate-300 bg-white text-sm font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      Cerrar
                    </button>
                  ) : (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => { setBarcodeAssignEntryId(null); setBarcodeAssignValue(''); }}
                        className="h-12 flex-1 rounded-2xl border border-slate-300 bg-white text-sm font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={!hasCode || savingBarcodeAssign}
                        onClick={() => void saveBarcodeAssign()}
                        className="h-12 flex-1 rounded-2xl border border-primary bg-primary text-sm font-bold text-white transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {savingBarcodeAssign ? 'Guardando...' : 'Guardar'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </ModalPortal>
        );
      })()}

      {showCatalogModal && canManageStockConfig && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
            <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
              <p className="text-lg font-black text-slate-900 dark:text-white">
                {catalogDraftMode === 'CREATE' ? 'Nuevo producto' : 'Editar producto'}
              </p>

              <form onSubmit={saveCatalogDraft} className="mt-4 space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500 dark:text-slate-400">Nombre del producto *</label>
                    <input
                      type="text"
                      value={catalogDraftName}
                      onChange={(e) => setCatalogDraftName(e.target.value)}
                      placeholder="Ej: Harina 000"
                      autoFocus
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <ScanBarcode className="h-3.5 w-3.5" />
                      Código de barras
                    </label>
                    <input
                      type="text"
                      value={catalogDraftCodigoBarras}
                      onChange={(e) => setCatalogDraftCodigoBarras(e.target.value)}
                      placeholder="Escanea o ingresa el código"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>

                {/* Foto del producto */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">Foto del producto</label>
                  <div className="flex items-center gap-3">
                    {(catalogDraftFotoFile ? URL.createObjectURL(catalogDraftFotoFile) : catalogDraftFotoUrl) ? (
                      <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                        <img
                          src={catalogDraftFotoFile ? URL.createObjectURL(catalogDraftFotoFile) : catalogDraftFotoUrl}
                          alt="Preview"
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => { setCatalogDraftFotoFile(null); setCatalogDraftFotoUrl(''); }}
                          className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 dark:border-slate-600 dark:bg-slate-800">
                        <Package className="h-7 w-7 text-slate-300 dark:text-slate-600" />
                      </div>
                    )}
                    <label className="flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-600 transition hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700">
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) setCatalogDraftFotoFile(file);
                        }}
                      />
                      {catalogDraftFotoUrl || catalogDraftFotoFile ? 'Cambiar foto' : 'Subir foto'}
                    </label>
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-semibold text-slate-400 dark:text-slate-500">Unidad base</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="relative">
                      <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">Envase unitario</label>
                      <input
                        type="text"
                        value={catalogDraftEnvase}
                        onChange={(e) => { setCatalogDraftEnvase(e.target.value); setShowEnvaseDropdown(true); }}
                        onFocus={() => setShowEnvaseDropdown(true)}
                        onBlur={() => setTimeout(() => setShowEnvaseDropdown(false), 150)}
                        placeholder="Ej: Botella, Bolsa, Tacho"
                        className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                      {showEnvaseDropdown && envaseOptions.filter((o) => !catalogDraftEnvase || o.toLowerCase().includes(catalogDraftEnvase.toLowerCase())).length > 0 && (
                        <ul className="absolute left-0 right-0 top-full z-10 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
                          {envaseOptions
                            .filter((o) => !catalogDraftEnvase || o.toLowerCase().includes(catalogDraftEnvase.toLowerCase()))
                            .map((envase) => (
                              <li key={envase}>
                                <button
                                  type="button"
                                  onMouseDown={() => { setCatalogDraftEnvase(envase); setShowEnvaseDropdown(false); }}
                                  className="w-full px-3 py-2 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700"
                                >
                                  {envase}
                                </button>
                              </li>
                            ))}
                        </ul>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">Peso / Tamaño</label>
                        <input
                          type="text"
                          value={catalogDraftPesoTamano}
                          onChange={(e) => setCatalogDraftPesoTamano(e.target.value)}
                          placeholder="Ej: 5"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">Unidad</label>
                        <select
                          value={catalogDraftUnidad}
                          onChange={(e) => setCatalogDraftUnidad(e.target.value as StockUnidadMedida)}
                          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        >
                          <option value="un">Unidades (un)</option>
                          <option value="kg">Kilogramos (kg)</option>
                          <option value="g">Gramos (g)</option>
                          <option value="l">Litros (l)</option>
                          <option value="ml">Mililitros (ml)</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-semibold text-slate-400 dark:text-slate-500">Transporte / empaque (opcional)</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">Unidad de transporte</label>
                      <input
                        type="text"
                        value={catalogDraftUnidadTransporte}
                        onChange={(e) => setCatalogDraftUnidadTransporte(e.target.value)}
                        placeholder="Ej: Pack, Caja, Fardo"
                        className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">Unidades por transporte</label>
                      <input
                        type="text"
                        value={catalogDraftCantidad}
                        onChange={(e) => setCatalogDraftCantidad(e.target.value)}
                        placeholder="Ej: 4"
                        className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex gap-2 border-t border-slate-200 pt-4 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={resetCatalogDraft}
                    className="h-10 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingCatalogDraft}
                    className="h-10 flex-1 rounded-xl border border-primary bg-primary text-sm font-bold text-white hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {savingCatalogDraft ? 'Guardando...' : catalogDraftMode === 'CREATE' ? 'Agregar producto' : 'Guardar cambios'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      <ConfirmationModal
        isOpen={Boolean(movementToDelete)}
        onClose={() => {
          if (movementActionId) return;
          setMovementToDelete(null);
        }}
        onConfirm={() => {
          void deleteMovement();
        }}
        title="Eliminar movimiento"
        message={movementDeleteMessage}
        confirmText={movementActionId ? 'Eliminando...' : 'Eliminar'}
        cancelText="Cancelar"
        isDangerous
      />

    </div>
  );
}
