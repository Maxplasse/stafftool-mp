
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";

interface MissionDetailsDialogProps {
  mission: any;
  isOpen: boolean;
  onClose: () => void;
}

export function MissionDetailsDialog({ mission, isOpen, onClose }: MissionDetailsDialogProps) {
  const [financialData, setFinancialData] = useState({
    pipeline_budget: mission?.pipeline_budget || 0,
    signed_budget: mission?.signed_budget || 0,
    margin_revenue: mission?.margin_revenue || 0,
    total_budget: mission?.total_budget || 0,
  });
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const handleFinancialUpdate = async () => {
    try {
      const { error } = await supabase
        .from('missions')
        .update({
          pipeline_budget: parseFloat(financialData.pipeline_budget.toString()),
          signed_budget: parseFloat(financialData.signed_budget.toString()),
          margin_revenue: parseFloat(financialData.margin_revenue.toString()),
          total_budget: parseFloat(financialData.total_budget.toString()),
        })
        .eq('id', mission.id);

      if (error) throw error;

      toast({
        title: "Mise à jour réussie",
        description: "Les informations financières ont été mises à jour",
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

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[600px] h-[80vh]">
        <Tabs defaultValue="general" className="h-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="general">Informations générales</TabsTrigger>
            <TabsTrigger value="financial">Informations financières</TabsTrigger>
          </TabsList>

          <ScrollArea className="h-[calc(100%-3rem)] mt-4">
            <TabsContent value="general" className="space-y-4">
              <div className="grid gap-4">
                <div>
                  <Label>Mission</Label>
                  <div className="text-lg font-medium">{mission?.label}</div>
                </div>
                <div>
                  <Label>Client</Label>
                  <div className="text-lg">{mission?.clients?.name}</div>
                </div>
                <div>
                  <Label>Type</Label>
                  <div className="text-lg">
                    {mission?.type === 'internal' ? 'Interne' : 'Refacturable'}
                  </div>
                </div>
                <div>
                  <Label>Statut</Label>
                  <div className="text-lg">
                    {mission?.status === 'pipeline' ? 'Pipe' : 
                     mission?.status === 'signed' ? 'Signée' : 'Terminée'}
                  </div>
                </div>
                <div>
                  <Label>Consultants assignés</Label>
                  <div className="text-lg">
                    {mission?.mission_consultants
                      ?.map((mc: any) => mc.profiles?.full_name)
                      .join(', ')}
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="financial" className="space-y-6">
              <div className="grid gap-4">
                <div className="space-y-2">
                  <Label>Budget consultant pipe (€)</Label>
                  <Input
                    type="number"
                    value={financialData.pipeline_budget}
                    onChange={(e) => setFinancialData(prev => ({
                      ...prev,
                      pipeline_budget: e.target.valueAsNumber || 0
                    }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Budget consultant signé (€)</Label>
                  <Input
                    type="number"
                    value={financialData.signed_budget}
                    onChange={(e) => setFinancialData(prev => ({
                      ...prev,
                      signed_budget: e.target.valueAsNumber || 0
                    }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Budget coûts refacturables (€)</Label>
                  <Input
                    type="number"
                    value={financialData.margin_revenue}
                    onChange={(e) => setFinancialData(prev => ({
                      ...prev,
                      margin_revenue: e.target.valueAsNumber || 0
                    }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Budget Total (€)</Label>
                  <Input
                    type="number"
                    value={financialData.total_budget}
                    onChange={(e) => setFinancialData(prev => ({
                      ...prev,
                      total_budget: e.target.valueAsNumber || 0
                    }))}
                  />
                </div>

                <button
                  onClick={handleFinancialUpdate}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 h-10 px-4 py-2 rounded-md transition-colors"
                >
                  Mettre à jour
                </button>
              </div>
            </TabsContent>
          </ScrollArea>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
