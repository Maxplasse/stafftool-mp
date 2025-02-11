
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

      // Create CRA entries for each selected date
      const promises = selectedDates.map(async (date) => {
        const { error } = await supabase.from("cra").insert({
          user_id: session.user.id,
          mission_id: selectedMission,
          date: date.toISOString().split("T")[0],
          duration: parseFloat(duration),
        });

        if (error) throw error;
      });

      await Promise.all(promises);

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
