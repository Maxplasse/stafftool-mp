import { Briefcase } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface MissionsListProps {
  missions: Array<{
    id: string;
    label: string;
    client?: string;
    type: string;
    monthly_days?: number;
    cra?: Array<{
      days_count: number;
      date: string;
    }>;
  }>;
  onMissionClick: (mission: { id: string; label: string }) => void;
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

  return (
    <div className="rounded-lg border bg-card mt-4">
      {missions.length === 0 ? (
        <div className="p-4 text-muted-foreground">Aucune mission pour le moment.</div>
      ) : (
        <div className="divide-y">
          <div className="grid grid-cols-4 p-2 bg-accent/50 font-medium">
            <div>Mission</div>
            <div>Client</div>
            <div>Type</div>
            <div>CRA (reportés / prévus)</div>
          </div>
          
          {missions.map((mission) => (
            <div
              key={mission.id}
              onClick={() => onMissionClick({ id: mission.id, label: mission.label })}
              className="grid grid-cols-4 py-2 px-4 items-center hover:bg-accent/50 transition-colors cursor-pointer"
            >
              <div className="flex items-center space-x-3">
                <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                  <Briefcase className="h-4 w-4 text-primary" />
                </div>
                <div className="font-medium">{mission.label}</div>
              </div>
              <div className="text-muted-foreground">{mission.client}</div>
              <div>
                <Badge className={getTypeColor(mission.type)}>
                  {mission.type === 'internal' ? 'Interne' : 'Refacturable'}
                </Badge>
              </div>
              <div>
                {getReportedDays(mission.cra)} / {mission.monthly_days || 0}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
