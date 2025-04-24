import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";

interface CloseMonthDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  year: number;
  month: number;
}

export function CloseMonthDialog({ open, onOpenChange, year, month }: CloseMonthDialogProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const handleClose = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("No session");

      const monthStr = `${year}-${String(month).padStart(2, '0')}`;
      
      // Try to use the get_cras_for_month function, but fall back to direct query if it fails
      let cras;
      let fetchError;
      
      try {
        // Try to get CRAs using the RPC function
        const result = await supabase
          .rpc('get_cras_for_month', {
            user_id_param: session.user.id,
            month_str_param: monthStr
          });
          
        cras = result.data;
        fetchError = result.error;
      } catch (error) {
        console.error('RPC function error:', error);
        fetchError = {message: 'RPC function failed'};
      }
      
      // If the function call failed, fall back to direct query
      if (fetchError) {
        console.log('Falling back to direct query method');
        // Use a direct query with jsonb_object_keys to find CRAs with days in this month
        const result = await supabase
          .from('cra')
          .select('id, user_id, status')
          .eq('user_id', session.user.id)
          .neq('status', 'soumis')
          .neq('status', 'valide')
          .filter('days_values', 'cs', `{"${monthStr}`);
        
        cras = result.data;
        fetchError = result.error;
      }

      if (fetchError) throw fetchError;

      if (!cras?.length) {
        toast({
          title: "Aucun CRA à clôturer",
          description: "Aucun CRA n'a été trouvé pour ce mois.",
          variant: "destructive",
        });
        onOpenChange(false);
        return;
      }

      // Update all found CRAs
      const { error: updateError } = await supabase
        .from('cra')
        .update({ status: 'soumis' })
        .in('id', cras.map(cra => cra.id));

      if (updateError) throw updateError;

      toast({
        title: "Mois clôturé",
        description: `Vos CRAs ont été soumis avec succès.`,
      });

      // Force immediate UI update
      queryClient.setQueryData(['month-status', monthStr], 'soumis');
      queryClient.invalidateQueries({ queryKey: ['activities'] });
      
      onOpenChange(false);
    } catch (error) {
      console.error('Error closing month:', error);
      toast({
        title: "Erreur",
        description: "Impossible de clôturer le mois.",
        variant: "destructive",
      });
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Es-tu sûr de vouloir clôturer le mois ?</DialogTitle>
          <DialogDescription>
            Cette action changera le statut de tous les CRA du mois en "soumis".
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button onClick={handleClose}>
            Oui, clôturer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
} 