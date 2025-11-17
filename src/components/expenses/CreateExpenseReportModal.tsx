import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";

const QUARTERS = [
  "Q4-2025", "Q3-2025", "Q2-2025", "Q1-2025",
  "Q4-2024", "Q3-2024", "Q2-2024", "Q1-2024"
];
const MONTHS = [
  "01-2025", "02-2025", "03-2025", "04-2025", "05-2025", "06-2025",
  "07-2025", "08-2025", "09-2025", "10-2025", "11-2025", "12-2025"
];

function getAvailableQuarters(today = new Date()) {
  const year = today.getFullYear();
  const month = today.getMonth(); // 0 = janvier
  const quarters = [`Q1-${year}`, `Q2-${year}`, `Q3-${year}`, `Q4-${year}`];
  if (month === 0) {
    quarters.unshift(`Q4-${year - 1}`);
  }
  return quarters;
}

export function CreateExpenseReportModal({ open, onClose, onSuccess }: {
  open: boolean;
  onClose: () => void;
  onSuccess?: (expenseReportId: string) => void;
}) {
  const { user } = useAuth();
  const quarters = React.useMemo(() => getAvailableQuarters(), []);
  const [type, setType] = useState("Trimestrielle");
  const [quarter, setQuarter] = useState(quarters[0]);
  const [month, setMonth] = useState(MONTHS[0]);
  const [date, setDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async () => {
    setLoading(true);
    setError(null);
    
    if (!user?.id) {
      setError("Utilisateur non connecté");
      setLoading(false);
      return;
    }

    try {
      // Vérifier si une note de frais existe déjà pour ce trimestre/année
      if (type === "Trimestrielle") {
        const { data: existingReports, error: checkError } = await supabase
          .from("expense_reports")
          .select("id, quarter, report_type, status")
          .eq("user_id", user.id)
          .eq("quarter", quarter)
          .limit(10); // Limiter pour éviter trop de résultats

        if (checkError) {
          console.error('Error checking existing reports:', checkError);
          throw checkError;
        }

        if (existingReports && existingReports.length > 0) {
          setError(`Une note de frais existe déjà pour le trimestre ${quarter}.`);
          setLoading(false);
          return;
        }
      }

      // Vérifier si une note de frais existe déjà pour ce mois/année
      if (type === "Mensuelle") {
        const { data: existingReports, error: checkError } = await supabase
          .from("expense_reports")
          .select("id, month, report_type, status")
          .eq("user_id", user.id)
          .eq("month", month)
          .limit(10); // Limiter pour éviter trop de résultats

        if (checkError) {
          console.error('Error checking existing reports:', checkError);
          throw checkError;
        }

        if (existingReports && existingReports.length > 0) {
          setError(`Une note de frais existe déjà pour le mois ${month}.`);
          setLoading(false);
          return;
        }
      }

      let payload: any = {
        user_id: user.id,
        report_type: type,
        status: "draft",
      };
      if (type === "Trimestrielle") payload.quarter = quarter;
      if (type === "Mensuelle") payload.month = month;
      if (type === "Exceptionnelle") payload.specific_date = date;

      const { data: newReport, error: insertError } = await supabase
        .from("expense_reports")
        .insert([payload])
        .select("id")
        .single();

      if (insertError) throw insertError;
      if (!newReport) throw new Error("Erreur lors de la création de la note de frais");

      onClose();
      if (onSuccess) onSuccess(newReport.id);
    } catch (e: any) {
      setError(e.message || "Erreur lors de la création");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Créer une nouvelle note de frais</DialogTitle>
          <DialogDescription>
            Sélectionnez le type de note de frais et remplissez les informations nécessaires.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <label className="font-semibold">Type de note de frais</label>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger>
                <SelectValue placeholder="Type de note de frais" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Trimestrielle">Trimestrielle</SelectItem>
                <SelectItem value="Mensuelle">Mensuelle</SelectItem>
                <SelectItem value="Exceptionnelle">Exceptionnelle</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {type === "Trimestrielle" && (
            <div>
              <label className="font-semibold">Trimestre</label>
              <Select value={quarter} onValueChange={setQuarter}>
                <SelectTrigger>
                  <SelectValue placeholder="Trimestre" />
                </SelectTrigger>
                <SelectContent>
                  {quarters.map(q => (
                    <SelectItem key={q} value={q}>{q}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {type === "Mensuelle" && (
            <div>
              <label className="font-semibold">Mois</label>
              <Select value={month} onValueChange={setMonth}>
                <SelectTrigger>
                  <SelectValue placeholder="Mois" />
                </SelectTrigger>
                <SelectContent>
                  {MONTHS.map(m => (
                    <SelectItem key={m} value={m}>{m}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {type === "Exceptionnelle" && (
            <div>
              <label className="font-semibold">Date</label>
              <input
                type="date"
                className="input"
                value={date}
                onChange={e => setDate(e.target.value)}
              />
            </div>
          )}
          {error && <div className="text-red-500 text-sm">{error}</div>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={loading}>Annuler</Button>
          <Button onClick={handleCreate} disabled={loading || (type === "Exceptionnelle" && !date)}>
            {loading ? "Création..." : "Créer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
} 