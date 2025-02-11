import * as React from "react";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MultiSelect } from "@/components/ui/multi-select";
import { UseFormReturn } from "react-hook-form";
import { MissionFormValues } from "./CreateMissionForm";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

interface Props {
  form: UseFormReturn<MissionFormValues>;
}

export function MissionClientManager({ form }: Props) {
  // Test query to fetch all users who are either consultants or managers
  const { data: users = [], isLoading } = useQuery({
    queryKey: ["users-test"],
    queryFn: async () => {
      console.log("Testing user roles query...");
      const { data, error } = await supabase
        .from("user_roles")
        .select(`
          user_id,
          role,
          profiles!user_roles_user_id_fkey (
            id,
            full_name,
            email
          )
        `)
        .in("role", ["consultant", "manager"]);

      console.log("Test query result:", data);
      if (error) {
        console.error("Query error:", error);
        throw error;
      }
      return data || [];
    },
  });

  const { data: clients = [] } = useQuery({
    queryKey: ["clients"],
    queryFn: async () => {
      const { data, error } = await supabase.from("clients").select("*");
      if (error) throw error;
      return data || [];
    },
  });

  const { data: managers = [] } = useQuery({
    queryKey: ["managers"],
    queryFn: async () => {
      console.log("Fetching managers...");
      const { data, error } = await supabase
        .from("user_roles")
        .select(`
          user_id,
          profiles!user_roles_user_id_fkey (
            id,
            full_name
          )
        `)
        .eq("role", "manager");
      
      console.log("Managers data:", data);
      if (error) throw error;
      return (data || []).map(m => ({
        id: m.user_id,
        full_name: m.profiles?.full_name || 'Utilisateur sans nom'
      }));
    },
  });

  const { data: consultants = [], isLoading: isLoadingConsultants } = useQuery({
    queryKey: ["consultants"],
    queryFn: async () => {
      console.log("Fetching consultants...");
      const { data, error } = await supabase
        .from("user_roles")
        .select(`
          user_id,
          profiles!user_roles_user_id_fkey (
            id,
            full_name
          )
        `)
        .eq("role", "consultant");
      
      console.log("Consultants data:", data);
      if (error) throw error;
      return (data || []).map(c => ({
        id: c.user_id,
        full_name: c.profiles?.full_name || 'Utilisateur sans nom'
      }));
    },
  });

  return (
    <>
      <FormField
        control={form.control}
        name="client_id"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Client</FormLabel>
            <Select onValueChange={field.onChange} value={field.value || ""}>
              <FormControl>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner un client" />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {clients.map((client) => (
                  <SelectItem key={client.id} value={client.id}>
                    {client.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="manager_id"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Responsable</FormLabel>
            <Select onValueChange={field.onChange} value={field.value || ""}>
              <FormControl>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner un responsable" />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {managers.map((manager) => (
                  <SelectItem key={manager.id} value={manager.id}>
                    {manager.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="consultants"
        render={({ field }) => {
          const selectedValues = field.value || [];
          const options = consultants.map(c => ({
            label: c.full_name,
            value: c.id,
          }));

          return (
            <FormItem>
              <FormLabel>Consultants assignés</FormLabel>
              <FormControl>
                <MultiSelect
                  options={options}
                  selected={selectedValues}
                  onChange={(values) => field.onChange(values)}
                  placeholder="Sélectionner les consultants..."
                  isLoading={isLoadingConsultants}
                  emptyMessage="Aucun consultant trouvé."
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          );
        }}
      />
      <div>
        <pre>{JSON.stringify(users, null, 2)}</pre>
      </div>
    </>
  );
}
