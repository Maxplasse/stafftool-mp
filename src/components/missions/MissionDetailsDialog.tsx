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
import { Info, DollarSign, Users, ChevronDown, ChevronRight, Plus, X, Trash2 } from "lucide-react";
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
}

interface Consultant {
  id: string;
  name: string;
  tjm: number;
  allocatedDays: number;
  monthlyDetails: {
    month: string;
    days: number;
  }[];
  email: string;
}

interface MonthAllocation {
  month: string; // Format: "YYYY-MM"
  days: number;
}

interface MissionConsultant {
  consultant: {
    id: string;
    full_name: string;
    avatar_url?: string;
    tjm: number;
  };
  allocations: MonthAllocation[];
}

interface ConsultantOption {
  id: string;
  full_name: string;
  tjm: number;
}

interface ProfileResponse {
  id: string;
  full_name: string;
  user_roles: { role: string }[];
}

const mockConsultants: Consultant[] = [
  {
    id: "1",
    name: "Alice Martin",
    tjm: 750,
    allocatedDays: 20,
    monthlyDetails: [
      { month: "Janvier 2024", days: 8 },
      { month: "Février 2024", days: 12 },
    ],
    email: "alice@example.com",
  },
  {
    id: "2",
    name: "Thomas Dubois",
    tjm: 800,
    allocatedDays: 15,
    monthlyDetails: [
      { month: "Janvier 2024", days: 7 },
      { month: "Février 2024", days: 8 },
    ],
    email: "thomas@example.com",
  },
];

type MissionStatus = "pipeline" | "signed" | "completed";

const MISSION_TYPES = [
  { value: "billable", label: "Refacturable" },
  { value: "internal", label: "Interne" }
];

export function MissionDetailsDialog({ 
  open, 
  onOpenChange,
  mission 
}: MissionDetailsDialogProps) {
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
  const [consultants, setConsultants] = useState<MissionConsultant[]>(mission.consultants || []);
  const [availableConsultants, setAvailableConsultants] = useState<Array<{
    id: string;
    full_name: string;
    tjm: number;
  }>>([]);
  const [popoverOpen, setPopoverOpen] = useState(false);

  const { data: consultantAllocations, refetch: refetchAllocations } = useQuery({
    queryKey: ['mission-consultants', mission.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('mission_consultants')
        .select(`
          id,
          consultant:profiles(id, email),
          monthly_days
        `)
        .eq('mission_id', mission.id);

      if (error) throw error;
      return data;
    }
  });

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
          user_roles (
            role
          )
        `)
        .order('full_name');
      
      console.log('Fetched data:', data);
      console.log('Error if any:', error);
      
      if (data) {
        const selectedIds = new Set(consultants.map(c => c.consultant.id));
        console.log('Currently selected consultant IDs:', selectedIds);
        
        const available = data.filter(c => !selectedIds.has(c.id))
          .map(c => ({
            id: c.id,
            full_name: c.full_name,
            tjm: 800 // Default TJM - you might want to store this somewhere else
          }));
        console.log('Available consultants after filtering:', available);
        
        setAvailableConsultants(available);
      }
    };

    fetchAllConsultants();
  }, [consultants]);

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

        setConsultants(groupedConsultants);
      }
    };

    fetchMissionConsultants();
  }, [mission.id]);

  const handleUpdate = async () => {
    try {
      const { error } = await supabase
        .from('missions')
        .update({
          ...formData,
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

      queryClient.invalidateQueries({ queryKey: ['missions'] });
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

  const calculateCA = (tjm: number, days: number) => {
    return tjm * days;
  };

  const handleAddMonth = (consultantId: string) => {
    setConsultants(current => current.map(c => {
      if (c.consultant.id === consultantId) {
        const lastMonth = c.allocations[c.allocations.length - 1]?.month || new Date().toISOString().slice(0, 7);
        const nextMonth = new Date(lastMonth + "-01");
        nextMonth.setMonth(nextMonth.getMonth() + 1);
        
        return {
          ...c,
          allocations: [...c.allocations, { month: nextMonth.toISOString().slice(0, 7), days: 0 }]
        };
      }
      return c;
    }));
  };

  const handleUpdateDays = (consultantId: string, month: string, days: number) => {
    setConsultants(current => current.map(c => {
      if (c.consultant.id === consultantId) {
        return {
          ...c,
          allocations: c.allocations.map(a => a.month === month ? { ...a, days } : a)
        };
      }
      return c;
    }));
  };

  const handleAddConsultant = (consultant: { id: string; full_name: string; tjm: number }) => {
    setConsultants(prev => [...prev, {
      consultant: {
        id: consultant.id,
        full_name: consultant.full_name,
        tjm: consultant.tjm
      },
      allocations: [{
        month: new Date().toISOString().slice(0, 7),
        days: 0
      }]
    }]);
  };

  const handleRemoveConsultant = (consultantId: string) => {
    setConsultants(prev => prev.filter(c => c.consultant.id !== consultantId));
  };

  const handleRemoveMonth = (consultantId: string, month: string) => {
    setConsultants(current => current.map(c => {
      if (c.consultant.id === consultantId) {
        return {
          ...c,
          allocations: c.allocations.filter(a => a.month !== month)
        };
      }
      return c;
    }));
  };

  const handleSaveConsultants = async () => {
    try {
      // Get existing consultants for this mission
      const { data: existingConsultants } = await supabase
        .from('mission_consultants')
        .select('consultant_id')
        .eq('mission_id', mission.id);

      const existingIds = new Set(existingConsultants?.map(c => c.consultant_id));
      const currentIds = new Set(consultants.map(c => c.consultant.id));

      // Delete consultants that were removed
      const consultantsToDelete = existingConsultants
        ?.filter(c => !currentIds.has(c.consultant_id));
      
      if (consultantsToDelete?.length) {
        await supabase
          .from('mission_consultants')
          .delete()
          .eq('mission_id', mission.id)
          .in('consultant_id', consultantsToDelete.map(c => c.consultant_id));
      }

      // Upsert all current consultants
      const consultantData = consultants.map(({ consultant, allocations }) => ({
        mission_id: mission.id,
        consultant_id: consultant.id,
        monthly_days: allocations,
        daily_rate: consultant.tjm,
        revenue: allocations.reduce((total, curr) => total + (curr.days * consultant.tjm), 0),
        validated: false
      }));

      if (consultantData.length > 0) {
        const { error } = await supabase
          .from('mission_consultants')
          .upsert(consultantData, {
            onConflict: 'mission_id,consultant_id'
          });

        if (error) throw error;
      }

      toast({
        title: "Mise à jour réussie",
        description: "Les consultants ont été mis à jour",
      });

      queryClient.invalidateQueries({ queryKey: ['missions'] });
      await refetchAllocations();
    } catch (error) {
      console.error('Error updating consultants:', error);
      toast({
        title: "Erreur",
        description: "Une erreur est survenue lors de la mise à jour des consultants",
        variant: "destructive",
      });
    }
  };

  const ConsultantsTab = ({ mission }) => {
    console.log('Mission in ConsultantsTab:', mission);
    
    const { data: missionConsultants, error } = useQuery({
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
            consultant:profiles (
              id,
              full_name,
              email
            )
          `)
          .eq('mission_id', mission.id);

        console.log('Mission consultants query result:', data);
        console.log('Query error if any:', error);
        return data;
      }
    });

    if (error) {
      console.error('Error fetching consultants:', error);
      return <div>Error loading consultants</div>;
    }

    return (
      <div className="space-y-4">
        <div className="rounded-lg border">
          <table className="w-full">
            <thead>
              <tr className="border-b">
                <th className="text-left p-4">Nom</th>
                <th className="text-left p-4">Email</th>
                <th className="text-right p-4">TJM</th>
              </tr>
            </thead>
            <tbody>
              {missionConsultants?.map((mc) => (
                <tr key={mc.id} className="border-b">
                  <td className="p-4">{mc.consultant?.full_name}</td>
                  <td className="p-4">{mc.consultant?.email}</td>
                  <td className="p-4 text-right">{mc.daily_rate}€</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogTitle className="text-2xl font-bold">
          {mission.label}
        </DialogTitle>
        <DialogDescription>
          Gérer les détails de la mission
        </DialogDescription>

        <div className="space-y-6">
          <Tabs defaultValue="general" className="space-y-4">
            <TabsList className="w-full grid grid-cols-3 bg-muted/50">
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
            </TabsList>

            <TabsContent value="general" className="space-y-6">
              <div className="border rounded-lg p-4 space-y-4">

                <div className="space-y-2">
                  <Label>Nom de la mission</Label>
                  <Input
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

              <Button onClick={handleUpdate} className="w-full" variant="default">
                Mettre à jour
              </Button>
            </TabsContent>

            <TabsContent value="financial">
              <div className="grid gap-4">
                <div className="space-y-2">
                  <Label>Budget consultant pipe (€)</Label>
                  <Input
                    type="number"
                    value={formData.pipeline_budget}
                    onChange={(e) => setFormData(prev => ({
                      ...prev,
                      pipeline_budget: e.target.valueAsNumber || 0
                    }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Budget consultant signé (€)</Label>
                  <Input
                    type="number"
                    value={formData.signed_budget}
                    onChange={(e) => setFormData(prev => ({
                      ...prev,
                      signed_budget: e.target.valueAsNumber || 0
                    }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Budget coûts refacturables (€)</Label>
                  <Input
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
                  <Input
                    type="number"
                    value={formData.total_budget}
                    onChange={(e) => setFormData(prev => ({
                      ...prev,
                      total_budget: e.target.valueAsNumber || 0
                    }))}
                  />
                </div>

                <Button
                  onClick={handleUpdate}
                  className="mt-4"
                >
                  Mettre à jour
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="consultants">
              <div className="border rounded-lg">
                <div className="p-4 border-b">
                  <Select
                    onValueChange={(value) => {
                      const consultant = availableConsultants.find(c => c.id === value);
                      if (!consultant) return;
                      
                      setConsultants(prev => [...prev, {
                        consultant: {
                          id: consultant.id,
                          full_name: consultant.full_name,
                          tjm: consultant.tjm
                        },
                        allocations: [{
                          month: new Date().toISOString().slice(0, 7),
                          days: 0
                        }]
                      }]);
                    }}
                  >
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

                {consultants.length === 0 ? (
                  <div className="p-4 text-center text-muted-foreground">
                    Aucun consultant assigné à cette mission
                  </div>
                ) : (
                  <div className="max-h-[400px] overflow-auto">
                    <Table>
                      <TableHeader className="sticky top-0 bg-white z-10">
                        <TableRow>
                          <TableHead style={{ width: '40%' }}>Consultant</TableHead>
                          <TableHead style={{ width: '15%' }} className="text-right">TJM</TableHead>
                          <TableHead style={{ width: '15%' }} className="text-right">Nb jours</TableHead>
                          <TableHead style={{ width: '20%' }} className="text-right">CA</TableHead>
                          <TableHead style={{ width: '10%' }}></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {consultants.map(({ consultant, allocations }) => (
                          <>
                            <TableRow key={consultant.id} className="cursor-pointer group">
                              <TableCell className="font-medium">
                                <div className="flex items-center gap-2" onClick={() => toggleRow(consultant.id)}>
                                  {expandedRows.includes(consultant.id) ? (
                                    <ChevronDown className="h-4 w-4" />
                                  ) : (
                                    <ChevronRight className="h-4 w-4" />
                                  )}
                                  {consultant.full_name}
                                </div>
                              </TableCell>
                              <TableCell className="text-right">{consultant.tjm}€</TableCell>
                              <TableCell className="text-right">{allocations.reduce((sum, a) => sum + a.days, 0)}</TableCell>
                              <TableCell className="text-right font-medium">
                                {calculateCA(consultant.tjm, allocations.reduce((total, a) => total + a.days, 0))}€
                              </TableCell>
                              <TableCell>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="opacity-0 group-hover:opacity-100 text-destructive hover:text-destructive"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRemoveConsultant(consultant.id);
                                  }}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </TableCell>
                            </TableRow>
                            {expandedRows.includes(consultant.id) && (
                              <>
                                {allocations
                                  .sort((a, b) => new Date(b.month).getTime() - new Date(a.month).getTime())
                                  .map(({ month, days }) => (
                                    <TableRow key={month} className="bg-muted/50">
                                      <TableCell className="pl-8" style={{ width: '40%' }}>
                                        <Select
                                          value={month}
                                          onValueChange={(newMonth) => {
                                            const updatedAllocations = allocations.map(a => 
                                              a.month === month ? { ...a, month: newMonth } : a
                                            );
                                            setConsultants(prev => prev.map(c => 
                                              c.consultant.id === consultant.id 
                                                ? { ...c, allocations: updatedAllocations }
                                                : c
                                            ));
                                          }}
                                        >
                                          <SelectTrigger className="w-[200px]">
                                            <SelectValue>
                                              {new Date(month + "-01").toLocaleDateString("fr", {
                                                month: "long",
                                                year: "numeric"
                                              })}
                                            </SelectValue>
                                          </SelectTrigger>
                                          <SelectContent>
                                            {Array.from({ length: 12 }, (_, i) => {
                                              const date = new Date();
                                              date.setMonth(date.getMonth() + i);
                                              return date.toISOString().slice(0, 7);
                                            }).map((m) => (
                                              <SelectItem key={m} value={m}>
                                                {new Date(m + "-01").toLocaleDateString("fr", {
                                                  month: "long",
                                                  year: "numeric"
                                                })}
                                              </SelectItem>
                                            ))}
                                          </SelectContent>
                                        </Select>
                                      </TableCell>
                                      <TableCell style={{ width: '15%' }} className="text-right">
                                        {consultant.tjm}€
                                      </TableCell>
                                      <TableCell style={{ width: '15%' }}>
                                        <div className="flex justify-end">
                                          <Input
                                            type="number"
                                            value={days}
                                            onChange={(e) => handleUpdateDays(
                                              consultant.id,
                                              month,
                                              parseInt(e.target.value) || 0
                                            )}
                                            className="w-20 text-right"
                                          />
                                        </div>
                                      </TableCell>
                                      <TableCell style={{ width: '20%' }} className="text-right">
                                        {calculateCA(consultant.tjm, days)}€
                                      </TableCell>
                                      <TableCell style={{ width: '10%' }}>
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          className="opacity-0 group-hover:opacity-100 text-destructive hover:text-destructive"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleRemoveMonth(consultant.id, month);
                                          }}
                                        >
                                          <Trash2 className="h-4 w-4" />
                                        </Button>
                                      </TableCell>
                                    </TableRow>
                                  ))}
                                <TableRow className="bg-muted/50">
                                  <TableCell colSpan={5} className="text-center">
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleAddMonth(consultant.id);
                                      }}
                                      className="w-full"
                                    >
                                      <Plus className="h-4 w-4 mr-2" />
                                      Ajouter un mois
                                    </Button>
                                  </TableCell>
                                </TableRow>
                              </>
                            )}
                          </>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
              <Button
                onClick={handleSaveConsultants}
                className="w-full mt-4"
              >
                Enregistrer les modifications
              </Button>
            </TabsContent>
          </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  );
}
