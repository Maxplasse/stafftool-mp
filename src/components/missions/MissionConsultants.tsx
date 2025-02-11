
import { useQuery } from "@tanstack/react-query";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { MultiSelect } from "@/components/ui/multi-select";
import { supabase } from "@/integrations/supabase/client";
import { UseFormReturn } from "react-hook-form";
import { MissionFormValues } from "./CreateMissionForm";

interface Props {
  form: UseFormReturn<MissionFormValues>;
}

export function MissionConsultants({ form }: Props) {
  const { data: consultants = [] } = useQuery({
    queryKey: ["consultants"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name")
        .order("full_name");
      if (error) throw error;
      return data;
    },
  });

  return (
    <FormField
      control={form.control}
      name="consultants"
      render={({ field }) => (
        <FormItem>
          <FormLabel>Consultants assignés</FormLabel>
          <FormControl>
            <MultiSelect
              options={consultants.map(c => ({
                label: c.full_name || c.id,
                value: c.id,
              }))}
              selected={field.value}
              onChange={field.onChange}
              placeholder="Sélectionner les consultants..."
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
