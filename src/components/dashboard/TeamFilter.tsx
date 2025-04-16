import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

interface TeamFilterProps {
  selectedTeam: string | null;
  onTeamChange: (teamId: string | null) => void;
}

export function TeamFilter({ selectedTeam, onTeamChange }: TeamFilterProps) {
  const { data: teams } = useQuery({
    queryKey: ['teams'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('teams')
        .select('id, name')
        .not('name', 'ilike', 'AF')
        .order('name');
      
      if (error) throw error;
      return data;
    }
  });

  return (
    <Select
      value={selectedTeam || "all"}
      onValueChange={(value) => onTeamChange(value === "all" ? null : value)}
    >
      <SelectTrigger className="w-[180px]">
        <SelectValue placeholder="Toutes les équipes" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">Toutes les équipes</SelectItem>
        {teams?.filter(team => !/^af$/i.test(team.name)).map((team) => (
          <SelectItem key={team.id} value={team.id}>
            {team.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
} 