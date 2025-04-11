import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useAuthCheck } from "@/hooks/useAuthCheck";
import { CreateMissionForm } from "@/components/missions/CreateMissionForm";
import { MissionDetailsDialog } from "@/components/missions/MissionDetailsDialog";
import { MissionsHeader } from "@/components/missions/MissionsHeader";
import { MissionsSearch } from "@/components/missions/MissionsSearch";
import { MissionsList } from "@/components/missions/MissionsList";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus, Search, ChevronLeft, ChevronRight } from "lucide-react";
import { Layout } from "@/components/layout/Layout";
import { useMissionsData } from "@/hooks/useMissionsData";
import { TableSkeleton } from "@/components/missions/TableSkeleton";

interface Mission {
  id: string;
  label: string;
  type: string;
  status: string;
  manager_id?: string;
  responsable_id?: string;
  clients: { name: string }[];
  mission_consultants: {
    profiles: {
      full_name: string;
    }[];
  }[];
  manager?: {
    id: string;
    full_name: string;
  } | null;
  responsable?: {
    id: string;
    full_name: string;
  } | null;
}

// Add type definition
type ViewFilter = 'all' | 'mine' | 'assigned' | 'managed';

export default function Missions() {
  useAuthCheck();
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());
  const [searchQuery, setSearchQuery] = useState("");
  const [createFormOpen, setCreateFormOpen] = useState(false);
  const [page, setPage] = useState(1);
  const itemsPerPage = 10;
  const { toast } = useToast();
  const [selectedMission, setSelectedMission] = useState<any>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [viewFilter, setViewFilter] = useState<ViewFilter>('all');
  const queryClient = useQueryClient();

  // Generate years (current year, previous year, and year before)
  const currentYear = new Date().getFullYear();
  const years = [currentYear - 2, currentYear - 1, currentYear];

  // Set default view filter based on user role
  const { data: userProfile } = useQuery({
    queryKey: ['user-profile'],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return null;

      const { data } = await supabase
        .from('profiles')
        .select(`
          id,
          user_roles!user_id(
            role
          )
        `)
        .eq('id', session.user.id)
        .single();
      
      // Set default view filter for consultants
      if (data?.user_roles?.[0]?.role === 'consultant') {
        setViewFilter('mine');
      }
      
      return data;
    }
  });

  const { data, isLoading } = useQuery({
    queryKey: ["missions", page, selectedYear, searchQuery, viewFilter],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("No session");

      let query = supabase
        .from("missions")
        .select(`
          *,
          clients:client_id(
            id,
            name
          ),
          mission_consultants!mission_id (
            id,
            consultant_id,
            monthly_days,
            consultant:profiles!consultant_id (
              id,
              full_name,
              email
            )
          )
        `, { count: 'exact' });

      // Add year filter if not "all"
      if (selectedYear !== 'all') {
        const yearStart = `${selectedYear}-01-01`;
        const yearEnd = `${selectedYear}-12-31`;
        query = query.gte('start_date', yearStart).lte('start_date', yearEnd);
      }

      // Add filter based on user's relation to missions
      if (viewFilter === 'mine') {
        // First get missions where user is a consultant
        const { data: consultantMissions } = await supabase
          .from('mission_consultants')
          .select('mission_id')
          .eq('consultant_id', session.user.id);

        const consultantMissionIds = consultantMissions?.map(m => m.mission_id) || [];

        // Then combine with missions where user is manager or responsable
        query = query.or(
          `id.in.(${consultantMissionIds.length ? consultantMissionIds.join(',') : '0'}),manager_id.eq.${session.user.id},responsable_id.eq.${session.user.id}`
        );
      } else if (viewFilter === 'assigned') {
        // Get only missions where user is a consultant
        const { data: consultantMissions } = await supabase
          .from('mission_consultants')
          .select('mission_id')
          .eq('consultant_id', session.user.id);

        const consultantMissionIds = consultantMissions?.map(m => m.mission_id) || [];

        if (consultantMissionIds.length) {
          query = query.in('id', consultantMissionIds);
        } else {
          // If no missions are found, return empty result
          return { missions: [], count: 0 };
        }
      } else if (viewFilter === 'managed') {
        // Get only missions where user is a manager or responsable
        query = query.or(`manager_id.eq.${session.user.id},responsable_id.eq.${session.user.id}`);
      }

      // Add search filter if searchQuery exists
      if (searchQuery) {
        // First get matching client IDs
        const { data: matchingClients } = await supabase
          .from('clients')
          .select('id')
          .ilike('name', `%${searchQuery}%`);

        const clientIds = matchingClients?.map(c => c.id) || [];

        // Then filter missions by either label or client_id
        query = query.or(
          `label.ilike.%${searchQuery}%${clientIds.length ? `,client_id.in.(${clientIds.join(',')})` : ''}`
        );
      }

      const { data, error, count } = await query
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Query error:', error);
        throw error;
      }

      // Collect unique manager and responsable IDs
      const managerIds = data?.map(mission => mission.manager_id).filter(Boolean) || [];
      const responsableIds = data?.map(mission => mission.responsable_id).filter(Boolean) || [];
      const uniqueProfileIds = [...new Set([...managerIds, ...responsableIds])];

      // Fetch profiles data only if we have any IDs
      let profilesData = {};
      if (uniqueProfileIds.length > 0) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', uniqueProfileIds);
          
        // Create a map of profile data
        profilesData = (profiles || []).reduce((acc, profile) => {
          acc[profile.id] = profile;
          return acc;
        }, {});
      }

      // After fetching the profile data, process the missions to ensure clients are in the correct format
      const missionsWithProfiles = data?.map(mission => {
        // Ensure client info is formatted correctly (as an array)
        const clientData = mission.clients 
          ? (Array.isArray(mission.clients) ? mission.clients : [mission.clients]).filter(Boolean)
          : [];
          
        return {
          ...mission,
          clients: clientData,
          manager: mission.manager_id ? profilesData[mission.manager_id] : null,
          responsable: mission.responsable_id ? profilesData[mission.responsable_id] : null
        };
      }) || [];

      return {
        missions: missionsWithProfiles || [],
        count: count || 0,
      };
    },
  });

  const filteredMissions = data?.missions || [];

  const paginatedMissions = filteredMissions.slice(
    (page - 1) * itemsPerPage,
    page * itemsPerPage
  );

  const totalPages = Math.ceil(filteredMissions.length / itemsPerPage);

  // Helper function to get page numbers to display
  const getPageNumbers = () => {
    const pages = [];
    if (totalPages <= 3) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    pages.push(1);
    if (page > 2) pages.push('...');
    if (page !== 1 && page !== totalPages) pages.push(page);
    if (page < totalPages - 1) pages.push('...');
    if (totalPages > 1) pages.push(totalPages);
    
    return pages;
  };

  const handleSuccess = () => {
    setCreateFormOpen(false);
    setSelectedMission(null);
    toast({
      title: selectedMission ? "Mission mise à jour" : "Mission créée",
      description: selectedMission 
        ? "La mission a été mise à jour avec succès"
        : "La mission a été créée avec succès",
    });
  };

  // Add a function to handle mission deletion
  const handleDeleteMission = async (missionId: string) => {
    try {
      // Call the Supabase RPC function to delete the mission and all related records
      const { error } = await supabase.rpc('delete_mission_cascade', {
        p_mission_id: missionId
      });
      
      if (error) {
        console.error('Error deleting mission:', error);
        toast({
          title: "Erreur",
          description: "Une erreur est survenue lors de la suppression de la mission",
          variant: "destructive",
        });
        return;
      }
      
      toast({
        title: "Mission supprimée",
        description: "La mission a été supprimée avec succès",
      });
      
      // Refresh the mission list
      queryClient.invalidateQueries({
        queryKey: ['missions'],
      });
    } catch (error) {
      console.error('Error deleting mission:', error);
      toast({
        title: "Erreur",
        description: "Une erreur est survenue lors de la suppression de la mission",
        variant: "destructive",
      });
    }
  };

  return (
    <Layout>
      <div className="animate-fade-in space-y-8 p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <h1 className="text-2xl font-bold">Nos missions</h1>
            <Select
              value={selectedYear}
              onValueChange={setSelectedYear}
            >
              <SelectTrigger className="w-[100px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {years.map((year) => (
                  <SelectItem key={year} value={year.toString()}>
                    {year}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {userProfile?.user_roles?.[0]?.role === 'consultant' ? (
              <Select
                value={viewFilter}
                onValueChange={(value: ViewFilter) => setViewFilter(value)}
              >
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Filtrer les missions" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="mine">Mes missions</SelectItem>
                  <SelectItem value="assigned">Missions assignées</SelectItem>
                  <SelectItem value="managed">Missions gérées</SelectItem>
                </SelectContent>
              </Select>
            ) : (userProfile?.user_roles?.[0]?.role === 'admin' || 
               userProfile?.user_roles?.[0]?.role === 'manager') && (
              <Select
                value={viewFilter}
                onValueChange={(value: ViewFilter) => setViewFilter(value)}
              >
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Toutes les missions" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les missions</SelectItem>
                  <SelectItem value="mine">Mes missions</SelectItem>
                  <SelectItem value="assigned">Missions assignées</SelectItem>
                  <SelectItem value="managed">Missions gérées</SelectItem>
                </SelectContent>
              </Select>
            )}

            <div className="flex-1 max-w-3xl">
              <div className="relative">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Rechercher une mission, un client"
                  className="pl-8"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Hide button for consultants */}
          {(!userProfile?.user_roles?.[0]?.role || 
           userProfile?.user_roles?.[0]?.role !== 'consultant') && (
            <Button onClick={() => setIsDialogOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Nouvelle mission
            </Button>
          )}
        </div>

        {/* Add mission count */}
        <div className="text-sm text-muted-foreground">
          {filteredMissions.length} mission{filteredMissions.length > 1 ? 's' : ''} trouvée{filteredMissions.length > 1 ? 's' : ''}
        </div>

        {isLoading ? (
          <TableSkeleton />
        ) : (
          <div className="rounded-lg border bg-card" style={{ maxHeight: 'none' }}>
            <MissionsList
              missions={paginatedMissions}
              isLoading={isLoading}
              userRole={userProfile?.user_roles?.[0]?.role || ''}
              onMissionSelect={(mission) => {
                setSelectedMission(mission);
                setDetailsOpen(true);
              }}
              onDeleteMission={handleDeleteMission}
            />
          </div>
        )}

        <div className="flex items-center justify-center mt-6 gap-2">
          <Button
            variant="outline"
            size="icon"
            className="h-10 w-10 rounded-lg"
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page === 1}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          
          {getPageNumbers().map((pageNum, index) => (
            <Button
              key={index}
              variant={pageNum === page ? "default" : "outline"}
              className={`h-10 w-10 rounded-lg ${
                pageNum === page ? "bg-orange-400 hover:bg-orange-400" : ""
              }`}
              onClick={() => typeof pageNum === 'number' ? setPage(pageNum) : null}
              disabled={typeof pageNum !== 'number'}
            >
              {pageNum}
            </Button>
          ))}

          <Button
            variant="outline"
            size="icon"
            className="h-10 w-10 rounded-lg"
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <Sheet open={createFormOpen} onOpenChange={setCreateFormOpen}>
          <SheetTrigger className="hidden" />
          <SheetContent className="w-[600px] overflow-hidden flex flex-col">
            <SheetHeader>
              <SheetTitle>
                Créer une nouvelle mission
              </SheetTitle>
            </SheetHeader>
            <ScrollArea className="flex-1">
              <div className="pr-4">
                <CreateMissionForm 
                  onSuccess={handleSuccess} 
                  onClose={() => setCreateFormOpen(false)}
                />
              </div>
            </ScrollArea>
          </SheetContent>
        </Sheet>

        {selectedMission && (
          <MissionDetailsDialog
            mission={selectedMission}
            open={detailsOpen}
            queryParams={{ page, selectedYear, searchQuery, viewFilter }}
            onOpenChange={(open) => {
              setDetailsOpen(open);
              if (!open) setSelectedMission(null);
            }}
          />
        )}

        <Sheet open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <SheetContent side="right" className="w-[600px] sm:w-[540px] overflow-y-auto">
            <SheetHeader>
              <SheetTitle>Créer une nouvelle mission</SheetTitle>
            </SheetHeader>
            <CreateMissionForm
              onSuccess={() => setIsDialogOpen(false)}
              onClose={() => setIsDialogOpen(false)}
            />
          </SheetContent>
        </Sheet>
      </div>
    </Layout>
  );
}