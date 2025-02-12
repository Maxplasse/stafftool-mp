import { Briefcase } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface Mission {
  id: string;
  label: string;
  type: string;
  status: string;
  clients?: {
    name: string;
  };
  mission_consultants?: Array<{
    profiles?: {
      full_name?: string;
    };
  }>;
}

interface MissionsListProps {
  missions: Mission[];
  isLoading: boolean;
  onMissionSelect: (mission: Mission) => void;
}

export function MissionsList({ missions, isLoading, onMissionSelect }: MissionsListProps) {
  const getTypeColor = (type: string) => {
    const colors: Record<string, string> = {
      "internal": "bg-blue-100 text-blue-800",
      "billable": "bg-green-100 text-green-800",
    };
    return colors[type] || "bg-gray-100 text-gray-800";
  };

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      "pipeline": "bg-yellow-100 text-yellow-800",
      "signed": "bg-green-100 text-green-800",
      "completed": "bg-purple-100 text-purple-800",
    };
    return colors[status] || "bg-gray-100 text-gray-800";
  };

  if (isLoading) {
    return <div className="p-4">Chargement des missions...</div>;
  }

  if (missions.length === 0) {
    return <div className="p-4 text-muted-foreground">Aucune mission pour le moment.</div>;
  }

  return (
    <div className="divide-y">
      <div className="grid grid-cols-4 p-2 bg-accent/50 font-medium">
        <div>Mission</div>
        <div>Client</div>
        <div>Type</div>
        <div>Statut</div>
      </div>
      
      {missions.map((mission) => (
        <div
          key={mission.id}
          onClick={() => onMissionSelect(mission)}
          className="grid grid-cols-4 py-2 px-4 items-center hover:bg-accent/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center space-x-3">
            <div className={cn(
              "flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center",
              mission.type === 'internal' 
                ? "bg-[#EEF1FF]" // Light purple/blue for internal missions
                : "bg-secondary" // Different background for billable missions
            )}>
              {mission.type === 'internal' ? (
                <img 
                  src="/logo_digi.svg"
                  alt="Digi" 
                  className="w-4 h-4" // Smaller logo size
                />
              ) : (
                <Briefcase className="w-5 h-5 text-foreground" />
              )}
            </div>
            <div>
              <div className="font-medium">{mission.label}</div>
              {mission.mission_consultants && mission.mission_consultants.length > 0 && (
                <div className="text-sm text-muted-foreground">
                  {mission.mission_consultants
                    .filter((mc) => mc.profiles && mc.profiles.full_name)
                    .map((mc) => mc.profiles?.full_name)
                    .join(', ')}
                </div>
              )}
            </div>
          </div>
          <div className="text-muted-foreground">{mission.clients?.name}</div>
          <div>
            <Badge className={getTypeColor(mission.type)}>
              {mission.type === 'internal' ? 'Interne' : 'Refacturable'}
            </Badge>
          </div>
          <div>
            <Badge className={getStatusColor(mission.status)}>
              {mission.status === 'pipeline' ? 'Pipe' : 
               mission.status === 'signed' ? 'Signée' : 'Terminée'}
            </Badge>
          </div>
        </div>
      ))}
    </div>
  );
}
