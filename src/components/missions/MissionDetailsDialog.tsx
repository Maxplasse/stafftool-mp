import React from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  ScrollArea,
  Input,
  Label,
  Textarea,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  DialogTrigger
} from "../ui";

import { 
  Info,
  DollarSign,
  Users,
  ChevronDown,
  ChevronRight,
  Plus,
  X,
  Trash2,
  TrendingUp,
  MessageSquare,
  Star,
  Loader2,
  FileIcon,
  ExternalLink,
  Paperclip,
  ChevronsUpDown,
  CheckIcon,
  CreditCard,
  Pencil,
  SendHorizontal,
  Send,
  ChevronLeft
} from "lucide-react";

import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { sendFeedbackToAssistant } from "@/integrations/openai/client";
import { cn } from "@/lib/utils";
import { format, parse } from 'date-fns';
import { fr } from 'date-fns/locale';
import axios from 'axios';
import { getCJM, getTJM, getYearFromMonth, YearlyRates, getCurrentYear } from "@/lib/rates";

// Add the Ollama chat function
export async function chatWithOllama(prompt: string): Promise<string> {
  const response = await axios.post('/ollama/api/generate', {
    model: 'mistral',
    prompt: prompt,
    stream: false
  }, {
    headers: {
      'Content-Type': 'application/json'
    }
  });

  return response.data.response;
}

// Ajout d'une fonction pour enrichir le prompt avec les données de la mission
export async function getMissionPrompt(mission: any, additionalContext: string, consultants: MissionConsultantData[] | null): Promise<string> {
  // Récupérer le nom du client
  let clientName = "Non spécifié";
  try {
    if (mission.client_id) {
      const { data } = await supabase
        .from('clients')
        .select('name')
        .eq('id', mission.client_id)
        .single();
      
      if (data) {
        clientName = data.name;
      }
    }
  } catch (error) {
    console.error("Erreur lors de la récupération du nom du client:", error);
  }
  
  // Formatage des consultants
  const consultantsList = consultants 
    ? consultants.map(c => `- ${c.consultant.full_name}`).join('\n') 
    : "Aucun consultant assigné";
  
  // Construction du prompt
  return `
Tu es un expert en synthèse de missions de conseil.

Voici les informations concernant une mission:
- Nom de la mission: ${mission.label}
- Client: ${clientName}
- Type: ${mission.type === 'billable' ? 'Refacturable' : 'Interne'}
- Statut: ${mission.status === 'pipeline' ? 'Pipeline' : mission.status === 'signed' ? 'Signé' : 'Terminé'}
- Budget: ${mission.total_budget} €
${mission.start_date ? `- Date de début: ${mission.start_date}` : ''}
${mission.end_date ? `- Date de fin: ${mission.end_date}` : ''}

Consultants sur la mission:
${consultantsList}

Contexte additionnel fourni par l'utilisateur:
${additionalContext || "Aucun contexte additionnel fourni."}

En te basant sur ces informations, génère une synthèse structurée qui pourrait être utilisée pour créer une présentation de retour d'expérience.
Ta réponse doit être structurée de la façon suivante:

1. Résumé de la mission (2-3 phrases)
2. Objectifs et périmètre (liste à puces)
3. Équipe et responsabilités (liste à puces)
4. Réalisations clés (liste à puces)
5. Défis rencontrés et solutions apportées (liste à puces)
6. Leçons apprises (liste à puces)
7. Recommandations pour des missions similaires futures (liste à puces)

Ne laisse aucune section vide. Si tu n'as pas assez d'information pour une section, indique les informations qui seraient utiles à collecter.
Fais des hypothèses raisonnables basées sur le contexte fourni si nécessaire, en indiquant clairement qu'il s'agit d'hypothèses.
`;
}

interface MissionConsultant {
  consultant: {
    id: string;
    full_name: string;
    tjm: YearlyRates | null;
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
    responsable_id?: string;
    manager_id?: string;
    start_date?: string;  // Add start_date
    end_date?: string;    // Add end_date
  };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  queryParams: {
    page: number;
    selectedYear: string;
    searchQuery: string;
    viewFilter: 'all' | 'mine' | 'assigned' | 'managed';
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
    cjm?: YearlyRates | null;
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
  missionYear,
  onConfirm, 
  onCancel 
}: { 
  consultant: { id: string; full_name: string; tjm: YearlyRates | null }; 
  missionYear: string;
  onConfirm: (tjm: number) => void;
  onCancel: () => void;
}) => {
  const profileTjm = getTJM(consultant.tjm, missionYear);
  const [tjm, setTjm] = useState(profileTjm);

  return (
    <div className="space-y-4 p-4">
      <div className="space-y-2">
        <Label>TJM pour {consultant.full_name}</Label>
        <div className="space-y-1">
          <div className="text-sm text-muted-foreground">
            TJM du profil ({missionYear}): {profileTjm}€
          </div>
          <Input
            type="number"
            value={tjm}
            onChange={(e) => {
              const value = e.target.value === '' ? profileTjm : Number(e.target.value);
              setTjm(value);
            }}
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

// Add REX feedback interface
interface MissionFeedback {
  id: string;
  mission_id: string;
  created_at: string;
  updated_at: string;
  user_id: string;
  content: string;
  attachments: string[] | null;
  rating: number;
  status: 'draft' | 'published';
  user: {
    full_name: string;
  };
}

// Add interface for file uploads
interface FileUpload {
  file: File;
  id: string;
  progress: number;
}

// Add interface for user profiles
interface UserProfile {
  id: string;
  full_name: string;
  user_roles?: { role: string }[];
}

export function MissionDetailsDialog({ 
  open, 
  onOpenChange,
  mission,
  queryParams
}: MissionDetailsDialogProps) {
  const [activeTab, setActiveTab] = useState<string>("info");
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
    responsable_id: mission.responsable_id || '',
    manager_id: mission.manager_id || '',
    start_date: mission.start_date || '',  // Add start_date
    end_date: mission.end_date || '',      // Add end_date
  });
  // Add state for REX feedback
  const [feedbackContent, setFeedbackContent] = useState("");
  const [fileUploads, setFileUploads] = useState<FileUpload[]>([]);
  const [feedbackRating, setFeedbackRating] = useState(5);
  // Add state for LLM chat interface
  const [llmPrompt, setLlmPrompt] = useState("");
  const [llmResponses, setLlmResponses] = useState<Array<{role: "user" | "assistant", content: string}>>([]);
  const [isLlmLoading, setIsLlmLoading] = useState(false);
  
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [expandedRows, setExpandedRows] = useState<string[]>([]);
  const [clients, setClients] = useState<{ id: string; name: string }[]>([]);
  const [availableConsultants, setAvailableConsultants] = useState<Array<{
    id: string;
    full_name: string;
    tjm: YearlyRates | null;
  }>>([]);
  const [isSendingFeedback, setIsSendingFeedback] = useState(false);
  const [aiResponse, setAiResponse] = useState<{
    threadId: string;
    response: any;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [openNewCostDialog, setOpenNewCostDialog] = useState(false);
  const [newCost, setNewCost] = useState({
    label: '',
    type: 'Sous-traitant' as 'Sous-traitant' | 'Licences' | 'Autre',
    amount: 0,
    amount_refacture: 0,
  });
  const [openTab, setOpenTab] = useState<string>("info");
  // Add state for confirmation dialogs
  const [confirmDeleteConsultant, setConfirmDeleteConsultant] = useState<string | null>(null);
  const [confirmDeleteMonth, setConfirmDeleteMonth] = useState<{consultantId: string, month: string} | null>(null);
  // Add state for users selection
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [responsableOpen, setResponsableOpen] = useState(false);
  const [managerOpen, setManagerOpen] = useState(false);
  // Add search states for filtering
  const [responsableSearch, setResponsableSearch] = useState("");
  const [managerSearch, setManagerSearch] = useState("");
  
  // Add refs for dropdown containers
  const responsableDropdownRef = useRef<HTMLDivElement>(null);
  const managerDropdownRef = useRef<HTMLDivElement>(null);

  // Add state for editing costs
  const [editCost, setEditCost] = useState({
    id: '',
    label: '',
    type: 'Sous-traitant' as 'Sous-traitant' | 'Licences' | 'Autre',
    amount: 0,
    amount_refacture: 0,
  });
  const [openEditCostDialog, setOpenEditCostDialog] = useState(false);

  // Add a ref for the chat container
  const chatContainerRef = useRef<HTMLDivElement>(null);

  // Add an effect to scroll to the bottom when messages change
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [llmResponses]);

  // Add useEffect for click outside handler
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (responsableDropdownRef.current && !responsableDropdownRef.current.contains(event.target as Node)) {
        setResponsableOpen(false);
      }
      if (managerDropdownRef.current && !managerDropdownRef.current.contains(event.target as Node)) {
        setManagerOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const { data: userProfile } = useQuery({
    queryKey: ['user-profile'],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return null;
      const { data } = await supabase
        .from('profiles')
        .select('id, full_name, user_roles(role)')
        .eq('id', session.user.id)
        .single();
      return data;
    }
  });

  const canEdit = userProfile?.user_roles?.[0]?.role === 'admin' || userProfile?.user_roles?.[0]?.role === 'manager';

  useEffect(() => {
    const fetchClients = async () => {
      const { data } = await supabase
        .from('clients')
        .select('id, name');
      if (data) setClients(data);
    };
    fetchClients();
  }, []);

  /* This useEffect is causing the form to reset on every data refetch,
     wiping user input. The form state should be independent after initialization. */
  // useEffect(() => {
  //   setFormData({
  //     label: mission.label,
  //     client: mission.client_id,
  //     type: mission.type,
  //     status: mission.status,
  //     pipeline_budget: mission.pipeline_budget,
  //     signed_budget: mission.signed_budget,
  //     margin_revenue: mission.margin_revenue,
  //     total_budget: mission.total_budget,
  //     responsable_id: mission.responsable_id || '',
  //     manager_id: mission.manager_id || '',
  //     start_date: mission.start_date || '',
  //     end_date: mission.end_date || '',
  //   });
  // }, [mission]);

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
            tjm: c.tjm as YearlyRates | null
          }));
        console.log('Available consultants after filtering:', available);
        
        setAvailableConsultants(available);
      }
    };

    fetchAllConsultants();
  }, [mission.consultants]);

  // Add effect to fetch users for responsable/manager selection
  useEffect(() => {
    const fetchUsers = async () => {
      const { data } = await supabase
        .from('profiles')
        .select(`
          id,
          full_name,
          user_roles (
            role
          )
        `)
        .order('full_name');
      
      if (data) setUsers(data);
    };

    fetchUsers();
  }, []);

  const handleUpdate = async () => {
    try {
      // Calculate current budget values from latest data
      const pipelineBudget = profitabilityData?.filter(mc => mc.status === 'pipeline').reduce((sum, mc) => {
        const totalDays = mc.monthly_days?.reduce((days, m) => days + (m.days || 0), 0) || 0;
        return sum + (totalDays * mc.daily_rate);
      }, 0) || 0;
      
      const signedBudget = profitabilityData?.filter(mc => mc.status === 'signed').reduce((sum, mc) => {
        const totalDays = mc.monthly_days?.reduce((days, m) => days + (m.days || 0), 0) || 0;
        return sum + (totalDays * mc.daily_rate);
      }, 0) || 0;
      
      const totalBudget = calculateBudgetConsultant(profitabilityData, 'all') || 0;
      
      const { error } = await supabase
        .from('missions')
        .update({
          label: formData.label,
          client_id: formData.client === "" ? null : formData.client,
          type: formData.type,
          status: formData.status,
          pipeline_budget: pipelineBudget,
          signed_budget: signedBudget, 
          total_budget: totalBudget,
          margin_revenue: parseFloat((formData.margin_revenue || 0).toString()),
          responsable_id: formData.responsable_id || null,
          manager_id: formData.manager_id || null,
          start_date: formData.start_date || null,  // Add start_date
          end_date: formData.end_date || null,      // Add end_date
        })
        .eq('id', mission.id);

      if (error) throw error;

      // Update form data with calculated values to keep UI in sync
      setFormData(prev => ({
        ...prev,
        pipeline_budget: pipelineBudget,
        signed_budget: signedBudget,
        total_budget: totalBudget
      }));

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
      const missionYear = mission.start_date ? mission.start_date.substring(0, 4) : getCurrentYear();
      const consultantData = (mission.consultants || []).map(({ consultant, allocations }) => {
        const tjmForYear = getTJM(consultant.tjm, missionYear);
        return {
          mission_id: mission.id,
          consultant_id: consultant.id,
          monthly_days: allocations,
          daily_rate: tjmForYear,
          revenue: allocations.reduce((total, curr) => total + (curr.days * tjmForYear), 0),
          validated: false
        };
      });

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

  // Moved confirmRemoveMonth outside of MonthlyAllocations to make it accessible to the AlertDialog
  const confirmRemoveMonth = async () => {
    if (!confirmDeleteMonth) return;
    
    const { consultantId, month } = confirmDeleteMonth;
    const consultant = mission.consultants?.find(c => c.consultant.id === consultantId);
    if (!consultant) {
      setConfirmDeleteMonth(null);
      return;
    }
    
    const monthlyDays = consultant.allocations || [];
    const updatedDays = monthlyDays.filter(md => md.month !== month);
    
    // Calculate new revenue using TJM for the mission year
    const missionYear = mission.start_date ? mission.start_date.substring(0, 4) : getCurrentYear();
    const tjmForYear = getTJM(consultant.consultant.tjm, missionYear);
    const totalDays = updatedDays.reduce((sum, m) => sum + (m.days || 0), 0);
    const revenue = totalDays * tjmForYear;

    const { error } = await supabase
      .from('mission_consultants')
      .update({ 
        monthly_days: updatedDays,
        revenue: revenue,
        validated: false
      })
      .eq('consultant_id', consultantId)
      .eq('mission_id', mission.id);

    if (!error) {
      queryClient.invalidateQueries({ queryKey: ['missions'] });
    }
    
    // Clear confirmation state
    setConfirmDeleteMonth(null);
  };

  const MonthlyAllocations = ({ consultantId, monthlyDays, daily_rate, onUpdate, missionId }: MonthlyAllocationsProps & { missionId: string }) => {
    // Add local state to store the days while updating
    const [localMonthlyDays, setLocalMonthlyDays] = useState(monthlyDays);
    const { toast } = useToast(); // Add this line to use the toast
    
    // Update local days when props change
    useEffect(() => {
      setLocalMonthlyDays(monthlyDays);
    }, [monthlyDays]);

    // Get user role information to check permissions
    const { data: userRole } = useQuery({
      queryKey: ['user-role-allocations', consultantId], // Add consultantId to make each query unique
      queryFn: async () => {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return null;

        const { data } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', session.user.id)
          .single();
      
        return data?.role || null;
      },
      staleTime: 60000, // Cache the role data for 1 minute
    });

    // Get current user ID
    const { data: currentUserId } = useQuery({
      queryKey: ['current-user-id-detail'],
      queryFn: async () => {
        const { data: { session } } = await supabase.auth.getSession();
        return session?.user?.id || null;
      },
      staleTime: 60000,
    });
    
    // Check if current user is the mission responsable
    const isResponsable = currentUserId && mission.responsable_id === currentUserId;
    
    // Check if user has permission to modify consultants
    const canModifyConsultants = userRole !== 'consultant' || isResponsable;
    
    // Add state for delete confirmation inside this component
    const [monthToDelete, setMonthToDelete] = useState<string | null>(null);

    // Function to check if a month is in the past
    const isMonthInPast = (month: string) => {
      const today = new Date();
      const currentYear = today.getFullYear();
      const currentMonth = today.getMonth() + 1; // JavaScript months are 0-indexed
      const currentDay = today.getDate();
      
      const [yearStr, monthStr] = month.split('-');
      const monthYear = parseInt(yearStr);
      const monthNum = parseInt(monthStr);
      
      // Allow modification until the 7th of the following month
      // If we're before the 7th day of the current month, the previous month is still editable
      if (currentDay <= 7) {
        // If we're in January (month 1) and before the 7th, December of the previous year is still editable
        if (currentMonth === 1) {
          return (monthYear < currentYear - 1) || 
                 (monthYear === currentYear - 1 && monthNum < 12);
        }
        
        // For other months, check if the target month is more than 1 month in the past
        return (monthYear < currentYear) || 
               (monthYear === currentYear && monthNum < currentMonth - 1) ||
               (monthYear === currentYear - 1 && monthNum < 12 && currentMonth === 1);
      }
      
      // After the 5th day of the month, the standard rules apply
      return (monthYear < currentYear) || (monthYear === currentYear && monthNum < currentMonth);
    };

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
      // Don't allow modifications for past months
      if (isMonthInPast(oldMonth)) {
        toast({
          title: "Modification non autorisée",
          description: "Les mois passés ne peuvent être modifiés qu'avant le 7 du mois suivant.",
          variant: "destructive",
        });
        return;
      }
      
      // Update local state first for immediate UI update
      const updatedLocalDays = localMonthlyDays.map(md => 
        md.month === oldMonth ? { ...md, month: newMonth } : md
      );
      setLocalMonthlyDays(updatedLocalDays);
      
      // Then update the backend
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

      if (!error) {
        // Call onUpdate without expecting UI refresh
        onUpdate();
      } else {
        // On error, revert local state
        setLocalMonthlyDays(monthlyDays);
      }
    };

    const handleDaysChange = async (month: string, days: number) => {
      // Don't allow modifications for past months
      if (isMonthInPast(month)) {
        toast({
          title: "Modification non autorisée",
          description: "Les mois passés ne peuvent être modifiés qu'avant le 7 du mois suivant.",
          variant: "destructive",
        });
        return;
      }
      
      // Validate days input
      if (days < 0) days = 0;
      if (days % 0.5 !== 0) days = Math.round(days * 2) / 2;

      // Update local state for immediate feedback
      const updatedLocalDays = localMonthlyDays.map(md => 
        md.month === month ? { ...md, days } : md
      );
      setLocalMonthlyDays(updatedLocalDays);
      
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

      if (!consultant) {
        // Revert local state on error
        setLocalMonthlyDays(monthlyDays);
        return;
      }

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
        // Revert local state on error
        setLocalMonthlyDays(monthlyDays);
        return;
      }

      // Update mission budgets
      await updateMissionBudgets(revenueDiff, consultant.status);
      
      // Call onUpdate without causing scroll position to reset
      onUpdate();
    };

    // Get available months for the next 36 months, excluding already selected ones
    const getAvailableMonths = () => {
      const selectedMonths = new Set(monthlyDays.map(md => md.month));
      const months = [];
      
      // Generate months for the next 36 months (3 years)
      const today = new Date();
      for (let i = 0; i < 36; i++) {
        const date = new Date(today.getFullYear(), today.getMonth() + i, 1);
        const monthStr = format(date, 'yyyy-MM');
        if (!selectedMonths.has(monthStr)) {
          months.push(monthStr);
        }
      }
      
      return months;
    };


    const handleAddMonth = async () => {
      // Find the next sequential month after the last month
      let nextMonthToAdd;
      
      if (monthlyDays.length === 0) {
        // Si aucun mois n'existe encore, utiliser le mois actuel
        const today = new Date();
        nextMonthToAdd = format(today, 'yyyy-MM');
      } else {
        // Trouver le mois le plus récent dans les allocations existantes
        const sortedMonths = [...monthlyDays].sort((a, b) => 
          new Date(b.month + '-01').getTime() - new Date(a.month + '-01').getTime()
        );
        const latestMonth = sortedMonths[0].month;
        
        // Analyser le mois le plus récent pour obtenir l'année et le mois
        const [latestYear, latestMonthNum] = latestMonth.split('-').map(Number);
        
        // Calculer le mois suivant
        let nextYear = latestYear;
        let nextMonth = latestMonthNum + 1;
        
        // Gérer le passage à l'année suivante
        if (nextMonth > 12) {
          nextMonth = 1;
          nextYear++;
        }
        
        // Formater le mois suivant comme YYYY-MM
        nextMonthToAdd = `${nextYear}-${nextMonth.toString().padStart(2, '0')}`;
      }
      
      // Vérifier si le mois est déjà sélectionné
      const isMonthAlreadySelected = monthlyDays.some(md => md.month === nextMonthToAdd);
      
      // Si le mois est déjà sélectionné, passer au mois suivant
      if (isMonthAlreadySelected) {
        const [nextYear, nextMonthNum] = nextMonthToAdd.split('-').map(Number);
        let newNextMonth = nextMonthNum + 1;
        let newNextYear = nextYear;
        
        if (newNextMonth > 12) {
          newNextMonth = 1;
          newNextYear++;
        }
        
        nextMonthToAdd = `${newNextYear}-${newNextMonth.toString().padStart(2, '0')}`;
      }
      
      // Update local state first for immediate UI feedback
      const newMonth = {
        month: nextMonthToAdd,
        days: 0,
        tjm: daily_rate
      };
      
      setLocalMonthlyDays([...localMonthlyDays, newMonth]);
      
      const updatedMonthlyDays = [
        ...monthlyDays,
        newMonth
      ];

      const { error } = await supabase
        .from('mission_consultants')
        .update({
          monthly_days: updatedMonthlyDays
        })
        .eq('id', consultantId);

      if (!error) {
        onUpdate();
      } else {
        // On error, revert local state
        setLocalMonthlyDays(monthlyDays);
        console.error('Error adding month:', error);
      }
    };

    const handleAddAllMonthsOfYear = async () => {
      // Déterminer l'année à utiliser
      let yearToUse: number;
      
      if (mission.start_date) {
        // Utiliser l'année de début de la mission
        yearToUse = parseInt(mission.start_date.slice(0, 4));
      } else {
        // Fallback sur l'année actuelle
        yearToUse = new Date().getFullYear();
      }
      
      // Créer un Set des mois existants pour éviter les doublons
      const existingMonths = new Set(monthlyDays.map(md => md.month));
      
      // Générer tous les mois de l'année qui n'existent pas déjà
      const newMonths = [];
      for (let month = 1; month <= 12; month++) {
        const monthStr = `${yearToUse}-${month.toString().padStart(2, '0')}`;
        
        if (!existingMonths.has(monthStr)) {
          newMonths.push({
            month: monthStr,
            days: 0,
            tjm: daily_rate
          });
        }
      }
      
      if (newMonths.length === 0) {
        toast({
          title: "Information",
          description: `Tous les mois de ${yearToUse} sont déjà ajoutés.`,
        });
        return;
      }
      
      // Update local state first for immediate UI feedback
      const updatedLocalMonthlyDays = [...localMonthlyDays, ...newMonths];
      setLocalMonthlyDays(updatedLocalMonthlyDays);
      
      const updatedMonthlyDays = [...monthlyDays, ...newMonths];

      const { error } = await supabase
        .from('mission_consultants')
        .update({
          monthly_days: updatedMonthlyDays
        })
        .eq('id', consultantId);

      if (!error) {
        toast({
          title: "Succès",
          description: `${newMonths.length} mois ajoutés pour l'année ${yearToUse}.`,
        });
        onUpdate();
      } else {
        // On error, revert local state
        setLocalMonthlyDays(monthlyDays);
        console.error('Error adding months:', error);
        toast({
          title: "Erreur",
          description: "Impossible d'ajouter les mois.",
          variant: "destructive",
        });
      }
    };

    const handleRemoveMonth = (month: string) => {
      // Don't allow modifications for past months
      if (isMonthInPast(month)) {
        toast({
          title: "Modification non autorisée",
          description: "Les mois passés ne peuvent être modifiés qu'avant le 7 du mois suivant.",
          variant: "destructive",
        });
        return;
      }
      
      // Set confirmation state instead of immediately deleting
      setMonthToDelete(month);
    };
    
    const confirmRemoveMonth = async () => {
      if (!monthToDelete) return;
      
      const updatedDays = monthlyDays.filter(md => md.month !== monthToDelete);
      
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
      
      // Clear confirmation state
      setMonthToDelete(null);
    };

    const handleUpdateMonthlyTJM = async (month: string, newTJM: number) => {
      // Don't allow modifications for past months
      if (isMonthInPast(month)) {
        toast({
          title: "Modification non autorisée",
          description: "Les mois passés ne peuvent être modifiés qu'avant le 7 du mois suivant.",
          variant: "destructive",
        });
        return;
      }
      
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
    const sortedMonthlyDays = [...localMonthlyDays].sort((a, b) => 
      new Date(a.month).getTime() - new Date(b.month).getTime()
    );

    // Read-only view for consultants
    if (!canModifyConsultants) {
      return (
        <div className="px-4">
          {canModifyConsultants && (
            <div className="flex justify-end mb-4">
              <Button 
                size="sm" 
                variant="outline"
                onClick={handleAddMonth}
                className="flex items-center gap-2"
              >
                <Plus className="h-4 w-4" /> Ajouter un mois
              </Button>
            </div>
          )}
          <div className="overflow-hidden rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="h-8 py-1">Mois</TableHead>
                  <TableHead className="text-right h-8 py-1">TJM</TableHead>
                  <TableHead className="text-right h-8 py-1">Jours</TableHead>
                  <TableHead className="text-right h-8 py-1">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {localMonthlyDays.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground py-4">
                      Aucun mois configuré
                    </TableCell>
                  </TableRow>
                ) : (
                  localMonthlyDays
                    .slice()
                    .sort((a, b) => a.month.localeCompare(b.month))
                    .map((md) => (
                      <TableRow key={md.month} className="h-8">
                        <TableCell className="py-1">
                          <span className="pl-3">
                            {format(parse(md.month, 'yyyy-MM', new Date()), 'MMMM yyyy', { locale: fr })}
                          </span>
                        </TableCell>
                        <TableCell className="text-right py-1">
                          <span>{md.tjm || daily_rate}€</span>
                        </TableCell>
                        <TableCell className="text-right py-1">
                          <span>{md.days}</span>
                        </TableCell>
                        <TableCell className="text-right py-1">
                          {canModifyConsultants && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-destructive hover:text-destructive/90"
                              onClick={() => handleRemoveMonth(md.month)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      );
    }

    // Editable view for managers and admins
    return (
      <div className="px-4">
        {canModifyConsultants && (
          <div className="flex justify-between mb-4">
            <div className="text-sm text-muted-foreground italic">
              Note: Les mois passés peuvent être modifiés jusqu'au 7 du mois suivant.
            </div>
            <div className="flex gap-2">
              <Button 
                size="sm" 
                variant="outline"
                onClick={handleAddMonth}
                className="flex items-center gap-2"
              >
                <Plus className="h-4 w-4" /> Ajouter un mois
              </Button>
              <Button 
                size="sm" 
                variant="secondary"
                onClick={handleAddAllMonthsOfYear}
                className="flex items-center gap-2"
              >
                <Plus className="h-4 w-4" /> Ajouter tous les mois de {mission.start_date ? parseInt(mission.start_date.slice(0, 4)) : new Date().getFullYear()}
              </Button>
            </div>
          </div>
        )}
        <div className="overflow-hidden rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="h-8 py-1">Mois</TableHead>
                <TableHead className="text-right h-8 py-1">TJM</TableHead>
                <TableHead className="text-right h-8 py-1">Jours</TableHead>
                <TableHead className="text-right h-8 py-1">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {localMonthlyDays.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-4">
                    Aucun mois configuré
                  </TableCell>
                </TableRow>
              ) : (
                localMonthlyDays
                  .slice()
                  .sort((a, b) => a.month.localeCompare(b.month))
                  .map((md) => {
                    const isPastMonth = isMonthInPast(md.month);
                    return (
                      <TableRow key={md.month} className={`h-8 ${isPastMonth ? 'bg-muted/20' : ''}`}>
                        <TableCell className="py-1">
                          {canModifyConsultants && !isPastMonth ? (
                            <Select
                              value={md.month}
                              onValueChange={(value) => handleUpdateMonth(md.month, value)}
                            >
                              <SelectTrigger className="w-[140px] h-7 text-sm">
                                <SelectValue>
                                  {format(parse(md.month, 'yyyy-MM', new Date()), 'MMMM yyyy', { locale: fr })}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value={md.month}>
                                  {format(parse(md.month, 'yyyy-MM', new Date()), 'MMMM yyyy', { locale: fr })}
                                </SelectItem>
                                {getAvailableMonths().map((month) => (
                                  <SelectItem key={month} value={month}>
                                    {format(parse(month, 'yyyy-MM', new Date()), 'MMMM yyyy', { locale: fr })}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <span className="pl-3">
                              {format(parse(md.month, 'yyyy-MM', new Date()), 'MMMM yyyy', { locale: fr })}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right py-1">
                          {canModifyConsultants && !isPastMonth ? (
                            <Input
                              type="number"
                              value={md.tjm || daily_rate}
                              onChange={(e) => handleUpdateMonthlyTJM(md.month, parseFloat(e.target.value))}
                              className="w-[100px] ml-auto text-right h-7 text-sm"
                            />
                          ) : (
                            <span>{md.tjm || daily_rate}€</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right py-1">
                          {canModifyConsultants && !isPastMonth ? (
                            <Input
                              type="number"
                              step="0.5"
                              value={md.days}
                              onChange={(e) => handleDaysChange(md.month, parseFloat(e.target.value) || 0)}
                              className="w-[100px] ml-auto text-right h-7 text-sm"
                            />
                          ) : (
                            <span>{md.days}</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right py-1">
                          {canModifyConsultants && !isPastMonth && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-destructive hover:text-destructive/90"
                              onClick={() => handleRemoveMonth(md.month)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
              )}
            </TableBody>
          </Table>
        </div>
        
        {/* Add the confirmation dialog for deleting months */}
        {monthToDelete && (
          <AlertDialog open={!!monthToDelete} onOpenChange={(open) => !open && setMonthToDelete(null)}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Confirmer la suppression</AlertDialogTitle>
                <AlertDialogDescription>
                  Êtes-vous sûr de vouloir supprimer ce mois de la mission ? 
                  Cette action ne peut pas être annulée.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Annuler</AlertDialogCancel>
                <AlertDialogAction 
                  onClick={confirmRemoveMonth} 
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  Supprimer
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
    );
  };

  // ConsultantDetailView doit être déclaré ici, hors de tout composant
  const ConsultantDetailView = ({ consultantId, onBack, missionConsultants, refetch, queryClient, mission }) => {
    const consultant = missionConsultants?.find(mc => mc.id === consultantId);
    const { toast } = useToast();
    if (!consultant) return null;
    return (
      <div className="p-4 max-h-[60vh] overflow-y-auto flex flex-col">
        <div className="flex items-center mb-4">
          <Button variant="ghost" size="sm" onClick={onBack} className="mr-2 flex items-center gap-1 px-2">
            <ChevronLeft className="h-5 w-5" />
            <span className="text-base font-medium">Retour</span>
          </Button>
          <h2 className="text-lg font-semibold">Détail pour {consultant.consultant.full_name}</h2>
        </div>
        <MonthlyAllocations
          consultantId={consultant.id}
          monthlyDays={consultant.monthly_days?.map(m => ({
            month: m.month,
            days: m.days,
            tjm: m.tjm || consultant.daily_rate
          })) || []}
          daily_rate={consultant.daily_rate}
          onUpdate={async () => {
            await refetch();
            queryClient.invalidateQueries({ queryKey: ['mission-consultants-profitability', mission.id] });
          }}
          missionId={mission.id}
        />
        <div className="mt-6 flex justify-end pr-4">
          <Button
            variant="default"
            onClick={() => {
              toast({
                title: "Modifications enregistrées",
                description: "Les modifications ont bien été enregistrées.",
              });
              onBack();
            }}
          >
            Enregistrer
          </Button>
        </div>
      </div>
    );
  };

  // ConsultantsTab reste inchangé sauf le return
  const ConsultantsTab = ({ mission, setFormData, availableConsultants }) => {
    // TOUS les hooks doivent être ici, AVANT tout return conditionnel
    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const [scrollPosition, setScrollPosition] = useState(0);
    const { data: userRole } = useQuery({
      queryKey: ['user-role-consultants'],
      queryFn: async () => {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return null;
        const { data } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', session.user.id)
          .single();
        return data?.role || null;
      }
    });
    
    // Get current user ID
    const { data: currentUserId } = useQuery({
      queryKey: ['current-user-id'],
      queryFn: async () => {
        const { data: { session } } = await supabase.auth.getSession();
        return session?.user?.id || null;
      }
    });
    
    // Check if current user is the mission responsable
    const isResponsable = currentUserId && mission.responsable_id === currentUserId;
    
    // Allow modification if user is admin, manager, or the mission responsable
    const canModifyConsultants = userRole !== 'consultant' || isResponsable;
    const { data: missionConsultants, error, refetch } = useQuery({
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
      },
      enabled: activeTab === 'consultants',
      staleTime: 0,
      refetchOnWindowFocus: false,
      refetchOnMount: false
    });
    useEffect(() => {
      const container = scrollContainerRef.current;
      if (!container) return;
      const handleScroll = () => {
        setScrollPosition(container.scrollTop);
      };
      container.addEventListener('scroll', handleScroll);
      return () => {
        container.removeEventListener('scroll', handleScroll);
      };
    }, []);
    useEffect(() => {
      const container = scrollContainerRef.current;
      if (!container) return;
      setTimeout(() => {
        if (container) {
          container.scrollTop = scrollPosition;
        }
      }, 0);
    }, [scrollPosition, missionConsultants]);
    const [selectedConsultant, setSelectedConsultant] = useState<{
      id: string;
      full_name: string;
      tjm: YearlyRates | null;
    } | null>(null);
    const [consultantOpen, setConsultantOpen] = useState(false);
    const [consultantSearch, setConsultantSearch] = useState("");
    const consultantDropdownRef = useRef<HTMLDivElement>(null);
    const [addConsultantDialogOpen, setAddConsultantDialogOpen] = useState(false);
    const [consultantToDelete, setConsultantToDelete] = useState<string | null>(null);
    const [selectedConsultantId, setSelectedConsultantId] = useState<string | null>(null);

    useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
        if (consultantDropdownRef.current && !consultantDropdownRef.current.contains(event.target as Node)) {
          setConsultantOpen(false);
        }
      };
      document.addEventListener('mousedown', handleClickOutside);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }, []);

    const filteredConsultants = React.useMemo(() => {
      if (!consultantSearch.trim()) return availableConsultants;
      return availableConsultants.filter(consultant => 
        consultant.full_name.toLowerCase().includes(consultantSearch.toLowerCase())
      );
    }, [availableConsultants, consultantSearch]);
    // Les returns conditionnels viennent APRÈS tous les hooks

    // Fonctions utilitaires et handlers (doivent être définis avant les returns conditionnels)
  const calculateRevenue = (mc: MissionConsultantData) => {
    // Calcul du CA en tenant compte des TJM spécifiques par mois
    return mc.monthly_days?.reduce((sum, m) => {
      const days = m.days || 0; // Default to 0 if days is undefined
      // Utiliser le TJM spécifique au mois s'il existe, sinon le TJM global
      const tjm = m.tjm || mc.daily_rate;
      return sum + (days * tjm);
    }, 0) || 0;
  };

  const getAssignmentPeriod = (mc: MissionConsultantData) => {
    if (!mc.monthly_days || mc.monthly_days.length === 0) return null;
    
    // Filtrer les mois avec des jours > 0 et trier
    const validMonths = mc.monthly_days
      .filter(m => m.days > 0)
      .map(m => m.month)
      .sort();
    
    if (validMonths.length === 0) return null;
    
    const firstMonth = validMonths[0];
    const lastMonth = validMonths[validMonths.length - 1];
    
    // Formater les dates
    const formatMonth = (monthStr: string) => {
      const date = parse(monthStr, 'yyyy-MM', new Date());
      return format(date, 'MMM yyyy', { locale: fr });
    };
    
    if (firstMonth === lastMonth) {
      return formatMonth(firstMonth);
    }
    
    return `${formatMonth(firstMonth)} - ${formatMonth(lastMonth)}`;
  };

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
      
      // Total budget is the sum of pipeline and signed plus margin revenue
      const totalRevenue = pipelineRevenue + signedRevenue + mission.margin_revenue;

      // Update mission budgets in database
      const { error: updateError } = await supabase
        .from('missions')
        .update({
          pipeline_budget: pipelineRevenue,
          signed_budget: signedRevenue,
          total_budget: totalRevenue
        })
        .eq('id', mission.id);

      if (!updateError) {
        // Update form data
        setFormData(prev => ({
          ...prev,
          pipeline_budget: pipelineRevenue,
          signed_budget: signedRevenue,
          total_budget: totalRevenue
        }));
        // Refetch data
        await refetch();
        queryClient.invalidateQueries({ queryKey: ['missions'] });
        queryClient.invalidateQueries({ queryKey: ['mission-consultants-profitability', mission.id] });
      }
    };

    const handleAddConsultant = async (consultantId: string) => {
      const consultant = availableConsultants.find(c => c.id === consultantId);
      if (!consultant) return;
      setSelectedConsultant(consultant);
    };

    const handleConfirmTJM = async (tjm: number) => {
      if (!selectedConsultant) return;
      // Get the mission start month if available, otherwise use current month
      let currentMonth: string;
      let year: number;
      
      if (mission.start_date) {
        // Use mission start date as the default month
        currentMonth = mission.start_date.slice(0, 7); // Format: YYYY-MM
        year = parseInt(mission.start_date.slice(0, 4));
      } else {
        // Fallback to current month if no start date
        const today = new Date();
        currentMonth = today.toISOString().slice(0, 7);
        year = today.getFullYear();
      }
      // Create new mission_consultant with the confirmed TJM
      const { error: insertError } = await supabase
        .from('mission_consultants')
        .insert([{
          mission_id: mission.id,
          consultant_id: selectedConsultant.id,
          daily_rate: tjm,
          monthly_days: [{ month: currentMonth, days: 0, tjm: tjm }], // Initialize with current month
          revenue: 0,
          validated: false,
          year: year, // Add the year field
          status: 'pipeline' // Add default status to satisfy not-null constraint
        }]);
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
    const handleRemoveConsultant = (consultantId: string) => {
      // Set confirmation state instead of immediately deleting
      setConsultantToDelete(consultantId);
    };
    
    const confirmRemoveConsultant = async () => {
      if (!consultantToDelete) return;

      // Delete the consultant from the mission
      const { error } = await supabase
        .from('mission_consultants')
        .delete()
        .eq('id', consultantToDelete);

      if (error) {
        console.error('Error removing consultant:', error);
        toast({
          title: "Erreur",
          description: "Impossible de supprimer le consultant",
          variant: "destructive",
        });
        return;
      }

      // Then get all consultants to recalculate budgets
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

      // Calculate new budgets
      const pipelineRevenue = consultants
        ?.filter(mc => mc.status === 'pipeline')
        .reduce((sum, mc) => {
          const totalDays = mc.monthly_days?.reduce((days, m) => days + (m.days || 0), 0) || 0;
          return sum + (totalDays * mc.daily_rate);
        }, 0) || 0;

      const signedRevenue = consultants
        ?.filter(mc => mc.status === 'signed')
        .reduce((sum, mc) => {
          const totalDays = mc.monthly_days?.reduce((days, m) => days + (m.days || 0), 0) || 0;
          return sum + (totalDays * mc.daily_rate);
        }, 0) || 0;
        
      // Total budget is the sum of pipeline and signed plus margin revenue
      const totalRevenue = pipelineRevenue + signedRevenue + mission.margin_revenue;

      // Calculate consultant cost
      const consultantCost = consultants?.reduce((sum, mc) => {
        const consultant = Array.isArray(mc.consultant) ? mc.consultant[0] : mc.consultant;
        // Calculate cost per month to use the correct yearly CJM
        const cost = mc.monthly_days?.reduce((monthCost, m) => {
          const year = getYearFromMonth(m.month);
          const cjm = getCJM(consultant?.cjm as YearlyRates | null, year);
          return monthCost + ((m.days || 0) * cjm);
        }, 0) || 0;
        return sum + cost;
      }, 0) || 0;

      // Update mission with new budgets and cost
      await supabase
        .from('missions')
        .update({
          pipeline_budget: pipelineRevenue,
          signed_budget: signedRevenue,
          total_budget: totalRevenue,
          consultant_cost: consultantCost
        })
        .eq('id', mission.id);

      setFormData(prev => ({
        ...prev,
        pipeline_budget: pipelineRevenue,
        signed_budget: signedRevenue,
        total_budget: totalRevenue,
        consultant_cost: consultantCost
      }));

      await refetch();
      queryClient.invalidateQueries({ queryKey: ['missions'] });
      queryClient.invalidateQueries({ queryKey: ['mission-consultants-profitability', mission.id] });
      
      // Clear confirmation state
      setConsultantToDelete(null);
      
      toast({
        title: "Consultant supprimé",
        description: "Le consultant a été retiré de la mission avec succès"
      });
    };

    // Ajout de l'état pour la navigation entre liste et détail
    

    // Rendu principal avec affichage conditionnel
    return (
      <>
        {selectedConsultantId ? (
          <ConsultantDetailView
            consultantId={selectedConsultantId}
            onBack={() => setSelectedConsultantId(null)}
            missionConsultants={missionConsultants}
            refetch={refetch}
            queryClient={queryClient}
            mission={mission}
          />
        ) : (
          <div className="flex flex-col space-y-4" ref={scrollContainerRef}>
            <div className="flex justify-end mb-2">
              {canModifyConsultants && (
                <Dialog open={addConsultantDialogOpen} onOpenChange={setAddConsultantDialogOpen}>
                  <DialogTrigger asChild>
                    <Button className="flex items-center gap-2">
                      <Plus className="h-4 w-4" />
                      Ajouter un consultant
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-md">
                    <DialogTitle>Ajouter un consultant</DialogTitle>
                    <DialogDescription>
                      Recherchez et sélectionnez un consultant à ajouter à cette mission.
                    </DialogDescription>
                    
                    <div className="py-4">
                      <Input
                        placeholder="Rechercher un consultant..."
                        value={consultantSearch}
                        onChange={(e) => setConsultantSearch(e.target.value)}
                        className="mb-4"
                      />
                      
                      <div className="max-h-60 overflow-auto border rounded-md">
                        {filteredConsultants.length === 0 ? (
                          <div className="py-3 px-4 text-sm text-muted-foreground text-center">
                            Aucun consultant trouvé
                          </div>
                        ) : (
                          filteredConsultants.map((consultant) => (
                            <div
                              key={consultant.id}
                              className={cn(
                                "flex cursor-pointer items-center px-4 py-2 text-sm border-b last:border-b-0",
                                "hover:bg-muted/50"
                              )}
                              onClick={() => {
                                handleAddConsultant(consultant.id);
                                setConsultantSearch("");
                                setAddConsultantDialogOpen(false);
                              }}
                            >
                              {consultant.full_name}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </DialogContent>
                </Dialog>
              )}
            </div>

            <div className="border rounded-lg overflow-auto max-h-[400px]">
              {!missionConsultants || missionConsultants.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 text-muted-foreground">
                  <Users className="h-12 w-12 mb-4 opacity-20" />
                  <h3 className="font-medium mb-1">Aucun consultant assigné</h3>
                  <p className="text-sm">
                    {canModifyConsultants ? 
                      "Utilisez le menu ci-dessus pour ajouter des consultants à cette mission" :
                      "Aucun consultant n'est assigné à cette mission"}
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
                    {missionConsultants
                      ?.slice()
                      .sort((a, b) => a.consultant.full_name.localeCompare(b.consultant.full_name))
                      .map((mc) => (
                        <TableRow
                          key={mc.id}
                          className="group bg-white hover:bg-muted/5 transition-colors border-t h-12 cursor-pointer"
                          onClick={() => setSelectedConsultantId(mc.id)}
                        >
                          <TableCell className="p-3">
                            <div className="flex items-center gap-2">
                              <span>{mc.consultant.full_name}</span>
                              {getAssignmentPeriod(mc) && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
                                  {getAssignmentPeriod(mc)}
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            {(() => {
                              // Filtrer les mois avec TJM > 0
                              const validMonths = mc.monthly_days?.filter(m => {
                                // Si TJM spécifique est défini, l'utiliser, sinon utiliser le TJM global
                                const tjm = m.tjm !== undefined ? m.tjm : mc.daily_rate;
                                return tjm > 0 && m.days > 0;
                              }) || [];
                              
                              // Calculer le total des jours valides (avec TJM > 0)
                              const totalValidDays = validMonths.reduce((sum, m) => sum + (m.days || 0), 0);
                              
                              // Si aucun jour valide, retourner le TJM global
                              if (totalValidDays === 0) return `${mc.daily_rate}€`;
                              
                              // Calculer la somme pondérée avec seulement les mois valides
                              const weightedSum = validMonths.reduce((sum, m) => {
                                // Si TJM spécifique est défini, l'utiliser, sinon utiliser le TJM global
                                const tjm = m.tjm !== undefined ? m.tjm : mc.daily_rate;
                                return sum + (tjm * m.days);
                              }, 0);
                              
                              // Calculer la moyenne pondérée et l'arrondir
                              const weightedAverage = Math.round(weightedSum / totalValidDays);
                              return `${weightedAverage}€`;
                            })()}
                          </TableCell>
                          <TableCell className="text-right">
                            {mc.monthly_days?.reduce((sum, m) => sum + (m.days || 0), 0)}
                          </TableCell>
                          <TableCell className="text-right">
                            {(calculateRevenue(mc) || 0).toLocaleString()}€
                          </TableCell>
                          <TableCell className="text-right">
                            {canModifyConsultants ? (
                              <Select
                                value={mc.status}
                                onValueChange={(value: 'pipeline' | 'signed') => handleStatusChange(mc.id, value)}
                              >
                                <SelectTrigger className="w-[100px] ml-auto" onClick={e => e.stopPropagation()}>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="pipeline">Pipeline</SelectItem>
                                  <SelectItem value="signed">Signé</SelectItem>
                                </SelectContent>
                              </Select>
                            ) : (
                              <div className="w-[100px] ml-auto text-right">
                                {mc.status === 'pipeline' ? 'Pipeline' : 'Signé'}
                              </div>
                            )}
                          </TableCell>
                          <TableCell onClick={e => e.stopPropagation()}>
                            {canModifyConsultants && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="invisible group-hover:visible text-destructive transition-opacity"
                                onClick={() => handleRemoveConsultant(mc.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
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
                    missionYear={mission.start_date ? mission.start_date.substring(0, 4) : getCurrentYear()}
                    onConfirm={handleConfirmTJM}
                    onCancel={() => setSelectedConsultant(null)}
                  />
                </DialogContent>
              </Dialog>
            )}

            {/* Add confirmation dialog inside the component */}
            {consultantToDelete && (
              <AlertDialog open={!!consultantToDelete} onOpenChange={(open) => !open && setConsultantToDelete(null)}>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Confirmer la suppression</AlertDialogTitle>
                    <AlertDialogDescription>
                      Êtes-vous sûr de vouloir supprimer ce consultant de la mission ? 
                      Cette action ne peut pas être annulée.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Annuler</AlertDialogCancel>
                    <AlertDialogAction 
                      onClick={confirmRemoveConsultant} 
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      Supprimer
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        )}
      </>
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
        consultant: item.consultant || { id: '', full_name: '', email: '', cjm: null }
      })) as MissionConsultantData[];
    },
    enabled: activeTab === 'profitability' || activeTab === 'financial' // Enable for both profitability and financial tabs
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
        // Use the year from each month to get the correct CJM
        return total + (mc.monthly_days?.reduce((monthTotal, m) => {
          const year = getYearFromMonth(m.month);
          const cjm = getCJM(mc.consultant.cjm, year);
          return monthTotal + (m.days * cjm);
        }, 0) || 0);
      }
      
      // Single month calculation
      const monthData = mc.monthly_days?.find(m => m.month === month);
      if (!monthData) return total;
      const year = getYearFromMonth(month);
      const cjm = getCJM(mc.consultant.cjm, year);
      return total + (monthData.days * cjm);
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

  // Add this missing function for signed budget calculations
  const calculateSignedBudget = (consultants: MissionConsultantData[] | null, month: string) => {
    // For now, reuse the budget consultant calculation
    // This can be customized later as needed
    return calculateBudgetConsultant(consultants, month);
  };

  // Add this function for profitability label
  const calculateProfitabilityLabel = (profitability: number) => {
    if (profitability >= 0.45) return "Excellente";
    if (profitability >= 0.35) return "Bonne";
    if (profitability >= 0.25) return "Moyenne";
    return "Faible";
  };

  // Add this component to handle the async calculation
  function ActualBudget({ consultants, month }: { consultants: MissionConsultantData[] | null, month: string }) {
    const [actualBudget, setActualBudget] = useState<number>(0);

    useEffect(() => {
      // Update to use the available function since calculateActualBudgetConsultant was removed
      setActualBudget(calculateBudgetConsultant(consultants, month));
    }, [consultants, month]);

    return `€${(actualBudget || 0).toLocaleString()}`;
  }

  // Function to handle file selection
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    
    const newUploads = selectedFiles.map(file => ({
      file,
      id: crypto.randomUUID(),
      progress: 0
    }));
    
    setFileUploads(prev => [...prev, ...newUploads]);
    
    // Reset input to allow selecting the same file again
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Function to remove a file from the upload list
  const handleRemoveFile = (id: string) => {
    setFileUploads(fileUploads.filter(upload => upload.id !== id));
  };

  // Mission feedbacks placeholder - not fetching to avoid errors
  // These variables are now declared at the top of the component
  // const missionFeedbacks = null;
  // const refetchFeedbacks = () => {};

  // Function to upload files to Supabase storage
  const uploadFiles = async (): Promise<string[]> => {
    if (!fileUploads.length) return [];
    
    const uploadPromises = fileUploads.map(async (fileUpload) => {
      const { file, id } = fileUpload;
      
      // Create a unique filename with timestamp and remove special characters
      const timestamp = Date.now();
      const fileExtension = file.name.split('.').pop();
      const sanitizedName = file.name.replace(/[^\w.-]/g, '_'); // Sanitize filename
      const fileName = `${mission.id}_${timestamp}_${sanitizedName}`;
      
      // Create the storage path
      const filePath = `missions/${mission.id}/rex/${fileName}`;
      
      try {
        // Update progress
        setFileUploads(prev => 
          prev.map(f => f.id === id ? { ...f, progress: 10 } : f)
        );
        
        // Upload the file
        const { data, error } = await supabase.storage
          .from('mission-attachments')
          .upload(filePath, file, {
            cacheControl: '3600', // Add cache control
            contentType: file.type // Specify content type
          });
        
        if (error) {
          console.error('Error uploading file:', error);
          toast({
            title: "Erreur",
            description: `Erreur de téléchargement: ${file.name}`,
            variant: "destructive",
          });
          return null;
        }
        
        // Update progress to 100%
        setFileUploads(prev => 
          prev.map(f => f.id === id ? { ...f, progress: 100 } : f)
        );
        
        // Get the public URL
        const { data: publicUrlData } = supabase.storage
          .from('mission-attachments')
          .getPublicUrl(filePath);
          
        return publicUrlData.publicUrl;
      } catch (error) {
        console.error('Error in file upload process:', error);
        return null;
      }
    });
    
    // Wait for all uploads to complete
    const results = await Promise.all(uploadPromises);
    
    // Filter null results (failures)
    return results.filter(url => url !== null) as string[];
  };

  // Function to handle submitting new feedback
  const handleSubmitFeedback = async () => {
    try {
      setIsSendingFeedback(true);
      
      // 1. Check user authentication
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast({
          title: "Erreur",
          description: "Vous devez être connecté pour soumettre un feedback",
          variant: "destructive",
        });
        setIsSendingFeedback(false);
        return;
      }

      // Record if we encounter any errors
      let hasErrors = false;
      
      // 2. Upload files
      let attachmentUrls: string[] = [];
      try {
        if (fileUploads.length > 0) {
          console.log('Starting file uploads...');
          attachmentUrls = await uploadFiles();
          console.log('File uploads completed:', attachmentUrls);
        }
        
        // Also handle rex files if they're present
        if (rexFiles.length > 0) {
          console.log('Starting REX file uploads...');
          const rexUrls = await uploadRexFiles();
          attachmentUrls = [...attachmentUrls, ...rexUrls];
          console.log('REX file uploads completed:', rexUrls);
        }
      } catch (uploadError) {
        console.error('Upload error caught in submission:', uploadError);
        hasErrors = true;
        toast({
          title: "Avertissement",
          description: "Impossible de télécharger les fichiers. Le REX sera envoyé sans pièces jointes.",
          variant: "default",
        });
        // Continue with empty attachments
      }

      // 3. Send to OpenAI Assistant
      let aiResponseData = null;
      try {
        console.log('Sending feedback to OpenAI Assistant...');
        const assistantResponse = await sendFeedbackToAssistant({
          missionName: mission.label,
          attachments: attachmentUrls,
          feedbackContent: feedbackContent,
          rating: feedbackRating
        });

        aiResponseData = assistantResponse;
        
        if (assistantResponse.success) {
          console.log('Successfully received AI response');
          setAiResponse({
            threadId: assistantResponse.threadId,
            response: assistantResponse.response
          });
          
          toast({
            title: "Réponse reçue",
            description: "Votre REX a été généré avec succès par l'assistant",
          });
        } else {
          console.log('AI response received but not successful:', assistantResponse);
          setAiResponse({
            threadId: assistantResponse.threadId,
            response: assistantResponse.response
          });
          
          hasErrors = true;
          // Don't show a toast here as the error message will be displayed in the UI
        }
      } catch (aiError) {
        console.error('Error sending feedback to OpenAI Assistant:', aiError);
        hasErrors = true;
        toast({
          title: "Avertissement",
          description: "Impossible de contacter l'assistant IA, mais votre REX sera enregistré",
          variant: "default",
        });
        // Continue with saving to database even if AI fails
      }

      // 4. Save to database
      try {
        console.log('Saving feedback to database...');
        const { error } = await supabase
          .from('mission_feedbacks')
          .insert([{
            mission_id: mission.id,
            user_id: session.user.id,
            content: feedbackContent,
            attachments: attachmentUrls.length > 0 ? attachmentUrls : null,
            rating: feedbackRating,
            status: 'published'
          }]);

        if (error) {
          console.error('Error saving feedback to database:', error);
          hasErrors = true;
          throw error;
        }
        
        console.log('Feedback saved to database successfully');
        toast({
          title: "Feedback soumis",
          description: hasErrors 
            ? "Votre REX a été enregistré avec quelques avertissements" 
            : "Votre REX a été enregistré avec succès",
        });

        // Reset form only if saving to the database was successful
        setFileUploads([]);
        setFeedbackRating(5);
        
        // Refresh data
        // refetchFeedbacks(); - We're now using LLM chat instead of traditional feedback
      } catch (dbError) {
        console.error('Database error:', dbError);
        toast({
          title: "Erreur",
          description: "Une erreur est survenue lors de l'enregistrement du feedback",
          variant: "destructive",
        });
        
        // If we have an AI response, still show it even if DB save failed
        if (aiResponseData) {
          setAiResponse({
            threadId: aiResponseData.threadId,
            response: aiResponseData.response + "\n\nNote: Votre feedback n'a pas pu être enregistré en base de données."
          });
        }
      }
    } catch (error) {
      console.error('Error submitting feedback:', error);
      toast({
        title: "Erreur",
        description: "Une erreur est survenue lors de la soumission du feedback",
        variant: "destructive",
      });
    } finally {
      setIsSendingFeedback(false);
    }
  };

  // Add query for refacturable costs
  const { data: refacturableCosts, data: costsData } = useQuery({
    queryKey: ['couts-refacturables', mission.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('couts_refacturables')
        .select('id, label, amount, amount_refacture, type')
        .eq('mission_id', mission.id);
      
      if (error) throw error;

      // Calculate totals
      const totals = {
        totalAmount: 0,
        totalRefactured: 0,
        items: data || []
      };
      
      if (data && data.length > 0) {
        data.forEach(item => {
          totals.totalAmount += Number(item.amount) || 0;
          totals.totalRefactured += Number(item.amount_refacture) || 0;
        });
      }
      
      return totals;
    },
    enabled: activeTab === 'financial' || activeTab === 'profitability' // Only fetch when financial or profitability tabs are active
  });

  // Function to create a new refacturable cost
  const handleCreateRefacturableCost = async () => {
    try {
      // Generate a UUID for the new cost
      const id = crypto.randomUUID();
      
      const { error } = await supabase
        .from('couts_refacturables')
        .insert([{
          id: id,
          label: newCost.label,
          mission_id: mission.id,
          amount: newCost.amount,
          amount_refacture: newCost.amount_refacture,
          type: newCost.type
        }]);

      if (error) throw error;

      toast({
        title: "Coût refacturable ajouté",
        description: "Le coût a été ajouté avec succès"
      });

      // Reset form and close dialog
      setNewCost({
        label: '',
        amount: 0,
        amount_refacture: 0,
        type: 'Sous-traitant'
      });
      setOpenNewCostDialog(false);
      
      // Refresh data
      queryClient.invalidateQueries({ queryKey: ['couts-refacturables', mission.id] });
    } catch (error) {
      console.error('Error creating refacturable cost:', error);
      toast({
        title: "Erreur",
        description: "Une erreur est survenue lors de l'ajout du coût",
        variant: "destructive"
      });
    }
  };

  // Function to delete a refacturable cost
  const handleDeleteRefacturableCost = async (id: string) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer ce coût refacturable ?')) {
      return;
    }
    
    try {
      const { error } = await supabase
        .from('couts_refacturables')
        .delete()
        .eq('id', id);

      if (error) throw error;

      toast({
        title: "Coût refacturable supprimé",
        description: "Le coût a été supprimé avec succès"
      });
      
      // Refresh data
      queryClient.invalidateQueries({ queryKey: ['couts-refacturables', mission.id] });
    } catch (error) {
      console.error('Error deleting refacturable cost:', error);
      toast({
        title: "Erreur",
        description: "Une erreur est survenue lors de la suppression du coût",
        variant: "destructive"
      });
    }
  };

  // Add this component to calculate actual consultant costs
  function ActualConsultantCost({ consultants, month }: { consultants: MissionConsultantData[] | null, month: string }) {
    const [actualCost, setActualCost] = useState<number>(0);

    useEffect(() => {
      const fetchActualCosts = async () => {
        if (!consultants || !mission.id) return;

        try {
          console.log("Fetching CRAs for mission ID:", mission.id);
          
          // Fetch CRAs for this mission with appropriate statuses
          const { data: cras, error } = await supabase
            .from('cra')
            .select('*')
            .eq('mission_id', mission.id)
            .in('status', ['soumis', 'en_cours', 'valide']);

          if (error) {
            console.error("Error fetching CRAs:", error);
            setActualCost(0);
            return;
          }
          
          console.log("CRAs fetched:", cras?.length || 0);
          
          if (!cras || cras.length === 0) {
            setActualCost(0);
            return;
          }

          // Get all consultants with their CJM (internal cost)
          const { data: consultantsWithCjm, error: consultantError } = await supabase
            .from('profiles')
            .select(`id, cjm`)
            .in('id', consultants.map(c => c.consultant_id));

          if (consultantError) {
            console.error("Error fetching consultant profiles:", consultantError);
            setActualCost(0);
            return;
          }
          
          console.log("Consultants with CJM:", consultantsWithCjm?.length || 0);
          
          if (!consultantsWithCjm || consultantsWithCjm.length === 0) {
            setActualCost(0);
            return;
          }

          // Filter CRAs by month if a specific month is selected
          const filteredCras = month === "all" 
            ? cras 
            : cras.filter(cra => {
                if (!cra.date) return false;
                return cra.date.substring(0, 7) === month;
              });
          
          console.log("Filtered CRAs for month:", filteredCras.length);

          // Calculate total cost based on CRA days * CJM (internal cost)
          const totalCost = filteredCras.reduce((total, cra) => {
            // Match CRA to consultant using mission_consultant table
            const missionConsultant = consultants.find(mc => mc.id === cra.mission_consultant_id);
            if (!missionConsultant) {
              console.log("No mission consultant found for CRA:", cra.id);
              return total;
            }
            
            // Find consultant profile to get CJM
            const consultant = consultantsWithCjm.find(c => c.id === missionConsultant.consultant_id);
            if (!consultant) {
              console.log("No consultant profile found for mission consultant:", missionConsultant.id);
              return total;
            }
            
            // Use CJM (internal cost) for cost calculation - get year from CRA date
            const craYear = cra.date ? cra.date.substring(0, 4) : getCurrentYear();
            const cjm = getCJM(consultant.cjm as YearlyRates | null, craYear);
            
            // Extract total days from the CRA
            let totalDays = 0;
            
            // First try to use days_values (JSONB field)
            if (cra.days_values) {
              try {
                // Parse if it's a string, otherwise use directly
                let daysValues = cra.days_values;
                
                if (typeof daysValues === 'string') {
                  daysValues = JSON.parse(daysValues);
                }
                
                // Sum up the day values
                if (daysValues && typeof daysValues === 'object') {
                  Object.values(daysValues).forEach(value => {
                    const numValue = typeof value === 'number' ? value : 
                                   typeof value === 'string' ? parseFloat(value) : 0;
                    if (!isNaN(numValue)) {
                      totalDays += numValue;
                    }
                  });
                }
                
                console.log(`CRA ${cra.id} days from days_values: ${totalDays}`);
              } catch (err) {
                console.error('Error parsing days_values for CRA:', cra.id, err);
              }
            }
            
            // If no days found and days_count exists, use that as fallback
            if (totalDays === 0 && cra.days_count) {
              totalDays = parseFloat(cra.days_count) || 0;
              console.log(`CRA ${cra.id} days from days_count: ${totalDays}`);
            }
            
            // Calculate cost for this CRA
            const craCost = totalDays * cjm;
            console.log(`CRA ${cra.id} cost: ${totalDays} days * ${cjm} CJM = ${craCost}`);
            
            return total + craCost;
          }, 0);

          console.log("Total calculated cost:", totalCost);
          setActualCost(totalCost);
        } catch (error) {
          console.error('Error in fetchActualCosts:', error);
          setActualCost(0);
        }
      };

      fetchActualCosts();
    }, [consultants, month, mission.id]);

    return `€${(actualCost || 0).toLocaleString()}`;
  }

  // Add filtered users for search functionality
  const filteredResponsables = useMemo(() => {
    if (!responsableSearch.trim()) return users;
    return users.filter(user => 
      user.full_name.toLowerCase().includes(responsableSearch.toLowerCase())
    );
  }, [users, responsableSearch]);

  const filteredManagers = useMemo(() => {
    if (!managerSearch.trim()) return users;
    return users.filter(user => 
      user.full_name.toLowerCase().includes(managerSearch.toLowerCase())
    );
  }, [users, managerSearch]);

  function ActualConsultantProfitability({ consultants, month }: { consultants: MissionConsultantData[] | null, month: string }) {
    const [profitability, setProfitability] = useState<number>(0);
    const [actualCost, setActualCost] = useState<number>(0);
    const [budget, setBudget] = useState<number>(0);

    // Fetch the actual cost using the same logic as ActualConsultantCost
    useEffect(() => {
      const fetchActualCosts = async () => {
        if (!consultants || !mission.id) return;
        
        try {
          // Fetch CRAs for this mission with appropriate statuses
          const { data: cras, error } = await supabase
            .from('cra')
            .select('*')
            .eq('mission_id', mission.id)
            .in('status', ['soumis', 'en_cours', 'valide']);

          if (error || !cras || cras.length === 0) {
            console.log("No CRAs found or error fetching CRAs");
            setActualCost(0);
            return;
          }

          // Get all consultants with their CJM (internal cost)
          const { data: consultantsWithCjm, error: consultantError } = await supabase
            .from('profiles')
            .select(`id, cjm`)
            .in('id', consultants.map(c => c.consultant_id));

          if (consultantError || !consultantsWithCjm || consultantsWithCjm.length === 0) {
            console.log("No consultant profiles found or error fetching profiles");
            setActualCost(0);
            return;
          }

          // Filter CRAs by month if a specific month is selected
          const filteredCras = month === "all" 
            ? cras 
            : cras.filter(cra => {
                if (!cra.date) return false;
                return cra.date.substring(0, 7) === month;
              });

          if (filteredCras.length === 0) {
            console.log("No CRAs found for selected month");
            setActualCost(0);
            return;
          }

          // Calculate total cost based on CRA days * CJM (internal cost)
          const totalCost = filteredCras.reduce((total, cra) => {
            // Match CRA to consultant using mission_consultant table
            const missionConsultant = consultants.find(mc => mc.id === cra.mission_consultant_id);
            if (!missionConsultant) return total;
            
            // Find consultant profile to get CJM
            const consultant = consultantsWithCjm.find(c => c.id === missionConsultant.consultant_id);
            if (!consultant) return total;
            
            // Use CJM (internal cost) for cost calculation - get year from CRA date
            const craYear = cra.date ? cra.date.substring(0, 4) : getCurrentYear();
            const cjm = getCJM(consultant.cjm as YearlyRates | null, craYear);
            
            // Extract total days from the CRA
            let totalDays = 0;
            
            // Parse days_values (JSONB field)
            if (cra.days_values) {
              try {
                let daysValues = typeof cra.days_values === 'string' 
                  ? JSON.parse(cra.days_values)
                  : cra.days_values;
                
                if (daysValues && typeof daysValues === 'object') {
                  Object.values(daysValues).forEach(value => {
                    const numValue = typeof value === 'number' ? value : 
                                  typeof value === 'string' ? parseFloat(value) : 0;
                    if (!isNaN(numValue)) {
                      totalDays += numValue;
                    }
                  });
                }
              } catch (err) {
                console.error('Error parsing days_values for CRA:', cra.id, err);
              }
            }
            
            // Fallback to days_count if needed
            if (totalDays === 0 && cra.days_count) {
              totalDays = parseFloat(cra.days_count) || 0;
            }
            
            const craCost = totalDays * cjm;
            console.log(`Profitability: CRA ${cra.id}: ${totalDays} days * ${cjm} CJM = ${craCost}`);
            return total + craCost;
          }, 0);

          console.log("Profitability: Total calculated cost:", totalCost);
          setActualCost(totalCost);
        } catch (error) {
          console.error('Error in fetchActualCosts for profitability:', error);
          setActualCost(0);
        }
      };

      // Calculate budget (same for both columns)
      const calculatedBudget = calculateBudgetConsultant(consultants, month) || 0;
      setBudget(calculatedBudget);
      console.log("Profitability: Budget for calculation:", calculatedBudget);
      
      fetchActualCosts();
    }, [consultants, month, mission.id]);

    // Calculate profitability when cost or budget changes
    useEffect(() => {
      if (budget <= 0) {
        console.log("Profitability: Budget is zero, cannot calculate profitability");
        setProfitability(0);
        return;
      }

      const calculatedProfitability = 1 - (actualCost / budget);
      console.log(`Profitability: ${actualCost} / ${budget} = ${calculatedProfitability}`);
      setProfitability(calculatedProfitability);
    }, [actualCost, budget]);

    // Format the profitability as a percentage
    return (
      <span>{`${(profitability * 100).toFixed(0)}%`}</span>
    );
  }

  function ActualNetProfitability({ consultants, month }: { consultants: MissionConsultantData[] | null, month: string }) {
    const [netProfitability, setNetProfitability] = useState<number>(0);
    const [actualCost, setActualCost] = useState<number>(0);
    const [budget, setBudget] = useState<number>(0);

    // Fetch the actual cost using the same logic as ActualConsultantCost
    useEffect(() => {
      const fetchActualCosts = async () => {
        if (!consultants || !mission.id) return;
        
        try {
          // Fetch CRAs for this mission with appropriate statuses
          const { data: cras, error } = await supabase
            .from('cra')
            .select('*')
            .eq('mission_id', mission.id)
            .in('status', ['soumis', 'en_cours', 'valide']);

          if (error || !cras || cras.length === 0) {
            console.log("No CRAs found or error fetching CRAs");
            setActualCost(0);
            return;
          }

          // Get all consultants with their CJM (internal cost)
          const { data: consultantsWithCjm, error: consultantError } = await supabase
            .from('profiles')
            .select(`id, cjm`)
            .in('id', consultants.map(c => c.consultant_id));

          if (consultantError || !consultantsWithCjm || consultantsWithCjm.length === 0) {
            console.log("No consultant profiles found or error fetching profiles");
            setActualCost(0);
            return;
          }

          // Filter CRAs by month if a specific month is selected
          const filteredCras = month === "all" 
            ? cras 
            : cras.filter(cra => {
                if (!cra.date) return false;
                return cra.date.substring(0, 7) === month;
              });

          if (filteredCras.length === 0) {
            console.log("No CRAs found for selected month");
            setActualCost(0);
            return;
          }

          // Calculate total cost based on CRA days * CJM (internal cost)
          const totalCost = filteredCras.reduce((total, cra) => {
            // Match CRA to consultant using mission_consultant table
            const missionConsultant = consultants.find(mc => mc.id === cra.mission_consultant_id);
            if (!missionConsultant) return total;
            
            // Find consultant profile to get CJM
            const consultant = consultantsWithCjm.find(c => c.id === missionConsultant.consultant_id);
            if (!consultant) return total;
            
            // Use CJM (internal cost) for cost calculation - get year from CRA date
            const craYear = cra.date ? cra.date.substring(0, 4) : getCurrentYear();
            const cjm = getCJM(consultant.cjm as YearlyRates | null, craYear);
            
            // Extract total days from the CRA
            let totalDays = 0;
            
            // Parse days_values (JSONB field)
            if (cra.days_values) {
              try {
                let daysValues = typeof cra.days_values === 'string' 
                  ? JSON.parse(cra.days_values)
                  : cra.days_values;
                
                if (daysValues && typeof daysValues === 'object') {
                  Object.values(daysValues).forEach(value => {
                    const numValue = typeof value === 'number' ? value : 
                                  typeof value === 'string' ? parseFloat(value) : 0;
                    if (!isNaN(numValue)) {
                      totalDays += numValue;
                    }
                  });
                }
              } catch (err) {
                console.error('Error parsing days_values for CRA:', cra.id, err);
              }
            }
            
            // Fallback to days_count if needed
            if (totalDays === 0 && cra.days_count) {
              totalDays = parseFloat(cra.days_count) || 0;
            }
            
            const craCost = totalDays * cjm;
            return total + craCost;
          }, 0);

          console.log("Net Profitability: Total calculated cost:", totalCost);
          setActualCost(totalCost);
        } catch (error) {
          console.error('Error in fetchActualCosts for net profitability:', error);
          setActualCost(0);
        }
      };

      // Calculate budget (same for both columns)
      const calculatedBudget = calculateBudgetConsultant(consultants, month) || 0;
      setBudget(calculatedBudget);
      console.log("Net Profitability: Budget for calculation:", calculatedBudget);
      
      fetchActualCosts();
    }, [consultants, month, mission.id]);

    // Calculate net profitability when cost, budget, or refacturable costs change
    useEffect(() => {
      // Calculate consultant profitability component
      const consultantProfitability = budget <= 0 ? 0 : 1 - (actualCost / budget);
      const consultantProfit = consultantProfitability * budget;
      
      // Calculate refacturable profit (same as in the prévisionnel column)
      const refacturableProfit = (refacturableCosts?.totalRefactured || 0) - (refacturableCosts?.totalAmount || 0);
      
      // Calculate net profitability as the sum
      const calculatedNetProfitability = consultantProfit + refacturableProfit;
      setNetProfitability(calculatedNetProfitability);
    }, [actualCost, budget, refacturableCosts?.totalRefactured, refacturableCosts?.totalAmount]);

    // Format the net profitability as a currency
    return (
      <span>{`€${netProfitability.toLocaleString()}`}</span>
    );
  }

  function ActualProfitabilityRate({ consultants, month }: { consultants: MissionConsultantData[] | null, month: string }) {
    const [profitabilityRate, setProfitabilityRate] = useState<number>(0);
    const [actualCost, setActualCost] = useState<number>(0);
    const [budget, setBudget] = useState<number>(0);
    const [netProfit, setNetProfit] = useState<number>(0);
    const [totalRevenue, setTotalRevenue] = useState<number>(0);

    // Fetch the actual cost using the same logic as ActualConsultantCost
    useEffect(() => {
      const fetchActualCosts = async () => {
        if (!consultants || !mission.id) return;
        
        try {
          // Fetch CRAs for this mission with appropriate statuses
          const { data: cras, error } = await supabase
            .from('cra')
            .select('*')
            .eq('mission_id', mission.id)
            .in('status', ['soumis', 'en_cours', 'valide']);

          if (error || !cras || cras.length === 0) {
            console.log("No CRAs found or error fetching CRAs");
            setActualCost(0);
            return;
          }

          // Get all consultants with their CJM (internal cost)
          const { data: consultantsWithCjm, error: consultantError } = await supabase
            .from('profiles')
            .select(`id, cjm`)
            .in('id', consultants.map(c => c.consultant_id));

          if (consultantError || !consultantsWithCjm || consultantsWithCjm.length === 0) {
            console.log("No consultant profiles found or error fetching profiles");
            setActualCost(0);
            return;
          }

          // Filter CRAs by month if a specific month is selected
          const filteredCras = month === "all" 
            ? cras 
            : cras.filter(cra => {
                if (!cra.date) return false;
                return cra.date.substring(0, 7) === month;
              });

          if (filteredCras.length === 0) {
            console.log("No CRAs found for selected month");
            setActualCost(0);
            return;
          }

          // Calculate total cost based on CRA days * CJM (internal cost)
          const totalCost = filteredCras.reduce((total, cra) => {
            // Match CRA to consultant using mission_consultant table
            const missionConsultant = consultants.find(mc => mc.id === cra.mission_consultant_id);
            if (!missionConsultant) return total;
            
            // Find consultant profile to get CJM
            const consultant = consultantsWithCjm.find(c => c.id === missionConsultant.consultant_id);
            if (!consultant) return total;
            
            // Use CJM (internal cost) for cost calculation - get year from CRA date
            const craYear = cra.date ? cra.date.substring(0, 4) : getCurrentYear();
            const cjm = getCJM(consultant.cjm as YearlyRates | null, craYear);
            
            // Extract total days from the CRA
            let totalDays = 0;
            
            // Parse days_values (JSONB field)
            if (cra.days_values) {
              try {
                let daysValues = typeof cra.days_values === 'string' 
                  ? JSON.parse(cra.days_values)
                  : cra.days_values;
                
                if (daysValues && typeof daysValues === 'object') {
                  Object.values(daysValues).forEach(value => {
                    const numValue = typeof value === 'number' ? value : 
                                  typeof value === 'string' ? parseFloat(value) : 0;
                    if (!isNaN(numValue)) {
                      totalDays += numValue;
                    }
                  });
                }
              } catch (err) {
                console.error('Error parsing days_values for CRA:', cra.id, err);
              }
            }
            
            // Fallback to days_count if needed
            if (totalDays === 0 && cra.days_count) {
              totalDays = parseFloat(cra.days_count) || 0;
            }
            
            const craCost = totalDays * cjm;
            return total + craCost;
          }, 0);

          setActualCost(totalCost);
        } catch (error) {
          console.error('Error in fetchActualCosts for profitability rate:', error);
          setActualCost(0);
        }
      };

      // Calculate budget (same for both columns)
      const calculatedBudget = calculateBudgetConsultant(consultants, month) || 0;
      setBudget(calculatedBudget);
      
      // Calculate total revenue (consultant budget + refacturable amount)
      const calculatedTotalRevenue = calculatedBudget + (refacturableCosts?.totalRefactured || 0);
      setTotalRevenue(calculatedTotalRevenue);
      
      fetchActualCosts();
    }, [consultants, month, mission.id, refacturableCosts?.totalRefactured]);

    // Calculate net profitability and rate when cost, budget, or refacturable costs change
    useEffect(() => {
      // Calculate consultant profitability component
      const consultantProfitability = budget <= 0 ? 0 : 1 - (actualCost / budget);
      const consultantProfit = consultantProfitability * budget;
      
      // Calculate refacturable profit (same as in the prévisionnel column)
      const refacturableProfit = (refacturableCosts?.totalRefactured || 0) - (refacturableCosts?.totalAmount || 0);
      
      // Calculate net profitability as the sum
      const calculatedNetProfit = consultantProfit + refacturableProfit;
      setNetProfit(calculatedNetProfit);
      
      // Calculate profitability rate
      if (totalRevenue <= 0) {
        setProfitabilityRate(0);
      } else {
        setProfitabilityRate(calculatedNetProfit / totalRevenue);
      }
    }, [actualCost, budget, totalRevenue, refacturableCosts?.totalRefactured, refacturableCosts?.totalAmount]);

    // Format the profitability rate as a percentage
    return (
      <span>{`${Math.round(profitabilityRate * 100)}%`}</span>
    );
  }

  // Function to handle editing a refacturable cost
  const handleUpdateRefacturableCost = async () => {
    try {
      const { error } = await supabase
        .from('couts_refacturables')
        .update({
          label: editCost.label,
          amount: editCost.amount,
          amount_refacture: editCost.amount_refacture,
          type: editCost.type
        })
        .eq('id', editCost.id);

      if (error) throw error;

      toast({
        title: "Coût refacturable modifié",
        description: "Le coût a été modifié avec succès"
      });

      // Close dialog
      setOpenEditCostDialog(false);
      
      // Refresh data
      queryClient.invalidateQueries({ queryKey: ['couts-refacturables', mission.id] });
    } catch (error) {
      console.error('Error updating refacturable cost:', error);
      toast({
        title: "Erreur",
        description: "Une erreur est survenue lors de la modification du coût",
        variant: "destructive"
      });
    }
  };

  // Function to handle sending a message to the local LLM
  const handleSendToLlm = async () => {
    // Check if the prompt is empty
    if (!llmPrompt.trim() && !additionalContext.trim()) {
      toast({
        title: "Erreur",
        description: "Veuillez saisir un prompt ou des informations additionnelles sur la mission",
        variant: "destructive",
      });
      return;
    }
    
    try {
      // Set loading state
      setIsLlmLoading(true);
      
      // Upload files if any
      let attachmentUrls: string[] = [];
      if (rexFiles.length > 0) {
        try {
          attachmentUrls = await uploadRexFiles();
        } catch (error) {
          console.error('Error uploading files:', error);
          toast({
            title: "Erreur d'upload",
            description: "Les fichiers n'ont pas pu être téléchargés, mais le prompt sera envoyé.",
            variant: "destructive",
          });
        }
      }
      
      // Generate enriched prompt
      const enrichedPrompt = await getMissionPrompt(mission, additionalContext, profitabilityData);
      
      // Add user prompt if provided
      const fullPrompt = llmPrompt.trim() 
        ? `${enrichedPrompt}\n\nQuestion ou instructions supplémentaires de l'utilisateur: ${llmPrompt}`
        : enrichedPrompt;
      
      // Add user message to the conversation (only show user's input if any)
      if (llmPrompt.trim()) {
        setLlmResponses(prev => [...prev, { role: "user", content: llmPrompt }]);
      } else {
        // If no user prompt, show a generic message
        setLlmResponses(prev => [...prev, { 
          role: "user", 
          content: "Génère une synthèse structurée pour une présentation PowerPoint basée sur les informations de la mission." 
        }]);
      }
      
      // Clear input immediately
      setLlmPrompt("");
      
      try {
        // Call the Ollama API with the enriched prompt
        const response = await chatWithOllama(fullPrompt);
        
        // Add assistant response to the conversation
        setLlmResponses(prev => [...prev, { 
          role: "assistant", 
          content: response
        }]);
        
        // If files were attached and successfully uploaded, add a note
        if (attachmentUrls.length > 0) {
          toast({
            title: "Fichiers joints",
            description: `${attachmentUrls.length} fichier(s) attaché(s) à cette synthèse`,
          });
        }
        
        // Clear additional context and files after successful submission
        setAdditionalContext("");
        setRexFiles([]);
        
      } catch (error) {
        console.error('Error communicating with LLM:', error);
        
        // Add error message to the conversation
        setLlmResponses(prev => [...prev, { 
          role: "assistant", 
          content: "Désolé, je n'ai pas pu traiter votre demande. Veuillez réessayer plus tard."
        }]);
        
        toast({
          title: "Erreur",
          description: "Une erreur est survenue lors de la communication avec le LLM",
          variant: "destructive",
        });
      } finally {
        setIsLlmLoading(false);
      }
    } catch (error) {
      console.error('Error in handleSendToLlm:', error);
      setIsLlmLoading(false);
      
      toast({
        title: "Erreur",
        description: "Une erreur est survenue lors du traitement de votre demande",
        variant: "destructive",
      });
    }
  };

  // Ajouter un état pour le contexte additionnel
  const [additionalContext, setAdditionalContext] = useState("");
  // Ajouter un référence pour l'input de fichier
  const rexFileInputRef = useRef<HTMLInputElement>(null);
  // Ajouter un état pour les fichiers téléchargés
  const [rexFiles, setRexFiles] = useState<FileUpload[]>([]);

  // Fonction pour gérer le téléchargement de fichiers pour le REX
  const handleRexFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    
    const newUploads = selectedFiles.map(file => ({
      file,
      id: crypto.randomUUID(),
      progress: 0
    }));
    
    setRexFiles(prev => [...prev, ...newUploads]);
    
    // Reset input to allow selecting the same file again
    if (rexFileInputRef.current) {
      rexFileInputRef.current.value = "";
    }
  };
  
  // Fonction pour supprimer un fichier de la liste
  const handleRexFileRemove = (id: string) => {
    setRexFiles(rexFiles.filter(upload => upload.id !== id));
  };

  // Function to upload REX files to Supabase storage
  const uploadRexFiles = async (): Promise<string[]> => {
    if (!rexFiles.length) return [];
    
    const uploadPromises = rexFiles.map(async (fileUpload) => {
      const { file, id } = fileUpload;
      
      // Create a unique filename with timestamp and sanitize it
      const timestamp = Date.now();
      const sanitizedName = file.name.replace(/[^\w.-]/g, '_'); // Sanitize filename
      const fileName = `${mission.id}_${timestamp}_${sanitizedName}`;
      
      // Create the storage path
      const filePath = `missions/${mission.id}/rex/${fileName}`;
      
      try {
        // Update progress
        setRexFiles(prev => 
          prev.map(f => f.id === id ? { ...f, progress: 10 } : f)
        );
        
        // Upload the file
        const { data, error } = await supabase.storage
          .from('mission-attachments')
          .upload(filePath, file, {
            cacheControl: '3600', // Add cache control
            contentType: file.type // Specify content type
          });
        
        if (error) {
          console.error('Error uploading REX file:', error);
          toast({
            title: "Erreur",
            description: `Erreur de téléchargement: ${file.name}`,
            variant: "destructive",
          });
          return null;
        }
        
        // Update progress to 100%
        setRexFiles(prev => 
          prev.map(f => f.id === id ? { ...f, progress: 100 } : f)
        );
        
        // Get the public URL
        const { data: publicUrlData } = supabase.storage
          .from('mission-attachments')
          .getPublicUrl(filePath);
          
        return publicUrlData.publicUrl;
      } catch (error) {
        console.error('Error in REX file upload process:', error);
        return null;
      }
    });
    
    // Wait for all uploads to complete
    const results = await Promise.all(uploadPromises);
    
    // Filter null results (failures)
    return results.filter(url => url !== null) as string[];
  };

  // New component for managing expertises
  function MissionExpertiseEditor({ mission }) {
    const { toast } = useToast();
    const queryClient = useQueryClient();

    // 1. Fetch all available expertises
    const { data: allExpertises = [], isLoading: loadingExpertises } = useQuery({
      queryKey: ['expertises-all'],
      queryFn: async () => {
        const { data, error } = await supabase.from('expertises').select('*').order('pole').order('category').order('subcategory');
        if (error) throw error;
        return data;
      }
    });

    // 2. Fetch consultants on this mission.
    const { data: missionConsultants = [], isLoading: loadingConsultants } = useQuery({
      queryKey: ['mission-consultants-for-expertises', mission.id],
      queryFn: async () => {
        const { data, error } = await supabase
          .from('mission_consultants')
          .select(`
            consultant_id,
            consultant:profiles!consultant_id (
              id,
              full_name,
              team
            )
          `)
          .eq('mission_id', mission.id);

        if (error) throw error;

        const mappedConsultants = data.map(mc => {
          let consultant: any = mc.consultant;
          if (Array.isArray(consultant)) {
            consultant = consultant.length > 0 ? consultant[0] : { id: '', full_name: '', team: '' };
          }
          return {
            id: consultant.id,
            full_name: consultant.full_name,
            team: consultant.team
          };
        });
        
        // Deduplicate consultants by ID
        const uniqueConsultants = Array.from(new Map(mappedConsultants.filter(c => c.id).map(c => [c.id, c])).values());
        
        return uniqueConsultants;
      }
    });

    // 3. Fetch existing expertises for this mission
    const { data: existingMissionExpertises = [], refetch: refetchMissionExpertises } = useQuery({
      queryKey: ['mission-expertises', mission.id],
      queryFn: async () => {
          const { data, error } = await supabase
              .from('mission_expertises')
              .select('expertise_id, consultant_id')
              .eq('mission_id', mission.id);
          if (error) throw error;
          return data;
      }
    });

    // 4. State to manage the selections in the UI
    const [consultantExpertises, setConsultantExpertises] = useState<{ [consultantId: string]: string[] }>({});
    
    // 5. Populate state from fetched data when component loads
    useEffect(() => {
        if (existingMissionExpertises && existingMissionExpertises.length > 0) {
            const mapping = existingMissionExpertises.reduce((acc, me) => {
                acc[me.consultant_id] = [...(acc[me.consultant_id] || []), me.expertise_id];
                return acc;
            }, {});
            setConsultantExpertises(mapping);
        } else if (Object.keys(consultantExpertises).length > 0) {
            // On ne reset que si ce n'est pas déjà vide
            setConsultantExpertises({});
        }
    }, [existingMissionExpertises]);

    const [selectedConsultant, setSelectedConsultant] = useState(null);

    useEffect(() => {
      if (
        missionConsultants.length > 0 &&
        (selectedConsultant === null || !missionConsultants.some(c => c.id === selectedConsultant))
      ) {
        setSelectedConsultant(missionConsultants[0].id);
      }
    }, [missionConsultants]);
    
    const [pole, setPole] = useState("");
    const [category, setCategory] = useState("");
    const [subcategory, setSubcategory] = useState("");
    const [subcategorySearch, setSubcategorySearch] = useState("");

    useEffect(() => {
      // This effect now only resets the selections if the user switches consultant while not searching
      if (subcategorySearch.trim() === '') {
        const consultant = missionConsultants.find((c: any) => c.id === selectedConsultant);
        if (consultant && typeof consultant.team === 'string' && consultant.team.toLowerCase() !== 'transverse') {
          const poleMatch = Array.from(new Set(allExpertises.map(e => e.pole as string))).find(
            p => typeof p === 'string' && p.toLowerCase() === consultant.team.toLowerCase()
          );
          if (poleMatch) setPole(poleMatch as string);
          else setPole("");
        } else {
          setPole("");
        }
        setCategory("");
        setSubcategory("");
      }
    }, [selectedConsultant, missionConsultants, allExpertises, subcategorySearch]);

    const poles = Array.from(new Set(allExpertises.map(e => e.pole as string)));
    const categories = pole ? Array.from(new Set(allExpertises.filter(e => e.pole === pole).map(e => e.category as string))) : [];
    const subcategories = pole && category ? Array.from(new Set(allExpertises.filter(e => e.pole === pole && e.category === category).map(e => e.subcategory as string))) : [];

    const searchResults = useMemo(() => {
      if (!subcategorySearch.trim()) return [];
      return allExpertises.filter(e => 
          e.subcategory.toLowerCase().includes(subcategorySearch.toLowerCase())
      );
    }, [subcategorySearch, allExpertises]);
    
    const handleSelectFromSearch = (expertise: any) => {
      if (!selectedConsultant || !expertise) return;
      const current = consultantExpertises[selectedConsultant] || [];
      if (!current.includes(expertise.id)) {
        setConsultantExpertises({
          ...consultantExpertises,
          [selectedConsultant]: [...current, expertise.id]
        });
      }
      setSubcategorySearch("");
      setPole("");
      setCategory("");
      setSubcategory("");
    };

    const selectedExpertise = allExpertises.find(e => e.pole === pole && e.category === category && e.subcategory === subcategory);

    const handleAdd = () => {
      if (!selectedConsultant || !selectedExpertise) return;
      const current = consultantExpertises[selectedConsultant] || [];
      if (!current.includes(selectedExpertise.id)) {
        setConsultantExpertises({
          ...consultantExpertises,
          [selectedConsultant]: [...current, selectedExpertise.id]
        });
      }
      setSubcategory("");
      setSubcategorySearch("");
    };

    const handleRemove = (expertiseId: string) => {
      setConsultantExpertises({
        ...consultantExpertises,
        [selectedConsultant]: (consultantExpertises[selectedConsultant] || []).filter(id => id !== expertiseId)
      });
    };

    const handleSaveChanges = async () => {
      const initialMapping = existingMissionExpertises.reduce((acc, me) => {
        acc[me.consultant_id] = [...(acc[me.consultant_id] || []), me.expertise_id];
        return acc;
      }, {});

      const toDelete = [];
      const toAdd = [];

      const allConsultantIds = new Set([...Object.keys(initialMapping), ...Object.keys(consultantExpertises)]);

      allConsultantIds.forEach(consultantId => {
        const initialExpertiseIds = new Set(initialMapping[consultantId] || []);
        const currentExpertiseIds = new Set(consultantExpertises[consultantId] || []);

        initialExpertiseIds.forEach((expertiseId: string) => {
          if (!currentExpertiseIds.has(expertiseId)) {
            // On ne peut pas supprimer par id, donc on supprime par composite key
            toDelete.push({ consultant_id: consultantId, expertise_id: expertiseId });
          }
        });

        currentExpertiseIds.forEach(expertiseId => {
          if (!initialExpertiseIds.has(expertiseId)) {
            toAdd.push({ mission_id: mission.id, consultant_id: consultantId, expertise_id: expertiseId });
          }
        });
      });

      let hasError = false;
      if (toDelete.length > 0) {
        for (const del of toDelete) {
          const { error } = await supabase
            .from('mission_expertises')
            .delete()
            .eq('mission_id', mission.id)
            .eq('consultant_id', del.consultant_id)
            .eq('expertise_id', del.expertise_id);
          if (error) {
            hasError = true;
            console.error("Error deleting expertises", error);
            toast({ title: "Erreur", description: "Impossible de supprimer les expertises.", variant: "destructive" });
          }
        }
      }

      if (toAdd.length > 0) {
        const { error } = await supabase.from('mission_expertises').insert(toAdd);
        if (error) {
          hasError = true;
          console.error("Error adding expertises", error);
          toast({ title: "Erreur", description: "Impossible d'ajouter les expertises.", variant: "destructive" });
        }
      }

      if (!hasError) {
        toast({ title: "Succès", description: "Les expertises ont été mises à jour." });
        refetchMissionExpertises();
      }
    };

    if (loadingExpertises || loadingConsultants) {
      return <div className="text-center p-8">Chargement des données...</div>;
    }

    if (missionConsultants.length === 0) {
      return <div className="text-center p-8 text-muted-foreground">Aucun consultant n'est assigné à cette mission.</div>;
    }
    
    const tags = selectedConsultant ? (consultantExpertises[selectedConsultant] || []).map((id: string) => {
      const exp = allExpertises.find((e: any) => e.id === id);
      return exp ? (
        <span key={id} className="inline-flex items-center bg-blue-100 text-blue-800 rounded-full px-3 py-1 mr-2 mb-2 text-xs font-medium">
          {exp.pole} / {exp.category} / {exp.subcategory}
          <button type="button" className="ml-2 text-blue-600 hover:text-red-600" onClick={() => handleRemove(id)}>
            <X className="h-3 w-3" />
          </button>
        </span>
      ) : null;
    }) : [];
    
    return (
      <div className="space-y-6 p-4">
        {/* Consultant selector */}
        <div className="mb-4">
            <Label className="font-semibold">Consultant</Label>
            <div className="flex flex-wrap gap-2 mt-2">
              {missionConsultants.map((c: any) => (
                <Button
                  key={c.id}
                  variant={selectedConsultant === c.id ? 'default' : 'outline'}
                  onClick={() => setSelectedConsultant(c.id)}
                >
                  {c.full_name}
                </Button>
              ))}
            </div>
          </div>
        {selectedConsultant && (
          <Card>
              <CardHeader>
                  <CardTitle>Ajouter une expertise</CardTitle>
                  <CardDescription>Recherchez directement une expertise ou sélectionnez un pôle et une catégorie.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                  {/* Search Input always visible */}
                  <div>
                    <Label className="font-medium text-sm mb-1">Rechercher une expertise</Label>
                    <Input
                      placeholder="Rechercher une expertise"
                      value={subcategorySearch}
                      onChange={(e) => setSubcategorySearch(e.target.value)}
                      className="my-2"
                    />
                  </div>

                  {/* Conditional rendering based on search */}
                  {subcategorySearch.trim() ? (
                    // Show search results
                    <div>
                        <Label className="font-medium text-sm mb-1">Résultats de recherche</Label>
                        <div className="flex flex-col gap-2 mt-1 max-h-60 overflow-y-auto border rounded-md p-2">
                            {searchResults.length > 0 ? searchResults.map(exp => (
                                <Button 
                                    key={exp.id} 
                                    variant="outline" 
                                    size="sm" 
                                    className="justify-start h-auto text-left"
                                    onClick={() => handleSelectFromSearch(exp)}
                                >
                                  <div>
                                    {exp.pole} / {exp.category} / <span className="font-bold">{exp.subcategory}</span>
                                  </div>
                                </Button>
                            )) : (
                                <p className="text-sm text-muted-foreground text-center p-2">Aucun résultat</p>
                            )}
                        </div>
                    </div>
                  ) : (
                    <>
                      {/* Pole selector */}
                      <div>
                        <Label className="font-medium text-sm mb-1">Pôle</Label>
                        <div className="flex flex-wrap gap-2 mt-1">
                          {poles.map((p: string) => (
                            <Button key={p} variant={pole === p ? 'secondary' : 'outline'} size="sm" onClick={() => { setPole(p); setCategory(""); setSubcategory(""); }}>{p}</Button>
                          ))}
                        </div>
                      </div>
                      {/* Category selector */}
                      {pole && (
                        <div>
                          <Label className="font-medium text-sm mb-1">Catégorie</Label>
                          <div className="flex flex-wrap gap-2 mt-1">
                            {categories.map((c: string) => (
                              <Button key={c} variant={category === c ? 'secondary' : 'outline'} size="sm" onClick={() => { setCategory(c); setSubcategory(""); }}>{c}</Button>
                            ))}
                          </div>
                        </div>
                      )}
                      {/* Subcategory selector */}
                      {pole && category && (
                        <div>
                          <Label className="font-medium text-sm mb-1">Sous-catégorie</Label>
                          <div className="flex flex-wrap gap-2 mt-1 max-h-48 overflow-y-auto">
                            {subcategories.map((s: string) => (
                              <Button key={s} variant={subcategory === s ? 'secondary' : 'outline'} size="sm" onClick={() => setSubcategory(s)}>{s}</Button>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
              </CardContent>
              {!subcategorySearch.trim() && (
                <CardFooter>
                    {selectedExpertise && !(consultantExpertises[selectedConsultant] || []).includes(selectedExpertise.id) && (
                        <Button onClick={handleAdd}>Ajouter cette expertise</Button>
                    )}
                </CardFooter>
              )}
          </Card>
        )}

        {/* Display selected expertises */}
        {selectedConsultant && (
            <Card>
                <CardHeader>
                    <CardTitle>Expertises pour {missionConsultants.find(c => c.id === selectedConsultant)?.full_name}</CardTitle>
                </CardHeader>
                <CardContent>
                  {tags.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                        {tags}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">Aucune expertise ajoutée pour ce consultant.</p>
                  )}
                </CardContent>
            </Card>
        )}

        {/* Save button */}
        <div className="flex justify-end pt-4">
          <Button onClick={handleSaveChanges}>Enregistrer les modifications</Button>
        </div>
      </div>
    );
  }

  // New type for resource types
  const resourceTypeMap = {
    'Document final': 'Document final',
    'Feedback client': 'Feedback client',
    'Kick-off': 'Kick-off',
    'REX': 'REX',
    'Autres': 'Autres',
    'Propale': 'Propale'
  } as const;
  type ResourceType = keyof typeof resourceTypeMap;

  // 1. Ajouter le composant RessourcesBloc
  function RessourcesBloc({ missionId, currentUserId, users }) {
    const { toast } = useToast();
    const queryClient = useQueryClient();
    const { data: ressources = [], isLoading } = useQuery({
      queryKey: ["ressources", missionId],
      queryFn: async () => {
        const { data, error } = await supabase
          .from("ressources")
          .select("id, url, title, description, consultant_id, created_at, type, referents")
          .eq("mission_id", missionId)
          .order("created_at", { ascending: false });
        if (error) throw error;
        return data;
      }
    });
    const [form, setForm] = useState({ url: "", title: "", description: "", type: "Autres" as ResourceType, referents: [] as string[] });
    const [isAdding, setIsAdding] = useState(false);
    const [referentsOpen, setReferentsOpen] = useState(false);
    const [referentSearch, setReferentSearch] = useState("");
    const referentsDropdownRef = useRef<HTMLDivElement>(null);
    const [editingRessource, setEditingRessource] = useState<any | null>(null);
    const [isUpdating, setIsUpdating] = useState(false);
    const [editReferentsOpen, setEditReferentsOpen] = useState(false);
    const [editReferentSearch, setEditReferentSearch] = useState("");
    const editReferentsDropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
        if (referentsDropdownRef.current && !referentsDropdownRef.current.contains(event.target as Node)) {
          setReferentsOpen(false);
        }
        if (editReferentsDropdownRef.current && !editReferentsDropdownRef.current.contains(event.target as Node)) {
          setEditReferentsOpen(false);
        }
      };
      document.addEventListener("mousedown", handleClickOutside);
      return () => {
        document.removeEventListener("mousedown", handleClickOutside);
      };
    }, []);

    const filteredUsers = useMemo(() => {
      if (!users) return [];
      if (!referentSearch) return users;
      return users.filter(user => 
        user.full_name.toLowerCase().includes(referentSearch.toLowerCase())
      );
    }, [users, referentSearch]);

    const handleAdd = async () => {
      if (!form.url.trim()) {
        toast({ title: "URL requise", description: "Le champ URL est obligatoire.", variant: "destructive" });
        return;
      }
      setIsAdding(true);
      const { error } = await supabase.from("ressources").insert([{
        mission_id: missionId,
        consultant_id: currentUserId,
        url: form.url,
        title: form.title,
        description: form.description,
        type: form.type,
        referents: form.referents
      }]);
      setIsAdding(false);
      if (error) {
        console.error("Error adding resource:", error);
        toast({ title: "Erreur", description: "Impossible d'ajouter la ressource.", variant: "destructive" });
        return;
      }
      setForm({ url: "", title: "", description: "", type: "Autres" as ResourceType, referents: [] });
      queryClient.invalidateQueries({ queryKey: ["ressources", missionId] });
      toast({ title: "Ressource ajoutée" });
    };

    const handleUpdate = async () => {
      if (!editingRessource) return;
      setIsUpdating(true);
      const { error } = await supabase
        .from("ressources")
        .update({
          url: editingRessource.url,
          title: editingRessource.title,
          description: editingRessource.description,
          type: editingRessource.type,
          referents: editingRessource.referents,
        })
        .eq("id", editingRessource.id);
      setIsUpdating(false);

      if (error) {
        console.error("Error updating resource:", error);
        toast({ title: "Erreur", description: "Impossible de modifier la ressource.", variant: "destructive" });
        return;
      }
      setEditingRessource(null);
      queryClient.invalidateQueries({ queryKey: ["ressources", missionId] });
      toast({ title: "Ressource modifiée" });
    };

    const handleDelete = async (id) => {
      const { error } = await supabase.from("ressources").delete().eq("id", id);
      if (error) {
        toast({ title: "Erreur", description: "Impossible de supprimer la ressource.", variant: "destructive" });
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["ressources", missionId] });
      toast({ title: "Ressource supprimée" });
    };

    const referentNames = (ids: string[]) => {
        if (!ids || ids.length === 0) return '';
        return ids.map(id => users.find(u => u.id === id)?.full_name || 'Inconnu').join(', ');
    }

    return (
      <Card className="mb-6">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-semibold">Ressources</h3>
              <p className="text-sm text-muted-foreground">Ajoutez des liens utiles pour cette mission.</p>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="mb-4 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Type</Label>
                <Select value={form.type} onValueChange={(value: ResourceType) => setForm(f => ({ ...f, type: value }))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(resourceTypeMap).map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Référents (les contributeurs directs)</Label>
                <div className="relative" ref={referentsDropdownRef}>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full justify-between text-left font-normal"
                    onClick={() => setReferentsOpen(!referentsOpen)}
                  >
                    <span className="truncate">
                      {form.referents.length > 0 ? referentNames(form.referents) : "Sélectionner des référents"}
                    </span>
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                  {referentsOpen && (
                    <div className="absolute z-50 mt-1 w-full rounded-md border bg-popover text-popover-foreground shadow-md outline-none">
                      <div className="p-2">
                        <Input
                          placeholder="Rechercher..."
                          value={referentSearch}
                          onChange={e => setReferentSearch(e.target.value)}
                          className="w-full"
                          autoFocus
                        />
                      </div>
                      <ScrollArea className="h-48">
                        {filteredUsers.length === 0 ? (
                          <div className="py-2 px-4 text-sm text-muted-foreground">Aucun utilisateur trouvé.</div>
                        ) : (
                          filteredUsers.map(user => (
                            <div
                              key={user.id}
                              className="flex items-center px-3 py-2 text-sm cursor-pointer hover:bg-muted"
                              onClick={() => {
                                const selected = form.referents.includes(user.id);
                                setForm(f => ({
                                  ...f,
                                  referents: selected ? f.referents.filter(id => id !== user.id) : [...f.referents, user.id]
                                }));
                              }}
                            >
                              <CheckIcon
                                className={cn(
                                  "mr-2 h-4 w-4",
                                  form.referents.includes(user.id) ? "opacity-100" : "opacity-0"
                                )}
                              />
                              {user.full_name}
                            </div>
                          ))
                        )}
                      </ScrollArea>
                    </div>
                  )}
                </div>
              </div>
            </div>
            
            <div className="space-y-2">
              <Label>URL *</Label>
              <Input value={form.url} onChange={e => setForm(f => ({ ...f, url: e.target.value }))} placeholder="https://..." />
            </div>

            <div className="space-y-2">
              <Label>Titre</Label>
              <Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Titre de la ressource" />
            </div>

            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Description facultative" />
            </div>
            
            <Button onClick={handleAdd} disabled={isAdding} className="mt-2">
              <Plus className="h-4 w-4 mr-1" /> Ajouter
            </Button>
          </div>
          {isLoading ? (
            <div>Chargement...</div>
          ) : ressources.length === 0 ? (
            <div className="text-muted-foreground text-sm">Aucune ressource pour cette mission.</div>
          ) : (
            <ul className="space-y-3">
              {ressources.map(r => (
                <li key={r.id} className="border rounded p-3 flex justify-between items-start">
                  <div>
                    <div className="flex items-center gap-2">
                      <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-medium text-blue-700 hover:underline">
                        {r.title || r.url}
                      </a>
                      {r.type && <span className="text-xs bg-gray-200 text-gray-700 px-2 py-0.5 rounded-full">{resourceTypeMap[r.type as ResourceType] || r.type}</span>}
                    </div>

                    {r.description && <div className="text-sm text-muted-foreground mt-1">{r.description}</div>}
                    
                    {r.referents && r.referents.length > 0 && (
                        <div className="text-xs text-muted-foreground mt-1">
                            <strong>Référents:</strong> {referentNames(r.referents)}
                        </div>
                    )}
                    
                    <div className="text-xs text-muted-foreground mt-1">
                      Ajouté le {new Date(r.created_at).toLocaleDateString()}
                    </div>
                  </div>
                  {(r.consultant_id === currentUserId) && (
                      <div className="flex items-center">
                        <Button variant="ghost" size="icon" onClick={() => setEditingRessource({ ...r, referents: r.referents || [] })}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => handleDelete(r.id)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
        {editingRessource && (
          <Dialog open={!!editingRessource} onOpenChange={(open) => !open && setEditingRessource(null)}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Modifier la ressource</DialogTitle>
              </DialogHeader>
              <div className="py-4 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Type</Label>
                    <Select
                      value={editingRessource.type}
                      onValueChange={(value: ResourceType) =>
                        setEditingRessource((f: any) => ({ ...f, type: value }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue>
                          {editingRessource.type ? resourceTypeMap[editingRessource.type as ResourceType] : "Sélectionnez un type"}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(resourceTypeMap).map(([value, label]) => (
                          <SelectItem key={value} value={value}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Référents</Label>
                    <div className="relative" ref={editReferentsDropdownRef}>
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full justify-between text-left font-normal"
                        onClick={() => setEditReferentsOpen(!editReferentsOpen)}
                      >
                        <span className="truncate">
                          {editingRessource.referents.length > 0 ? referentNames(editingRessource.referents) : "Sélectionner des référents"}
                        </span>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                      {editReferentsOpen && (
                        <div className="absolute z-50 mt-1 w-full rounded-md border bg-popover text-popover-foreground shadow-md outline-none">
                          <div className="p-2">
                            <Input
                              placeholder="Rechercher..."
                              value={editReferentSearch}
                              onChange={e => setEditReferentSearch(e.target.value)}
                              className="w-full"
                              autoFocus
                            />
                          </div>
                          <ScrollArea className="h-48">
                            {filteredUsers.length === 0 ? (
                              <div className="py-2 px-4 text-sm text-muted-foreground">Aucun utilisateur trouvé.</div>
                            ) : (
                              filteredUsers.map(user => (
                                <div
                                  key={user.id}
                                  className="flex items-center px-3 py-2 text-sm cursor-pointer hover:bg-muted"
                                  onClick={() => {
                                    const selected = editingRessource.referents.includes(user.id);
                                    setEditingRessource((f: any) => ({
                                      ...f,
                                      referents: selected ? f.referents.filter((id: string) => id !== user.id) : [...f.referents, user.id]
                                    }));
                                  }}
                                >
                                  <CheckIcon
                                    className={cn(
                                      "mr-2 h-4 w-4",
                                      editingRessource.referents.includes(user.id) ? "opacity-100" : "opacity-0"
                                    )}
                                  />
                                  {user.full_name}
                                </div>
                              ))
                            )}
                          </ScrollArea>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>URL *</Label>
                  <Input
                    value={editingRessource.url}
                    onChange={(e) =>
                      setEditingRessource((f: any) => ({ ...f, url: e.target.value }))
                    }
                    placeholder="https://..."
                  />
                </div>
                <div className="space-y-2">
                  <Label>Titre</Label>
                  <Input
                    value={editingRessource.title}
                    onChange={(e) =>
                      setEditingRessource((f: any) => ({ ...f, title: e.target.value }))
                    }
                    placeholder="Titre de la ressource"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Description</Label>
                  <Textarea
                    value={editingRessource.description}
                    onChange={(e) =>
                      setEditingRessource((f: any) => ({ ...f, description: e.target.value }))
                    }
                    placeholder="Description facultative"
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setEditingRessource(null)}>Annuler</Button>
                <Button onClick={handleUpdate} disabled={isUpdating}>
                  {isUpdating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Enregistrer
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </Card>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[85vh] flex flex-col">
        <DialogTitle className="text-2xl font-bold">
          {mission.label}
        </DialogTitle>
        <DialogDescription>
          {canEdit ? 'Gérer les détails de la mission' : 'Consulter les détails de la mission'}
        </DialogDescription>

        <div className="flex-1 min-h-0 overflow-hidden">
          <Tabs 
            defaultValue="general" 
            className="h-full flex flex-col"
            onValueChange={(value) => setActiveTab(value)}
          >
            <TabsList className="w-full grid grid-cols-6 bg-muted/50">
              <TabsTrigger value="general" className="flex items-center gap-2">
                <Info className="h-4 w-4 flex-shrink-0" />
                Infos Générales
              </TabsTrigger>
              <TabsTrigger value="financial" className="flex items-center gap-2">
                <DollarSign className="h-4 w-4 flex-shrink-0" />
                Infos Financières
              </TabsTrigger>
              <TabsTrigger value="consultants" className="flex items-center gap-2">
                <Users className="h-4 w-4 flex-shrink-0" />
                Consultants
              </TabsTrigger>
              <TabsTrigger value="profitability" className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 flex-shrink-0" />
                Rentabilité
              </TabsTrigger>
              <TabsTrigger value="expertises" className="flex items-center gap-2">
                <Star className="h-4 w-4 flex-shrink-0" />
                Expertises
              </TabsTrigger>
              <TabsTrigger value="livrables" className="flex items-center gap-2">
                <FileIcon className="h-4 w-4 flex-shrink-0" />
                Livrables
              </TabsTrigger>
            </TabsList>

            <TabsContent value="general" className="flex-1 overflow-hidden">
              <ScrollArea className="h-[calc(85vh-10rem)] pb-6">
                <div className="space-y-6 pr-2">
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

                <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Responsable</Label>
                        <div className="relative" ref={responsableDropdownRef}>
                          <Button
                            type="button"
                            variant="outline"
                            className="w-full justify-between"
                            onClick={() => setResponsableOpen(!responsableOpen)}
                            disabled={!canEdit}
                          >
                            {formData.responsable_id
                              ? users.find((user) => user.id === formData.responsable_id)?.full_name
                              : "Sélectionner un responsable"}
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                          
                          {responsableOpen && (
                            <div className="absolute z-50 mt-1 w-full rounded-md border border-gray-200 bg-white shadow-lg">
                              <div className="p-2">
                                <Input
                                  placeholder="Rechercher un responsable..."
                                  value={responsableSearch}
                                  onChange={(e) => setResponsableSearch(e.target.value)}
                                  onClick={(e) => e.stopPropagation()}
                                  className="border-gray-300"
                                />
                              </div>
                              <div className="max-h-60 overflow-auto p-1">
                                {filteredResponsables.length === 0 ? (
                                  <div className="py-2 px-2 text-sm text-gray-500">
                                    Aucun utilisateur trouvé
                                  </div>
                                ) : (
                                  filteredResponsables.map((user) => (
                                    <div
                                      key={user.id}
                                      className={cn(
                                        "flex cursor-pointer items-center rounded-md px-2 py-1.5 text-sm",
                                        "hover:bg-gray-100",
                                        formData.responsable_id === user.id && "bg-gray-100"
                                      )}
                                      onClick={() => {
                                        setFormData(prev => ({
                                          ...prev,
                                          responsable_id: user.id === formData.responsable_id ? '' : user.id
                                        }));
                                        setResponsableSearch("");
                                        setResponsableOpen(false);
                                      }}
                                    >
                                      <CheckIcon
                                        className={cn(
                                          "mr-2 h-4 w-4",
                                          formData.responsable_id === user.id ? "opacity-100" : "opacity-0"
                                        )}
                                      />
                                      {user.full_name}
                                    </div>
                                  ))
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label>Manager</Label>
                        <div className="relative" ref={managerDropdownRef}>
                          <Button
                            type="button"
                            variant="outline"
                            className="w-full justify-between"
                            onClick={() => setManagerOpen(!managerOpen)}
                            disabled={!canEdit}
                          >
                            {formData.manager_id
                              ? users.find((user) => user.id === formData.manager_id)?.full_name
                              : "Sélectionner un manager"}
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                          
                          {managerOpen && (
                            <div className="absolute z-50 mt-1 w-full rounded-md border border-gray-200 bg-white shadow-lg">
                              <div className="p-2">
                                <Input
                                  placeholder="Rechercher un manager..."
                                  value={managerSearch}
                                  onChange={(e) => setManagerSearch(e.target.value)}
                                  onClick={(e) => e.stopPropagation()}
                                  className="border-gray-300"
                                />
                              </div>
                              <div className="max-h-60 overflow-auto p-1">
                                {filteredManagers.length === 0 ? (
                                  <div className="py-2 px-2 text-sm text-gray-500">
                                    Aucun utilisateur trouvé
                                  </div>
                                ) : (
                                  filteredManagers.map((user) => (
                                    <div
                                      key={user.id}
                                      className={cn(
                                        "flex cursor-pointer items-center rounded-md px-2 py-1.5 text-sm",
                                        "hover:bg-gray-100",
                                        formData.manager_id === user.id && "bg-gray-100"
                                      )}
                                      onClick={() => {
                                        setFormData(prev => ({
                                          ...prev,
                                          manager_id: user.id === formData.manager_id ? '' : user.id
                                        }));
                                        setManagerSearch("");
                                        setManagerOpen(false);
                                      }}
                                    >
                                      <CheckIcon
                                        className={cn(
                                          "mr-2 h-4 w-4",
                                          formData.manager_id === user.id ? "opacity-100" : "opacity-0"
                                        )}
                                      />
                                      {user.full_name}
                                    </div>
                                  ))
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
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

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Date de début</Label>
                        <Input
                          type="date"
                          disabled={!canEdit}
                          value={formData.start_date}
                          onChange={(e) => setFormData((prev) => ({
                            ...prev,
                            start_date: e.target.value
                          }))}
                        />
                      </div>

                      <div className="space-y-2">
                        <Label>Date de fin</Label>
                        <Input
                          type="date"
                          disabled={!canEdit}
                          value={formData.end_date}
                          onChange={(e) => setFormData((prev) => ({
                            ...prev,
                            end_date: e.target.value
                          }))}
                        />
                      </div>
                    </div>
                  </div>

                  {canEdit && (
                    <div className="flex gap-2 mt-4 mb-12">
                      <Button onClick={handleUpdate} className="flex-1" variant="default">
                        Mettre à jour
                      </Button>
                    </div>
                  )}
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="financial" className="flex-1 h-[calc(85vh-8rem)] overflow-y-auto pr-2">
              <div className="space-y-4 p-4 mb-16">
                <div className=" gap-4">
                  
                  <div className="border rounded-lg p-4">
                    <h3 className="text-lg font-medium mb-4">Budget </h3>
                    
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span className="text-sm">Budget consultant pipe:</span>
                        <span className="font-medium">{`€${(profitabilityData?.filter(mc => mc.status === 'pipeline').reduce((sum, mc) => {
                          return sum + mc.monthly_days?.reduce((monthSum, m) => {
                            const tjm = m.tjm || mc.daily_rate;
                            return monthSum + (m.days * tjm);
                          }, 0) || 0;
                        }, 0) || 0).toLocaleString()}`}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm">Budget signé:</span>
                        <span className="font-medium">{`€${(profitabilityData?.filter(mc => mc.status === 'signed').reduce((sum, mc) => {
                          return sum + mc.monthly_days?.reduce((monthSum, m) => {
                            const tjm = m.tjm || mc.daily_rate;
                            return monthSum + (m.days * tjm);
                          }, 0) || 0;
                        }, 0) || 0).toLocaleString()}`}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm">Budget total:</span>
                        <span className="font-medium">{`€${(calculateBudgetConsultant(profitabilityData, 'all') || 0).toLocaleString()}`}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm">Budget Total incl. frais refacturés:</span>
                        <span className="font-medium">
                          {`€${((calculateBudgetConsultant(profitabilityData, 'all') || 0) + (refacturableCosts?.totalRefactured || 0)).toLocaleString()}`}
                        </span>
                      </div>
                    </div>
                  </div>
                  

                </div>
                
                <div className="border rounded-lg p-4">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-medium">Frais refacturables</h3>
                    {canEdit && (
                      <Button 
                        size="sm" 
                        onClick={() => {
                          setNewCost({
                            label: '',
                            type: 'Sous-traitant',
                            amount: 0,
                            amount_refacture: 0,
                          });
                          setOpenNewCostDialog(true);
                        }}
                      >
                        <Plus className="h-4 w-4 mr-1" />
                        Ajouter
                      </Button>
                    )}
                  </div>
                  
                  {/* No refacturable costs message */}
                  {(!refacturableCosts || refacturableCosts.items?.length === 0) && (
                    <div className="py-8 flex flex-col items-center justify-center text-center space-y-2 bg-muted/20 rounded-lg border border-dashed">
                      <CreditCard className="h-8 w-8 text-muted-foreground opacity-50" />
                    <div>
                        <h4 className="text-sm font-medium">Aucun frais refacturable</h4>
                        <p className="text-xs text-muted-foreground max-w-sm">
                          Vous pouvez ajouter des frais refacturables comme de la sous-traitance ou des licences d'outils.
                        </p>
                      </div>
                    </div>
                  )}
                  
                  {/* Display costs table if costs exist */}
                  {refacturableCosts && refacturableCosts.items?.length > 0 && (
                    <div className="space-y-4">
                      <div className="border rounded-lg overflow-hidden">
                        <div className="max-h-[200px] overflow-y-auto">
                          <Table>
                            <TableHeader className="sticky top-0 bg-background z-10">
                              <TableRow>
                                <TableHead>Libellé</TableHead>
                                <TableHead>Type</TableHead>
                                <TableHead className="text-right">Montant</TableHead>
                                <TableHead className="text-right">Montant refacturé</TableHead>
                                <TableHead className="text-right">Marge</TableHead>
                                {canEdit && <TableHead className="w-[70px]"></TableHead>}
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {refacturableCosts.items.map((cost) => (
                                <TableRow key={cost.id}>
                                  <TableCell className="font-medium">{cost.label}</TableCell>
                                  <TableCell>{cost.type}</TableCell>
                                  <TableCell className="text-right">{`€${cost.amount.toLocaleString()}`}</TableCell>
                                  <TableCell className="text-right">{`€${cost.amount_refacture.toLocaleString()}`}</TableCell>
                                  <TableCell className="text-right">{`€${(cost.amount_refacture - cost.amount).toLocaleString()}`}</TableCell>
                                  {canEdit && (
                                    <TableCell>
                                      <div className="flex items-center justify-end space-x-1">
                                        <Button 
                                          variant="ghost" 
                                          size="icon" 
                                          className="h-7 w-7"
                                          onClick={() => {
                                            setEditCost({
                                              id: cost.id,
                                              label: cost.label,
                                              type: cost.type as 'Sous-traitant' | 'Licences' | 'Autre',
                                              amount: cost.amount,
                                              amount_refacture: cost.amount_refacture
                                            });
                                            setOpenEditCostDialog(true);
                                          }}
                                        >
                                          <Pencil className="h-4 w-4 text-muted-foreground" />
                                        </Button>
                                        <Button 
                                          variant="ghost" 
                                          size="icon" 
                                          className="h-7 w-7"
                                          onClick={() => handleDeleteRefacturableCost(cost.id)}
                                        >
                                          <Trash2 className="h-4 w-4 text-destructive" />
                                        </Button>
                                      </div>
                                    </TableCell>
                                  )}
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="consultants" className="flex-1 pr-2">
              <div className="pb-16">
                <ConsultantsTab mission={mission} setFormData={setFormData} availableConsultants={availableConsultants} />
              </div>
            </TabsContent>

            <TabsContent value="profitability" className="pr-2">
              <div className="space-y-2 py-4">
                <Table className="text-sm">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[220px]">
                        <div className="flex items-center gap-1">
                          <span className="text-xs font-medium">Mois :</span>
                          <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                            <SelectTrigger className="w-[120px] h-8 text-xs">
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
                  <TableBody className="text-xs">
                    <TableRow>
                      <TableCell className="font-medium flex items-center gap-1 py-2">
                        Budget consultant
                        <Info className="h-3 w-3 text-muted-foreground" />
                      </TableCell>
                      <TableCell className="text-right py-2">
                        €{(calculateBudgetConsultant(profitabilityData, selectedMonth) || 0).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right py-2">
                        €{(calculateBudgetConsultant(profitabilityData, selectedMonth) || 0).toLocaleString()}
                      </TableCell>
                    </TableRow>

                    <TableRow>
                      <TableCell className="font-medium flex items-center gap-1 py-2">
                        Coûts consultant
                        <Info className="h-3 w-3 text-muted-foreground" />
                      </TableCell>
                      <TableCell className="text-right py-2">
                        €{(calculateConsultantCosts(profitabilityData, selectedMonth) || 0).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right py-2">
                        <ActualConsultantCost
                          consultants={profitabilityData}
                          month={selectedMonth}
                        />
                      </TableCell>
                    </TableRow>

                    <TableRow>
                      <TableCell className="font-medium flex items-center gap-1 py-2">
                        Rentabilité consultant
                        <Info className="h-3 w-3 text-muted-foreground" />
                      </TableCell>
                      <TableCell className="text-right py-2">
                        {(calculateConsultantProfitability(profitabilityData, selectedMonth) * 100).toFixed(0)}%
                      </TableCell>
                      <TableCell className="text-right py-2">
                        <ActualConsultantProfitability 
                          consultants={profitabilityData}
                          month={selectedMonth}
                        />
                      </TableCell>
                    </TableRow>

                    <TableRow>
                      <TableCell className="font-medium flex items-center gap-1 py-2">
                        Coûts outils, ads, prestas
                        <Info className="h-3 w-3 text-muted-foreground" />
                      </TableCell>
                      <TableCell className="text-right py-2">
                        {
                          `€${(refacturableCosts?.totalAmount || 0).toLocaleString()}`
                        }
                      </TableCell>
                      <TableCell className="text-right py-2">
                        {
                          `€${(refacturableCosts?.totalAmount || 0).toLocaleString()}`
                        }
                      </TableCell>
                    </TableRow>

                    <TableRow>
                      <TableCell className="font-medium flex items-center gap-1 py-2">
                        Montant refacturable
                        <Info className="h-3 w-3 text-muted-foreground" />
                      </TableCell>
                      <TableCell className="text-right py-2">
                        {
                          `€${(refacturableCosts?.totalRefactured || 0).toLocaleString()}`
                        }
                      </TableCell>
                      <TableCell className="text-right py-2">
                        {
                          `€${(refacturableCosts?.totalRefactured || 0).toLocaleString()}`
                        }
                      </TableCell>
                    </TableRow>

                    <TableRow>
                      <TableCell className="font-medium flex items-center gap-1 py-2">
                        Rentabilité refacturables
                        <Info className="h-3 w-3 text-muted-foreground" />
                      </TableCell>
                      <TableCell className="text-right py-2">
                        {
                          `€${((refacturableCosts?.totalRefactured || 0) - (refacturableCosts?.totalAmount || 0)).toLocaleString()}`
                        }
                      </TableCell>
                      <TableCell className="text-right py-2">
                        {
                          `€${((refacturableCosts?.totalRefactured || 0) - (refacturableCosts?.totalAmount || 0)).toLocaleString()}`
                        }
                      </TableCell>
                    </TableRow>

                    <TableRow>
                      <TableCell className="font-medium flex items-center gap-1 py-2">
                        Rentabilité nette
                        <Info className="h-3 w-3 text-muted-foreground" />
                      </TableCell>
                      <TableCell className="text-right py-2">
                        {
                          `€${(calculateConsultantProfitability(profitabilityData, selectedMonth) * calculateBudgetConsultant(profitabilityData, selectedMonth) + 
                             ((refacturableCosts?.totalRefactured || 0) - (refacturableCosts?.totalAmount || 0))).toLocaleString()}`
                        }
                      </TableCell>
                      <TableCell className="text-right py-2">
                        <ActualNetProfitability 
                          consultants={profitabilityData}
                          month={selectedMonth}
                        />
                      </TableCell>
                    </TableRow>

                    <TableRow>
                      <TableCell className="font-medium flex items-center gap-1 py-2">
                        Taux de rentabilité
                        <Info className="h-3 w-3 text-muted-foreground" />
                      </TableCell>
                      <TableCell className="text-right py-2">
                        {
                          (() => {
                            const consultantProfit = calculateConsultantProfitability(profitabilityData, selectedMonth) * calculateBudgetConsultant(profitabilityData, selectedMonth);
                            const refacturableProfit = (refacturableCosts?.totalRefactured || 0) - (refacturableCosts?.totalAmount || 0);
                            const totalRevenue = calculateBudgetConsultant(profitabilityData, selectedMonth) + (refacturableCosts?.totalRefactured || 0);
                            
                            if (totalRevenue <= 0) return "0%";
                            return `${Math.round((consultantProfit + refacturableProfit) / totalRevenue * 100)}%`;
                          })()
                        }
                      </TableCell>
                      <TableCell className="text-right py-2">
                        <ActualProfitabilityRate
                          consultants={profitabilityData}
                          month={selectedMonth}
                        />
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
            </TabsContent>

            <TabsContent value="expertises" className="flex-1 pr-2">
              <ScrollArea className="h-[calc(85vh-10rem)] pb-6">
                <MissionExpertiseEditor mission={mission} />
              </ScrollArea>
            </TabsContent>

            <TabsContent value="livrables" className="flex-1 pr-2">
              <ScrollArea className="h-[calc(85vh-10rem)] pb-6">
                {/* Bloc Ressources */}
                <RessourcesBloc missionId={mission.id} currentUserId={userProfile?.id} users={users} />
                {/* Encart REX existant (à garder sous le bloc ressources) */}
                {false && (
                  <div className="space-y-6 p-4 mb-16">
                    <div className="border rounded-lg p-4 space-y-4">
                      <h3 className="text-lg font-medium">Générateur de REX <span className="text-xs text-yellow-600 font-semibold ml-2">(Work In Progress)</span></h3>
                      
                      <div className="space-y-4">
                        {/* Zone pour télécharger des pièces jointes */}
                        <div className="space-y-2">
                          <Label className="text-sm font-medium">Pièces jointes</Label>
                          <div className="border-2 border-dashed rounded-lg p-4 text-center">
                            <input
                              type="file"
                              multiple
                              onChange={handleRexFileSelect}
                              className="hidden"
                              ref={rexFileInputRef}
                            />
                          <Button
                              type="button"
                              variant="outline"
                              onClick={() => rexFileInputRef.current?.click()}
                              className="mb-2"
                            >
                              <Paperclip className="h-4 w-4 mr-2" />
                              Ajouter des fichiers
                            </Button>
                            <p className="text-xs text-muted-foreground">
                              Ajoutez des documents pertinents pour enrichir la synthèse (présentations, documents, captures d'écran)
                            </p>
                            
                            {/* Liste des fichiers sélectionnés */}
                            {rexFiles.length > 0 && (
                              <div className="mt-4 space-y-2">
                                {rexFiles.map(file => (
                                  <div key={file.id} className="flex items-center justify-between bg-muted/50 rounded p-2 text-sm">
                                    <div className="flex items-center">
                                      <FileIcon className="h-4 w-4 mr-2 text-muted-foreground" />
                                      <span className="truncate max-w-[200px]">{file.file.name}</span>
                                    </div>
                                    <Button 
                                      variant="ghost" 
                                      size="icon" 
                                      onClick={() => handleRexFileRemove(file.id)} 
                                      className="h-6 w-6"
                                    >
                                      <X className="h-4 w-4 text-muted-foreground" />
                                    </Button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                        
                        {/* Zone pour le contexte additionnel */}
                        <div className="space-y-2">
                          <Label className="text-sm font-medium">Informations supplémentaires sur la mission</Label>
                          <Textarea 
                            placeholder="Ajoutez un contexte, des détails ou des précisions sur la mission qui aideront à générer une meilleure synthèse..." 
                            className="min-h-[100px]"
                            value={additionalContext}
                            onChange={(e) => setAdditionalContext(e.target.value)}
                          />
                          <p className="text-xs text-muted-foreground">
                            Décrivez les objectifs, les réalisations, les défis rencontrés et toute autre information pertinente.
                          </p>
                        </div>
                        
                        
                        {/* Bouton pour générer la synthèse */}
                        <Button 
                          onClick={handleSendToLlm} 
                          disabled={true}
                          className="w-full"
                        >
                          {isLlmLoading ? (
                            <>
                              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                              Génération en cours...
                            </>
                          ) : (
                            <>
                              <MessageSquare className="h-4 w-4 mr-2" />
                              Générer une synthèse
                            </>
                          )}
                        </Button>
                        
                        {/* Chat messages display area */}

                      </div>
                    </div>
                  </div>
                )}
              </ScrollArea>
            </TabsContent>
          </Tabs>
        </div>
      </DialogContent>
      
      {/* Dialog for creating a new refacturable cost */}
      <Dialog open={openNewCostDialog} onOpenChange={setOpenNewCostDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogTitle>Ajouter un coût refacturable</DialogTitle>
          <DialogDescription>
            Créez un nouveau coût refacturable pour cette mission
          </DialogDescription>
          
          <div className="grid gap-2 py-4">
            <div className="space-y-2">
              <Label htmlFor="cost-label">Libellé</Label>
              <Input
                id="cost-label"
                value={newCost.label}
                onChange={(e) => setNewCost(prev => ({ ...prev, label: e.target.value }))}
                placeholder="Nom du coût refacturable"
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="cost-type">Type</Label>
              <Select
                value={newCost.type}
                onValueChange={(value: 'Sous-traitant' | 'Licences' | 'Autre') => 
                  setNewCost(prev => ({ ...prev, type: value }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner un type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Sous-traitant">Sous-traitant</SelectItem>
                  <SelectItem value="Licences">Licences</SelectItem>
                  <SelectItem value="Autre">Autre</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="cost-amount">Montant (€)</Label>
                <Input
                  id="cost-amount"
                  type="number"
                  value={newCost.amount}
                  onChange={(e) => setNewCost(prev => ({ 
                    ...prev, 
                    amount: parseFloat(e.target.value) || 0 
                  }))}
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="cost-refactured">Montant refacturé (€)</Label>
                <Input
                  id="cost-refactured"
                  type="number"
                  value={newCost.amount_refacture}
                  onChange={(e) => setNewCost(prev => ({ 
                    ...prev, 
                    amount_refacture: parseFloat(e.target.value) || 0
                  }))}
                />
              </div>
            </div>
          </div>
          
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpenNewCostDialog(false)}>
              Annuler
            </Button>
            <Button onClick={handleCreateRefacturableCost}>
              Créer
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add the edit dialog after the new cost dialog */}
      <Dialog open={openEditCostDialog} onOpenChange={setOpenEditCostDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Modifier un coût refacturable</DialogTitle>
            <DialogDescription>
              Modifiez les détails du coût refacturable.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="edit-cost-label">Libellé</Label>
              <Input
                id="edit-cost-label"
                value={editCost.label}
                onChange={(e) => setEditCost(prev => ({ ...prev, label: e.target.value }))}
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="edit-cost-type">Type</Label>
              <Select value={editCost.type} onValueChange={(value: 'Sous-traitant' | 'Licences' | 'Autre') => {
                setEditCost(prev => ({ ...prev, type: value }));
              }}>
                <SelectTrigger id="edit-cost-type">
                  <SelectValue placeholder="Sélectionner un type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Sous-traitant">Sous-traitant</SelectItem>
                  <SelectItem value="Licences">Licences</SelectItem>
                  <SelectItem value="Autre">Autre</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-cost-amount">Montant (€)</Label>
                <Input
                  id="edit-cost-amount"
                  type="number"
                  value={editCost.amount}
                  onChange={(e) => setEditCost(prev => ({ 
                    ...prev, 
                    amount: parseFloat(e.target.value) || 0 
                  }))}
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="edit-cost-refactured">Montant refacturé (€)</Label>
                <Input
                  id="edit-cost-refactured"
                  type="number"
                  value={editCost.amount_refacture}
                  onChange={(e) => setEditCost(prev => ({ 
                    ...prev, 
                    amount_refacture: parseFloat(e.target.value) || 0
                  }))}
                />
              </div>
            </div>
          </div>
          
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpenEditCostDialog(false)}>
              Annuler
            </Button>
            <Button onClick={handleUpdateRefacturableCost}>
              Modifier
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}