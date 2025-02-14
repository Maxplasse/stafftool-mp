import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FileX } from "lucide-react";

interface CRA {
  id?: string;
  user_id: string;
  mission_id: string;
  date: string;
  duration: number;
  revenue: number;
  cost: number;
  days_count: number;
  days_list: string[];
  status: 'en_cours' | 'soumis' | 'valide';
  month: string;
  year: number;
}

interface CRATableProps {
  missions: Array<{
    id: string;
    name: string;
    client: string;
    tjm?: number;
    cjm?: number;
  }>;
  days: number;
  month: string;
  year: number;
  userId: string;
}

export function CRATable({ missions, days, month, year, userId }: CRATableProps) {
  const { toast } = useToast();
  const [cras, setCras] = useState<Record<string, Record<number, number>>>({});
  const daysArray = Array.from({ length: days }, (_, i) => i + 1);

  // Load existing CRAs for the month
  useEffect(() => {
    const loadCRAs = async () => {
      const { data, error } = await supabase
        .from('cra')
        .select('*')
        .eq('user_id', userId)
        .eq('month', new Date(year, parseInt(month.toString()) - 1, 1).toISOString().split('T')[0])
        .eq('year', year);

      if (error) {
        toast({
          title: "Erreur",
          description: "Impossible de charger les CRAs",
          variant: "destructive",
        });
        return;
      }

      // Transform data into easier to use format
      const craMap: Record<string, Record<number, number>> = {};
      data?.forEach((cra: CRA) => {
        if (!craMap[cra.mission_id]) {
          craMap[cra.mission_id] = {};
        }
        // For each date in days_list, add its duration
        cra.days_list.forEach(dateStr => {
          const day = new Date(dateStr).getDate();
          craMap[cra.mission_id][day] = cra.duration;
        });
      });
      setCras(craMap);
    };

    loadCRAs();
  }, [userId, month, year, toast]);

  const handleDurationChange = async (missionId: string, day: number, duration: number) => {
    const mission = missions.find(m => m.id === missionId);
    if (!mission) return;

    const date = new Date(year, parseInt(month.toString()) - 1, day);
    const formattedDate = date.toISOString().split('T')[0];
    const monthDate = new Date(year, parseInt(month.toString()) - 1, 1)
      .toISOString()
      .split('T')[0];

    try {
      // First, get the CRA for this month and mission if it exists
      const { data: existingMonthCRA, error: monthFetchError } = await supabase
        .from('cra')
        .select('*')
        .eq('user_id', userId)
        .eq('mission_id', missionId)
        .eq('month', monthDate)
        .single();

      if (monthFetchError && monthFetchError.code !== 'PGRST116') {
        throw monthFetchError;
      }

      // Get the previous duration for this day if it exists
      const previousDuration = cras[missionId]?.[day] || 0;
      
      // Calculate the difference in duration
      const durationDiff = duration - previousDuration;

      if (existingMonthCRA) {
        // Update existing monthly CRA
        const updatedDaysList = duration > 0
          ? [...new Set([...existingMonthCRA.days_list, formattedDate])]
          : existingMonthCRA.days_list.filter(d => d !== formattedDate);

        const { error } = await supabase
          .from('cra')
          .update({
            revenue: existingMonthCRA.revenue + (mission.tjm || 0) * durationDiff,
            cost: existingMonthCRA.cost + (mission.cjm || 0) * durationDiff,
            days_count: existingMonthCRA.days_count + durationDiff,
            days_list: updatedDaysList,
            status: 'en_cours'
          })
          .eq('id', existingMonthCRA.id);

        if (error) throw error;
      } else if (duration > 0) {
        // Create new monthly CRA
        const { error } = await supabase
          .from('cra')
          .insert([{
            user_id: userId,
            mission_id: missionId,
            date: formattedDate,
            duration: duration,
            revenue: (mission.tjm || 0) * duration,
            cost: (mission.cjm || 0) * duration,
            days_count: duration,
            days_list: [formattedDate],
            status: 'en_cours',
            month: monthDate,
            year
          }]);

        if (error) throw error;
      }

      // Update local state
      setCras(prev => ({
        ...prev,
        [missionId]: {
          ...(prev[missionId] || {}),
          [day]: duration
        }
      }));

      toast({
        title: "Succès",
        description: "CRA mis à jour",
      });
    } catch (error: any) {
      console.error('Error updating CRA:', error);
      toast({
        title: "Erreur",
        description: error.message || "Impossible de mettre à jour le CRA",
        variant: "destructive",
      });
    }
  };

  // Add function to format month name
  const getMonthName = (monthNumber: number | string) => {
    return new Date(2024, Number(monthNumber) - 1)
      .toLocaleString('fr-FR', { month: 'long' });
  };

  if (missions.length === 0) {
    return (
      <div className="border rounded-lg p-8">
        <div className="flex flex-col items-center justify-center text-muted-foreground">
          <FileX className="h-12 w-12 mb-4" />
          <p>Aucune mission pour le moment</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-lg font-semibold">
          Saisie du mois de {getMonthName(month)}
        </h2>
        <div className="flex gap-2">
          <Button variant="outline" size="sm">
            Copier semaine précédente
          </Button>
          <Button variant="outline" size="sm">
            Remplir jours ouvrés (1j)
          </Button>
          <Button variant="outline" size="sm">
            Effacer tout
          </Button>
        </div>
      </div>

      <div className="border rounded-lg overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead 
                className="w-[400px] sticky left-0 bg-background z-20 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]"
              >
                Mission
              </TableHead>
              {daysArray.map(day => (
                <TableHead key={day} className="text-center min-w-[60px]">
                  {day}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {missions.map(mission => (
              <TableRow key={mission.id}>
                <TableCell 
                  className="font-medium sticky left-0 bg-background z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]"
                >
                  {mission.name}
                  <div className="text-sm text-muted-foreground">
                    {mission.client}
                  </div>
                </TableCell>
                {daysArray.map(day => (
                  <TableCell key={day} className="p-0 min-w-[60px]">
                    <Select
                      value={String(cras[mission.id]?.[day] || "0")}
                      onValueChange={(value) => handleDurationChange(mission.id, day, Number(value))}
                    >
                      <SelectTrigger className="h-12 w-full border-0 focus:ring-0">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="0">-</SelectItem>
                        <SelectItem value="0.5">0.5</SelectItem>
                        <SelectItem value="1">1</SelectItem>
                      </SelectContent>
                    </Select>
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
} 