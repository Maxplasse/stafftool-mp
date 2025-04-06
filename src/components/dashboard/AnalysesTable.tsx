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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useState } from "react";

interface MissionConsultant {
  consultant: {
    id: string;
    team: string;
    cjm: number;
  };
  monthly_days: Array<{
    month: string;  // Format is "YYYY-MM"
    days: number;
    tjm: number;   // TJM value present in each monthly entry
  }>;
  status?: 'pipeline' | 'signed';
}

interface Mission {
  id: string;
  label: string;
  start_date: string;
  total_budget: number;
  consultant_cost: number;
  status?: 'pipeline' | 'signed' | 'completed';
  client: {
    name: string;
  };
  mission_consultants: MissionConsultant[];
}

interface PipelineMission {
  id: string;
  name: string;
  months: {[key: string]: number};
}

interface AnalysesTableProps {
  selectedYear: number;
  selectedMonth: number | null;
  selectedTeam: string | null;
  searchQuery: string;
}

export function AnalysesTable({ selectedYear, selectedMonth, selectedTeam, searchQuery }: AnalysesTableProps) {
  const [activeTab, setActiveTab] = useState("rentabilite");
  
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
            monthly_days,
            status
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

  const { data: pipelineMissions } = useQuery({
    queryKey: ["pipe-missions-analyses", selectedYear, selectedTeam, searchQuery],
    queryFn: async () => {
      // Start with base query without filter conditions
      let query = supabase
        .from('missions')
        .select(`
          id,
          label,
          status,
          mission_consultants (
            consultant:profiles (
              id,
              team,
              cjm
            ),
            monthly_days,
            status
          )
        `)
        .gte('start_date', `${selectedYear}-01-01`)
        .lt('start_date', `${selectedYear + 1}-01-01`)
        .ilike('label', `%${searchQuery}%`)
        .order('label');
      
      // Apply team filter only if a team is selected
      if (selectedTeam && selectedTeamName) {
        query = query.eq('mission_consultants.consultant.team', selectedTeamName);
      }
      
      // Split the OR condition into two separate queries and combine results
      const pipelineMissionsQuery = query.eq('status', 'pipeline');
      const { data: pipelineMissionsData, error: pipelineMissionsError } = await pipelineMissionsQuery;
      
      if (pipelineMissionsError) {
        console.error("Pipeline missions query error:", pipelineMissionsError);
        throw pipelineMissionsError;
      }
      
      const consultantPipelineQuery = query.eq('mission_consultants.status', 'pipeline');
      const { data: consultantPipelineData, error: consultantPipelineError } = await consultantPipelineQuery;
      
      if (consultantPipelineError) {
        console.error("Consultant pipeline query error:", consultantPipelineError);
        throw consultantPipelineError;
      }
      
      // Combine results, removing duplicates
      const combinedData = [...(pipelineMissionsData || [])];
      
      // Add items from second query that aren't in the first
      (consultantPipelineData || []).forEach(item => {
        if (!combinedData.some(existingItem => existingItem.id === item.id)) {
          combinedData.push(item);
        }
      });
      
      // Add a console log to check the data structure
      if (combinedData.length > 0 && combinedData[0].mission_consultants.length > 0) {
        console.log("Sample mission consultant data:", combinedData[0].mission_consultants[0]);
        console.log("Sample monthly_days entry:", combinedData[0].mission_consultants[0].monthly_days?.[0]);
      }
      
      // Transform data to match the expected format for the Pipe table
      return combinedData.map(mission => {
        const monthValues: {[key: string]: number} = {};
        
        // Initialize all months with 0
        for (let i = 0; i < 12; i++) {
          monthValues[i.toString()] = 0;
        }
        
        // Sum up monetary values (tjm * days) for each month from all consultants with pipeline status
        mission.mission_consultants.forEach(mc => {
          // Only process consultants with pipeline status
          if (mc.status === 'pipeline') {
            (mc.monthly_days || []).forEach(md => {
              // The month format is "YYYY-MM", we need to extract just the month number
              if (typeof md.month === 'string' && md.month.includes('-')) {
                // Extract just the month part and convert to 0-based index (e.g., "2025-01" -> 0 for January)
                const monthStr = md.month.split('-')[1];
                const monthIndex = parseInt(monthStr) - 1; 
                
                // Get the tjm directly from the monthly_days entry
                const tjm = md.tjm || 0;
                
                if (!isNaN(monthIndex) && monthIndex >= 0 && monthIndex < 12) {
                  // Calculate financial value: tjm * days
                  monthValues[monthIndex.toString()] += (md.days || 0) * tjm;
                }
              }
            });
          }
        });
        
        return {
          id: mission.id,
          name: mission.label,
          months: monthValues
        };
      }) || [];
    }
  });

  return (
    <Tabs defaultValue="rentabilite" className="w-full" onValueChange={setActiveTab}>
      <TabsList>
        <TabsTrigger value="rentabilite">Rentabilité</TabsTrigger>
        <TabsTrigger value="pipe">Pipe</TabsTrigger>
      </TabsList>
      
      <TabsContent value="rentabilite">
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
      </TabsContent>
      
      <TabsContent value="pipe">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Mission</TableHead>
              <TableHead className="text-right">Janvier</TableHead>
              <TableHead className="text-right">Février</TableHead>
              <TableHead className="text-right">Mars</TableHead>
              <TableHead className="text-right">Avril</TableHead>
              <TableHead className="text-right">Mai</TableHead>
              <TableHead className="text-right">Juin</TableHead>
              <TableHead className="text-right">Juillet</TableHead>
              <TableHead className="text-right">Août</TableHead>
              <TableHead className="text-right">Sept.</TableHead>
              <TableHead className="text-right">Octobre</TableHead>
              <TableHead className="text-right">Nov.</TableHead>
              <TableHead className="text-right">Déc.</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pipelineMissions?.map((mission) => (
              <TableRow key={mission.id}>
                <TableCell>{mission.name}</TableCell>
                <TableCell className="text-right">{(mission.months["0"] || 0).toLocaleString()}€</TableCell>
                <TableCell className="text-right">{(mission.months["1"] || 0).toLocaleString()}€</TableCell>
                <TableCell className="text-right">{(mission.months["2"] || 0).toLocaleString()}€</TableCell>
                <TableCell className="text-right">{(mission.months["3"] || 0).toLocaleString()}€</TableCell>
                <TableCell className="text-right">{(mission.months["4"] || 0).toLocaleString()}€</TableCell>
                <TableCell className="text-right">{(mission.months["5"] || 0).toLocaleString()}€</TableCell>
                <TableCell className="text-right">{(mission.months["6"] || 0).toLocaleString()}€</TableCell>
                <TableCell className="text-right">{(mission.months["7"] || 0).toLocaleString()}€</TableCell>
                <TableCell className="text-right">{(mission.months["8"] || 0).toLocaleString()}€</TableCell>
                <TableCell className="text-right">{(mission.months["9"] || 0).toLocaleString()}€</TableCell>
                <TableCell className="text-right">{(mission.months["10"] || 0).toLocaleString()}€</TableCell>
                <TableCell className="text-right">{(mission.months["11"] || 0).toLocaleString()}€</TableCell>
              </TableRow>
            ))}
            
            {/* Add a total row at the bottom */}
            {pipelineMissions && pipelineMissions.length > 0 && (
              <TableRow className="font-bold">
                <TableCell>TOTAL</TableCell>
                <TableCell className="text-right">
                  {pipelineMissions.reduce((sum, mission) => sum + (mission.months["0"] || 0), 0).toLocaleString()}€
                </TableCell>
                <TableCell className="text-right">
                  {pipelineMissions.reduce((sum, mission) => sum + (mission.months["1"] || 0), 0).toLocaleString()}€
                </TableCell>
                <TableCell className="text-right">
                  {pipelineMissions.reduce((sum, mission) => sum + (mission.months["2"] || 0), 0).toLocaleString()}€
                </TableCell>
                <TableCell className="text-right">
                  {pipelineMissions.reduce((sum, mission) => sum + (mission.months["3"] || 0), 0).toLocaleString()}€
                </TableCell>
                <TableCell className="text-right">
                  {pipelineMissions.reduce((sum, mission) => sum + (mission.months["4"] || 0), 0).toLocaleString()}€
                </TableCell>
                <TableCell className="text-right">
                  {pipelineMissions.reduce((sum, mission) => sum + (mission.months["5"] || 0), 0).toLocaleString()}€
                </TableCell>
                <TableCell className="text-right">
                  {pipelineMissions.reduce((sum, mission) => sum + (mission.months["6"] || 0), 0).toLocaleString()}€
                </TableCell>
                <TableCell className="text-right">
                  {pipelineMissions.reduce((sum, mission) => sum + (mission.months["7"] || 0), 0).toLocaleString()}€
                </TableCell>
                <TableCell className="text-right">
                  {pipelineMissions.reduce((sum, mission) => sum + (mission.months["8"] || 0), 0).toLocaleString()}€
                </TableCell>
                <TableCell className="text-right">
                  {pipelineMissions.reduce((sum, mission) => sum + (mission.months["9"] || 0), 0).toLocaleString()}€
                </TableCell>
                <TableCell className="text-right">
                  {pipelineMissions.reduce((sum, mission) => sum + (mission.months["10"] || 0), 0).toLocaleString()}€
                </TableCell>
                <TableCell className="text-right">
                  {pipelineMissions.reduce((sum, mission) => sum + (mission.months["11"] || 0), 0).toLocaleString()}€
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TabsContent>
    </Tabs>
  );
} 