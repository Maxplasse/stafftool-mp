import React from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useAuth } from "@/hooks/useAuth";

const STATUS_OPTIONS = [
  { value: "all", label: "Tous les statuts" },
  { value: "soumis", label: "Soumis" },
  { value: "validé", label: "Validés" },
  { value: "a_corriger", label: "À corriger" },
];

export default function ValidatorExpensesView() {
  const { user } = useAuth();
  const [reports, setReports] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("soumis");
  const [quarter, setQuarter] = React.useState("all");
  const [quarters, setQuarters] = React.useState<string[]>([]);
  const [actionLoading, setActionLoading] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<{ [key: string]: string | null }>({});
  const [correctionModalOpen, setCorrectionModalOpen] = React.useState(false);
  const [correctionComment, setCorrectionComment] = React.useState("");
  const [correctionLoading, setCorrectionLoading] = React.useState(false);
  const [correctionError, setCorrectionError] = React.useState("");
  const [currentReportId, setCurrentReportId] = React.useState<string | null>(null);
  const navigate = useNavigate();

  React.useEffect(() => {
    const fetchReports = async () => {
      setLoading(true);
      let query = supabase
        .from("expense_reports")
        .select("*, profiles:profiles(full_name)")
        .order("created_at", { ascending: false });
      if (status !== "all") query = query.eq("status", status);
      if (quarter !== "all") query = query.eq("quarter", quarter);
      const { data, error } = await query;
      if (error) {
        setReports([]);
      } else {
        setReports(data || []);
      }
      setLoading(false);
    };
    fetchReports();
  }, [status, quarter]);

  React.useEffect(() => {
    // Récupérer tous les trimestres distincts
    const fetchQuarters = async () => {
      const { data, error } = await supabase
        .from("expense_reports")
        .select("quarter")
        .neq("quarter", null);
      if (!error && data) {
        const unique = Array.from(new Set(data.map((r: any) => r.quarter))).filter(Boolean);
        setQuarters(unique.sort().reverse());
      }
    };
    fetchQuarters();
  }, []);

  const filteredReports = reports.filter((report) => {
    if (report.status === "draft") return false;
    if (!search) return true;
    const name = report.profiles?.full_name || "Inconnu";
    return name.toLowerCase().includes(search.toLowerCase());
  });

  const handleValidateOrCorrect = async (reportId: string, newStatus: 'validé' | 'a_corriger', comment?: string) => {
    setActionLoading(reportId + newStatus);
    setActionError(prev => ({ ...prev, [reportId]: null }));
    try {
      await supabase
        .from('expense_reports')
        .update({ status: newStatus, updated_at: new Date().toISOString() })
        .eq('id', reportId);
      if (newStatus === 'a_corriger' && comment) {
        await supabase.from('expense_comments').insert({
          expense_report_id: reportId,
          comment: comment.trim(),
        });
      }
      // Rafraîchir la liste
      let query = supabase
        .from("expense_reports")
        .select("*, profiles:profiles(full_name)")
        .order("created_at", { ascending: false });
      if (status !== "all") query = query.eq("status", status);
      if (quarter !== "all") query = query.eq("quarter", quarter);
      const { data, error } = await query;
      if (error) {
        setReports([]);
      } else {
        setReports(data || []);
      }
    } catch (e: any) {
      setActionError(prev => ({ ...prev, [reportId]: e.message || 'Erreur inconnue' }));
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">Validation des Notes de Frais</h1>
      <div className="flex flex-col md:flex-row md:items-center gap-2 mb-4">
        <input
          type="text"
          placeholder="Rechercher par nom du consultant..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="border rounded px-3 py-2 w-full md:w-72"
        />
        <select
          value={status}
          onChange={e => setStatus(e.target.value)}
          className="border rounded px-3 py-2"
        >
          {STATUS_OPTIONS.map(opt => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
        <select
          value={quarter}
          onChange={e => setQuarter(e.target.value)}
          className="border rounded px-3 py-2"
        >
          <option value="all">Tous les trimestres</option>
          {quarters.map(q => (
            <option key={q} value={q}>{q}</option>
          ))}
        </select>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full border rounded-lg text-sm">
          <thead>
            <tr className="bg-gray-50 border-b">
              <th className="p-2 text-left">Consultant</th>
              <th className="p-2 text-left">Trimestre</th>
              <th className="p-2 text-left">Statut</th>
              <th className="p-2 text-left">Date de soumission</th>
              <th className="p-2 text-left">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="p-4 text-center">Chargement...</td></tr>
            ) : filteredReports.length === 0 ? (
              <tr><td colSpan={5} className="p-4 text-center text-muted-foreground">Aucune note de frais</td></tr>
            ) : filteredReports.map(report => (
              <tr key={report.id} className="border-b">
                <td className="p-2">{report.profiles?.full_name || "Inconnu"}</td>
                <td className="p-2">{report.quarter || "-"}</td>
                <td className="p-2">
                  <span className={`px-2 py-1 rounded-full text-xs text-white ${
                    report.status === "soumis" ? "bg-blue-500" :
                    report.status === "validé" ? "bg-green-500" :
                    report.status === "a_corriger" ? "bg-yellow-500" : "bg-gray-400"
                  }`}>
                    {report.status === 'a_corriger' ? 'à corriger' : report.status}
                  </span>
                </td>
                <td className="p-2">{report.created_at ? new Date(report.created_at).toLocaleDateString("fr-FR") : "-"}</td>
                <td className="p-2 flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => navigate(`/expenses/${report.id}`)}>Voir</Button>
                  {report.status === "soumis" && (
                    <>
                      <Button
                        size="sm"
                        className="bg-green-500 text-white"
                        disabled={actionLoading === report.id + 'validé'}
                        onClick={() => handleValidateOrCorrect(report.id, 'validé')}
                      >
                        {actionLoading === report.id + 'validé' ? 'Validation...' : 'Valider'}
                      </Button>
                      <Button
                        size="sm"
                        className="bg-yellow-500 text-white"
                        disabled={actionLoading === report.id + 'a_corriger'}
                        onClick={() => { setCurrentReportId(report.id); setCorrectionModalOpen(true); }}
                      >
                        {actionLoading === report.id + 'a_corriger' ? 'Envoi...' : 'A corriger'}
                      </Button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Dialog open={correctionModalOpen} onOpenChange={(open) => { setCorrectionModalOpen(open); setCorrectionError(""); if (!open) setCurrentReportId(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Demander une correction</DialogTitle>
            <DialogDescription>Expliquez à l'utilisateur ce qu'il doit corriger. Ce commentaire sera visible par le consultant.</DialogDescription>
          </DialogHeader>
          <textarea
            className="w-full border rounded p-2 min-h-[80px]"
            placeholder="Votre commentaire (obligatoire)"
            value={correctionComment}
            onChange={e => setCorrectionComment(e.target.value)}
            disabled={correctionLoading}
          />
          {correctionError && <div className="text-red-600 text-sm mt-1">{correctionError}</div>}
          <div className="flex justify-end gap-2 mt-4">
            <Button variant="outline" onClick={() => setCorrectionModalOpen(false)} disabled={correctionLoading}>Annuler</Button>
            <Button className="bg-yellow-500 text-white" disabled={correctionLoading} onClick={async () => {
              if (!correctionComment.trim()) {
                setCorrectionError("Le commentaire est obligatoire.");
                return;
              }
              setCorrectionLoading(true);
              setCorrectionError("");
              if (currentReportId) {
                await supabase.from('expense_reports').update({ status: 'a_corriger', updated_at: new Date().toISOString() }).eq('id', currentReportId);
                await supabase.from('expense_comments').insert({
                  expense_report_id: currentReportId,
                  user_id: user.id,
                  comment: correctionComment.trim(),
                });
                // Rafraîchir la liste
                let query = supabase
                  .from("expense_reports")
                  .select("*, profiles:profiles(full_name)")
                  .order("created_at", { ascending: false });
                if (status !== "all") query = query.eq("status", status);
                if (quarter !== "all") query = query.eq("quarter", quarter);
                const { data, error } = await query;
                if (error) {
                  setReports([]);
                } else {
                  setReports(data || []);
                }
              }
              setCorrectionLoading(false);
              setCorrectionModalOpen(false);
              setCorrectionComment("");
              setCurrentReportId(null);
            }}>
              Envoyer
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
} 