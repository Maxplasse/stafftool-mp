import { Briefcase, Clock, Check, Building2, CheckCircle2, Hourglass } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface Mission {
  id: string;
  label: string;
  type: string;
  status: string;
  clients: Array<{
    name: string;
  }>;
  mission_consultants: Array<{
    consultant: {
      id: string;
      full_name: string;
      email?: string;
    };
  }>;
  manager?: {
    id: string;
    full_name: string;
  } | null;
  responsable?: {
    id: string;
    full_name: string;
  } | null;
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

  const getTypeLabel = (type: string) => {
    const labels: Record<string, { text: string, icon: React.ReactNode }> = {
      "internal": { 
        text: "Interne", 
        icon: <Building2 className="h-3 w-3 mr-1" /> 
      },
      "billable": { 
        text: "Facturable", 
        icon: <Briefcase className="h-3 w-3 mr-1" /> 
      },
    };
    return labels[type] || { text: type, icon: null };
  };

  const getStatusLabel = (status: string) => {
    const labels: Record<string, { text: string, icon: React.ReactNode }> = {
      "pipeline": { 
        text: "Pipeline", 
        icon: <Hourglass className="h-3 w-3 mr-1" /> 
      },
      "signed": { 
        text: "Signée", 
        icon: <CheckCircle2 className="h-3 w-3 mr-1" /> 
      },
      "completed": { 
        text: "Terminée", 
        icon: <Check className="h-3 w-3 mr-1" /> 
      },
    };
    return labels[status] || { text: status, icon: null };
  };

  if (isLoading) {
    return <div className="p-4">Chargement des missions...</div>;
  }

  if (missions.length === 0) {
    return <div className="p-4 text-muted-foreground">Aucune mission pour le moment.</div>;
  }

  return (
    <div className="divide-y">
      <div className="grid grid-cols-5 p-2 bg-accent/50 font-medium">
        <div>Mission</div>
        <div>Client</div>
        <div>Manager</div>
        <div>Responsable</div>
        <div>Consultants assignés</div>
      </div>
      
      {missions.map((mission) => (
        <div
          key={mission.id}
          className="grid grid-cols-5 items-center gap-4 p-4 hover:bg-muted/50 cursor-pointer border-b last:border-0"
          onClick={() => onMissionSelect(mission)}
        >
          <div>
            <div className="font-medium">{mission.label}</div>
            <div className="text-sm text-muted-foreground flex gap-1">
              <span className={`px-1.5 py-0.5 rounded-sm ${getTypeColor(mission.type)} flex items-center`}>
                {getTypeLabel(mission.type).icon}
                {getTypeLabel(mission.type).text}
              </span>
              <span className={`px-1.5 py-0.5 rounded-sm ${getStatusColor(mission.status)} flex items-center`}>
                {getStatusLabel(mission.status).icon}
                {getStatusLabel(mission.status).text}
              </span>
            </div>
          </div>
          <div className="text-sm">
            {mission.clients && Array.isArray(mission.clients) && mission.clients.length > 0
              ? mission.clients.map(client => client.name).join(', ')
              : "-"}
          </div>
          <div className="text-sm">
            {mission.manager?.full_name || "-"}
          </div>
          <div className="text-sm">
            {mission.responsable?.full_name || "-"}
          </div>
          <div className="text-sm">
            {mission.mission_consultants && Array.isArray(mission.mission_consultants) && mission.mission_consultants.length > 0
              ? mission.mission_consultants
                  .filter(mc => mc.consultant)
                  .map(mc => mc.consultant.full_name)
                  .join(', ')
              : "-"}
          </div>
        </div>
      ))}
    </div>
  );
}
