'use client';

import { createContext, useContext, useState, ReactNode } from 'react';

interface EmployeePanelContextType {
    isPanelOpen: boolean;
    setIsPanelOpen: (isOpen: boolean) => void;
}

const EmployeePanelContext = createContext<EmployeePanelContextType | undefined>(undefined);

export function EmployeePanelProvider({ children }: { children: ReactNode }) {
    const [isPanelOpen, setIsPanelOpen] = useState(false);

    return (
        <EmployeePanelContext.Provider value={{ isPanelOpen, setIsPanelOpen }}>
            {children}
        </EmployeePanelContext.Provider>
    );
}

export function useEmployeePanel() {
    const context = useContext(EmployeePanelContext);
    if (context === undefined) {
        throw new Error('useEmployeePanel must be used within EmployeePanelProvider');
    }
    return context;
}
