import * as React from "react";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { UseFormReturn } from "react-hook-form";
import { MissionFormValues } from "./CreateMissionForm";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  form: UseFormReturn<MissionFormValues>;
}

interface Profile {
  id: string;
  full_name: string;
}

export function MissionClientManager({ form }: Props) {
  const missionType = form.watch('type');
  
  // UI states
  const [clientOpen, setClientOpen] = React.useState(false);
  const [managerOpen, setManagerOpen] = React.useState(false);
  const [responsableOpen, setResponsableOpen] = React.useState(false);
  
  // Search states
  const [clientSearch, setClientSearch] = React.useState("");
  const [managerSearch, setManagerSearch] = React.useState("");
  const [responsableSearch, setResponsableSearch] = React.useState("");
  
  // Refs for dropdown containers
  const clientDropdownRef = React.useRef<HTMLDivElement>(null);
  const managerDropdownRef = React.useRef<HTMLDivElement>(null);
  const responsableDropdownRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (missionType === 'internal') {
      form.setValue('client_id', null);
    }
  }, [missionType, form]);

  // Event listener for clicks outside the dropdowns
  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (clientDropdownRef.current && !clientDropdownRef.current.contains(event.target as Node)) {
        setClientOpen(false);
      }
      if (managerDropdownRef.current && !managerDropdownRef.current.contains(event.target as Node)) {
        setManagerOpen(false);
      }
      if (responsableDropdownRef.current && !responsableDropdownRef.current.contains(event.target as Node)) {
        setResponsableOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // First, fetch all profiles
  const { data: roleUsers = [], isLoading: isRolesLoading } = useQuery({
    queryKey: ["profiles"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select(`
          id,
          full_name
        `)
        .order('full_name');
      
      if (error) throw error;
      return data || [];
    },
  });

  // Then, fetch clients separately
  const { data: clients = [], isLoading: isClientsLoading } = useQuery({
    queryKey: ["clients"],
    queryFn: async () => {
      const { data, error } = await supabase.from("clients").select("*");
      if (error) throw error;
      return data || [];
    },
  });

  // Update the profiles memo to use all profiles
  const profiles = React.useMemo<Profile[]>(() => 
    roleUsers.map(profile => ({
      id: profile.id,
      full_name: profile.full_name || 'Utilisateur sans nom'
    })),
    [roleUsers]
  );
  
  // Filter functions
  const filteredClients = React.useMemo(() => {
    if (!clientSearch.trim()) return clients;
    return clients.filter(client => 
      client.name.toLowerCase().includes(clientSearch.toLowerCase())
    );
  }, [clients, clientSearch]);

  const filteredManagers = React.useMemo(() => {
    if (!managerSearch.trim()) return profiles;
    return profiles.filter(profile => 
      profile.full_name.toLowerCase().includes(managerSearch.toLowerCase())
    );
  }, [profiles, managerSearch]);

  const filteredResponsables = React.useMemo(() => {
    if (!responsableSearch.trim()) return profiles;
    return profiles.filter(profile => 
      profile.full_name.toLowerCase().includes(responsableSearch.toLowerCase())
    );
  }, [profiles, responsableSearch]);

  // Show loading state if either query is loading
  if (isRolesLoading || isClientsLoading) {
    return <div>Chargement...</div>;
  }

  return (
    <>
      {missionType === 'billable' && (
        <FormField
          control={form.control}
          name="client_id"
          render={({ field }) => (
            <FormItem className="flex flex-col">
              <FormLabel>Client</FormLabel>
              <div className="relative" ref={clientDropdownRef}>
                <Button
                  type="button"
                  variant="outline"
                  role="combobox"
                  className="w-full justify-between"
                  onClick={() => setClientOpen(!clientOpen)}
                >
                  {field.value
                    ? clients.find((client) => client.id === field.value)?.name
                    : "Sélectionner un client"}
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
                
                {clientOpen && (
                  <div className="absolute z-50 mt-1 w-full rounded-md border border-gray-200 bg-white shadow-lg">
                    <div className="p-2">
                      <Input
                        placeholder="Rechercher un client..."
                        value={clientSearch}
                        onChange={(e) => setClientSearch(e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        className="border-gray-300"
                      />
                    </div>
                    <div className="max-h-60 overflow-auto p-1">
                      {filteredClients.length === 0 ? (
                        <div className="py-2 px-2 text-sm text-gray-500">
                          Aucun client trouvé
                        </div>
                      ) : (
                        filteredClients.map((client) => (
                          <div
                            key={client.id}
                            className={cn(
                              "flex cursor-pointer items-center rounded-md px-2 py-1.5 text-sm",
                              "hover:bg-gray-100",
                              field.value === client.id && "bg-gray-100"
                            )}
                            onClick={() => {
                              form.setValue("client_id", client.id);
                              setClientSearch("");
                              setClientOpen(false);
                            }}
                          >
                            <Check
                              className={cn(
                                "mr-2 h-4 w-4",
                                field.value === client.id ? "opacity-100" : "opacity-0"
                              )}
                            />
                            {client.name}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
      )}

      <FormField
        control={form.control}
        name="manager_id"
        render={({ field }) => (
          <FormItem className="flex flex-col">
            <FormLabel>Manager</FormLabel>
            <div className="relative" ref={managerDropdownRef}>
              <Button
                type="button"
                variant="outline"
                role="combobox"
                className="w-full justify-between border-2"
                onClick={() => setManagerOpen(!managerOpen)}
              >
                {field.value
                  ? profiles.find((profile) => profile.id === field.value)?.full_name
                  : "Sélectionner un manager..."}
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
                        Aucun manager trouvé
                      </div>
                    ) : (
                      filteredManagers.map((profile) => (
                        <div
                          key={profile.id}
                          className={cn(
                            "flex cursor-pointer items-center rounded-md px-2 py-1.5 text-sm",
                            "hover:bg-gray-100",
                            field.value === profile.id && "bg-gray-100"
                          )}
                          onClick={() => {
                            form.setValue("manager_id", profile.id);
                            setManagerSearch("");
                            setManagerOpen(false);
                          }}
                        >
                          <Check
                            className={cn(
                              "mr-2 h-4 w-4",
                              field.value === profile.id ? "opacity-100" : "opacity-0"
                            )}
                          />
                          {profile.full_name}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="responsable_id"
        render={({ field }) => (
          <FormItem className="flex flex-col">
            <FormLabel>Responsable</FormLabel>
            <div className="relative" ref={responsableDropdownRef}>
              <Button
                type="button"
                variant="outline"
                role="combobox"
                className="w-full justify-between border-2"
                onClick={() => setResponsableOpen(!responsableOpen)}
              >
                {field.value
                  ? profiles.find((profile) => profile.id === field.value)?.full_name
                  : "Sélectionner un responsable..."}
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
                        Aucun responsable trouvé
                      </div>
                    ) : (
                      filteredResponsables.map((profile) => (
                        <div
                          key={profile.id}
                          className={cn(
                            "flex cursor-pointer items-center rounded-md px-2 py-1.5 text-sm",
                            "hover:bg-gray-100",
                            field.value === profile.id && "bg-gray-100"
                          )}
                          onClick={() => {
                            form.setValue("responsable_id", profile.id);
                            setResponsableSearch("");
                            setResponsableOpen(false);
                          }}
                        >
                          <Check
                            className={cn(
                              "mr-2 h-4 w-4",
                              field.value === profile.id ? "opacity-100" : "opacity-0"
                            )}
                          />
                          {profile.full_name}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}
