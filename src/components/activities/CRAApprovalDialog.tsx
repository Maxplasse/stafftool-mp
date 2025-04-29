import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { useNotifications } from "@/contexts/NotificationContext";

interface CRAApprovalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileId?: string;
  month?: string;
  status?: string;
}

interface CRA {
  id: string;
  days_values: Record<string, number>;
  status: string;
  missions?: {
    label?: string;
  };
}

export function CRAApprovalDialog({ 
  open, 
  onOpenChange, 
  profileId,
  month,
  status 
}: CRAApprovalDialogProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { refreshNotifications } = useNotifications();

  // Get profile details
  const { data: profile } = useQuery({
    queryKey: ['profile', profileId],
    queryFn: async () => {
      if (!profileId) return null;
      const { data, error } = await supabase
        .from('profiles')
        .select('full_name')
        .eq('id', profileId)
        .single();
      
      if (error) throw error;
      return data;
    },
    enabled: !!profileId
  });

  // Get CRAs for this month
  const { data: cras } = useQuery<CRA[]>({
    queryKey: ['profile-cras', profileId, month],
    queryFn: async () => {
      if (!profileId || !month) return [];
      const { data, error } = await supabase
        .from('cra')
        .select(`
          id,
          days_values,
          status,
          missions:missions(label)
        `)
        .eq('user_id', profileId)
        .filter('days_values::text', 'ilike', `%${month?.slice(0, -3)}%`);
      
      if (error) throw error;
      return data as CRA[];
    },
    enabled: !!profileId && !!month
  });

  const handleValidate = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("No session");

      if (!cras?.length) {
        toast({
          title: "Aucun CRA à valider",
          description: "Aucun CRA n'a été trouvé pour ce mois.",
          variant: "destructive",
        });
        return;
      }

      // Update all found CRAs
      const { error: updateError } = await supabase
        .from('cra')
        .update({ status: 'valide' })
        .in('id', cras.map(cra => cra.id));

      if (updateError) throw updateError;

      toast({
        title: "CRAs validés",
        description: `${cras.length} CRA(s) ont été validés avec succès.`,
      });

      await queryClient.invalidateQueries({ queryKey: ['cras-status'] });
      // Refresh notification counts
      await refreshNotifications();
      onOpenChange(false);
    } catch (error) {
      console.error('Error validating CRAs:', error);
      toast({
        title: "Erreur",
        description: "Impossible de valider les CRAs.",
        variant: "destructive",
      });
    }
  };

  const handleReject = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("No session");

      if (!cras?.length) {
        toast({
          title: "Aucun CRA à refuser",
          description: "Aucun CRA n'a été trouvé pour ce mois.",
          variant: "destructive",
        });
        return;
      }

      // Update all found CRAs to 'en_cours' status
      const { error: updateError } = await supabase
        .from('cra')
        .update({ status: 'en_cours' })
        .in('id', cras.map(cra => cra.id));

      if (updateError) throw updateError;

      toast({
        title: "CRAs refusés",
        description: `${cras.length} CRA(s) ont été refusés et peuvent être modifiés.`,
      });

      await queryClient.invalidateQueries({ queryKey: ['cras-status'] });
      // Refresh notification counts
      await refreshNotifications();
      onOpenChange(false);
    } catch (error) {
      console.error('Error rejecting CRAs:', error);
      toast({
        title: "Erreur",
        description: "Impossible de refuser les CRAs.",
        variant: "destructive",
      });
    }
  };

  const formatMonth = (monthStr?: string) => {
    if (!monthStr) return '';
    const date = new Date(monthStr);
    return format(date, 'MMMM yyyy', { locale: fr });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>CRAs de {profile?.full_name}</DialogTitle>
          <DialogDescription>
            {formatMonth(month)}
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4">
          {cras?.map(cra => (
            <div key={cra.id} className="p-4 border rounded-lg">
              <h3 className="font-medium">{cra.missions?.label || 'Mission sans nom'}</h3>
              <p className="text-sm text-muted-foreground">
                {Object.keys(cra.days_values || {}).length} jours déclarés
              </p>
              <p className="text-sm">Status: {cra.status}</p>
            </div>
          ))}
        </div>
        
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Fermer
          </Button>
          {status === 'soumis' && (
            <>
              <Button variant="destructive" onClick={handleReject}>
                Refuser
              </Button>
              <Button onClick={handleValidate}>
                Valider
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
} 