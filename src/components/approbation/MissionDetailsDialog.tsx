import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

interface Mission {
  id: string;
  name: string;
  client: {
    name: string;
  };
}

interface MissionConsultant {
  id: string;
  monthly_days: Array<{
    days: number;
    month: string;
  }>;
  mission: {
    label: string;
    client: {
      name: string;
    };
  };
}

interface SupabaseResponse<T> {
  data: T[] | null;
  error: any;
}

interface MissionDetailsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  consultantId: string | null;
  month: string | null;
}

interface AbsenceEntry {
  id: string;
  type: string;
  days: number;
}

export function MissionDetailsDialog({ isOpen, onClose, consultantId, month }: MissionDetailsDialogProps) {
  const [year, monthNum] = month?.split('-') || [];
  
  const { data: missionDetails } = useQuery({
    queryKey: ["mission-details", consultantId, month],
    queryFn: async () => {
      if (!consultantId || !month) return [];

      console.log('1. Looking for missions for consultant:', consultantId, 'in month:', month);

      const { data: consultantMissions, error: missionsError } = await supabase
        .from('mission_consultants')
        .select(`
          id,
          monthly_days,
          mission:missions!inner (
            label,
            client:clients!inner (
              name
            )
          )
        `)
        .eq('consultant_id', consultantId);

      const { data: absences, error: absencesError } = await supabase
        .from('absences')
        .select(`
          id,
          type,
          days_count,
          start_date,
          end_date
        `)
        .eq('user_id', consultantId)
        .gte('start_date', `${month}-01`)
        .lte('end_date', `${month}-31`);

      console.log('Raw missions:', consultantMissions);

      // Filter missions that have positive days for the selected month
      const missionsWithDays = consultantMissions?.filter(mission => {
        // monthly_days is already an array, no need to parse
        const monthEntry = mission.monthly_days.find(md => 
          md.month === month && md.days > 0
        );
        
        return !!monthEntry;
      });

      console.log('Filtered missions:', missionsWithDays);

      // Process missions
      const missionsWithDaysProcessed = missionsWithDays?.map(mission => {
        const monthData = mission.monthly_days.find(md => md.month === month)!;
        return {
          id: mission.id,
          missionName: mission.mission.label,
          clientName: mission.mission.client.name,
          plannedDays: monthData.days,
          reportedDays: 0,
          isAbsence: false
        };
      }) || [];

      // Process absences
      const absenceEntries = absences?.map(absence => {
        console.log('Processing absence:', absence);
        return {
          id: absence.id,
          missionName: `Absence - ${absence.type}`,
          clientName: '',
          plannedDays: absence.days_count,
          reportedDays: 0,
          isAbsence: true
        };
      }) || [];

      console.log('Processed absences:', absenceEntries);

      // Combine missions and absences
      return [...missionsWithDaysProcessed, ...absenceEntries];
    },
    enabled: isOpen && !!consultantId && !!month
  });

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Détails des missions - {monthNum}/{year}
          </DialogTitle>
          <DialogDescription>
            Liste des missions et jours déclarés pour ce mois
          </DialogDescription>
        </DialogHeader>
        <div className="mt-4 space-y-6">
          {/* Missions Section */}
          <div>
            <h3 className="font-semibold mb-2">Missions</h3>
            <table className="w-full">
              <thead>
                <tr>
                  <th className="text-left">Mission</th>
                  <th className="text-right">Jours prévus</th>
                  <th className="text-right">Jours déclarés</th>
                </tr>
              </thead>
              <tbody>
                {missionDetails?.filter(entry => !entry.isAbsence).map(mission => (
                  <tr key={mission.id} className="border-t">
                    <td className="py-2">
                      {mission.missionName}
                      {mission.clientName && ` (${mission.clientName})`}
                    </td>
                    <td className="text-right py-2">{mission.plannedDays}</td>
                    <td className="text-right py-2">{mission.reportedDays}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Absences Section */}
          <div>
            <h3 className="font-semibold mb-2">Absences</h3>
            <table className="w-full">
              <thead>
                <tr>
                  <th className="text-left">Type</th>
                  <th className="text-right">Jours</th>
                  <th className="text-right"></th>
                </tr>
              </thead>
              <tbody>
                {missionDetails?.filter(entry => entry.isAbsence).map(absence => (
                  <tr key={absence.id} className="border-t">
                    <td className="py-2">{absence.missionName.replace('Absence - ', '')}</td>
                    <td className="text-right py-2">{absence.plannedDays}</td>
                    <td></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Total Section */}
          <div>
            <table className="w-full">
              <tbody>
                <tr className="border-t font-bold">
                  <td className="py-2">Total</td>
                  <td className="text-right py-2">
                    {missionDetails?.reduce((sum, m) => sum + m.plannedDays, 0)}
                  </td>
                  <td className="text-right py-2">
                    {missionDetails?.filter(m => !m.isAbsence).reduce((sum, m) => sum + m.reportedDays, 0)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
} 