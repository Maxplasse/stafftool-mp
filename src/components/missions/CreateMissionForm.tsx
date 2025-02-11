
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

const monthlyDaysSchema = z.object({
  month: z.string(),
  days: z.number(),
});

const formSchema = z.object({
  label: z.string().min(1, "Le libellé est requis"),
  client_id: z.string().uuid("Le client est requis"),
  manager_id: z.string().uuid("Le responsable est requis"),
  type: z.enum(["internal", "billable"], {
    required_error: "Le type est requis",
  }),
  status: z.enum(["pipeline", "signed", "completed"], {
    required_error: "Le statut est requis",
  }),
  start_date: z.string().min(1, "La date de début est requise"),
  end_date: z.string().min(1, "La date de fin est requise"),
  consultants: z.array(z.string().uuid()).default([]),
  consultant_days: z.record(z.string(), z.array(monthlyDaysSchema)).default({}),
});

export type MissionFormValues = z.infer<typeof formSchema>;

interface Props {
  onSuccess: (() => void) | null;
  onClose: () => void;
  mission?: any;
}

export function CreateMissionForm({ onSuccess, onClose, mission }: Props) {
  const queryClient = useQueryClient();
  
  const form = useForm<MissionFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      label: mission?.label || "",
      client_id: mission?.client_id || "",
      manager_id: mission?.manager_id || "",
      type: mission?.type || "billable",
      status: mission?.status || "pipeline",
      start_date: mission?.start_date || "",
      end_date: mission?.end_date || "",
      consultants: mission?.mission_consultants?.map((mc: any) => mc.consultant_id) || [],
      consultant_days: mission?.mission_consultants?.reduce((acc: any, mc: any) => ({
        ...acc,
        [mc.consultant_id]: mc.monthly_days || []
      }), {}) || {},
    },
  });

  async function onSubmit(values: MissionFormValues) {
    if (mission) {
      // Update existing mission
      const { error: missionError } = await supabase
        .from("missions")
        .update({
          label: values.label,
          client_id: values.client_id,
          manager_id: values.manager_id,
          type: values.type,
          status: values.status,
          start_date: values.start_date,
          end_date: values.end_date,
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
        const consultantInserts = values.consultants.map(consultant_id => ({
          mission_id: mission.id,
          consultant_id,
          monthly_days: values.consultant_days[consultant_id] || []
        }));

        const { error: consultantsError } = await supabase
          .from("mission_consultants")
          .insert(consultantInserts);
        
        if (consultantsError) throw consultantsError;
      }
    } else {
      // Create new mission
      const { data: newMission, error: missionError } = await supabase
        .from("missions")
        .insert({
          label: values.label,
          client_id: values.client_id,
          manager_id: values.manager_id,
          type: values.type,
          status: values.status,
          start_date: values.start_date,
          end_date: values.end_date,
        })
        .select()
        .single();
      
      if (missionError) throw missionError;

      // Insert consultants for new mission
      if (values.consultants.length > 0) {
        const consultantInserts = values.consultants.map(consultant_id => ({
          mission_id: newMission.id,
          consultant_id,
          monthly_days: values.consultant_days[consultant_id] || []
        }));

        const { error: consultantsError } = await supabase
          .from("mission_consultants")
          .insert(consultantInserts);
        
        if (consultantsError) throw consultantsError;
      }
    }
    
    // Invalider le cache pour forcer le rechargement des données
    await queryClient.invalidateQueries({ queryKey: ["missions"] });
    
    if (onSuccess) onSuccess();
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 pt-4">
        <MissionBasicInfo form={form} />
        <MissionClientManager form={form} />
        <MissionTypeStatus form={form} />
        <MissionDates form={form} />
        <MissionConsultants form={form} />

        <div className="flex justify-end gap-4 pt-4">
          <Button type="button" variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit">
            {mission ? "Mettre à jour" : "Créer"} la mission
          </Button>
        </div>
      </form>
    </Form>
  );
}
