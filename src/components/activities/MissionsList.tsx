import { Briefcase } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface MissionsListProps {
  missions: Array<{
    id: string;  // mission_consultant id
    mission: {   // mission data
      id: string;
      label: string;
      type: string;
      client: { name: string }; // Updated to match the actual structure
    };
    monthly_days?: number;
    reported_days: number;
    status?: 'pipeline' | 'signed' | 'completed';
  }>;
  onMissionClick: (mission: { id: string; label: string; mission_consultant_id: string }) => void;
  selectedMonth?: number;
  selectedYear?: number;
}

export function MissionsList({ missions, onMissionClick }: MissionsListProps) {
  const getTypeColor = (type: string) => {
    const colors: Record<string, string> = {
      "internal": "bg-blue-100 text-blue-800",
      "billable": "bg-green-100 text-green-800",
    };
    return colors[type] || "bg-gray-100 text-gray-800";
  };

  const getReportedDays = (cra?: Array<{ days_count: number; date: string }>) => {
    if (!cra) return 0;
    
    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();
    
    return cra
      .filter(entry => {
        const entryDate = new Date(entry.date);
        return entryDate.getMonth() === currentMonth && 
               entryDate.getFullYear() === currentYear;
      })
      .reduce((sum, entry) => sum + entry.days_count, 0);
  };

  // Helper function to get client name from mission data
  const getClientName = (mission: any) => {
    if (mission.client && mission.client.name) {
      return mission.client.name;
    } else {
      return "-";
    }
  };

  // Calculate totals for the CRA column
  const totalReportedDays = missions.reduce((sum, mission) => sum + mission.reported_days, 0);
  const totalMonthlyDays = missions.reduce((sum, mission) => sum + (mission.monthly_days || 0), 0);

  return (
    <div className="rounded-lg border bg-card mt-4">
      {!missions || missions.length === 0 ? (
        <div className="p-4 text-muted-foreground">Aucune mission pour le moment.</div>
      ) : (
        <div className="divide-y">
          <div className="grid grid-cols-4 p-2 bg-accent/50 font-medium">
            <div key="header-mission">Mission</div>
            <div key="header-client" className="ml-8">Client</div>
            <div key="header-type">Type</div>
            <div key="header-cra">CRA (reportés / prévus)</div>
          </div>
          
          {missions.map((missionConsultant, index) => (
            <div
              key={`mission-${missionConsultant?.id ?? index}`}
              onClick={() => onMissionClick({ 
                id: missionConsultant.mission.id, 
                label: missionConsultant.mission.label,
                mission_consultant_id: missionConsultant.id
              })}
              className="grid grid-cols-4 py-2 px-4 items-center hover:bg-accent/50 transition-colors cursor-pointer"
            >
              <div className="flex items-center space-x-3">
                <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                  <Briefcase className="h-4 w-4 text-primary" />
                </div>
                <div className="font-medium">{missionConsultant.mission.label}</div>
              </div>
              <div className="text-muted-foreground ml-8">
                {getClientName(missionConsultant.mission)}
              </div>
              <div>
                <Badge className={getTypeColor(missionConsultant.mission.type)}>
                  {missionConsultant.mission.type === 'internal' ? 'Interne' : 'Facturable'}
                </Badge>
              </div>
              <div>
                {missionConsultant.reported_days} / {missionConsultant.monthly_days || 0}
              </div>
            </div>
          ))}
          
          {/* Total row */}
          <div className="grid grid-cols-4 py-2 px-4 items-center bg-accent/30 font-medium">
            <div>Total</div>
            <div className="ml-8"></div>
            <div></div>
            <div>
              {totalReportedDays} / {totalMonthlyDays}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
