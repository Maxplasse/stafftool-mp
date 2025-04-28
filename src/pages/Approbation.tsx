import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FileText, Calendar as CalendarIcon } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MissionDetailsDialog } from "@/components/approbation/MissionDetailsDialog";
import AbsenceApprobation from "@/components/approbation/AbsenceApprobation";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useQueryClient } from "@tanstack/react-query";

const months = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Aout", "Sept.", "Octobre", "Nov.", "Déc."
];

// Christophe's email for identification
const ADMIN_EMAILS = ["christophe.pelletier@digilityx.com", "maxime.plasse@digilityx.com"];

export default function Approbation() {
  const [selectedConsultant, setSelectedConsultant] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedTeam, setSelectedTeam] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [teams, setTeams] = useState<any[]>([]);
  const queryClient = useQueryClient();

  // Check if current user is an admin (Christophe or Maxime)
  useEffect(() => {
    const checkCurrentUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data } = await supabase
          .from('profiles')
          .select('email')
          .eq('id', user.id)
          .single();
        
        if (data?.email && ADMIN_EMAILS.includes(data.email)) {
          setIsAdmin(true);
          
          // Fetch teams for admin users
          const { data: teamsData } = await supabase
            .from('teams')
            .select('id, name')
            .order('name');
          
          if (teamsData) {
            setTeams(teamsData);
          }
        }
      }
    };
    
    checkCurrentUser();
  }, []);

  const { data: managedConsultants, error } = useQuery({
    queryKey: ["managed-consultants", selectedYear, selectedTeam],
    queryFn: async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        const currentDate = new Date().toISOString().split('T')[0];
        
        // Get current user profile
        const { data: currentUserProfile } = await supabase
          .from('profiles')
          .select('managed, email')
          .eq('id', user.id)
          .single();
        
        // Different logic for admins vs regular managers
        let profilesQuery;
        
        if (ADMIN_EMAILS.includes(currentUserProfile?.email)) {
          // For admins, get all profiles belonging to teams, not just consultants
          profilesQuery = supabase
            .from('profiles')
            .select('id, full_name, team, departure_date')
            .or(`departure_date.gt.${currentDate},departure_date.is.null`); // Only active profiles
          
          // Apply team filter if selected
          if (selectedTeam) {
            profilesQuery.eq('team', selectedTeam);
          }
        } else {
          // For regular managers, get only their managed consultants
          profilesQuery = supabase
            .from('profiles')
            .select('id, full_name, departure_date')
            .in('id', currentUserProfile?.managed || [])
            .or(`departure_date.gt.${currentDate},departure_date.is.null`); // Only active consultants
        }

        const { data: profiles, error: profilesError } = await profilesQuery;
        
        if (profilesError) throw profilesError;

        // For each consultant, get their CRAs for the year
        const consultantsWithStatus = await Promise.all(profiles?.map(async (consultant) => {
          const { data: cras } = await supabase
            .from('cra')
            .select('status, days_values')
            .eq('user_id', consultant.id);

          // Create a status map for each month
          const statuses = {};
          for (let month = 1; month <= 12; month++) {
            const monthStr = `${selectedYear}-${String(month).padStart(2, '0')}`;
            
            // Filter CRAs for this month
            const monthCRAs = cras?.filter(cra => {
              const daysInMonth = Object.entries(cra.days_values || {})
                .filter(([date]) => date.startsWith(monthStr))
                .reduce((sum, [_, value]) => sum + Number(value), 0);
              return daysInMonth > 0;
            });

            if (!monthCRAs?.length) {
              statuses[month - 1] = null;
            } else if (monthCRAs.some(cra => cra.status === 'valide')) {
              statuses[month - 1] = 'valide';
            } else if (monthCRAs.some(cra => cra.status === 'soumis')) {
              statuses[month - 1] = 'soumis';
            } else {
              statuses[month - 1] = 'en_attente';
            }
          }

          return {
            ...consultant,
            statuses
          };
        }) || []);

        return consultantsWithStatus;
      } catch (err) {
        console.error('Error:', err);
        throw err;
      }
    }
  });

  // Log query results
  console.log('Query result:', { data: managedConsultants, error });

  return (
    <div className="animate-fade-in space-y-8 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Approbation</h1>
      </div>

      <Tabs defaultValue="cra" className="w-full">
        <div className="flex items-center justify-between mb-6 sticky top-0 bg-white z-10">
          <TabsList>
            <TabsTrigger value="cra" className="flex items-center gap-2">
              <FileText className="h-4 w-4" />
              CRA
            </TabsTrigger>
            <TabsTrigger value="absence" className="flex items-center gap-2">
              <CalendarIcon className="h-4 w-4" />
              Absence
            </TabsTrigger>
          </TabsList>

          <div className="flex items-center gap-4">
            {/* Team filter for Christophe */}
            {isAdmin && (
              <Select
                value={selectedTeam || "all"}
                onValueChange={(value) => setSelectedTeam(value === "all" ? null : value)}
              >
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Toutes les équipes" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les équipes</SelectItem>
                  {teams.map((team) => (
                    <SelectItem key={team.id} value={team.name.toLowerCase()}>
                      {team.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            
            {/* Year selector */}
            <Select
              value={selectedYear.toString()}
              onValueChange={(value) => setSelectedYear(parseInt(value))}
            >
              <SelectTrigger className="w-[100px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={(currentYear - 1).toString()}>{currentYear - 1}</SelectItem>
                <SelectItem value={currentYear.toString()}>{currentYear}</SelectItem>
                <SelectItem value={(currentYear + 1).toString()}>{currentYear + 1}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <TabsContent value="cra">
          <div className="border rounded-lg">
            <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="sticky left-0 bg-white w-[200px]">Consultant</TableHead>
                    <TableHead>Janvier</TableHead>
                    <TableHead>Février</TableHead>
                    <TableHead>Mars</TableHead>
                    <TableHead>Avril</TableHead>
                    <TableHead>Mai</TableHead>
                    <TableHead>Juin</TableHead>
                    <TableHead>Juillet</TableHead>
                    <TableHead>Aout</TableHead>
                    <TableHead>Sept.</TableHead>
                    <TableHead>Octobre</TableHead>
                    <TableHead>Nov.</TableHead>
                    <TableHead>Déc.</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {managedConsultants?.map((consultant) => (
                    <TableRow key={consultant.id}>
                      <TableCell className="sticky left-0 bg-white font-medium">
                        {consultant.full_name}
                      </TableCell>
                      {months.map((month, index) => (
                        <TableCell key={month}>
                          <Badge
                            variant="secondary"
                            className={cn(
                              "cursor-pointer",
                              consultant.statuses?.[index] === 'valide' 
                                ? "bg-green-100 text-green-800 hover:bg-green-200"
                                : consultant.statuses?.[index] === 'soumis'
                                ? "bg-blue-100 text-blue-800 hover:bg-blue-200"
                                : "hover:bg-secondary"
                            )}
                            onClick={() => {
                              setSelectedConsultant(consultant.id);
                              setSelectedMonth(`${selectedYear}-${String(index + 1).padStart(2, '0')}`);
                            }}
                          >
                            {consultant.statuses?.[index] === 'valide' 
                              ? 'Validé' 
                              : consultant.statuses?.[index] === 'soumis'
                              ? 'Soumis'
                              : consultant.statuses?.[index] === 'en_attente'
                              ? 'En attente'
                              : ''}
                          </Badge>
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="absence">
          <div className="border rounded-lg">
            <AbsenceApprobation selectedYear={selectedYear} />
          </div>
        </TabsContent>
      </Tabs>

      <MissionDetailsDialog
        isOpen={!!selectedConsultant && !!selectedMonth}
        onClose={() => {
          setSelectedConsultant(null);
          setSelectedMonth(null);
        }}
        consultantId={selectedConsultant}
        month={selectedMonth}
        onValidationComplete={() => {
          // Refetch the managed consultants data
          queryClient.invalidateQueries({ queryKey: ["managed-consultants"] });
        }}
      />
    </div>
  );
} 