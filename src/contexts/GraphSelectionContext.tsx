import { createContext, useContext, ReactNode } from 'react';

interface GraphSelectionContextType {
  isSelecting: boolean;
  setIsSelecting: (value: boolean) => void;
  selectedRows: string[];
  handleRowSelection: (rowId: string) => void;
}

export const GraphSelectionContext = createContext<GraphSelectionContextType | null>(null);

export function useGraphSelection() {
  const context = useContext(GraphSelectionContext);
  if (!context) throw new Error('useGraphSelection must be used within GraphSelectionProvider');
  return context;
}