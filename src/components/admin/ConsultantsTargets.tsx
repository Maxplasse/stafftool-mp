import { useState, useEffect } from "react";
import { useConsultantsTargets } from "@/hooks/useConsultantsTargets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { supabase } from "@/integrations/supabase/client";
import { YearFilter } from "@/components/dashboard/YearFilter";

interface Team {
  id: string;
  name: string;
}

interface EditingTarget {
  [key: string]: number; // Format: "teamId-month"
}

export function ConsultantsTargets() {
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const { data: targets, isLoading: targetsLoading, updateTarget } = useConsultantsTargets(selectedYear);
  const [teams, setTeams] = useState<Team[]>([]);
  const [teamsLoading, setTeamsLoading] = useState(true);
  const [editingTargets, setEditingTargets] = useState<EditingTarget>({});
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    const fetchTeams = async () => {
      console.log('Fetching teams...');
      setTeamsLoading(true);
      
      const { data, error } = await supabase
        .from('teams')
        .select('id, name')
        .order('name');
      
      console.log('Teams fetch result:', data);
      console.log('Teams fetch error:', error);
      
      if (!error && data) {
        setTeams(data);
      }
      setTeamsLoading(false);
    };
    fetchTeams();
  }, []);

  // Generate months for the selected year with proper date format
  const months = Array.from({ length: 12 }, (_, i) => 
    format(new Date(selectedYear, i, 1), 'yyyy-MM-dd')
  );

  console.log('Current state:', {
    teams,
    targets,
    months,
    isLoading: targetsLoading || teamsLoading,
    editingTargets
  });

  const handleValueChange = (teamId: string, month: string, value: string) => {
    const key = JSON.stringify({ teamId, month });
    const newValue = value === '' ? 0 : parseInt(value);
    
    setEditingTargets(prev => ({ ...prev, [key]: newValue }));
    setHasChanges(true);
  };

  const saveChanges = async () => {
    try {
      for (const [key, count] of Object.entries(editingTargets)) {
        const { teamId, month } = JSON.parse(key);
        
        await updateTarget({
          team_id: teamId,
          month: month, // This is now in YYYY-MM-DD format
          target_count: count
        });
      }
      setEditingTargets({});
      setHasChanges(false);
    } catch (error) {
      console.error('Error saving changes:', error);
    }
  };

  if (targetsLoading || teamsLoading) {
    console.log('Loading state...');
    return <div>Chargement...</div>;
  }

  if (!teams.length) {
    console.log('No teams found');
    return <div>Aucune équipe trouvée</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-end mb-4">
        <YearFilter 
          selectedYear={selectedYear}
          onYearChange={setSelectedYear}
        />
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Équipe</TableHead>
              {months.map(month => (
                <TableHead key={month}>
                  {format(new Date(month), 'MMM yyyy', { locale: fr })}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {teams.map(team => (
              <TableRow key={team.id}>
                <TableCell className="font-medium">{team.name}</TableCell>
                {months.map(month => {
                  const target = targets?.find(t => 
                    t.team_id === team.id && 
                    t.month === month
                  );
                  const key = JSON.stringify({ teamId: team.id, month });
                  const value = key in editingTargets 
                    ? editingTargets[key] 
                    : target?.target_count || 0;
                  
                  return (
                    <TableCell key={month}>
                      <Input
                        type="number"
                        value={value}
                        onChange={(e) => handleValueChange(team.id, month, e.target.value)}
                        className="w-16"
                        min="0"
                      />
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {hasChanges && (
        <div className="flex justify-end gap-2">
          <Button onClick={saveChanges}>
            Sauvegarder les modifications
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setEditingTargets({});
              setHasChanges(false);
            }}
          >
            Annuler
          </Button>
        </div>
      )}
    </div>
  );
} 