import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Form } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { MissionBasicInfo } from "./MissionBasicInfo";
import { MissionClientManager } from "./MissionClientManager";
import { MissionTypeStatus } from "./MissionTypeStatus";
import { MissionDates } from "./MissionDates";
import { MissionConsultants } from "./MissionConsultants";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ui/use-toast";
import { 
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter
} from "@/components/ui/dialog";
import { useEffect } from "react";

const monthlyDaysSchema = z.object({
  month: z.string(),
  days: z.number(),
});

const formSchema = z.object({
  label: z.string().min(1, "Le libellé est requis"),
  type: z.enum(["internal", "billable"], {
    required_error: "Le type est requis",
  }),
  client_id: z.string().uuid("Le client est requis").optional().nullable(),
  manager_id: z.string().uuid("Le manager est requis"),
  responsable_id: z.string().uuid("Le responsable est requis").optional().nullable(),
  status: z.enum(["pipeline", "signed", "completed"], {
    required_error: "Le statut est requis",
  }),
  start_date: z.string().min(1, "La date de début est requise"),
  end_date: z.string().min(1, "La date de fin est requise"),
  consultants: z.array(z.string().uuid()).default([]),
  consultant_days: z.record(z.string(), z.array(monthlyDaysSchema)).default({}),
  consultant_tjm: z.record(z.string(), z.number()).default({}),
}).superRefine((data, ctx) => {
  if (data.type === 'billable' && !data.client_id) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Le client est requis pour une mission refacturable",
      path: ["client_id"],
    });
  }
});

export type MissionFormValues = z.infer<typeof formSchema>;

interface Props {
  onSuccess: (() => void) | null;
  onClose: () => void;
  mission?: any;
  open: boolean;
}

interface MissionConsultant {
  consultant_id: string;
  monthly_days?: any[];
}

interface Mission {
  id: string;
  label: string;
  client_id: string;
  manager_id: string;
  type: 'internal' | 'billable';
  status: 'pipeline' | 'signed' | 'completed';
  start_date: string;
  end_date: string;
  mission_consultants?: MissionConsultant[];
}

// Helper function to calculate revenue
const calculateRevenue = (days: any[], tjm: number) => {
  return days.reduce((sum, month) => sum + (month.days || 0), 0) * tjm;
};

function generateMonthOptions() {
  const currentYear = new Date().getFullYear();
  const months = [
    'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
    'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'
  ];
  
  const options = [];
  
  // Current year months
  months.forEach((month, index) => {
    options.push({
      label: `${month} ${currentYear}`,
      value: `${currentYear}-${String(index + 1).padStart(2, '0')}`
    });
  });
  
  // Next year months
  months.forEach((month, index) => {
    options.push({
      label: `${month} ${currentYear + 1}`,
      value: `${currentYear + 1}-${String(index + 1).padStart(2, '0')}`
    });
  });
  
  return options;
}

export function CreateMissionForm({ onSuccess, onClose, mission, open }: Props) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  const form = useForm<MissionFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      label: mission?.label || "",
      type: mission?.type || "billable",
      client_id: mission?.client_id || null,
      manager_id: mission?.manager_id || "",
      responsable_id: mission?.responsable_id || null,
      status: mission?.status || "pipeline",
      start_date: mission?.start_date || "",
      end_date: mission?.end_date || "",
      consultants: Array.isArray(mission?.mission_consultants) 
        ? mission.mission_consultants
            .filter((mc: MissionConsultant) => mc?.consultant_id)
            .map((mc: MissionConsultant) => mc.consultant_id)
        : [],
      consultant_days: mission?.mission_consultants?.reduce((acc: any, mc: any) => ({
        ...acc,
        [mc.consultant_id]: mc.monthly_days || []
      }), {}) || {},
      consultant_tjm: mission?.mission_consultants?.reduce((acc: any, mc: any) => ({
        ...acc,
        [mc.consultant_id]: mc.daily_rate || 0
      }), {}) || {},
    },
    mode: "onSubmit", // Only validate on form submission
  });

  // Reset form when dialog is opened with no mission (creation mode)
  useEffect(() => {
    if (open && !mission) {
      form.reset({
        label: "",
        type: "billable",
        client_id: null,
        manager_id: "",
        responsable_id: null,
        status: "pipeline",
        start_date: "",
        end_date: "",
        consultants: [],
        consultant_days: {},
        consultant_tjm: {},
      });
      form.clearErrors();
    }
  }, [open, mission, form]);

  // Watch client_id changes to clear validation errors when a client is selected
  useEffect(() => {
    const subscription = form.watch((value, { name }) => {
      // Clear errors for any field that gets filled
      if (name && value[name]) {
        form.clearErrors(name);
      }
      
      // Special case for client_id when type is billable
      if (name === 'client_id' && value.client_id && value.type === 'billable') {
        form.clearErrors('client_id');
      }
      
      // For specific fields we know have validation
      if (name === 'manager_id' && value.manager_id) {
        form.clearErrors('manager_id');
      }
      
      if (name === 'responsable_id' && value.responsable_id) {
        form.clearErrors('responsable_id');
      }
      
      if (name === 'start_date' && value.start_date) {
        form.clearErrors('start_date');
      }
      
      if (name === 'end_date' && value.end_date) {
        form.clearErrors('end_date');
      }
      
      if (name === 'label' && value.label) {
        form.clearErrors('label');
      }
    });
    return () => subscription.unsubscribe();
  }, [form]);

  async function onSubmit(values: MissionFormValues) {
    console.log("Form submitted with values:", values);

    try {
      // Calculate total budget based on consultants' days and TJM
      const totalBudget = values.consultants.reduce((sum, consultantId) => {
        const days = values.consultant_days[consultantId] || [];
        const tjm = values.consultant_tjm[consultantId] || 0;
        return sum + calculateRevenue(days, tjm);
      }, 0);

      // Set the budget values based on mission status
      let pipelineBudget = 0;
      let signedBudget = 0;

      if (values.status === 'pipeline') {
        pipelineBudget = totalBudget;
      } else if (values.status === 'signed' || values.status === 'completed') {
        signedBudget = totalBudget;
      }

      if (mission) {
        // Update existing mission
        const { error: missionError } = await supabase
          .from("missions")
          .update({
            label: values.label,
            client_id: values.type === 'internal' ? null : values.client_id,
            manager_id: values.manager_id,
            responsable_id: values.responsable_id,
            type: values.type,
            status: values.status,
            start_date: values.start_date,
            end_date: values.end_date,
            pipeline_budget: pipelineBudget,
            signed_budget: signedBudget,
            total_budget: totalBudget
          })
          .eq('id', mission.id);
        
        if (missionError) throw missionError;

        // Delete existing consultants
        const { error: deleteError } = await supabase
          .from("mission_consultants")
          .delete()
          .eq('mission_id', mission.id);
        
        if (deleteError) throw deleteError;

        // Insert new consultants with their monthly days
        if (values.consultants.length > 0) {
          const consultantInserts = values.consultants.map(consultant_id => {
            const revenue = calculateRevenue(
              values.consultant_days[consultant_id] || [], 
              values.consultant_tjm[consultant_id] || 0
            );
            
            // Extract year from start_date
            const year = values.start_date ? new Date(values.start_date).getFullYear() : new Date().getFullYear();
            
            return {
              mission_id: mission.id,
              consultant_id,
              monthly_days: values.consultant_days[consultant_id] || [],
              daily_rate: values.consultant_tjm[consultant_id] || 0,
              revenue: revenue,
              year: year,
              status: values.status
            };
          });

          const { error: consultantsError } = await supabase
            .from("mission_consultants")
            .insert(consultantInserts);
          
          if (consultantsError) throw consultantsError;
        }
      } else {
        // Create new mission
        console.log("Creating new mission with data:", {
          label: values.label,
          client_id: values.type === 'internal' ? null : values.client_id,
          manager_id: values.manager_id,
          responsable_id: values.responsable_id,
          type: values.type,
          status: values.status,
          start_date: values.start_date,
          end_date: values.end_date,
          pipeline_budget: pipelineBudget,
          signed_budget: signedBudget,
          total_budget: totalBudget
        });

        const { data: newMission, error: missionError } = await supabase
          .from("missions")
          .insert({
            label: values.label,
            client_id: values.type === 'internal' ? null : values.client_id,
            manager_id: values.manager_id,
            responsable_id: values.responsable_id,
            type: values.type,
            status: values.status,
            start_date: values.start_date,
            end_date: values.end_date,
            pipeline_budget: pipelineBudget,
            signed_budget: signedBudget,
            total_budget: totalBudget
          })
          .select()
          .single();
        
        if (missionError) {
          console.error("Error creating mission:", missionError);
          throw missionError;
        }

        console.log("Mission created:", newMission);

        // Insert consultants for new mission
        if (values.consultants.length > 0) {
          const consultantInserts = values.consultants.map(consultant_id => {
            const revenue = calculateRevenue(
              values.consultant_days[consultant_id] || [], 
              values.consultant_tjm[consultant_id] || 0
            );
            
            // Extract year from start_date
            const year = values.start_date ? new Date(values.start_date).getFullYear() : new Date().getFullYear();
            
            return {
              mission_id: newMission.id,
              consultant_id,
              monthly_days: values.consultant_days[consultant_id] || [],
              daily_rate: values.consultant_tjm[consultant_id] || 0,
              revenue: revenue,
              year: year,
              status: values.status
            };
          });

          const { error: consultantsError } = await supabase
            .from("mission_consultants")
            .insert(consultantInserts);
          
          if (consultantsError) {
            console.error("Error inserting consultants:", consultantsError);
            throw consultantsError;
          }
        }
      }
      
      await queryClient.invalidateQueries({ queryKey: ["missions"] });
      
      toast({
        title: "Succès",
        description: mission ? "Mission mise à jour" : "Mission créée avec succès",
      });

      if (onSuccess) onSuccess();
    } catch (error) {
      console.error('Error submitting form:', error);
      toast({
        title: "Erreur",
        description: "Une erreur est survenue lors de la création de la mission",
        variant: "destructive",
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{mission ? "Modifier la mission" : "Créer une nouvelle mission"}</DialogTitle>
        </DialogHeader>
        
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <MissionBasicInfo form={form} />
            <MissionTypeStatus form={form} />
            <MissionClientManager form={form} />
            <MissionDates form={form} />
            
            {/* Only show consultants section if both dates are filled */}
            {form.watch('start_date') && form.watch('end_date') && (
              <MissionConsultants form={form} />
            )}

            <DialogFooter className="pt-4">
              <Button type="button" variant="outline" onClick={onClose}>
                Annuler
              </Button>
              <Button type="submit">
                {mission ? "Mettre à jour" : "Créer"} la mission
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}