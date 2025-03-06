import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState, useEffect } from "react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Info, DollarSign, Users, ChevronDown, ChevronRight, Plus, X, Trash2, TrendingUp } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import React from "react";

interface MissionConsultant {
  consultant: {
    id: string;
    full_name: string;
    tjm: number;
  };
  allocations: {
    month: string;
    days: number;
  }[];
}

interface MissionDetailsDialogProps {
  mission: {
    id: string;
    label: string;
    client_id: string;
    type: "billable" | "internal";
    status: "pipeline" | "signed" | "completed";
    pipeline_budget: number;
    signed_budget: number;
    margin_revenue: number;
    total_budget: number;
    consultants?: MissionConsultant[];
  };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  queryParams: {
    page: number;
    selectedYear: string;
    searchQuery: string;
    viewFilter: 'all' | 'mine';
  };
}

type MissionStatus = "pipeline" | "signed" | "completed";

const MISSION_TYPES = [
  { value: "billable", label: "Refacturable" },
  { value: "internal", label: "Interne" }
];

// Add interface for the mission consultant data
interface MissionConsultantData {
  id: string;
  mission_id: string;
  consultant_id: string;
  monthly_days: { month: string; days: number; tjm?: number }[];
  daily_rate: number;
  status: 'pipeline' | 'signed';
  consultant: {
    id: string;
    full_name: string;
    email: string;
    cjm?: number;
  };
}

interface MonthlyAllocationsProps {
  consultantId: string;
  monthlyDays: MonthlyAllocation[];
  daily_rate: number;
  onUpdate: () => void;
  missionId: string;
}

interface MonthlyAllocation {
  month: string;
  days: number;
  tjm?: number;
}

// Add this new component for TJM input
const ConsultantTJMDialog = ({ 
  consultant, 
  onConfirm, 
  onCancel 
}: { 
  consultant: { id: string; full_name: string; tjm: number }; 
  onConfirm: (tjm: number) => void;
  onCancel: () => void;
}) => {
  const [tjm, setTjm] = useState(consultant.tjm);

  return (
    <div className="space-y-4 p-4">
      <div className="space-y-2">
        <Label>TJM pour {consultant.full_name}</Label>
        <div className="space-y-1">
          <div className="text-sm text-muted-foreground">
            TJM du profil: {consultant.tjm}€
          </div>
          <Input
            type="number"
            value={tjm}
            onChange={(e) => setTjm(parseInt(e.target.value) || consultant.tjm)}
            placeholder="TJM pour cette mission"
          />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onCancel}>Annuler</Button>
        <Button onClick={() => onConfirm(tjm)}>Confirmer</Button>
      </div>
    </div>
  );
};

export function MissionDetailsDialog({ 
  open, 
  onOpenChange,
  mission,
  queryParams
}: MissionDetailsDialogProps) {
  const [selectedMonth, setSelectedMonth] = useState<string>("all");
  const [formData, setFormData] = useState({
    label: mission.label,
    client: mission.client_id,
    type: mission.type,
    status: mission.status,
    pipeline_budget: mission.pipeline_budget,
    signed_budget: mission.signed_budget,
    margin_revenue: mission.margin_revenue,
    total_budget: mission.total_budget,
  });
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [expandedRows, setExpandedRows] = useState<string[]>([]);
  const [clients, setClients] = useState<{ id: string; name: string }[]>([]);
  const [availableConsultants, setAvailableConsultants] = useState<Array<{
    id: string;
    full_name: string;
    tjm: number;
  }>>([]);

  const { data: userProfile } = useQuery({
    queryKey: ['user-profile'],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return null;

      const { data } = await supabase
        .from('profiles')
        .select(`
          id,
          user_roles!inner (
            role
          )
        `)
        .eq('id', session.user.id)
        .single();
      
      return data?.user_roles?.[0] || null;
    }
  });

  const canEdit = userProfile?.role === 'admin' || userProfile?.role === 'manager';

  useEffect(() => {
    const fetchClients = async () => {
      const { data } = await supabase
        .from('clients')
        .select('id, name');
      if (data) setClients(data);
    };
    fetchClients();
  }, []);

  useEffect(() => {
    setFormData({
      label: mission.label,
      client: mission.client_id,
      type: mission.type,
      status: mission.status,
      pipeline_budget: mission.pipeline_budget,
      signed_budget: mission.signed_budget,
      margin_revenue: mission.margin_revenue,
      total_budget: mission.total_budget,
    });
  }, [mission]);

  useEffect(() => {
    const fetchAllConsultants = async () => {
      console.log('Fetching consultants...');
      const { data, error } = await supabase
        .from('profiles')
        .select(`
          id,
          full_name,
          tjm,
          user_roles (
            role
          )
        `)
        .order('full_name');
      
      console.log('Fetched data:', data);
      console.log('Error if any:', error);
      
      if (data) {
        const selectedIds = new Set(mission.consultants?.map(c => c.consultant.id));
        console.log('Currently selected consultant IDs:', selectedIds);
        
        const available = data.filter(c => !selectedIds.has(c.id))
          .map(c => ({
            id: c.id,
            full_name: c.full_name,
            tjm: c.tjm || 800
          }));
        console.log('Available consultants after filtering:', available);
        
        setAvailableConsultants(available);
      }
    };

    fetchAllConsultants();
  }, [mission.consultants]);

  useEffect(() => {
    const fetchMissionConsultants = async () => {
      const { data: mcData } = await supabase
        .from('mission_consultants')
        .select(`
          consultant_id,
          monthly_days,
          tjm,
          profiles (
            id,
            full_name
          )
        `)
        .eq('mission_id', mission.id);

      console.log('Mission consultants data:', mcData);

      if (mcData) {
        const groupedConsultants = mcData.map(row => ({
          consultant: {
            id: row.consultant_id,
            full_name: row.profiles?.[0]?.full_name || '',
            tjm: row.tjm || 800
          },
          allocations: row.monthly_days || []
        }));

        console.log('Consultants:', groupedConsultants);
      }
    };

    fetchMissionConsultants();
  }, [mission.id]);

  const handleUpdate = async () => {
    try {
      const { error } = await supabase
        .from('missions')
        .update({
          label: formData.label,
          client_id: formData.client,
          type: formData.type,
          status: formData.status,
          pipeline_budget: parseFloat(formData.pipeline_budget.toString()),
          signed_budget: parseFloat(formData.signed_budget.toString()),
          margin_revenue: parseFloat(formData.margin_revenue.toString()),
          total_budget: parseFloat(formData.total_budget.toString()),
        })
        .eq('id', mission.id);

      if (error) throw error;

      toast({
        title: "Mise à jour réussie",
        description: "Les informations ont été mises à jour",
      });

      queryClient.invalidateQueries({
        queryKey: ['missions', queryParams.page, queryParams.selectedYear, queryParams.searchQuery, queryParams.viewFilter],
        exact: false
      });
    } catch (error) {
      console.error('Error updating mission:', error);
      toast({
        title: "Erreur",
        description: "Une erreur est survenue lors de la mise à jour",
        variant: "destructive",
      });
    }
  };

  const toggleRow = (consultantId: string) => {
    setExpandedRows(prev =>
      prev.includes(consultantId)
        ? prev.filter(id => id !== consultantId)
        : [...prev, consultantId]
    );
  };


  const handleSaveConsultants = async () => {
    try {
      console.log('Starting save consultants process...');
      
      // Get existing consultants for this mission
      const { data: existingConsultants, error: fetchError } = await supabase
        .from('mission_consultants')
        .select('consultant_id')
        .eq('mission_id', mission.id);

      if (fetchError) {
        console.error('Error fetching existing consultants:', fetchError);
        throw fetchError;
      }

      console.log('Existing consultants:', existingConsultants);
      console.log('Current mission consultants:', mission.consultants);

      const currentIds = new Set(mission.consultants?.map(c => c.consultant.id) || []);
      console.log('Current IDs:', Array.from(currentIds));

      // Delete consultants that were removed
      const consultantsToDelete = existingConsultants
        ?.filter(c => !currentIds.has(c.consultant_id));
      
      console.log('Consultants to delete:', consultantsToDelete);

      if (consultantsToDelete?.length) {
        const { error: deleteError } = await supabase
          .from('mission_consultants')
          .delete()
          .eq('mission_id', mission.id)
          .in('consultant_id', consultantsToDelete.map(c => c.consultant_id));

        if (deleteError) {
          console.error('Error deleting consultants:', deleteError);
          throw deleteError;
        }
        console.log('Successfully deleted consultants');
      }

      // Upsert all current consultants
      const consultantData = (mission.consultants || []).map(({ consultant, allocations }) => ({
        mission_id: mission.id,
        consultant_id: consultant.id,
        monthly_days: allocations,
        daily_rate: consultant.tjm,
        revenue: allocations.reduce((total, curr) => total + (curr.days * consultant.tjm), 0),
        validated: false
      }));

      console.log('Consultant data to upsert:', consultantData);

      if (consultantData.length > 0) {
        const { error: upsertError } = await supabase
          .from('mission_consultants')
          .upsert(consultantData, {
            onConflict: 'mission_id,consultant_id'
          });

        if (upsertError) {
          console.error('Error upserting consultants:', upsertError);
          throw upsertError;
        }
        console.log('Successfully upserted consultants');
      }

      toast({
        title: "Mise à jour réussie",
        description: "Les consultants ont été mis à jour",
      });

      queryClient.invalidateQueries({ queryKey: ['missions'] });
    } catch (error) {
      console.error('Error updating consultants:', error);
      toast({
        title: "Erreur",
        description: "Une erreur est survenue lors de la mise à jour des consultants",
        variant: "destructive",
      });
    }
  };

  const MonthlyAllocations = ({ consultantId, monthlyDays, daily_rate, onUpdate, missionId }: MonthlyAllocationsProps & { missionId: string }) => {
    const updateMissionBudgets = async (revenue: number, status: 'pipeline' | 'signed') => {
      const { data: currentBudgets } = await supabase
        .from('missions')
        .select('pipeline_budget, signed_budget, total_budget')
        .eq('id', missionId)
        .single();

      if (!currentBudgets) return;

      const { error } = await supabase
        .from('missions')
        .update({
          pipeline_budget: status === 'pipeline' ? (currentBudgets.pipeline_budget || 0) + revenue : currentBudgets.pipeline_budget,
          signed_budget: status === 'signed' ? (currentBudgets.signed_budget || 0) + revenue : currentBudgets.signed_budget,
          total_budget: (currentBudgets.total_budget || 0) + revenue
        })
        .eq('id', missionId);

      if (error) {
        console.error('Error updating mission budgets:', error);
      }
    };

    const handleUpdateMonth = async (oldMonth: string, newMonth: string) => {
      const updatedDays = monthlyDays.map(md => 
        md.month === oldMonth ? { ...md, month: newMonth } : md
      );

      // Calculate new revenue
      const totalDays = updatedDays.reduce((sum, m) => sum + (m.days || 0), 0);
      const revenue = totalDays * daily_rate;

      const { error } = await supabase
        .from('mission_consultants')
        .update({ 
          monthly_days: updatedDays,
          revenue: revenue,
          validated: false
        })
        .eq('id', consultantId);

      if (!error) onUpdate();
    };

    const handleDaysChange = async (month: string, days: number) => {
      // Validate days input
      if (days < 0) days = 0;
      if (days % 0.5 !== 0) days = Math.round(days * 2) / 2;

      const updatedDays = monthlyDays.map(md => 
        md.month === month ? { ...md, days } : md
      );

      // Calculate revenue difference
      const oldDays = monthlyDays.find(m => m.month === month)?.days || 0;
      const revenueDiff = (days - oldDays) * daily_rate;

      // Get consultant status
      const { data: consultant } = await supabase
        .from('mission_consultants')
        .select('status')
        .eq('id', consultantId)
        .single();

      if (!consultant) return;

      // Update mission_consultants
      const { error: updateError } = await supabase
        .from('mission_consultants')
        .update({ 
          monthly_days: updatedDays,
          revenue: updatedDays.reduce((sum, m) => sum + (m.days * daily_rate), 0),
          validated: false
        })
        .eq('id', consultantId);

      if (updateError) {
        console.error('Error updating days:', updateError);
        return;
      }

      // Update mission budgets
      await updateMissionBudgets(revenueDiff, consultant.status);
      
      // Trigger refetch to update UI
      onUpdate();
    };

    // Get available future months excluding already selected ones
    const getAvailableMonths = () => {
      const selectedMonths = new Set(monthlyDays.map(md => md.month));
      const months = [];
      const today = new Date();
      
      // Get next 12 months
      for (let i = 0; i < 12; i++) {
        const date = new Date(today.getFullYear(), today.getMonth() + i, 1);
        const monthStr = date.toISOString().slice(0, 7);
        if (!selectedMonths.has(monthStr)) {
          months.push(monthStr);
        }
      }
      return months;
    };

    const handleAddMonth = async () => {
      const availableMonths = getAvailableMonths();
      if (availableMonths.length === 0) return;

      const updatedMonthlyDays = [
        ...monthlyDays,
        {
          month: availableMonths[0],
          days: 0,
          tjm: daily_rate // New month starts with consultant's daily_rate
        }
      ];

      const { error } = await supabase
        .from('mission_consultants')
        .update({
          monthly_days: updatedMonthlyDays
        })
        .eq('id', consultantId);

      if (!error) onUpdate();
    };

    const handleRemoveMonth = async (month: string) => {
      const updatedDays = monthlyDays.filter(md => md.month !== month);
      
      // Calculate new revenue
      const totalDays = updatedDays.reduce((sum, m) => sum + (m.days || 0), 0);
      const revenue = totalDays * daily_rate;

      const { error } = await supabase
        .from('mission_consultants')
        .update({ 
          monthly_days: updatedDays,
          revenue: revenue,
          validated: false
        })
        .eq('id', consultantId);

      if (!error) onUpdate();
    };

    const handleUpdateMonthlyTJM = async (month: string, newTJM: number) => {
      // Update only the specific month's TJM, keep others unchanged
      const updatedMonthlyDays = monthlyDays.map(m => {
        if (m.month === month) {
          return { ...m, tjm: newTJM };
        }
        return { ...m, tjm: m.tjm ?? daily_rate };
      });

      // If there's only one month, use its TJM directly
      const newDailyRate = updatedMonthlyDays.length === 1 
        ? newTJM 
        : calculateWeightedAverage(updatedMonthlyDays);

      const { error } = await supabase
        .from('mission_consultants')
        .update({ 
          daily_rate: newDailyRate,
          monthly_days: updatedMonthlyDays
        })
        .eq('id', consultantId);

      if (!error) onUpdate();
    };

    // Helper function to calculate weighted average
    const calculateWeightedAverage = (months: MonthlyAllocation[]) => {
      const monthsWithDays = months.filter(m => m.days > 0);  // Only consider months with days
      const totalDays = monthsWithDays.reduce((sum, m) => sum + m.days, 0);
      
      return totalDays > 0 
        ? Math.round(
            monthsWithDays.reduce((sum, m) => sum + (m.tjm * m.days), 0) / totalDays
          )
        : daily_rate;
    };

    // Sort months chronologically
    const sortedMonthlyDays = [...monthlyDays].sort((a, b) => 
      new Date(a.month).getTime() - new Date(b.month).getTime()
    );

    return (
      <div className="pl-8 space-y-2">
        {sortedMonthlyDays.map((monthData) => (
          <div key={monthData.month} className="flex items-center gap-4">
            <Select
              value={monthData.month}
              onValueChange={(newMonth) => handleUpdateMonth(monthData.month, newMonth)}
            >
              <SelectTrigger className="w-[200px]">
                <SelectValue>
                  {new Date(monthData.month + "-01").toLocaleDateString("fr", {
                    month: "long",
                    year: "numeric"
                  })}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {[monthData.month, ...getAvailableMonths()].map((m) => (
                  <SelectItem key={m} value={m}>
                    {new Date(m + "-01").toLocaleDateString("fr", {
                      month: "long",
                      year: "numeric"
                    })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Input
              type="number"
              value={monthData.tjm}
              onChange={(e) => handleUpdateMonthlyTJM(monthData.month, Number(e.target.value))}
              className="w-[120px] text-right"
            />

            <Input
              type="number"
              min="0.5"
              step="0.5"
              value={monthData.days}
              onChange={(e) => handleDaysChange(monthData.month, parseFloat(e.target.value) || 0)}
              className="w-[100px] text-right"
            />
            <Button
              variant="ghost"
              size="icon"
              className="text-destructive"
              onClick={() => handleRemoveMonth(monthData.month)}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        ))}
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={handleAddMonth}
          disabled={getAvailableMonths().length === 0}
          className="mt-2"
        >
          <Plus className="h-4 w-4 mr-2" />
          Ajouter un mois
        </Button>
      </div>
    );
  };

  const ConsultantsTab = ({ mission, setFormData }) => {
    const calculateRevenue = (mc: MissionConsultantData) => {
      // Ensure we only count exact days, no rounding or defaults
      const totalDays = mc.monthly_days?.reduce((sum, m) => {
        const days = m.days || 0; // Default to 0 if days is undefined
        return sum + days;
      }, 0) || 0;
      
      return totalDays * mc.daily_rate;
    };

    const updateMissionBudgets = async () => {
      const { data: consultants } = await supabase
        .from('mission_consultants')
        .select(`
          id,
          monthly_days,
          daily_rate,
          status,
          consultant:profiles!consultant_id (
            id,
            cjm
          )
        `)
        .eq('mission_id', mission.id);

      if (!consultants) return;

      // Ensure each consultant has a status, defaulting to 'pipeline'
      const pipelineRevenue = consultants
        .filter(mc => (mc.status || 'pipeline') === 'pipeline')
        .reduce((sum, mc) => {
          const totalDays = mc.monthly_days?.reduce((days, m) => days + (m.days || 0), 0) || 0;
          return sum + (totalDays * mc.daily_rate);
        }, 0);

      const signedRevenue = consultants
        .filter(mc => mc.status === 'signed')
        .reduce((sum, mc) => {
          const totalDays = mc.monthly_days?.reduce((days, m) => days + (m.days || 0), 0) || 0;
          return sum + (totalDays * mc.daily_rate);
        }, 0);

      // Calculate consultant cost
      const consultantCost = consultants.reduce((sum, mc) => {
        const totalDays = mc.monthly_days?.reduce((days, m) => days + (m.days || 0), 0) || 0;
        const consultant = Array.isArray(mc.consultant) ? mc.consultant[0] : mc.consultant;
        return sum + (totalDays * (consultant?.cjm || 0));
      }, 0);

      // Update mission with both budgets and cost
      const { error } = await supabase
        .from('missions')
        .update({
          pipeline_budget: pipelineRevenue,
          signed_budget: signedRevenue,
          total_budget: pipelineRevenue + signedRevenue + mission.margin_revenue,
          consultant_cost: consultantCost
        })
        .eq('id', mission.id);

      if (!error) {
        setFormData(prev => ({
          ...prev,
          pipeline_budget: pipelineRevenue,
          signed_budget: signedRevenue,
          total_budget: pipelineRevenue + signedRevenue + mission.margin_revenue,
          consultant_cost: consultantCost
        }));
      }
    };

    const { data: missionConsultants, error, refetch } = useQuery<MissionConsultantData[]>({
      queryKey: ['mission-consultants', mission.id],
      queryFn: async () => {
        const { data, error } = await supabase
          .from('mission_consultants')
          .select(`
            id,
            mission_id,
            consultant_id,
            monthly_days,
            daily_rate,
            status,
            revenue,
            validated,
            consultant:profiles!consultant_id (
              id,
              full_name,
              email
            )
          `)
          .eq('mission_id', mission.id);

        if (error) throw error;
        if (!data) return [];
        
        return data.map(item => ({
          ...item,
          consultant: item.consultant || { id: '', full_name: '', email: '' }
        })) as MissionConsultantData[];
      }
    });

    const handleStatusChange = async (mcId: string, value: 'pipeline' | 'signed') => {
      // First update the consultant status
      const { error: statusError } = await supabase
        .from('mission_consultants')
        .update({ status: value })
        .eq('id', mcId);

      if (statusError) {
        console.error('Error updating status:', statusError);
        return;
      }

      // Then get all consultants to calculate new budgets
      const { data: consultants } = await supabase
        .from('mission_consultants')
        .select('*')
        .eq('mission_id', mission.id);

      if (!consultants) return;

      // Calculate new budgets
      const pipelineRevenue = consultants
        .filter(mc => mc.status === 'pipeline')
        .reduce((sum, mc) => {
          const totalDays = mc.monthly_days?.reduce((days, m) => days + (m.days || 0), 0) || 0;
          return sum + (totalDays * mc.daily_rate);
        }, 0);

      const signedRevenue = consultants
        .filter(mc => mc.status === 'signed')
        .reduce((sum, mc) => {
          const totalDays = mc.monthly_days?.reduce((days, m) => days + (m.days || 0), 0) || 0;
          return sum + (totalDays * mc.daily_rate);
        }, 0);

      // Update mission budgets in database
      const { error: updateError } = await supabase
        .from('missions')
        .update({
          pipeline_budget: pipelineRevenue,
          signed_budget: signedRevenue,
          total_budget: pipelineRevenue + signedRevenue + mission.margin_revenue
        })
        .eq('id', mission.id);

      if (!updateError) {
        // Update form data
        setFormData(prev => ({
          ...prev,
          pipeline_budget: pipelineRevenue,
          signed_budget: signedRevenue,
          total_budget: pipelineRevenue + signedRevenue + mission.margin_revenue
        }));
        
        // Refetch data
        await refetch();
        queryClient.invalidateQueries({ queryKey: ['missions'] });
      }
    };

    const [selectedConsultant, setSelectedConsultant] = useState<{
      id: string;
      full_name: string;
      tjm: number;
    } | null>(null);

    const handleAddConsultant = async (consultantId: string) => {
      const consultant = availableConsultants.find(c => c.id === consultantId);
      if (!consultant) return;
      setSelectedConsultant(consultant);
    };

    const handleConfirmTJM = async (tjm: number) => {
      if (!selectedConsultant) return;

      // First check if the consultant exists
      const { data: existingConsultants, error: checkError } = await supabase
        .from('mission_consultants')
        .select('consultant_id')
        .eq('mission_id', mission.id)
        .eq('consultant_id', selectedConsultant.id);

      if (checkError) {
        console.error('Check error:', checkError);
        toast({
          title: "Erreur",
          description: "Erreur lors de la vérification du consultant",
          variant: "destructive"
        });
        return;
      }

      if (existingConsultants && existingConsultants.length > 0) {
        toast({
          title: "Info",
          description: "Ce consultant est déjà assigné à cette mission",
        });
        return;
      }

      // Create new mission_consultant with the confirmed TJM
      const { error: insertError } = await supabase
        .from('mission_consultants')
        .insert({
          mission_id: mission.id,
          consultant_id: selectedConsultant.id,
          daily_rate: tjm,
          monthly_days: [],
          revenue: 0,
          validated: false
        });

      if (insertError) {
        console.error('Insert error:', insertError);
        toast({
          title: "Erreur",
          description: "Impossible d'ajouter le consultant",
          variant: "destructive"
        });
        return;
      }

      setSelectedConsultant(null);
      refetch();
    };

    if (error) {
      console.error('Error loading consultants:', error);
      return <div>Error loading consultants</div>;
    }

    if (!missionConsultants) {
      return <div>Loading...</div>;
    }

    const handleRemoveConsultant = async (consultantId: string) => {
      // First delete the consultant
      const { error } = await supabase
        .from('mission_consultants')
        .delete()
        .eq('id', consultantId);

      if (error) {
        toast({
          title: "Erreur",
          description: "Impossible de supprimer le consultant",
          variant: "destructive"
        });
        return;
      }

      // Get remaining consultants with their profiles to recalculate costs
      const { data: consultants } = await supabase
        .from('mission_consultants')
        .select(`
          id,
          monthly_days,
          daily_rate,
          status,
          consultant:profiles!consultant_id (
            id,
            cjm
          )
        `)
        .eq('mission_id', mission.id);

      // Calculate new budgets and consultant cost
      const pipelineRevenue = consultants?.filter(mc => mc.status === 'pipeline')
        .reduce((sum, mc) => {
          const totalDays = mc.monthly_days?.reduce((days, m) => days + (m.days || 0), 0) || 0;
          return sum + (totalDays * mc.daily_rate);
        }, 0) || 0;

      const signedRevenue = consultants?.filter(mc => mc.status === 'signed')
        .reduce((sum, mc) => {
          const totalDays = mc.monthly_days?.reduce((days, m) => days + (m.days || 0), 0) || 0;
          return sum + (totalDays * mc.daily_rate);
        }, 0) || 0;

      // Calculate consultant cost
      const consultantCost = consultants?.reduce((sum, mc) => {
        const totalDays = mc.monthly_days?.reduce((days, m) => days + (m.days || 0), 0) || 0;
        const consultant = Array.isArray(mc.consultant) ? mc.consultant[0] : mc.consultant;
        return sum + (totalDays * (consultant?.cjm || 0));
      }, 0) || 0;

      // Update mission with new budgets and cost
      await supabase
        .from('missions')
        .update({
          pipeline_budget: pipelineRevenue,
          signed_budget: signedRevenue,
          total_budget: pipelineRevenue + signedRevenue + mission.margin_revenue,
          consultant_cost: consultantCost
        })
        .eq('id', mission.id);

      setFormData(prev => ({
        ...prev,
        pipeline_budget: pipelineRevenue,
        signed_budget: signedRevenue,
        total_budget: pipelineRevenue + signedRevenue + mission.margin_revenue,
        consultant_cost: consultantCost
      }));

      await refetch();
      queryClient.invalidateQueries({ queryKey: ['missions'] });
    };

    return (
      <div className="flex flex-col space-y-4">
        <div className="flex-shrink-0">
          <Select onValueChange={handleAddConsultant}>
            <SelectTrigger>
              <SelectValue placeholder="Ajouter un consultant..." />
            </SelectTrigger>
            <SelectContent>
              {availableConsultants.map((consultant) => (
                <SelectItem key={consultant.id} value={consultant.id}>
                  {consultant.full_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="h-[400px] border rounded-lg overflow-auto">
          {!missionConsultants || missionConsultants.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-muted-foreground">
              <Users className="h-12 w-12 mb-4 opacity-20" />
              <h3 className="font-medium mb-1">Aucun consultant assigné</h3>
              <p className="text-sm">
                Utilisez le menu ci-dessus pour ajouter des consultants à cette mission
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader className="sticky top-0 bg-white z-10">
                <TableRow>
                  <TableHead>Nom</TableHead>
                  <TableHead className="text-right">TJM</TableHead>
                  <TableHead className="text-right">Nb jours</TableHead>
                  <TableHead className="text-right">CA</TableHead>
                  <TableHead className="text-right">Statut</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {missionConsultants?.map((mc) => (
                  <React.Fragment key={mc.id}>
                    <TableRow className="group hover:bg-muted/50 transition-colors">
                      <TableCell className="cursor-pointer" onClick={(e) => {
                        e.stopPropagation();
                        toggleRow(mc.id);
                      }}>
                        <div className="flex items-center gap-2">
                          {expandedRows.includes(mc.id) ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                          {mc.consultant.full_name}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">{mc.daily_rate}€</TableCell>
                      <TableCell className="text-right">
                        {mc.monthly_days?.reduce((sum, m) => sum + (m.days || 0), 0)}
                      </TableCell>
                      <TableCell className="text-right">
                        {calculateRevenue(mc).toLocaleString()}€
                      </TableCell>
                      <TableCell className="text-right" onClick={e => e.stopPropagation()}>
                        <Select
                          value={mc.status}
                          onValueChange={(value: 'pipeline' | 'signed') => handleStatusChange(mc.id, value)}
                        >
                          <SelectTrigger className="w-[100px] ml-auto">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="pipeline">Pipeline</SelectItem>
                            <SelectItem value="signed">Signé</SelectItem>
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell onClick={e => e.stopPropagation()}>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="invisible group-hover:visible text-destructive transition-opacity"
                          onClick={() => handleRemoveConsultant(mc.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                    {expandedRows.includes(mc.id) && (
                      <TableRow>
                        <TableCell colSpan={6} className="p-0">
                          <div className="py-4">
                            <MonthlyAllocations 
                              consultantId={mc.id}
                              monthlyDays={mc.monthly_days?.map(m => ({
                                month: m.month,
                                days: m.days,
                                tjm: m.tjm || mc.daily_rate
                              })) || []}
                              daily_rate={mc.daily_rate}
                              onUpdate={async () => {
                                await refetch();
                                await updateMissionBudgets();
                              }}
                              missionId={mission.id}
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                ))}
              </TableBody>
            </Table>
          )}
        </div>

        {selectedConsultant && (
          <Dialog open={true} onOpenChange={() => setSelectedConsultant(null)}>
            <DialogContent>
              <DialogTitle>Définir le TJM</DialogTitle>
              <ConsultantTJMDialog
                consultant={selectedConsultant}
                onConfirm={handleConfirmTJM}
                onCancel={() => setSelectedConsultant(null)}
              />
            </DialogContent>
          </Dialog>
        )}
      </div>
    );
  };

  // Add separate query for profitability calculations
  const { data: profitabilityData } = useQuery<MissionConsultantData[]>({
    queryKey: ['mission-consultants-profitability', mission.id],
    queryFn: async () => {
      const { data } = await supabase
        .from('mission_consultants')
        .select(`
          id,
          mission_id,
          consultant_id,
          monthly_days,
          daily_rate,
          status,
          consultant:profiles!consultant_id (
            id,
            full_name,
            email,
            cjm
          )
        `)
        .eq('mission_id', mission.id);

      return (data || []).map(item => ({
        ...item,
        consultant: item.consultant || { id: '', full_name: '', email: '', cjm: 0 }
      })) as MissionConsultantData[];
    }
  });

  // Add these functions for profitability calculations
  const getAvailableMonths = (consultants: MissionConsultantData[] | null) => {
    if (!consultants) return [];
    const months = new Set<string>();
    consultants.forEach(mc => {
      mc.monthly_days?.forEach(m => months.add(m.month));
    });
    return Array.from(months).sort();
  };

  const calculateBudgetConsultant = (consultants: MissionConsultantData[] | null, month: string) => {
    if (!consultants) return 0;
    
    return consultants.reduce((total, mc) => {
      if (month === "all") {
        // Sum up all months
        return total + (mc.monthly_days?.reduce((monthTotal, m) => 
          monthTotal + (m.days * (m.tjm || mc.daily_rate)), 0) || 0);
      }
      
      // Original single month calculation
      const monthData = mc.monthly_days?.find(m => m.month === month);
      if (!monthData) return total;
      return total + (monthData.days * (monthData.tjm || mc.daily_rate));
    }, 0);
  };

  // Add this function with the other calculation functions
  const calculateConsultantCosts = (consultants: MissionConsultantData[] | null, month: string) => {
    if (!consultants) return 0;
    
    return consultants.reduce((total, mc) => {
      if (month === "all") {
        // Sum up all months using CJM (default to 0 if not set)
        return total + (mc.monthly_days?.reduce((monthTotal, m) => 
          monthTotal + (m.days * (mc.consultant.cjm || 0)), 0) || 0);
      }
      
      // Single month calculation
      const monthData = mc.monthly_days?.find(m => m.month === month);
      if (!monthData) return total;
      return total + (monthData.days * (mc.consultant.cjm || 0));
    }, 0);
  };

  // Add this function with the other calculation functions
  const calculateConsultantProfitability = (consultants: MissionConsultantData[] | null, month: string) => {
    if (!consultants) return 0;
    
    const budget = calculateBudgetConsultant(consultants, month);
    const costs = calculateConsultantCosts(consultants, month);
    
    if (budget === 0) return 0;
    return (1 - costs / budget);
  };

  // Add this function with the other calculation functions
  const calculateActualBudgetConsultant = async (consultants: MissionConsultantData[] | null, month: string) => {
    if (!consultants) return 0;
    
    console.log('Calculating actual budget for:', { month, consultants });

    // Fix the query structure
    let query = supabase
      .from('cra')
      .select('consultant_id, date, days_count');

    // Add mission filter
    query = query.eq('mission_id', mission.id);

    // Add date filters only if specific month selected
    if (month !== 'all') {
      const startDate = `${month}-01`;
      const endDate = new Date(parseInt(month.slice(0, 4)), parseInt(month.slice(5, 7)), 0)
        .toISOString().slice(0, 10);
      
      query = query
        .gte('date', startDate)
        .lte('date', endDate);
    }

    const { data: craData, error } = await query;
    
    console.log('CRA data fetched:', { craData, error });
    
    if (!craData) return 0;

    // Group CRA entries by consultant
    const consultantCRA = craData.reduce((acc, entry) => {
      if (!acc[entry.consultant_id]) {
        acc[entry.consultant_id] = 0;
      }
      acc[entry.consultant_id] += entry.days_count;
      return acc;
    }, {} as Record<string, number>);

    console.log('Grouped CRA data by consultant:', consultantCRA);

    // Calculate total using the same TJM as previsionnel
    const total = consultants.reduce((total, mc) => {
      const consultantDays = consultantCRA[mc.consultant_id] || 0;
      const amount = consultantDays * mc.daily_rate;
      console.log('Calculating for consultant:', {
        consultantId: mc.consultant_id,
        days: consultantDays,
        daily_rate: mc.daily_rate,
        amount
      });
      return total + amount;
    }, 0);

    console.log('Final total:', total);
    return total;
  };

  // Add this component to handle the async calculation
  function ActualBudget({ consultants, month }: { consultants: MissionConsultantData[] | null, month: string }) {
    const [actualBudget, setActualBudget] = useState<number>(0);

    useEffect(() => {
      calculateActualBudgetConsultant(consultants, month).then(setActualBudget);
    }, [consultants, month]);

    return `€${actualBudget.toLocaleString()}`;
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col">
        <DialogTitle className="text-2xl font-bold">
          {mission.label}
        </DialogTitle>
        <DialogDescription>
          {canEdit ? 'Gérer les détails de la mission' : 'Consulter les détails de la mission'}
        </DialogDescription>

        <div className="flex-1 min-h-0 overflow-hidden">
          <Tabs defaultValue="general" className="h-full flex flex-col">
            <TabsList className="w-full grid grid-cols-4 bg-muted/50">
              <TabsTrigger value="general" className="flex items-center gap-2">
                <Info className="h-4 w-4" />
                Infos Générales
              </TabsTrigger>
              <TabsTrigger value="financial" className="flex items-center gap-2">
                <DollarSign className="h-4 w-4" />
                Infos Financières
              </TabsTrigger>
              <TabsTrigger value="consultants" className="flex items-center gap-2">
                <Users className="h-4 w-4" />
                Consultants
              </TabsTrigger>
              <TabsTrigger value="profitability" className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4" />
                Rentabilité
              </TabsTrigger>
            </TabsList>

            <TabsContent value="general" className="space-y-6">
              <div className="border rounded-lg p-4 space-y-4">
                <div className="space-y-2">
                  <Label>Nom de la mission</Label>
                  <Input
                    disabled={!canEdit}
                    value={formData.label}
                    onChange={(e) => setFormData(prev => ({
                      ...prev,
                      label: e.target.value
                    }))}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Client</Label>
                  <Select
                    disabled={!canEdit}
                    value={formData.client}
                    onValueChange={(value) => setFormData(prev => ({
                      ...prev,
                      client: value
                    }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Sélectionner un client" />
                    </SelectTrigger>
                    <SelectContent>
                      {clients.map((client) => (
                        <SelectItem key={client.id} value={client.id}>
                          {client.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Type</Label>
                  <Select
                    disabled={!canEdit}
                    value={formData.type}
                    onValueChange={(value) => setFormData(prev => ({
                      ...prev,
                      type: value as "billable" | "internal"
                    }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Sélectionner un type" />
                    </SelectTrigger>
                    <SelectContent>
                      {MISSION_TYPES.map((type) => (
                        <SelectItem key={type.value} value={type.value}>
                          {type.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Statut</Label>
                  <Select
                    disabled={!canEdit}
                    value={formData.status}
                    onValueChange={(value: MissionStatus) => setFormData(prev => ({
                      ...prev,
                      status: value
                    }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Sélectionner un statut" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pipeline">Pipeline</SelectItem>
                      <SelectItem value="signed">Signé</SelectItem>
                      <SelectItem value="completed">Terminé</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {canEdit && (
                <Button onClick={handleUpdate} className="w-full" variant="default">
                  Mettre à jour
                </Button>
              )}
            </TabsContent>

            <TabsContent value="financial">
              <div className="grid gap-4">
                <div className="space-y-2">
                  <Label>Budget consultant pipe (€)</Label>
                  <div className="p-2 border rounded-md bg-muted">
                    {formData.pipeline_budget.toLocaleString()}€
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Budget consultant signé (€)</Label>
                  <div className="p-2 border rounded-md bg-muted">
                    {formData.signed_budget.toLocaleString()}€
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Budget coûts refacturables (€)</Label>
                  <Input
                    disabled={!canEdit}
                    type="number"
                    value={formData.margin_revenue}
                    onChange={(e) => setFormData(prev => ({
                      ...prev,
                      margin_revenue: e.target.valueAsNumber || 0
                    }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Budget Total (€)</Label>
                  <div className="p-2 border rounded-md bg-muted">
                    {formData.total_budget.toLocaleString()}€
                  </div>
                </div>

                {canEdit && (
                  <Button onClick={handleUpdate} className="mt-4">
                    Mettre à jour
                  </Button>
                )}
              </div>
            </TabsContent>

            <TabsContent value="consultants" className="flex-1 overflow-auto">
              <ConsultantsTab mission={mission} setFormData={setFormData} />
            </TabsContent>

            <TabsContent value="profitability" className="flex-1 overflow-auto">
              <div className="space-y-4 mt-6">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[300px]">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">Mois :</span>
                          <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                            <SelectTrigger className="w-[150px]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem key="all" value="all">
                                Tous les mois
                              </SelectItem>
                              {getAvailableMonths(profitabilityData).map(month => {
                                const date = new Date(month);
                                return (
                                  <SelectItem key={month} value={month}>
                                    {date.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}
                                  </SelectItem>
                                );
                              })}
                            </SelectContent>
                          </Select>
                        </div>
                      </TableHead>
                      <TableHead className="text-right">Prévisionnel</TableHead>
                      <TableHead className="text-right">Réel</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow>
                      <TableCell className="font-medium flex items-center gap-2">
                        Budget consultant
                        <Info className="h-4 w-4 text-muted-foreground" />
                      </TableCell>
                      <TableCell className="text-right">
                        €{calculateBudgetConsultant(profitabilityData, selectedMonth).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right">
                        <ActualBudget 
                          consultants={profitabilityData} 
                          month={selectedMonth} 
                        />
                      </TableCell>
                    </TableRow>

                    <TableRow>
                      <TableCell className="font-medium flex items-center gap-2">
                        Coûts consultant
                        <Info className="h-4 w-4 text-muted-foreground" />
                      </TableCell>
                      <TableCell className="text-right">
                        €{calculateConsultantCosts(profitabilityData, selectedMonth).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right">-</TableCell>
                    </TableRow>

                    <TableRow>
                      <TableCell className="font-medium flex items-center gap-2">
                        Rentabilité consultant
                        <Info className="h-4 w-4 text-muted-foreground" />
                      </TableCell>
                      <TableCell className="text-right">
                        {(calculateConsultantProfitability(profitabilityData, selectedMonth) * 100).toFixed(0)}%
                      </TableCell>
                      <TableCell className="text-right">-</TableCell>
                    </TableRow>

                    <TableRow>
                      <TableCell className="font-medium flex items-center gap-2">
                        Coûts outils, ads, prestas
                        <Info className="h-4 w-4 text-muted-foreground" />
                      </TableCell>
                      <TableCell className="text-right">€0</TableCell>
                      <TableCell className="text-right">€0</TableCell>
                    </TableRow>

                    <TableRow>
                      <TableCell className="font-medium flex items-center gap-2">
                        Montant refacturable
                        <Info className="h-4 w-4 text-muted-foreground" />
                      </TableCell>
                      <TableCell className="text-right">€0</TableCell>
                      <TableCell className="text-right">€0</TableCell>
                    </TableRow>

                    <TableRow>
                      <TableCell className="font-medium flex items-center gap-2">
                        Rentabilité refacturables
                        <Info className="h-4 w-4 text-muted-foreground" />
                      </TableCell>
                      <TableCell className="text-right">€0</TableCell>
                      <TableCell className="text-right">€0</TableCell>
                    </TableRow>

                    <TableRow>
                      <TableCell className="font-medium flex items-center gap-2">
                        Rentabilité nette
                        <Info className="h-4 w-4 text-muted-foreground" />
                      </TableCell>
                      <TableCell className="text-right">€885</TableCell>
                      <TableCell className="text-right">€2,075</TableCell>
                    </TableRow>

                    <TableRow>
                      <TableCell className="font-medium flex items-center gap-2">
                        Taux de rentabilité
                        <Info className="h-4 w-4 text-muted-foreground" />
                      </TableCell>
                      <TableCell className="text-right">43%</TableCell>
                      <TableCell className="text-right">100%</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  );
}