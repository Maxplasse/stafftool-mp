
import { useQuery } from "@tanstack/react-query";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { MultiSelect } from "@/components/ui/multi-select";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { UseFormReturn } from "react-hook-form";
import { MissionFormValues } from "./CreateMissionForm";

interface Props {
  form: UseFormReturn<MissionFormValues>;
}

export function MissionConsultants({ form }: Props) {
  const { data: consultants = [], isLoading } = useQuery({
    queryKey: ["consultants"],
    queryFn: async () => {
      console.log("🔍 Fetching consultants...");
      
      const { data, error } = await supabase
        .from("profiles")
        .select(`
          id,
          full_name,
          user_roles!inner (
            role
          )
        `)
        .eq('user_roles.role', 'consultant');
      
      console.log("📊 Consultants data:", data);
      if (error) {
        console.error("❌ Error fetching consultants:", error);
        throw error;
      }

      return data || [];
    },
  });

  const selectedConsultants = form.watch('consultants');

  return (
    <div className="space-y-4">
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
                isLoading={isLoading}
                emptyMessage="Aucun consultant trouvé."
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {selectedConsultants?.map((consultantId) => (
        <div key={consultantId} className="grid grid-cols-2 gap-4 p-4 border rounded-lg">
          <div>
            <FormLabel>
              {consultants.find(c => c.id === consultantId)?.full_name}
            </FormLabel>
          </div>
          <FormField
            control={form.control}
            name={`consultant_days.${consultantId}`}
            render={({ field }) => (
              <FormItem>
                <FormControl>
                  <Input
                    type="number"
                    placeholder="Nombre de jours"
                    {...field}
                    onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      ))}
    </div>
  );
}
