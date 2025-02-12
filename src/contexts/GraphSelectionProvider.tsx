import { ReactNode, useState } from 'react';
import { GraphSelectionContext } from './GraphSelectionContext';

interface GraphSelectionProviderProps {
  children: ReactNode;
}

export function GraphSelectionProvider({ children }: GraphSelectionProviderProps) {
  const [isSelecting, setIsSelecting] = useState(false);
  const [selectedRows, setSelectedRows] = useState<string[]>([]);

  const handleRowSelection = (rowId: string) => {
    if (!isSelecting) return;
    setSelectedRows(prev => {
      const newSelection = prev.includes(rowId)
        ? prev.filter(id => id !== rowId)
        : [...prev, rowId];
      
      if (newSelection.length === 2) {
        setIsSelecting(false);
      }
      return newSelection;
    });
  };

  return (
    <GraphSelectionContext.Provider value={{ 
      isSelecting, 
      setIsSelecting,
      selectedRows, 
      handleRowSelection 
    }}>
      {children}
    </GraphSelectionContext.Provider>
  );
} 