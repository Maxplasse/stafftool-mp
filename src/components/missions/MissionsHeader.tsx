
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface MissionsHeaderProps {
  selectedYear: string;
  onYearChange: (year: string) => void;
  onCreateMission: () => void;
}

export function MissionsHeader({ selectedYear, onYearChange, onCreateMission }: MissionsHeaderProps) {
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 5 }, (_, i) => currentYear + i);

  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex items-center gap-4">
        <h1 className="text-2xl font-bold">Nos missions</h1>
        <Select value={selectedYear} onValueChange={onYearChange}>
          <SelectTrigger className="w-32 border-dashed">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {years.map((year) => (
              <SelectItem key={year} value={year.toString()}>
                {year}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Button onClick={onCreateMission}>
        <Plus className="h-4 w-4 mr-2" />
        Nouvelle mission
      </Button>
    </div>
  );
}
