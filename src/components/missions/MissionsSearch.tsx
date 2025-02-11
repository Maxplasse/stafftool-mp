
import { Plus, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface MissionsSearchProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onCreateMission: () => void;
}

export function MissionsSearch({ searchQuery, onSearchChange, onCreateMission }: MissionsSearchProps) {
  return (
    <div className="flex items-center gap-4">
      <div className="relative flex-1 max-w-md">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Rechercher une mission, un client"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          className="pl-9"
        />
      </div>
      <Button onClick={onCreateMission}>
        <Plus className="h-4 w-4 mr-2" />
        Nouvelle mission
      </Button>
    </div>
  );
}
