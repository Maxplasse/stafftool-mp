import { FileX2 } from "lucide-react";

interface EmptyStateProps {
  message?: string;
}

export const EmptyState = ({ message = "Aucune mission trouvée" }: EmptyStateProps) => {
  return (
    <div className="flex flex-col items-center justify-center p-8 text-gray-500">
      <FileX2 className="w-12 h-12 mb-4" />
      <p className="text-lg font-medium">{message}</p>
    </div>
  );
}; 