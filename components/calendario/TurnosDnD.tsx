import { useState, useMemo } from 'react';
import {
    useDroppable,
    DndContext,
    DragOverlay,
    closestCorners,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
    DragStartEvent,
    DragOverEvent,
    DragEndEvent,
    defaultDropAnimationSideEffects,
    DropAnimation,
    UniqueIdentifier
} from '@dnd-kit/core';
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    verticalListSortingStrategy,
    useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { EmpleadoBase } from '@/app/calendario/page';
import { X, Search, Sun, Moon, GripVertical, Users } from 'lucide-react';

// Types
export type TurnoType = 'manana' | 'tarde';

interface TurnosDnDProps {
    empleados: EmpleadoBase[];
    initialManana: string[];
    initialTarde: string[];
    fecha: string;
    onSave: (manana: string[], tarde: string[]) => void;
    onCancel: () => void;
}

interface DraggableCardProps {
    empleado: EmpleadoBase;
    origin: 'pool' | 'manana' | 'tarde';
    onRemove?: () => void;
}

// Draggable Item Component
function DraggableCard({ empleado, origin, onRemove }: DraggableCardProps) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id: `${origin}-${empleado.id}`,
        data: { empleado, origin }
    });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
    };

    return (
        <div
            ref={setNodeRef}
            style={style}
            className={`group flex items-center justify-between p-3 bg-white rounded-xl border border-slate-200 shadow-sm hover:border-primary hover:shadow-md transition-all touch-none select-none dark:bg-dark-card dark:border-dark-border ${origin !== 'pool' ? 'pr-2' : ''}`}
            {...attributes}
            {...listeners}
        >
            <div className="flex items-center gap-3">
                <div className="cursor-grab text-slate-300 hover:text-slate-500">
                    <GripVertical className="w-4 h-4" />
                </div>
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-xs font-bold text-slate-600 overflow-hidden dark:bg-white/10 dark:text-slate-300">
                        {empleado.nombre.charAt(0)}{empleado.apellido?.charAt(0)}
                    </div>
                    <div>
                        <p className="text-sm font-bold text-slate-700 dark:text-slate-200 line-clamp-1">
                            {empleado.apellido} {empleado.nombre}
                        </p>
                        {origin === 'pool' && (
                            <p className="text-[10px] text-slate-400">Disponible</p>
                        )}
                    </div>
                </div>
            </div>

            {origin !== 'pool' && onRemove && (
                <button
                    onClick={(e) => {
                        e.stopPropagation(); // Prevent drag start
                        onRemove(); // Trigger remove
                        // Note: listeners are on the div, mouse events bubble. 
                        // Ideally remove button is outside drag handle, but whole card is draggable here.
                        // Check `PointerSensor` activation constraints or separate handle.
                        // Using separate handle (GripVertical) would be better if we want interactive buttons inside.
                        // For now, entire card is handle? We passed listeners to div. 
                        // We can isolate button from drag.
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    className="p-1 rounded-full text-slate-300 hover:bg-rose-50 hover:text-rose-500 transition-colors"
                >
                    <X className="w-4 h-4" />
                </button>
            )}
        </div>
    );
}

// Droppable Column Wrapper
interface DroppableColumnProps {
    id: string;
    items: UniqueIdentifier[];
    children: React.ReactNode;
    className?: string;
}

function DroppableColumn({ id, items, children, className }: DroppableColumnProps) {
    const { setNodeRef } = useDroppable({ id });
    return (
        <SortableContext id={id} items={items} strategy={verticalListSortingStrategy}>
            <div ref={setNodeRef} className={className}>
                {children}
            </div>
        </SortableContext>
    );
}

export default function TurnosDnD({ empleados, initialManana, initialTarde, fecha, onSave, onCancel }: TurnosDnDProps) {
    // Lists of IDs
    const [mananaIds, setMananaIds] = useState<string[]>(initialManana);
    const [tardeIds, setTardeIds] = useState<string[]>(initialTarde);
    const [filter, setFilter] = useState('');

    // Sensors
    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), // Requires 5px move to start drag, allowing clicks
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    const [activeId, setActiveId] = useState<string | null>(null);
    const [activeItem, setActiveItem] = useState<{ empleado: EmpleadoBase, origin: string } | null>(null);

    // Derived lists
    const mananaEmployees = useMemo(() => mananaIds.map(id => empleados.find(e => e.id === id)).filter(Boolean) as EmpleadoBase[], [mananaIds, empleados]);
    const tardeEmployees = useMemo(() => tardeIds.map(id => empleados.find(e => e.id === id)).filter(Boolean) as EmpleadoBase[], [tardeIds, empleados]);

    // Available pool: Show ALL employees, but visually indicate if they are assigned.
    // Requirement: "middle esten los cards de los empleados" (All available).
    // Requirement: "double turn option".
    // Approach: The pool always shows everyone matching filter. Dragging from pool performs a COPY.
    const poolEmployees = useMemo(() => {
        return empleados.filter(e => {
            const search = filter.toLowerCase();
            return e.nombre.toLowerCase().includes(search) || e.apellido?.toLowerCase().includes(search);
        });
    }, [empleados, filter]);

    // Helper to parse "origin-empId"
    const parseId = (id: string) => {
        const index = id.indexOf('-');
        if (index === -1) return { origin: '', empId: '' };
        return {
            origin: id.substring(0, index),
            empId: id.substring(index + 1)
        };
    };

    // Handler: Drag End
    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;
        setActiveId(null);
        setActiveItem(null);

        if (!over) return;

        const activeStringId = String(active.id);
        const overStringId = String(over.id);

        // Parse IDs correctly handling UUIDs
        const { origin: sourceOrigin, empId: sourceEmpId } = parseId(activeStringId);

        // Determine target container
        let targetOrigin = '';
        if (overStringId === 'manana-container' || overStringId.startsWith('manana-')) targetOrigin = 'manana';
        else if (overStringId === 'tarde-container' || overStringId.startsWith('tarde-')) targetOrigin = 'tarde';
        else if (overStringId === 'pool-container' || overStringId.startsWith('pool-')) targetOrigin = 'pool';

        if (!targetOrigin) return;

        // Logic:
        // 1. Pool -> Turn: Add if not exists.
        // 2. Turn -> Turn: Move (Add to target, remove from source).
        // 3. Turn -> Pool: Remove from source.
        // 4. Turn -> Same Turn: Reorder.

        if (sourceOrigin === 'pool') {
            if (targetOrigin === 'manana') {
                if (!mananaIds.includes(sourceEmpId)) setMananaIds(prev => [...prev, sourceEmpId]);
            } else if (targetOrigin === 'tarde') {
                if (!tardeIds.includes(sourceEmpId)) setTardeIds(prev => [...prev, sourceEmpId]);
            }
        } else if (sourceOrigin === 'manana') {
            if (targetOrigin === 'tarde') {
                // Move Manana -> Tarde
                setMananaIds(prev => prev.filter(id => id !== sourceEmpId));
                if (!tardeIds.includes(sourceEmpId)) setTardeIds(prev => [...prev, sourceEmpId]);
            } else if (targetOrigin === 'pool') {
                // Remove from Manana
                setMananaIds(prev => prev.filter(id => id !== sourceEmpId));
            } else if (targetOrigin === 'manana') {
                // Reorder
                const oldIndex = mananaIds.indexOf(sourceEmpId);
                const overEmpId = parseId(overStringId).empId;
                const newIndex = overStringId === 'manana-container' ? mananaIds.length : mananaIds.indexOf(overEmpId);

                if (oldIndex !== newIndex && oldIndex !== -1 && newIndex !== -1) {
                    setMananaIds((items) => arrayMove(items, oldIndex, newIndex));
                }
            }
        } else if (sourceOrigin === 'tarde') {
            if (targetOrigin === 'manana') {
                // Move Tarde -> Manana
                setTardeIds(prev => prev.filter(id => id !== sourceEmpId));
                if (!mananaIds.includes(sourceEmpId)) setMananaIds(prev => [...prev, sourceEmpId]);
            } else if (targetOrigin === 'pool') {
                // Remove from Tarde
                setTardeIds(prev => prev.filter(id => id !== sourceEmpId));
            } else if (targetOrigin === 'tarde') {
                // Reorder
                const oldIndex = tardeIds.indexOf(sourceEmpId);
                const overEmpId = parseId(overStringId).empId;
                const newIndex = overStringId === 'tarde-container' ? tardeIds.length : tardeIds.indexOf(overEmpId);

                if (oldIndex !== newIndex && oldIndex !== -1 && newIndex !== -1) {
                    setTardeIds((items) => arrayMove(items, oldIndex, newIndex));
                }
            }
        }
    };

    const handleDragStart = (event: DragStartEvent) => {
        const { origin, empId } = parseId(String(event.active.id));
        const emp = empleados.find(e => e.id === empId);
        if (emp) setActiveItem({ empleado: emp, origin });
        setActiveId(String(event.active.id));
    };

    const dropAnimation: DropAnimation = {
        sideEffects: defaultDropAnimationSideEffects({
            styles: {
                active: {
                    opacity: '0.5',
                },
            },
        }),
    };

    return (
        <div className="flex flex-col h-[600px] w-full max-w-5xl bg-white rounded-[32px] overflow-hidden shadow-2xl dark:bg-dark-card border border-slate-200 dark:border-dark-border">
            {/* Header */}
            <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between dark:border-dark-border dark:bg-white/5">
                <div>
                    <p className="text-xs uppercase tracking-widest font-bold text-primary mb-1">Gestión de Turnos</p>
                    <h3 className="text-xl font-bold text-slate-900 dark:text-white capitalize">
                        {fecha.split('-').reverse().join('/')}
                    </h3>
                </div>
                <div className="flex gap-3">
                    <button onClick={onCancel} className="px-4 py-2 text-sm font-semibold text-slate-500 hover:bg-slate-100 rounded-xl transition-colors">Cancelar</button>
                    <button onClick={() => onSave(mananaIds, tardeIds)} className="px-6 py-2 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-lg shadow-primary/20 transition-all">Guardar Cambios</button>
                </div>
            </div>

            <DndContext
                sensors={sensors}
                collisionDetection={closestCorners}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
            >
                <div className="flex-1 grid grid-cols-3 divide-x divide-slate-100 dark:divide-dark-border min-h-0">

                    {/* Left: Mañana */}
                    <div className="flex flex-col bg-emerald-50/30 dark:bg-emerald-500/5">
                        <div className="p-4 border-b border-emerald-100/50 bg-emerald-50/50 flex items-center justify-between dark:bg-emerald-500/10 dark:border-emerald-500/20">
                            <div className="flex items-center gap-2">
                                <Sun className="w-5 h-5 text-emerald-600" />
                                <h4 className="font-bold text-emerald-900 dark:text-emerald-100">Turno Mañana ({mananaIds.length})</h4>
                            </div>
                        </div>
                        <div className="flex-1 p-4 overflow-y-auto custom-scrollbar">
                            <DroppableColumn
                                id="manana-container"
                                items={mananaIds.map(id => `manana-${id}`)}
                                className="space-y-3 min-h-[100px]"
                            >
                                {mananaEmployees.map(emp => (
                                    <DraggableCard
                                        key={`manana-${emp.id}`}
                                        empleado={emp}
                                        origin="manana"
                                        onRemove={() => setMananaIds(prev => prev.filter(id => id !== emp.id))}
                                    />
                                ))}
                                {mananaEmployees.length === 0 && (
                                    <div className="h-32 border-2 border-dashed border-emerald-200/50 rounded-xl flex items-center justify-center text-emerald-600/50 text-sm font-medium">
                                        Arrastrá empleados aquí
                                    </div>
                                )}
                            </DroppableColumn>
                        </div>
                    </div>

                    {/* Center: Pool */}
                    <div className="flex flex-col bg-white dark:bg-dark-card z-10 shadow-xl shadow-slate-200/50 dark:shadow-none">
                        <div className="p-4 border-b border-slate-100 dark:border-dark-border">
                            <div className="flex items-center gap-2 mb-3">
                                <Users className="w-5 h-5 text-slate-500" />
                                <h4 className="font-bold text-slate-700 dark:text-slate-200">Plantilla ({empleados.length})</h4>
                            </div>
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                <input
                                    type="text"
                                    placeholder="Buscar empleado..."
                                    value={filter}
                                    onChange={e => setFilter(e.target.value)}
                                    className="w-full pl-9 pr-4 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white transition-all dark:bg-white/5 dark:border-dark-border"
                                />
                            </div>
                        </div>
                        <div className="flex-1 p-4 overflow-y-auto custom-scrollbar bg-slate-50/50 dark:bg-black/20">
                            <DroppableColumn
                                id="pool-container"
                                items={poolEmployees.map(id => `pool-${id.id}`)}
                                className="space-y-3 pb-20"
                            >
                                {poolEmployees.map(emp => {
                                    const inManana = mananaIds.includes(emp.id);
                                    const inTarde = tardeIds.includes(emp.id);
                                    return (
                                        <div key={`pool-${emp.id}`} className="relative">
                                            <DraggableCard empleado={emp} origin="pool" />
                                            {/* Indicators */}
                                            <div className="absolute top-2 right-2 flex gap-1 pointer-events-none">
                                                {inManana && <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-sm" />}
                                                {inTarde && <div className="w-2 h-2 rounded-full bg-indigo-500 shadow-sm" />}
                                            </div>
                                        </div>
                                    );
                                })}
                            </DroppableColumn>
                        </div>
                    </div>

                    {/* Right: Tarde */}
                    <div className="flex flex-col bg-indigo-50/30 dark:bg-indigo-500/5">
                        <div className="p-4 border-b border-indigo-100/50 bg-indigo-50/50 flex items-center justify-between dark:bg-indigo-500/10 dark:border-indigo-500/20">
                            <div className="flex items-center gap-2">
                                <Moon className="w-5 h-5 text-indigo-600" />
                                <h4 className="font-bold text-indigo-900 dark:text-indigo-100">Turno Tarde ({tardeIds.length})</h4>
                            </div>
                        </div>
                        <div className="flex-1 p-4 overflow-y-auto custom-scrollbar">
                            <DroppableColumn
                                id="tarde-container"
                                items={tardeIds.map(id => `tarde-${id}`)}
                                className="space-y-3 min-h-[100px]"
                            >
                                {tardeEmployees.map(emp => (
                                    <DraggableCard
                                        key={`tarde-${emp.id}`}
                                        empleado={emp}
                                        origin="tarde"
                                        onRemove={() => setTardeIds(prev => prev.filter(id => id !== emp.id))}
                                    />
                                ))}
                                {tardeEmployees.length === 0 && (
                                    <div className="h-32 border-2 border-dashed border-indigo-200/50 rounded-xl flex items-center justify-center text-indigo-600/50 text-sm font-medium">
                                        Arrastrá empleados aquí
                                    </div>
                                )}
                            </DroppableColumn>
                        </div>
                    </div>

                </div>

                {/* Drag Overlay */}
                <DragOverlay dropAnimation={dropAnimation}>
                    {activeItem ? (
                        <div className="opacity-90 rotate-2 scale-105 cursor-grabbing">
                            <div className="flex items-center justify-between p-3 bg-white rounded-xl border-2 border-primary shadow-xl w-[280px]">
                                <div className="flex items-center gap-3">
                                    <GripVertical className="w-4 h-4 text-primary" />
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary overflow-hidden">
                                            {activeItem.empleado.nombre.charAt(0)}{activeItem.empleado.apellido?.charAt(0)}
                                        </div>
                                        <div>
                                            <p className="text-sm font-bold text-slate-800 line-clamp-1">
                                                {activeItem.empleado.apellido} {activeItem.empleado.nombre}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ) : null}
                </DragOverlay>

            </DndContext>
        </div>
    );
}
