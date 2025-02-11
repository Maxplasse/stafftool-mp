
import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";

interface ActivityDialogProps {
  isOpen: boolean;
  onClose: () => void;
  selectedDates: Date[];
  missions: any[];
  onActivityAdded: () => void;
}

export function ActivityDialog({
  isOpen,
  onClose,
  selectedDates,
  missions,
  onActivityAdded,
}: ActivityDialogProps) {
  const [selectedMission, setSelectedMission] = React.useState<string>("");
  const [duration, setDuration] = React.useState<string>("1");
  const { toast } = useToast();

  const handleSubmit = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("No session");

      const mission = missions.find(m => m.id === selectedMission);
      if (!mission) throw new Error("Mission not found");

      // Get user's daily rates
      const { data: userProfile } = await supabase
        .from("profiles")
        .select("daily_rate, internal_daily_rate")
        .eq("id", session.user.id)
        .single();

      if (!userProfile) throw new Error("User profile not found");

      const dayDuration = parseFloat(duration);
      const firstDate = selectedDates[0];
      const monthDate = new Date(firstDate.getFullYear(), firstDate.getMonth(), 1);

      // Check if CRA exists for this month and mission
      const { data: existingCra } = await supabase
        .from("cra")
        .select("*")
        .eq("user_id", session.user.id)
        .eq("mission_id", selectedMission)
        .eq("month", monthDate.toISOString().split("T")[0])
        .single();

      if (existingCra) {
        // Update existing CRA
        const { error: updateError } = await supabase
          .from("cra")
          .update({
            days_count: existingCra.days_count + (selectedDates.length * dayDuration),
            days_list: [...existingCra.days_list, ...selectedDates.map(d => d.toISOString().split("T")[0])],
            revenue: existingCra.revenue + (selectedDates.length * dayDuration * (userProfile.daily_rate || 0)),
            cost: existingCra.cost + (selectedDates.length * dayDuration * (userProfile.internal_daily_rate || 0))
          })
          .eq("id", existingCra.id);

        if (updateError) throw updateError;
      } else {
        // Create new CRA
        const { error: insertError } = await supabase
          .from("cra")
          .insert({
            user_id: session.user.id,
            mission_id: selectedMission,
            date: selectedDates[0].toISOString().split("T")[0],
            duration: dayDuration,
            month: monthDate.toISOString().split("T")[0],
            year: monthDate.getFullYear(),
            days_count: selectedDates.length * dayDuration,
            days_list: selectedDates.map(d => d.toISOString().split("T")[0]),
            revenue: selectedDates.length * dayDuration * (userProfile.daily_rate || 0),
            cost: selectedDates.length * dayDuration * (userProfile.internal_daily_rate || 0),
            status: 'en_cours'
          });

        if (insertError) throw insertError;
      }

      toast({
        title: "Activité ajoutée avec succès",
        description: `${selectedDates.length} jour(s) ajouté(s)`,
      });

      onActivityAdded();
      onClose();
    } catch (error) {
      console.error("Error adding activity:", error);
      toast({
        title: "Erreur",
        description: "Une erreur est survenue lors de l'ajout de l'activité",
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Déclare ton activité</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="space-y-2">
            <Label>Mission</Label>
            <Select
              value={selectedMission}
              onValueChange={setSelectedMission}
            >
              <SelectTrigger>
                <SelectValue placeholder="Sélectionner une mission" />
              </SelectTrigger>
              <SelectContent>
                {missions.map((mission) => (
                  <SelectItem key={mission.id} value={mission.id}>
                    {mission.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Durée</Label>
            <Select value={duration} onValueChange={setDuration}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0.5">0.5 jour</SelectItem>
                <SelectItem value="1">1 jour</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="text-sm text-muted-foreground">
            {selectedDates.length} jour(s) sélectionné(s)
          </div>

          <button
            onClick={handleSubmit}
            disabled={!selectedMission}
            className="bg-primary text-primary-foreground hover:bg-primary/90 h-10 px-4 py-2 rounded-md transition-colors disabled:opacity-50"
          >
            Valider
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
