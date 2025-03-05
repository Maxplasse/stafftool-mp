import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface MissionConsultant {
  consultant: {
    id: string;
    team: string;
    cjm: number;
  };
  monthly_days: Array<{
    month: string;
    days: number;
  }>;
}

interface Mission {
  id: string;
  label: string;
  start_date: string;
  total_budget: number;
  consultant_cost: number;
  client: {
    name: string;
  };
  mission_consultants: MissionConsultant[];
}

interface AnalysesTableProps {
  selectedYear: number;
  selectedMonth: number | null;
  selectedTeam: string | null;
  searchQuery: string;
}

export function AnalysesTable({ selectedYear, selectedMonth, selectedTeam, searchQuery }: AnalysesTableProps) {
  // Get teams data first
  const { data: teams } = useQuery({
    queryKey: ['teams'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('teams')
        .select('id, name')
        .order('name');
      
      if (error) throw error;
      return data;
    }
  });

  // Get selected team name
  const selectedTeamName = teams?.find(t => t.id === selectedTeam)?.name?.toLowerCase();

  const { data: missions } = useQuery({
    queryKey: ["missions-analyses", selectedYear, selectedMonth, selectedTeam, searchQuery],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('missions')
        .select(`
          id,
          label,
          start_date,
          total_budget,
          consultant_cost,
          client:clients (
            name
          ),
          mission_consultants!inner (
            consultant:profiles!inner (
              id,
              team,
              cjm
            ),
            monthly_days
          )
        `)
        .gte('start_date', `${selectedYear}-01-01`)
        .lt('start_date', `${selectedYear + 1}-01-01`)
        .ilike('label', `%${searchQuery}%`)
        .eq(selectedTeam ? 'mission_consultants.consultant.team' : '', selectedTeamName || '')
        .order('label') as { data: Mission[] | null; error: any };

      if (error) throw error;

      // Filter and transform missions
      return data?.map(mission => {
        // Calculate total days and cost for each consultant
        const consultantCosts = mission.mission_consultants.map(mc => {
          const monthlyDays = mc.monthly_days || [];
          const totalDays = monthlyDays.reduce((sum, md) => sum + (md.days || 0), 0);
          return {
            days: totalDays,
            cost: totalDays * (mc.consultant.cjm || 0)
          };
        });

        // Sum up all consultant costs
        const totalCost = consultantCosts.reduce((sum, cc) => sum + cc.cost, 0);

        return {
          id: mission.id,
          name: mission.label,
          budgetConsultant: mission.total_budget,
          costConsultant: totalCost,
          rentaConsultant: `${(mission.total_budget - totalCost).toLocaleString()}€ (${mission.total_budget ? ((mission.total_budget - totalCost) / mission.total_budget * 100).toFixed(0) : 0}%)`,
          budgetCR: 0,
          costCR: 0,
          rentaCR: '0%',
          rentaGlobale: '0%'
        };
      }) || [];
    }
  });

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Mission</TableHead>
          <TableHead className="text-right">Budget CLT</TableHead>
          <TableHead className="text-right">Coût CLT</TableHead>
          <TableHead className="text-right">Renta. CLT</TableHead>
          <TableHead className="text-right">Budget CR</TableHead>
          <TableHead className="text-right">Coût CR</TableHead>
          <TableHead className="text-right">Renta. CR</TableHead>
          <TableHead className="text-right">Renta. globale</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {missions?.map((mission) => (
          <TableRow key={mission.id}>
            <TableCell>{mission.name}</TableCell>
            <TableCell className="text-right">{mission.budgetConsultant}</TableCell>
            <TableCell className="text-right">{mission.costConsultant}</TableCell>
            <TableCell className="text-right">{mission.rentaConsultant}</TableCell>
            <TableCell className="text-right">{mission.budgetCR}</TableCell>
            <TableCell className="text-right">{mission.costCR}</TableCell>
            <TableCell className="text-right">{mission.rentaCR}</TableCell>
            <TableCell className="text-right">{mission.rentaGlobale}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
} 