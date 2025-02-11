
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
import { useQueryClient } from "@tanstack/react-query";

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
});

export type MissionFormValues = z.infer<typeof formSchema>;

interface Props {
  onSuccess: (() => void) | null;
}

export function CreateMissionForm({ onSuccess }: Props) {
  const queryClient = useQueryClient();
  
  const form = useForm<MissionFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      label: "",
      client_id: "",
      manager_id: "",
      type: "billable",
      status: "pipeline",
      start_date: "",
      end_date: "",
    },
  });

  async function onSubmit(values: MissionFormValues) {
    const { error } = await supabase.from("missions").insert({
      label: values.label,
      client_id: values.client_id,
      manager_id: values.manager_id,
      type: values.type,
      status: values.status,
      start_date: values.start_date,
      end_date: values.end_date,
    });
    
    if (error) throw error;
    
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

        <Button type="submit" className="w-full">
          Créer la mission
        </Button>
      </form>
    </Form>
  );
}
