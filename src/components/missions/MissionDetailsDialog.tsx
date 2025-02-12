import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Info, DollarSign, Users, ChevronDown, ChevronRight } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface MissionDetailsDialogProps {
  mission: {
    id: string;
    label: string;
    name: string;
    client: string;
    type: string;
    status: string;
    pipeline_budget: number;
    signed_budget: number;
    margin_revenue: number;
    total_budget: number;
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
  },
];

export function MissionDetailsDialog({ 
  open, 
  onOpenChange,
  mission 
}: MissionDetailsDialogProps) {
  const [formData, setFormData] = useState({
    label: mission?.label || "",
    name: mission?.name || "",
    client: mission?.client || "",
    type: mission?.type || "",
    status: mission?.status || "",
    pipeline_budget: mission?.pipeline_budget || 0,
    signed_budget: mission?.signed_budget || 0,
    margin_revenue: mission?.margin_revenue || 0,
    total_budget: mission?.total_budget || 0,
  });
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [expandedRows, setExpandedRows] = useState<string[]>([]);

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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <div className="space-y-6">
          <h2 className="text-2xl font-bold">
            {mission.label}
          </h2>

          <Tabs defaultValue="general">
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
                    value={formData.name}
                    onChange={(e) => setFormData(prev => ({
                      ...prev,
                      name: e.target.value
                    }))}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Label</Label>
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
                  <Input
                    value={formData.client}
                    onChange={(e) => setFormData(prev => ({
                      ...prev,
                      client: e.target.value
                    }))}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Type</Label>
                  <Input
                    value={formData.type}
                    onChange={(e) => setFormData(prev => ({
                      ...prev,
                      type: e.target.value
                    }))}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Statut</Label>
                  <Input
                    value={formData.status}
                    onChange={(e) => setFormData(prev => ({
                      ...prev,
                      status: e.target.value
                    }))}
                  />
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
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[200px]">Consultant</TableHead>
                      <TableHead className="text-right">TJM</TableHead>
                      <TableHead className="text-right">Nb jours</TableHead>
                      <TableHead className="text-right">CA</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {mockConsultants.map((consultant) => (
                      <>
                        <TableRow 
                          key={consultant.id}
                          className="cursor-pointer"
                          onClick={() => toggleRow(consultant.id)}
                        >
                          <TableCell className="font-medium">
                            <div className="flex items-center gap-2">
                              {expandedRows.includes(consultant.id) ? (
                                <ChevronDown className="h-4 w-4" />
                              ) : (
                                <ChevronRight className="h-4 w-4" />
                              )}
                              {consultant.name}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">{consultant.tjm}€</TableCell>
                          <TableCell className="text-right">{consultant.allocatedDays}</TableCell>
                          <TableCell className="text-right font-medium">
                            {calculateCA(consultant.tjm, consultant.allocatedDays)}€
                          </TableCell>
                        </TableRow>
                        {expandedRows.includes(consultant.id) && (
                          <>
                            {consultant.monthlyDetails.map((detail, index) => (
                              <TableRow key={`${consultant.id}-${index}`} className="bg-muted/50">
                                <TableCell className="pl-8">{detail.month}</TableCell>
                                <TableCell className="text-right">{consultant.tjm}€</TableCell>
                                <TableCell className="text-right">{detail.days}</TableCell>
                                <TableCell className="text-right">
                                  {calculateCA(consultant.tjm, detail.days)}€
                                </TableCell>
                              </TableRow>
                            ))}
                          </>
                        )}
                      </>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  );
}
