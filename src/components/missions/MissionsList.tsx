import { Briefcase, Clock, Check, Building2, CheckCircle2, Hourglass, MoreVertical, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { useState, useEffect } from "react";
import { DeleteMissionDialog } from "./DeleteMissionDialog";
import { supabase } from "@/integrations/supabase/client";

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
    email?: string;
  } | null;
  responsable?: {
    id: string;
    full_name: string;
    email?: string;
  } | null;
}

interface MissionsListProps {
  missions: Mission[];
  isLoading: boolean;
  userRole?: string;
  onMissionSelect: (mission: Mission) => void;
  onDeleteMission?: (missionId: string) => void;
}

export function MissionsList({ missions, isLoading, userRole, onMissionSelect, onDeleteMission }: MissionsListProps) {
  const [missionToDelete, setMissionToDelete] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<{ id: string; email: string } | null>(null);
  
  const isConsultant = userRole === "consultant";
  const isAdmin = userRole === "admin" || userRole === "super_admin";
  
  // Fetch current user data
  useEffect(() => {
    const fetchCurrentUser = async () => {
      // Get the authenticated user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      
      // Get the user profile with email
      const { data, error } = await supabase
        .from('profiles')
        .select('id, email')
        .eq('id', user.id)
        .single();
      
      if (error) {
        console.error('Error fetching user profile:', error);
        return;
      }
      
      setCurrentUser(data);
      console.log('Current user:', data);
    };
    
    fetchCurrentUser();
  }, []);
  
  // Check if current user can manage this mission
  const canManageMission = (mission: Mission) => {
    // Admins can manage all missions
    if (isAdmin) {
      return true;
    }
    
    // Consultants cannot manage missions
    if (isConsultant) {
      return false;
    }
    
    // If user data isn't loaded yet
    if (!currentUser) {
      return false;
    }
    
    // Check if user is manager or responsable by ID
    if (mission.manager?.id === currentUser.id || mission.responsable?.id === currentUser.id) {
      return true;
    }
    
    // Fallback to email comparison if IDs don't match
    if (mission.manager?.email === currentUser.email || mission.responsable?.email === currentUser.email) {
      return true;
    }
    
    return false;
  };
  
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

  const handleConfirmDelete = () => {
    if (missionToDelete && onDeleteMission) {
      onDeleteMission(missionToDelete);
      setMissionToDelete(null);
    }
  };

  const handleDeleteClick = (missionId: string) => {
    setMissionToDelete(missionId);
  };

  const handleCloseDialog = () => {
    setMissionToDelete(null);
  };

  if (isLoading) {
    return <div className="p-4">Chargement des missions...</div>;
  }

  if (missions.length === 0) {
    return <div className="p-4 text-muted-foreground">Aucune mission pour le moment.</div>;
  }

  // Find the mission being deleted (if any) to display its name in the confirmation dialog
  const missionBeingDeleted = missionToDelete 
    ? missions.find(mission => mission.id === missionToDelete) 
    : null;

  return (
    <div className="divide-y max-h-none" style={{ overflow: 'visible', maxHeight: 'none', overflowY: 'visible' }}>
      <div className="grid grid-cols-12 p-2 bg-accent/50 font-medium">
        <div className="col-span-3">Mission</div>
        <div className="col-span-2">Client</div>
        <div className="col-span-2">Manager</div>
        <div className="col-span-2">Responsable</div>
        <div className="col-span-2">Consultants assignés</div>
        {!isConsultant && <div className="col-span-1 w-10 text-right pr-2"></div>}
      </div>
      
      {missions.map((mission) => {
        // Determine if the current user can manage this mission
        const showDropdown = canManageMission(mission);
        
        return (
          <div
            key={mission.id}
            className="grid grid-cols-12 items-center p-4 hover:bg-muted/50 cursor-pointer border-b last:border-0"
            onClick={(e) => {
              // Only select mission if we didn't click on dropdown
              if (!(e.target as HTMLElement).closest('.dropdown-action')) {
                onMissionSelect(mission);
              }
            }}
          >
            <div className="col-span-3">
              <div className="font-medium">{mission.label}</div>
              <div className="text-sm text-muted-foreground flex gap-1">
                <span className={`px-1.5 py-0.5 rounded-xl ${getTypeColor(mission.type)} flex items-center`}>
                  {getTypeLabel(mission.type).icon}
                  {getTypeLabel(mission.type).text}
                </span>
                <span className={`px-1.5 py-0.5 rounded-xl ${getStatusColor(mission.status)} flex items-center`}>
                  {getStatusLabel(mission.status).icon}
                  {getStatusLabel(mission.status).text}
                </span>
              </div>
            </div>
            <div className="col-span-2 text-sm">
              {mission.clients && Array.isArray(mission.clients) && mission.clients.length > 0
                ? mission.clients.map(client => client.name).join(', ')
                : "-"}
            </div>
            <div className="col-span-2 text-sm">
              {mission.manager?.full_name || "-"}
            </div>
            <div className="col-span-2 text-sm">
              {mission.responsable?.full_name || "-"}
            </div>
            <div className={`${!showDropdown && !isConsultant ? "col-span-3" : "col-span-2"} text-sm`}>
              {mission.mission_consultants && Array.isArray(mission.mission_consultants) && mission.mission_consultants.length > 0
                ? mission.mission_consultants
                    .filter(mc => mc.consultant)
                    .map(mc => mc.consultant.full_name)
                    .join(', ')
                : "-"}
            </div>
            {showDropdown && (
              <div 
                className="col-span-1 text-right pr-2 dropdown-action" 
                onClick={(e) => e.stopPropagation()}
              >
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button 
                      variant="ghost" 
                      className="h-8 w-8 p-0 dropdown-action"
                    >
                      <span className="sr-only">Ouvrir le menu</span>
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent 
                    align="end"
                    className="dropdown-action"
                  >
                    <DropdownMenuItem 
                      className="text-destructive focus:text-destructive dropdown-action"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteClick(mission.id);
                      }}
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      <span>Supprimer</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}
          </div>
        );
      })}

      {/* Confirmation dialog */}
      <DeleteMissionDialog
        isOpen={!!missionToDelete}
        onClose={handleCloseDialog}
        onConfirm={handleConfirmDelete}
        missionName={missionBeingDeleted?.label}
        missionId={missionToDelete || ""}
      />
    </div>
  );
}
