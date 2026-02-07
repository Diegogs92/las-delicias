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
    // Return default values if used outside provider (for global components)
    if (context === undefined) {
        return {
            isPanelOpen: false,
            setIsPanelOpen: () => { },
        };
    }
    return context;
}
