
import { Filter } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface ActivityFiltersProps {
  selectedType: string;
  onTypeChange: (value: string) => void;
}

export function ActivityFilters({ selectedType, onTypeChange }: ActivityFiltersProps) {
  return (
    <div className="mt-6 flex justify-end items-center gap-2">
      <Filter className="h-4 w-4 text-muted-foreground" />
      <span className="text-sm text-muted-foreground">Filtrer par type:</span>
      <Select value={selectedType} onValueChange={onTypeChange}>
        <SelectTrigger className="w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Tous les types</SelectItem>
          <SelectItem value="internal">Interne</SelectItem>
          <SelectItem value="billable">Refacturable</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
