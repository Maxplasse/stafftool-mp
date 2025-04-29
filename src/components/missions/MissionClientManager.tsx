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
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { AddClientDialog } from "./AddClientDialog";
import { useState, useRef, useEffect, useMemo } from "react";

interface Props {
  form: UseFormReturn<MissionFormValues>;
}

interface Profile {
  id: string;
  full_name: string;
}

interface Client {
  id: string;
  name: string;
}

// New ProfileDropdown component
interface ProfileDropdownProps {
  name: string;
  label: string;
  value: string | null;
  profiles: Profile[];
  onChange: (value: string) => void;
  placeholder: string;
  searchPlaceholder: string;
  emptyMessage: string;
}

function ProfileDropdown({
  name,
  label,
  value,
  profiles,
  onChange,
  placeholder,
  searchPlaceholder,
  emptyMessage,
}: ProfileDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Handle click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // Filter profiles based on search
  const filteredProfiles = useMemo(() => {
    return profiles.filter((profile) =>
      profile.full_name.toLowerCase().includes(searchValue.toLowerCase())
    );
  }, [profiles, searchValue]);

  return (
    <FormField
      name={name}
      render={({ field }) => (
        <FormItem className="flex flex-col">
          <FormLabel>{label}</FormLabel>
          <div className="relative" ref={dropdownRef}>
            <Button
              type="button"
              variant="outline"
              role="combobox"
              className="w-full justify-between border-2"
              onClick={() => setIsOpen(!isOpen)}
            >
              {value
                ? profiles.find((profile) => profile.id === value)?.full_name
                : placeholder}
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
            
            {isOpen && (
              <div className="absolute z-50 mt-1 w-full rounded-md border border-gray-200 bg-white shadow-lg">
                <div className="p-2">
                  <Input
                    placeholder={searchPlaceholder}
                    value={searchValue}
                    onChange={(e) => setSearchValue(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    className="border-gray-300"
                  />
                </div>
                <div className="max-h-60 overflow-auto p-1">
                  {filteredProfiles.length === 0 ? (
                    <div className="py-2 px-2 text-sm text-gray-500">
                      {emptyMessage}
                    </div>
                  ) : (
                    filteredProfiles.map((profile) => (
                      <div
                        key={profile.id}
                        className={cn(
                          "flex cursor-pointer items-center rounded-md px-2 py-1.5 text-sm",
                          "hover:bg-gray-100",
                          value === profile.id && "bg-gray-100"
                        )}
                        onClick={() => {
                          onChange(profile.id);
                          setSearchValue("");
                          setIsOpen(false);
                        }}
                      >
                        <Check
                          className={cn(
                            "mr-2 h-4 w-4",
                            value === profile.id ? "opacity-100" : "opacity-0"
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
  );
}

export function MissionClientManager({ form }: Props) {
  const missionType = form.watch('type');
  
  // UI states
  const [clientOpen, setClientOpen] = React.useState(false);
  const [managerOpen, setManagerOpen] = React.useState(false);
  const [responsableOpen, setResponsableOpen] = React.useState(false);
  const [addClientOpen, setAddClientOpen] = React.useState(false);
  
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

  // Handle new client creation
  const handleClientCreated = (clientId: string, clientName: string) => {
    // Set the newly created client as the selected one
    form.setValue("client_id", clientId);
  };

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
        <div className="flex gap-2">
          <div className="flex-1">
            <ProfileDropdown
              name="client_id"
              label="Client"
              value={form.watch("client_id")}
              profiles={clients.map(client => ({ id: client.id, full_name: client.name }))}
              onChange={(value) => form.setValue("client_id", value)}
              placeholder="Sélectionner un client..."
              searchPlaceholder="Rechercher un client..."
              emptyMessage="Aucun client trouvé"
            />
          </div>
          <div className="flex items-end mb-[2px]">
            <Button
              type="button" 
              variant="outline"
              className="px-3 h-10"
              onClick={() => setAddClientOpen(true)}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      <div className="flex gap-4">
        <div className="flex-1">
          <ProfileDropdown
            name="manager_id"
            label="Manager"
            value={form.watch("manager_id")}
            profiles={profiles}
            onChange={(value) => form.setValue("manager_id", value)}
            placeholder="Sélectionner un manager..."
            searchPlaceholder="Rechercher un manager..."
            emptyMessage="Aucun manager trouvé"
          />
        </div>

        <div className="flex-1">
          <ProfileDropdown
            name="responsable_id"
            label="Responsable"
            value={form.watch("responsable_id")}
            profiles={profiles}
            onChange={(value) => form.setValue("responsable_id", value)}
            placeholder="Sélectionner un responsable..."
            searchPlaceholder="Rechercher un responsable..."
            emptyMessage="Aucun responsable trouvé"
          />
        </div>
      </div>

      {/* AddClientDialog component */}
      <AddClientDialog 
        open={addClientOpen} 
        onOpenChange={setAddClientOpen} 
        onClientCreated={handleClientCreated}
      />
    </>
  );
}
