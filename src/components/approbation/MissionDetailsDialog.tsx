import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { useNotifications } from "@/contexts/NotificationContext";
import { Briefcase, Building2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";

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
    id: string;
    label: string;
    type: 'billable' | 'internal';
    client: {
      name: string;
    };
  };
}

interface MissionDetails {
  missions: {
    id: string;
    missionName: string;
    clientName: string;
    missionType: 'billable' | 'internal';
    plannedDays: number;
    reportedDays: number;
    isAbsence: boolean;
  }[];
  totalAbsenceDays: number;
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
  onValidationComplete?: () => void;
}

interface AbsenceEntry {
  id: string;
  type: string;
  days: number;
}

export function MissionDetailsDialog({ 
  isOpen, 
  onClose, 
  consultantId, 
  month,
  onValidationComplete,
}: MissionDetailsDialogProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isValidating, setIsValidating] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [optimisticStatus, setOptimisticStatus] = useState<string | null>(null);
  const { refreshNotifications } = useNotifications();

  // Add a query to get CRA status
  const { data: craStatus } = useQuery({
    queryKey: ["cra-status", consultantId, month],
    queryFn: async () => {
      if (!consultantId || !month) return null;

      // Get all CRAs for this consultant that have days in this month
      const { data: cras, error } = await supabase
        .from('cra')
        .select('id, status, days_values, user_id, date')
        .eq('user_id', consultantId);

      if (error) {
        console.error('CRA fetch error:', error);
        throw error;
      }

      console.log('All CRAs:', cras);

      // Filter CRAs that have days in this month
      const relevantCRAs = cras?.filter(cra => cra.date?.startsWith(month));

      console.log('Relevant CRAs:', relevantCRAs);
      
      if (!relevantCRAs?.length) return 'en_attente';
      if (relevantCRAs.some(cra => cra.status === 'valide')) return 'valide';
      if (relevantCRAs.some(cra => cra.status === 'soumis')) return 'soumis';
      return 'en_attente';
    },
    staleTime: 0,
    refetchOnWindowFocus: true,
    enabled: isOpen && !!consultantId && !!month
  });

  // Derive the effective status (optimistic or actual)
  const effectiveStatus = optimisticStatus || craStatus;

  const handleValidate = async () => {
    try {
      if (!consultantId || !month) return;

      // Start validation UI state
      setIsValidating(true);
      setOptimisticStatus('valide');

      console.log('Starting validation for:', { consultantId, month });

      // Get all CRAs for this consultant
      const { data: cras, error: fetchError } = await supabase
        .from('cra')
        .select('id, status, days_values, mission_id, date')
        .eq('user_id', consultantId)
        .eq('status', 'soumis');

      if (fetchError) {
        console.error('Fetch error:', fetchError);
        throw fetchError;
      }

      console.log('Found CRAs before filtering:', cras);

      // Filter CRAs that have days in this month
      const relevantCRAs = cras?.filter(cra => cra.date?.startsWith(month));

      console.log('Relevant CRAs to validate:', relevantCRAs);

      if (!relevantCRAs?.length) {
        toast({
          title: "Aucun CRA à valider",
          description: "Aucun CRA n'a été trouvé pour ce mois.",
          variant: "destructive",
        });
        return;
      }

      // Update each CRA individually to better track errors
      for (const cra of relevantCRAs) {
        console.log('Updating CRA:', cra.id);
        const { error: updateError } = await supabase
          .from('cra')
          .update({ status: 'valide' })
          .eq('id', cra.id)
          .eq('status', 'soumis'); // Extra safety check

        if (updateError) {
          console.error('Update error for CRA', cra.id, ':', updateError);
          throw updateError;
        }
      }

      toast({
        title: "CRAs validés",
        description: `${relevantCRAs.length} CRA(s) ont été validés avec succès.`,
      });

      // Directly update the query cache
      queryClient.setQueryData(["cra-status", consultantId, month], 'valide');
      
      // Directly update the managed-consultants cache
      const [year, monthNumber] = month.split('-');
      const monthIndex = parseInt(monthNumber) - 1;
      
      queryClient.setQueriesData({ queryKey: ["managed-consultants"] }, (old) => {
        if (!old) return old;
        
        // Update the specific consultant's status for this month
        return (old as any[]).map(consultant => {
          if (consultant.id === consultantId) {
            const updatedStatuses = { ...consultant.statuses };
            updatedStatuses[monthIndex] = 'valide';
            return {
              ...consultant,
              statuses: updatedStatuses
            };
          }
          return consultant;
        });
      });

      // Invalidate queries to refresh the data in the background
      await queryClient.invalidateQueries({ queryKey: ['missions'] });
      await queryClient.invalidateQueries({ queryKey: ['cra-status'] });
      await queryClient.invalidateQueries({ queryKey: ['mission-details'] });
      await queryClient.invalidateQueries({ queryKey: ['managed-consultants'] });
      
      // Refresh notifications to update the count
      await refreshNotifications();
      
      // Call the validation complete callback if provided
      onValidationComplete?.();
      
      onClose();
    } catch (error) {
      console.error('Error validating CRAs:', error);
      setOptimisticStatus(null);
      toast({
        title: "Erreur",
        description: "Impossible de valider les CRAs.",
        variant: "destructive",
      });
    } finally {
      setIsValidating(false);
    }
  };

  const handleReject = async () => {
    try {
      if (!consultantId || !month) return;

      // Start rejection UI state
      setIsRejecting(true);
      setOptimisticStatus('en_attente');

      console.log('Starting rejection for:', { consultantId, month });

      // Get all CRAs for this consultant that are in 'soumis' status
      const { data: cras, error: fetchError } = await supabase
        .from('cra')
        .select('id, status, days_values, mission_id, date')
        .eq('user_id', consultantId)
        .eq('status', 'soumis');

      if (fetchError) {
        console.error('Fetch error:', fetchError);
        throw fetchError;
      }

      console.log('Found CRAs before filtering:', cras);

      // Filter CRAs that have days in this month
      const relevantCRAs = cras?.filter(cra => cra.date?.startsWith(month));

      console.log('Relevant CRAs to reject:', relevantCRAs);

      if (!relevantCRAs?.length) {
        toast({
          title: "Aucun CRA à refuser",
          description: "Aucun CRA n'a été trouvé pour ce mois.",
          variant: "destructive",
        });
        return;
      }

      // Update each CRA individually to better track errors
      for (const cra of relevantCRAs) {
        console.log('Rejecting CRA:', cra.id);
        const { error: updateError } = await supabase
          .from('cra')
          .update({ status: 'en_cours' })
          .eq('id', cra.id)
          .eq('status', 'soumis'); // Extra safety check

        if (updateError) {
          console.error('Update error for CRA', cra.id, ':', updateError);
          throw updateError;
        }
      }

      toast({
        title: "CRAs refusés",
        description: `${relevantCRAs.length} CRA(s) ont été refusés et peuvent être modifiés.`,
      });

      // Directly update the query cache
      queryClient.setQueryData(["cra-status", consultantId, month], 'en_attente');
      
      // Directly update the managed-consultants cache
      const [year, monthNumber] = month.split('-');
      const monthIndex = parseInt(monthNumber) - 1;
      
      queryClient.setQueriesData({ queryKey: ["managed-consultants"] }, (old) => {
        if (!old) return old;
        
        // Update the specific consultant's status for this month
        return (old as any[]).map(consultant => {
          if (consultant.id === consultantId) {
            const updatedStatuses = { ...consultant.statuses };
            updatedStatuses[monthIndex] = 'en_attente';
            return {
              ...consultant,
              statuses: updatedStatuses
            };
          }
          return consultant;
        });
      });

      // Invalidate queries to refresh the data in the background
      await queryClient.invalidateQueries({ queryKey: ['missions'] });
      await queryClient.invalidateQueries({ queryKey: ['cra-status'] });
      await queryClient.invalidateQueries({ queryKey: ['mission-details'] });
      await queryClient.invalidateQueries({ queryKey: ['managed-consultants'] });
      
      // Refresh notifications to update the count
      await refreshNotifications();
      
      // Call the validation complete callback if provided
      onValidationComplete?.();
      
      onClose();
    } catch (error) {
      console.error('Error rejecting CRAs:', error);
      setOptimisticStatus(null);
      toast({
        title: "Erreur",
        description: "Impossible de refuser les CRAs.",
        variant: "destructive",
      });
    } finally {
      setIsRejecting(false);
    }
  };

  // Reset optimistic status when dialog is closed or reopened
  useEffect(() => {
    if (isOpen) {
      setOptimisticStatus(null);
    }
  }, [isOpen, consultantId, month]);

  const [year, monthNum] = month?.split('-') || [];
  
  const { data: missionDetails } = useQuery<MissionDetails>({
    queryKey: ["mission-details", consultantId, month],
    queryFn: async () => {
      if (!consultantId || !month) return { missions: [], totalAbsenceDays: 0 } as MissionDetails;

      console.log('1. Looking for missions for consultant:', consultantId, 'in month:', month);

      const { data: consultantMissions } = await supabase
        .from('mission_consultants')
        .select(`
          id,
          monthly_days,
          mission:missions!inner (
            id,
            label,
            type,
            client:clients!inner (
              name
            )
          )
        `)
        .eq('consultant_id', consultantId);

      // Fetch all absences for the consultant
      const { data: absences, error: absencesError } = await supabase
        .from('absences')
        .select(`
          id,
          type,
          days_count,
          start_date,
          end_date,
          dates_with_values,
          user_id
        `)
        .eq('user_id', consultantId);

      if (absencesError) {
        console.error('Absences fetch error:', absencesError);
      }

      // Filter absences to only include those with entries in the selected month
      const filteredAbsences = absences?.filter(absence => {
        // Check if dates_with_values contains any entries for the selected month
        return absence.dates_with_values?.some((dateEntry: any) => 
          dateEntry.date && dateEntry.date.startsWith(month)
        );
      });

      console.log('Filtered absences for month', month, ':', filteredAbsences);
      console.log('Raw missions:', consultantMissions);

      // Get CRAs for this month
      const { data: cras, error: crasError } = await supabase
        .from('cra')
        .select('mission_id, days_values')
        .eq('user_id', consultantId);

      // Calculate reported days per mission
      const reportedDaysPerMission = new Map<string, number>();
      
      cras?.forEach(cra => {
        if (!cra.days_values) return;
        
        const daysInMonth = Object.entries(cra.days_values)
          .filter(([date]) => date.startsWith(month))
          .reduce((sum, [_, value]) => sum + Number(value), 0);

        if (daysInMonth > 0) {
          const current = reportedDaysPerMission.get(cra.mission_id) || 0;
          reportedDaysPerMission.set(cra.mission_id, current + daysInMonth);
        }
      });

      // Filter missions that have positive days for the selected month
      const missionsWithDays = consultantMissions?.filter(mission => {
        const monthEntry = mission.monthly_days.find(md => 
          md.month === month && md.days > 0
        );
        return !!monthEntry;
      });

      console.log('Filtered missions:', missionsWithDays);
      
      // Calculate total absence days and group by type
      const absencesByType = (filteredAbsences || []).reduce((acc, absence) => {
        // Use the type field directly from the database
        const type = absence.type || 'Non spécifié';
        
        // Calculate days in this month from dates_with_values
        const daysInMonth = absence.dates_with_values
          ?.filter((entry: any) => entry.date && entry.date.startsWith(month))
          .reduce((sum: number, entry: any) => sum + (entry.days || 0), 0) || 0;
        
        const existingType = acc.find(a => a.type === type);
        
        if (existingType) {
          existingType.days += daysInMonth;
        } else if (daysInMonth > 0) {
          acc.push({
            type,
            days: daysInMonth
          });
        }
        
        return acc;
      }, [] as {type: string, days: number}[]);
      
      // Calculate total absence days from dates_with_values for the selected month
      const totalAbsenceDays = filteredAbsences?.reduce((sum, absence) => {
        const daysInMonth = absence.dates_with_values
          ?.filter((entry: any) => entry.date && entry.date.startsWith(month))
          .reduce((innerSum: number, entry: any) => innerSum + (entry.days || 0), 0) || 0;
        return sum + daysInMonth;
      }, 0) || 0;

      // Group missions by mission ID and sum planned and reported days
      const missionMap = new Map<string, {
        id: string;
        missionName: string;
        clientName: string;
        missionType: 'billable' | 'internal';
        plannedDays: number;
        reportedDays: number;
        isAbsence: boolean;
      }>();

      missionsWithDays?.forEach(mission => {
        const monthData = mission.monthly_days.find(md => md.month === month);
        if (!monthData) return;
        
        const missionId = (mission.mission as any).id;
        const reportedDays = reportedDaysPerMission.get(missionId) || 0;
        
        if (missionMap.has(missionId)) {
          // Add to existing mission entry
          const existingMission = missionMap.get(missionId)!;
          existingMission.plannedDays += monthData.days;
        } else {
          // Create new mission entry
          missionMap.set(missionId, {
            id: missionId,
            missionName: (mission.mission as any).label,
            clientName: (mission.mission as any).client.name,
            missionType: (mission.mission as any).type,
            plannedDays: monthData.days,
            reportedDays,
            isAbsence: false
          });
        }
      });

      // Convert the map to array
      const groupedMissions = Array.from(missionMap.values());

      // Return with simplified absences
      return {
        missions: groupedMissions,
        totalAbsenceDays
      } as MissionDetails;
    },
    enabled: isOpen && !!consultantId && !!month
  });

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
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
                  <th className="text-left">Type</th>
                  <th className="text-right">Jours prévus</th>
                  <th className="text-right">Jours déclarés</th>
                </tr>
              </thead>
              <tbody>
                {missionDetails?.missions.map(mission => (
                  <tr key={mission.id} className="border-t">
                    <td className="py-2">
                      {mission.missionName}
                      {mission.clientName && ` (${mission.clientName})`}
                    </td>
                    <td className="py-2">
                      {mission.missionType === 'billable' ? (
                        <Badge className="bg-green-100 text-green-800 hover:bg-green-100 flex items-center gap-1 w-fit">
                          <Briefcase className="h-3 w-3" />
                          Facturable
                        </Badge>
                      ) : (
                        <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100 flex items-center gap-1 w-fit">
                          <Building2 className="h-3 w-3" />
                          Interne
                        </Badge>
                      )}
                    </td>
                    <td className="text-right py-2">{mission.plannedDays}</td>
                    <td className="text-right py-2">{mission.reportedDays}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Absences Section */}
          {missionDetails?.totalAbsenceDays > 0 && (
            <div>
              <h3 className="font-semibold mb-2">Absences</h3>
              <table className="w-full">
                <tbody>
                  <tr className="border-t">
                    <td className="py-2">Total jours d'absence</td>
                    <td className="text-right py-2" style={{ width: '25%' }}>{missionDetails?.totalAbsenceDays}</td>
                    <td className="text-right py-2" style={{ width: '25%' }}>{missionDetails?.totalAbsenceDays}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* Total Section */}
          <div>
            <table className="w-full">
              <tbody>
                <tr className="border-t font-bold">
                  <td className="py-2">Total</td>
                  <td className="text-right py-2">
                    {(missionDetails?.missions.reduce((sum, m) => sum + m.plannedDays, 0) || 0) + 
                     (missionDetails?.totalAbsenceDays || 0)}
                  </td>
                  <td className="text-right py-2">
                    {(missionDetails?.missions.reduce((sum, m) => sum + m.reportedDays, 0) || 0) + 
                     (missionDetails?.totalAbsenceDays || 0)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <DialogFooter className="flex justify-between">
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              Fermer
            </Button>
            {effectiveStatus === 'soumis' && (
              <>
                <Button 
                  onClick={handleReject} 
                  variant="destructive"
                  disabled={isRejecting || isValidating}
                >
                  {isRejecting ? "Refus en cours..." : "Refuser"}
                </Button>
                <Button 
                  onClick={handleValidate} 
                  variant="default"
                  disabled={isRejecting || isValidating}
                >
                  {isValidating ? "Validation en cours..." : "Valider"}
                </Button>
              </>
            )}
            {effectiveStatus === 'valide' && (
              <Button variant="default" disabled className="bg-green-600">
                Validé
              </Button>
            )}
            {effectiveStatus === 'en_attente' && (
              <Button variant="outline" disabled>
                En attente de soumission
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
} 