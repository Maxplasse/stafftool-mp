
import { Briefcase } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface Mission {
  id: string;
  label: string;
  type: string;
  clients?: {
    name: string;
  };
}

interface MissionsListProps {
  missions: Mission[];
}

export function MissionsList({ missions }: MissionsListProps) {
  const getTypeColor = (type: string) => {
    const colors: Record<string, string> = {
      "internal": "bg-blue-100 text-blue-800",
      "billable": "bg-green-100 text-green-800",
    };
    return colors[type] || "bg-gray-100 text-gray-800";
  };

  return (
    <div className="rounded-lg border bg-card mt-4">
      {missions.length === 0 ? (
        <div className="p-4 text-muted-foreground">Aucune mission pour le moment.</div>
      ) : (
        <div className="divide-y">
          <div className="grid grid-cols-3 p-2 bg-accent/50 font-medium">
            <div>Mission</div>
            <div>Client</div>
            <div>Type</div>
          </div>
          
          {missions.map((mission) => (
            <div
              key={mission.id}
              className="grid grid-cols-3 py-2 px-4 items-center hover:bg-accent/50 transition-colors"
            >
              <div className="flex items-center space-x-3">
                <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                  <Briefcase className="h-4 w-4 text-primary" />
                </div>
                <div className="font-medium">{mission.label}</div>
              </div>
              <div className="text-muted-foreground">{mission.clients?.name}</div>
              <div>
                <Badge className={getTypeColor(mission.type)}>
                  {mission.type === 'internal' ? 'Interne' : 'Refacturable'}
                </Badge>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
