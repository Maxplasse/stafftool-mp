import React from "react";
import { Button } from "@/components/ui/button";
import { Upload, FileText, ArrowLeft, Pencil, MessageCircle } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import * as XLSX from "xlsx";
import JSZip from "jszip";

export default function ExpenseDetail() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useAuth();
  const [expenseReport, setExpenseReport] = React.useState<any>(null);
  const [expenseLines, setExpenseLines] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [importModalOpen, setImportModalOpen] = React.useState(false);
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = React.useState<any | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [editingLine, setEditingLine] = React.useState<any | null>(null);
  const [editModalOpen, setEditModalOpen] = React.useState(false);
  const [profile, setProfile] = React.useState<any>(null);
  const [profileLoading, setProfileLoading] = React.useState(true);
  const [commentModalOpen, setCommentModalOpen] = React.useState(false);
  const [commentLineId, setCommentLineId] = React.useState<string | null>(null);
  const [comments, setComments] = React.useState<any[]>([]);
  const [newComment, setNewComment] = React.useState("");
  const [commentLoading, setCommentLoading] = React.useState(false);
  const [validatorComment, setValidatorComment] = React.useState<any>(null);
  const [correctionModalOpen, setCorrectionModalOpen] = React.useState(false);
  const [correctionComment, setCorrectionComment] = React.useState("");
  const [correctionLoading, setCorrectionLoading] = React.useState(false);
  const [correctionError, setCorrectionError] = React.useState("");
  const [correctionComments, setCorrectionComments] = React.useState<any[]>([]);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  const [deleteSuccess, setDeleteSuccess] = React.useState<string | null>(null);

  // URLs de l'Edge Function
  const SUPABASE_FUNCTION_URL =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
      ? "https://czwuvdzigpqotktwygji.supabase.co/functions/v1/clever-endpoint"
      : "https://fflrtslsujuweggxylbd.supabase.co/functions/v1/process-receipt";

  const fetchExpenseData = async () => {
    if (!id || !user?.id) return;
    setLoading(true);
    try {
      let query = supabase
        .from("expense_reports")
        .select("*")
        .eq("id", id);
      if (profile?.role !== "validateur" && profile?.role !== "admin") {
        query = query.eq("user_id", user.id);
      }
      const { data: report, error: reportError } = await query.single();
      if (reportError) {
        console.error('Error fetching expense report:', reportError);
        return;
      }
      setExpenseReport(report);

      // Récupérer les lignes de frais
      const { data: lines, error: linesError } = await supabase
        .from("expense_lines")
        .select("*")
        .eq("expense_report_id", id)
        .order("date", { ascending: false });

      if (linesError) {
        console.error('Error fetching expense lines:', linesError);
        return;
      }

      setExpenseLines(lines || []);
    } catch (error) {
      console.error('Error fetching expense data:', error);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    if (profile) {
      fetchExpenseData();
    }
  }, [id, user, profile]);

  React.useEffect(() => {
    const fetchProfile = async () => {
      if (!user?.id) return;
      setProfileLoading(true);
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, role")
        .eq("id", user.id)
        .single();
      setProfile(data);
      setProfileLoading(false);
    };
    fetchProfile();
  }, [user]);

  React.useEffect(() => {
    const fetchValidatorComment = async () => {
      if (!id) return;
      // On récupère le dernier commentaire d'un validateur lié à la note de frais
      const { data, error } = await supabase
        .from("expense_comments")
        .select("*, profiles:profiles(full_name, role)")
        .eq("expense_report_id", id)
        .order("created_at", { ascending: false })
        .limit(10); // on limite pour éviter trop de data
      if (data) {
        // On prend le plus récent dont le profil est validateur
        const found = data.find((c: any) => c.profiles?.role === 'validateur');
        setValidatorComment(found || null);
      }
    };
    fetchValidatorComment();
  }, [id]);

  React.useEffect(() => {
    const fetchCorrectionComments = async () => {
      if (!id) return;
      // Récupère tous les commentaires pour cette note de frais
      const { data, error } = await supabase
        .from("expense_comments")
        .select("*, profiles:profiles(full_name, role)")
        .eq("expense_report_id", id)
        .order("created_at", { ascending: false });
      if (data) {
        setCorrectionComments(data);
      }
    };
    fetchCorrectionComments();
  }, [id]);

  // Fonctions d'upload (similaires à Expenses.tsx)
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    setAnalysisResult(null);
    const file = e.target.files?.[0];
    if (!file) return;
    
    const allowedTypes = ["application/pdf", "image/jpeg", "image/png", "image/jpg", "image/gif", "image/webp"];
    
    if (!allowedTypes.includes(file.type)) {
      setUploadError("Format non supporté. Formats acceptés : PDF, JPG, JPEG, PNG, GIF, WebP");
      return;
    }
    
    setSelectedFile(file);
  };

  async function uploadReceiptToSupabase(file: File, userId: string) {
    const filePath = `receipts/${userId}/${Date.now()}-${file.name}`;
    const { error } = await supabase.storage
      .from('receipts')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false,
      });
    if (error) throw error;
    const { data: publicUrlData } = supabase.storage.from('receipts').getPublicUrl(filePath);
    return publicUrlData.publicUrl;
  }

  async function processReceipt(fileUrl: string, fileName: string) {
    const { data: { session } } = await supabase.auth.getSession();
    
    const response = await fetch(SUPABASE_FUNCTION_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session?.access_token}`,
      },
      body: JSON.stringify({ fileUrl, fileName }),
    });

    const responseText = await response.text();

    if (!response.ok) {
      throw new Error(`Server error: ${response.status} - ${responseText}`);
    }

    const result = JSON.parse(responseText);
    if (!result.success) {
      throw new Error(result.error || 'Erreur inconnue lors du traitement');
    }
    return result.data;
  }

  async function createExpenseLine(analysisData: any, receiptUrl: string, fileName: string) {
    if (!user?.id || !id) {
      console.error('Missing user.id or id:', { userId: user?.id, expenseReportId: id });
      return;
    }
    
    try {
      // Vérifier que l'expense_report existe
      const { data: reportCheck, error: reportError } = await supabase
        .from("expense_reports")
        .select("id")
        .eq("id", id)
        .single();

      if (reportError || !reportCheck) {
        console.error('Expense report not found:', reportError);
        throw new Error('Note de frais introuvable');
      }

      const metadata = {
        originalCurrency: analysisData.originalCurrency || 'EUR',
        exchangeRate: analysisData.exchangeRate || 1,
        originalAmounts: analysisData.originalAmounts || null,
        isPdfAnalysis: analysisData.isPdfAnalysis || false,
        isImageAnalysis: analysisData.isImageAnalysis || false,
        fileName: fileName,
        analysisTimestamp: new Date().toISOString(),
        guests: analysisData.guests || null,
        mealContext: analysisData.mealContext || null,
      };

      // Gestion TVA restaurant
      let taxValue = analysisData.tax || 0;
      if (["restaurant", "repas"].includes(analysisData.category?.toLowerCase())) {
        if (analysisData.mealContext === "solo") {
          taxValue = 0;
        }
        // sinon, garder la valeur extraite
      }

      // S'assurer que format n'est pas undefined - utiliser selectedFile si disponible, sinon valeur par défaut
      const fileFormat = selectedFile?.type || 'application/pdf';

      // Formatage des valeurs numériques - s'assurer qu'elles sont des nombres
      const amountBeforeTax = typeof analysisData.amountBeforeTax === 'number' 
        ? analysisData.amountBeforeTax 
        : parseFloat(analysisData.amountBeforeTax) || 0;
      const tax = typeof taxValue === 'number' 
        ? taxValue 
        : parseFloat(taxValue.toString()) || 0;
      const totalAmount = typeof analysisData.totalAmount === 'number' 
        ? analysisData.totalAmount 
        : parseFloat(analysisData.totalAmount) || 0;

      const insertData = {
        expense_report_id: id,
        date: analysisData.date || new Date().toISOString().split('T')[0],
        category: analysisData.category || 'autre',
        amount_before_tax: amountBeforeTax,
        tax: tax,
        total_amount: totalAmount,
        receipt_url: receiptUrl,
        format: fileFormat,
        supplier: analysisData.supplier || 'Fournisseur inconnu',
        metadata: metadata,
        guests: analysisData.guests || null,
        meal_context: analysisData.mealContext || null
      };

      console.log('Attempting to insert expense line with data:', JSON.stringify(insertData, null, 2));

      const { data: expenseLine, error: insertError } = await supabase
        .from("expense_lines")
        .insert(insertData)
        .select()
        .single();

      if (insertError) {
        console.error('Error creating expense line - Full error object:', insertError);
        console.error('Error details:', {
          message: insertError.message,
          details: insertError.details,
          hint: insertError.hint,
          code: insertError.code
        });
        console.error('Data that was attempted to insert:', insertData);
        throw new Error(`Erreur lors de la sauvegarde de la ligne de frais: ${insertError.message || JSON.stringify(insertError)}`);
      }

      // Rafraîchir les données
      fetchExpenseData();
      
      setAnalysisResult({
        ...analysisData,
        saved: true,
        expenseLineId: expenseLine.id
      });

    } catch (error) {
      console.error('Error in createExpenseLine:', error);
      throw error;
    }
  }

  const handleUpload = async () => {
    if (!selectedFile || !user?.id) return;
    setUploading(true);
    setUploadError(null);
    setAnalysisResult(null);
    try {
      const fileUrl = await uploadReceiptToSupabase(selectedFile, user.id);
      const data = await processReceipt(fileUrl, selectedFile.name);
      setAnalysisResult(data);
      await createExpenseLine(data, fileUrl, selectedFile.name);
    } catch (e: any) {
      setUploadError(e.message || "Erreur lors de l'import");
    } finally {
      setUploading(false);
    }
  };

  const handleCloseModal = () => {
    setImportModalOpen(false);
    setSelectedFile(null);
    setUploadError(null);
    setAnalysisResult(null);
  };

  const handleSubmit = async () => {
    if (!id || !user?.id || !expenseReport) return;
    
    setSubmitting(true);
    try {
      const { error } = await supabase
        .from("expense_reports")
        .update({ 
          status: "soumis",
          updated_at: new Date().toISOString()
        })
        .eq("id", id)
        .eq("user_id", user.id);

      if (error) {
        console.error('Error updating expense report status:', error);
        throw new Error('Erreur lors de la soumission de la note de frais');
      }

      console.log('Expense report submitted successfully');
      
      // Rafraîchir les données pour voir le nouveau statut
      await fetchExpenseData();
      
    } catch (error) {
      console.error('Error submitting expense report:', error);
      // Vous pouvez ajouter un état d'erreur si nécessaire
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditLine = (line: any) => {
    setEditingLine(line);
    setEditModalOpen(true);
  };

  const handleSaveEdit = async (updatedLine: any) => {
    if (!updatedLine.id) return;
    
    try {
      const { error } = await supabase
        .from("expense_lines")
        .update({
          date: updatedLine.date,
          category: updatedLine.category,
          amount_before_tax: parseFloat(updatedLine.amount_before_tax) || 0,
          tax: parseFloat(updatedLine.tax) || 0,
          total_amount: parseFloat(updatedLine.total_amount) || 0,
          supplier: updatedLine.supplier,
          guests: updatedLine.guests || null,
          meal_context: updatedLine.mealContext || null,
          updated_at: new Date().toISOString()
        })
        .eq("id", updatedLine.id);

      if (error) {
        console.error('Error updating expense line:', error);
        throw new Error('Erreur lors de la mise à jour de la ligne de frais');
      }

      // Rafraîchir les données
      await fetchExpenseData();
      setEditModalOpen(false);
      setEditingLine(null);
      
    } catch (error) {
      console.error('Error in handleSaveEdit:', error);
      // Vous pouvez ajouter un état d'erreur si nécessaire
    }
  };

  const handleDeleteLine = async (lineId: string) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer cette ligne de frais ?')) return;
    setDeleteError(null);
    setDeleteSuccess(null);
    try {
      const { error } = await supabase
        .from("expense_lines")
        .delete()
        .eq("id", lineId);

      if (error) {
        console.error('Error deleting expense line:', error);
        setDeleteError('Erreur lors de la suppression de la ligne de frais : ' + (error.message || ''));
        return;
      }
      setDeleteSuccess('Ligne de frais supprimée avec succès.');
      // Rafraîchir les données
      await fetchExpenseData();
    } catch (error: any) {
      console.error('Error in handleDeleteLine:', error);
      setDeleteError('Erreur inattendue lors de la suppression.');
    }
  };

  const handleCloseEditModal = () => {
    setEditModalOpen(false);
    setEditingLine(null);
  };

  // Calculer le total
  const total = expenseLines.reduce((sum, line) => sum + (line.total_amount || 0), 0);

  // Gestion des commentaires
  const openCommentModal = async (lineId: string) => {
    setCommentLineId(lineId);
    setCommentModalOpen(true);
    setCommentLoading(true);
    const { data, error } = await supabase
      .from("expense_comments")
      .select("*, profiles:profiles(full_name)")
      .eq("expense_line_id", lineId)
      .order("created_at", { ascending: true });
    setComments(data || []);
    setCommentLoading(false);
  };
  const closeCommentModal = () => {
    setCommentModalOpen(false);
    setCommentLineId(null);
    setComments([]);
    setNewComment("");
  };
  const handleAddComment = async () => {
    if (!newComment.trim() || !commentLineId || !user?.id) return;
    setCommentLoading(true);
    await supabase.from("expense_comments").insert({
      expense_line_id: commentLineId,
      expense_report_id: expenseReport?.id || id,
      user_id: user.id,
      comment: newComment.trim(),
    });
    // Refresh comments
    const { data } = await supabase
      .from("expense_comments")
      .select("*, profiles:profiles(full_name)")
      .eq("expense_line_id", commentLineId)
      .order("created_at", { ascending: true });
    setComments(data || []);
    setNewComment("");
    setCommentLoading(false);
  };

  if (loading) {
    return <div className="animate-fade-in space-y-8 p-6">Chargement...</div>;
  }

  if (!expenseReport) {
    return <div className="animate-fade-in space-y-8 p-6">Note de frais non trouvée</div>;
  }

  return (
    <div className="animate-fade-in space-y-8 p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate("/expenses")} className="p-1 mr-2 rounded hover:bg-muted transition-colors">
            <ArrowLeft className="h-6 w-6 text-muted-foreground" />
          </button>
          <h1 className="text-2xl font-bold">Note de frais - {expenseReport.quarter || expenseReport.month || 'Sans titre'}</h1>
          <div className="flex items-center gap-2 mb-4">
            <span className={`text-white text-sm font-semibold rounded-full px-4 py-1 border shadow-sm ${
              expenseReport.status === 'soumis' 
                ? 'bg-blue-500 border-blue-400' 
                : expenseReport.status === 'validé'
                ? 'bg-green-500 border-green-400'
                : expenseReport.status === 'a_corriger'
                ? 'bg-orange-400 border-orange-300'
                : 'bg-orange-400 border-orange-300'
            }`}>
              {expenseReport.status === 'a_corriger' ? 'à corriger' : expenseReport.status}
            </span>
          </div>
        </div>
      </div>
      {/* Bloc commentaires de la note de frais */}
      {correctionComments.length > 0 && (
        <div className="mb-6">
          <div className="rounded divide-y">
            <div className="flex items-center mb-2 font-semibold text-gray-700">
              <MessageCircle className="w-5 h-5 mr-2 text-primary" />
              Commentaires sur la note de frais
            </div>
            <ul className="space-y-2 mt-2">
              {correctionComments.map((c: any) => (
                <li key={c.id} className={`text-sm rounded p-3 ${c.profiles?.role === 'validateur' ? 'bg-yellow-50 border-l-4 border-yellow-400 text-yellow-900' : 'bg-gray-50 border-l-4 border-gray-300 text-gray-900'}`}>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-medium">{c.profiles?.full_name || 'Utilisateur'}</span>
                    <span className={`text-xs ${c.profiles?.role === 'validateur' ? 'text-yellow-600' : 'text-gray-500'}`}>{c.profiles?.role || 'consultant'}</span>
                    <span className="text-xs text-gray-400">{new Date(c.created_at).toLocaleString()}</span>
                  </div>
                  <div className="ml-2">{c.comment}</div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <div className="bg-white rounded-xl border p-6 flex flex-col gap-6 w-full shadow-sm">
        {/* Affichage des messages de suppression */}
        {deleteError && <div className="bg-red-100 border border-red-300 text-red-700 rounded p-2 mb-2">{deleteError}</div>}
        {deleteSuccess && <div className="bg-green-100 border border-green-300 text-green-700 rounded p-2 mb-2">{deleteSuccess}</div>}
        <div>
          <h2 className="text-xl font-bold mb-2">Détails</h2>
          <div className="text-muted-foreground text-sm mb-4">
            Créée le {new Date(expenseReport.created_at).toLocaleDateString('fr-FR')}
          </div>
          
          {(['draft', 'en cours', 'a_corriger'].includes(expenseReport.status)) && (
            <>
              <h3 className="text-lg font-semibold mb-2">Ajouter des factures</h3>
              <div className="flex items-center justify-between mb-4">
                <div className="text-muted-foreground text-sm">Importez vos factures pour les ajouter automatiquement à votre note de frais</div>
                <Button className="flex items-center gap-2 bg-primary text-white" onClick={() => setImportModalOpen(true)}>
                  <Upload className="h-5 w-5" />
                  Ajouter des factures
                </Button>
              </div>
            </>
          )}
          
          {(expenseReport.status === 'soumis' || expenseReport.status === 'validé') && (
            <div className="bg-gray-50 border border-gray-200 rounded-md p-4 mb-4">
              <div className="flex items-start space-x-3">
                <div className="text-gray-500">ℹ️</div>
                <div>
                  <div className="text-gray-800 font-medium mb-1">
                    Note de frais {expenseReport.status === 'soumis' ? 'soumise' : 'validée'}
                  </div>
                  <div className="text-gray-600 text-sm">
                    {expenseReport.status === 'soumis' 
                      ? 'Cette note de frais a été soumise et ne peut plus être modifiée.'
                      : 'Cette note de frais a été validée et ne peut plus être modifiée.'
                    }
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
        <div>
          <h3 className="text-lg font-semibold mb-2">Lignes de la note de frais</h3>
          <div className="flex flex-wrap gap-2 mb-4">
            <div className="text-muted-foreground text-sm flex-1">Toutes les dépenses ajoutées à cette note de frais</div>
            <Button
              className="flex items-center gap-2 bg-blue-600 text-white font-semibold px-4 py-2 rounded shadow hover:bg-blue-700 transition-colors"
              onClick={async () => {
                if (!expenseLines.length) return;
                const zip = new JSZip();
                const folder = zip.folder("justificatifs");
                await Promise.all(
                  expenseLines.filter(l => l.receipt_url).map(async (line, idx) => {
                    try {
                      const response = await fetch(line.receipt_url);
                      const blob = await response.blob();
                      const ext = line.receipt_url.split('.').pop()?.split('?')[0] || 'pdf';
                      const filename = `PJ-${idx + 1}-${line.supplier || 'justificatif'}.${ext}`;
                      folder?.file(filename, blob);
                    } catch (e) {}
                  })
                );
                const content = await zip.generateAsync({ type: "blob" });
                const link = document.createElement("a");
                link.href = URL.createObjectURL(content);
                link.download = `justificatifs-note-frais-${expenseReport.id}.zip`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
              }}
              disabled={!expenseLines.length}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5m0 0l5-5m-5 5V4" /></svg>
              Télécharger toutes les pièces jointes (zip)
            </Button>
            <Button
              className="flex items-center gap-2 bg-green-600 text-white font-semibold px-4 py-2 rounded shadow hover:bg-green-700 transition-colors"
              onClick={() => {
                if (!expenseLines.length) return;
                const worksheet = XLSX.utils.json_to_sheet(
                  expenseLines.map(line => ({
                    "Catégorie": line.category,
                    "Date": line.date,
                    "Fournisseur": line.supplier,
                    "Montant HT": line.amount_before_tax,
                    "TVA": line.tax,
                    "Total TTC": line.total_amount,
                  }))
                );
                const workbook = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(workbook, worksheet, "Lignes de frais");
                XLSX.writeFile(workbook, `note-de-frais-${expenseReport.id}.xlsx`);
              }}
              disabled={!expenseLines.length}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
              Exporter le tableau Excel
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm border rounded-lg">
              <thead>
                <tr className="border-b">
                  <th className="text-left font-medium p-2">Catégorie</th>
                  <th className="text-left font-medium p-2">Date</th>
                  <th className="text-left font-medium p-2">Fournisseur</th>
                  <th className="text-right font-medium p-2">Montant HT</th>
                  <th className="text-right font-medium p-2">TVA</th>
                  <th className="text-right font-medium p-2">Total TTC</th>
                  <th className="text-center font-medium p-2">Justificatif</th>
                  <th className="text-center font-medium p-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {expenseLines.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center text-muted-foreground py-8">Aucune ligne de frais</td>
                  </tr>
                ) : (
                  expenseLines.map((line) => (
                    <tr key={line.id} className="border-b last:border-0">
                      <td className="p-2 text-left">{line.category}</td>
                      <td className="p-2 text-left">{line.date}</td>
                      <td className="p-2 text-left">{line.supplier}</td>
                      <td className="p-2 text-right">{line.amount_before_tax?.toFixed(2)} €</td>
                      <td className="p-2 text-right">{line.tax?.toFixed(2)} €</td>
                      <td className="p-2 text-right font-semibold">{line.total_amount?.toFixed(2)} €</td>
                      <td className="p-2 text-center">
                        {line.receipt_url ? (
                          <a href={line.receipt_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-blue-600 hover:underline">
                            <FileText className="h-4 w-4" /> Voir
                          </a>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </td>
                      <td className="p-2 text-center flex gap-2 items-center justify-center">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openCommentModal(line.id)}
                          title="Commentaires"
                        >
                          <MessageCircle className="h-4 w-4" />
                        </Button>
                        {/* Actions édition/suppression si consultant et statut à corriger ou draft */}
                        {profile?.role === 'consultant' && ['a_corriger', 'draft'].includes(expenseReport.status) && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleEditLine(line)}
                              title="Modifier"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleDeleteLine(line.id)}
                              title="Supprimer"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            </Button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end mt-4">
            <div className="text-lg font-bold">Total&nbsp;&nbsp;<span className="text-2xl">{total.toFixed(2)}&nbsp;€</span></div>
          </div>
        </div>
        <div className="flex justify-end gap-2 mt-6">
          <Button variant="outline" onClick={() => navigate("/expenses")}>Retour</Button>
          {/* Boutons Valider/Rejeter pour validateur */}
          {profile?.role === 'validateur' && expenseReport.status === 'soumis' && (
            <>
              <Button className="bg-yellow-500 text-white" onClick={() => setCorrectionModalOpen(true)}>
                A corriger
              </Button>
              <Button className="bg-green-500 text-white" onClick={async () => {
                await supabase.from('expense_reports').update({ status: 'validé' }).eq('id', expenseReport.id);
                fetchExpenseData();
              }}>Valider</Button>
              <Dialog open={correctionModalOpen} onOpenChange={(open) => { setCorrectionModalOpen(open); setCorrectionError(""); }}>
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
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setCorrectionModalOpen(false)} disabled={correctionLoading}>Annuler</Button>
                    <Button className="bg-yellow-500 text-white" disabled={correctionLoading} onClick={async () => {
                      if (!correctionComment.trim()) {
                        setCorrectionError("Le commentaire est obligatoire.");
                        return;
                      }
                      setCorrectionLoading(true);
                      setCorrectionError("");
                      // 1. Mettre à jour le statut
                      await supabase.from('expense_reports').update({ status: 'a_corriger' }).eq('id', expenseReport.id);
                      // 2. Ajouter le commentaire
                      await supabase.from('expense_comments').insert({
                        expense_report_id: expenseReport.id,
                        user_id: user.id,
                        comment: correctionComment.trim(),
                      });
                      setCorrectionLoading(false);
                      setCorrectionModalOpen(false);
                      setCorrectionComment("");
                      fetchExpenseData();
                    }}>
                      Envoyer
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </>
          )}
          {/* Flow classique pour consultant */}
          {profile?.role !== 'validateur' && !['soumis', 'validé'].includes(expenseReport.status) && (
            <Button 
              className="bg-primary text-white flex items-center gap-2" 
              onClick={handleSubmit}
              disabled={submitting || expenseLines.length === 0}
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14l2-2m0 0l2-2m-2 2V7m0 5v6m9 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {submitting ? "Soumission..." : "Soumettre"}
            </Button>
          )}
          {profile?.role !== 'validateur' && expenseReport.status === 'soumis' && (
            <div className="flex items-center gap-2 text-blue-600">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
              Note de frais soumise
            </div>
          )}
          {expenseReport.status === 'validé' && (
            <div className="flex items-center gap-2 text-green-600">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              Note de frais validée
            </div>
          )}
        </div>
      </div>

      {(['draft', 'en cours', 'a_corriger'].includes(expenseReport.status)) && (
        <Dialog open={importModalOpen} onOpenChange={handleCloseModal}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Importer une facture</DialogTitle>
              <DialogDescription>
                Glissez-déposez vos fichiers ou cliquez pour sélectionner
              </DialogDescription>
            </DialogHeader>
            
            <div className="space-y-4">
              {!analysisResult && (
                <>
                  {/* Zone de drag & drop */}
                  <div 
                    className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center hover:border-gray-400 transition-colors cursor-pointer"
                    onClick={() => document.getElementById('file-input')?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.currentTarget.classList.add('border-blue-400', 'bg-blue-50');
                    }}
                    onDragLeave={(e) => {
                      e.preventDefault();
                      e.currentTarget.classList.remove('border-blue-400', 'bg-blue-50');
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.currentTarget.classList.remove('border-blue-400', 'bg-blue-50');
                      const files = e.dataTransfer.files;
                      if (files.length > 0) {
                        const file = files[0];
                        const allowedTypes = ["application/pdf", "image/jpeg", "image/png", "image/jpg", "image/gif", "image/webp"];
                        if (allowedTypes.includes(file.type)) {
                          setSelectedFile(file);
                          setUploadError(null);
                        } else {
                          setUploadError("Format non supporté. Formats acceptés : PDF, JPG, JPEG, PNG, GIF, WebP");
                        }
                      }
                    }}
                  >
                    <div className="flex flex-col items-center space-y-4">
                      <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center">
                        <Upload className="w-8 h-8 text-gray-400" />
                      </div>
                      <div>
                        <p className="text-lg font-medium text-gray-900">
                          Glissez-déposez vos fichiers ou cliquez pour sélectionner
                        </p>
                        <p className="text-sm text-gray-500 mt-1">
                          Formats acceptés: PDF, JPG, JPEG, PNG
                        </p>
                      </div>
                    </div>
                  </div>
                  
                  {/* Input file caché */}
                  <input
                    id="file-input"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.gif,.webp"
                    onChange={handleFileChange}
                    disabled={uploading}
                    className="hidden"
                  />
                  
                  {/* Fichier sélectionné */}
                  {selectedFile && (
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                      <div className="flex items-center space-x-3">
                        <div className="flex-shrink-0">
                          <FileText className="w-8 h-8 text-blue-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-blue-900 truncate">
                            {selectedFile.name}
                          </p>
                          <p className="text-sm text-blue-600">
                            {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                          </p>
                        </div>
                        <button
                          onClick={() => {
                            setSelectedFile(null);
                            setUploadError(null);
                          }}
                          className="flex-shrink-0 text-blue-400 hover:text-blue-600"
                        >
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  )}
                  
                  {/* Message d'erreur */}
                  {uploadError && (
                    <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                      <div className="flex items-start space-x-3">
                        <div className="flex-shrink-0">
                          <svg className="w-5 h-5 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                        </div>
                        <div className="text-sm text-red-700">
                          {uploadError}
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
              
              {/* Résultat de l'analyse */}
              {analysisResult && (
                <div className="space-y-4">
                  <div className="text-center">
                    <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                      <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    </div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">
                      Analyse terminée !
                    </h3>
                  </div>
                  
                  {analysisResult.saved && (
                    <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                      <div className="flex items-start space-x-3">
                        <div className="flex-shrink-0">
                          <svg className="w-5 h-5 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                        </div>
                        <div className="text-sm text-green-800">
                          <strong>Ligne de frais ajoutée avec succès !</strong><br/>
                          La facture a été analysée et ajoutée à cette note de frais.
                        </div>
                      </div>
                    </div>
                  )}
                  
                  {analysisResult.originalCurrency && analysisResult.originalCurrency !== 'EUR' && (
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                      <div className="flex items-start space-x-3">
                        <div className="flex-shrink-0 text-blue-500">💱</div>
                        <div className="text-sm text-blue-800">
                          <strong>Conversion automatique</strong><br/>
                          Devise originale: {analysisResult.originalCurrency}<br/>
                          Taux de change du {analysisResult.date}: 1 {analysisResult.originalCurrency} = {analysisResult.exchangeRate} EUR<br/>
                          Montant original: {analysisResult.originalAmounts?.totalAmount} {analysisResult.originalCurrency}
                        </div>
                      </div>
                    </div>
                  )}
                  
                  {/* Détails de l'analyse */}
                  <div className="bg-gray-50 rounded-lg p-4 space-y-3">
                    <h4 className="font-medium text-gray-900">Détails extraits :</h4>
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <span className="text-gray-500">Date :</span>
                        <span className="ml-2 font-medium">{analysisResult.date || '-'}</span>
                      </div>
                      <div>
                        <span className="text-gray-500">Catégorie :</span>
                        <span className="ml-2 font-medium">{analysisResult.category || '-'}</span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-gray-500">Fournisseur :</span>
                        <span className="ml-2 font-medium">{analysisResult.supplier || '-'}</span>
                      </div>
                      <div>
                        <span className="text-gray-500">Montant HT :</span>
                        <span className="ml-2 font-medium">{analysisResult.amountBeforeTax !== undefined ? analysisResult.amountBeforeTax + ' €' : '-'}</span>
                      </div>
                      <div>
                        <span className="text-gray-500">TVA :</span>
                        <span className="ml-2 font-medium">{analysisResult.tax !== undefined ? analysisResult.tax + ' €' : '-'}</span>
                      </div>
                      <div className="col-span-2 pt-2 border-t border-gray-200">
                        <span className="text-gray-500">Total TTC :</span>
                        <span className="ml-2 font-semibold text-lg">{analysisResult.totalAmount !== undefined ? analysisResult.totalAmount + ' €' : '-'}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
            
            <DialogFooter className="flex-col sm:flex-row gap-2">
              {!analysisResult ? (
                <>
                  <Button variant="outline" onClick={handleCloseModal} disabled={uploading} className="w-full sm:w-auto">
                    Annuler
                  </Button>
                  <Button 
                    onClick={handleUpload} 
                    disabled={!selectedFile || uploading}
                    className="w-full sm:w-auto bg-primary text-white"
                  >
                    {uploading ? (
                      <div className="flex items-center space-x-2">
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        <span>Analyse en cours...</span>
                      </div>
                    ) : (
                      "Importer et analyser"
                    )}
                  </Button>
                </>
              ) : (
                <Button onClick={handleCloseModal} className="w-full bg-primary text-white">
                  Fermer
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Modal d'édition */}
      <Dialog open={editModalOpen} onOpenChange={handleCloseEditModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Modifier la ligne de frais</DialogTitle>
            <DialogDescription>Modifiez les informations de cette ligne de frais.</DialogDescription>
          </DialogHeader>
          {editingLine && (
            <EditExpenseLineForm
              line={editingLine}
              onSave={handleSaveEdit}
              onCancel={handleCloseEditModal}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Modal commentaires */}
      <Dialog open={commentModalOpen} onOpenChange={closeCommentModal}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Commentaires sur la ligne de frais</DialogTitle>
            <DialogDescription>Ajoutez et consultez les commentaires</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {commentLoading ? (
              <div>Chargement...</div>
            ) : comments.length === 0 ? (
              <div className="text-muted-foreground">Aucun commentaire pour le moment</div>
            ) : (
              <ul className="space-y-2 max-h-40 overflow-y-auto">
                {comments.map((c) => (
                  <li key={c.id} className="bg-gray-50 border rounded p-2">
                    <div className="text-xs text-gray-500 mb-1">{c.profiles?.full_name || "Utilisateur"} • {new Date(c.created_at).toLocaleString('fr-FR')}</div>
                    <div className="text-sm text-gray-800">{c.comment}</div>
                  </li>
                ))}
              </ul>
            )}
            <textarea
              className="w-full border rounded p-2"
              rows={3}
              placeholder="Ajouter un commentaire"
              value={newComment}
              onChange={e => setNewComment(e.target.value)}
              disabled={commentLoading}
            />
            <Button onClick={handleAddComment} disabled={commentLoading || !newComment.trim()} className="bg-primary text-white w-full">Envoyer</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Composant pour le formulaire d'édition
const EditExpenseLineForm = ({ line, onSave, onCancel }: { 
  line: any, 
  onSave: (line: any) => void, 
  onCancel: () => void 
}) => {
  const [formData, setFormData] = React.useState({
    id: line.id,
    date: line.date,
    category: line.category,
    supplier: line.supplier,
    amount_before_tax: line.amount_before_tax?.toString() || '0',
    tax: line.tax?.toString() || '0',
    total_amount: line.total_amount?.toString() || '0',
  });
  const [guests, setGuests] = React.useState(line.guests ?? line.metadata?.guests ?? "");
  const [mealContext, setMealContext] = React.useState<"solo" | "client_team" | null>(line.meal_context ?? line.metadata?.mealContext ?? null);
  const [contextError, setContextError] = React.useState<string | null>(null);

  const baseCategories = [
    'transport',
    'hebergement', 
    'restauration',
    'materiel',
    'formation',
    'outils',
    'autre'
  ];
  const categories = baseCategories.includes(line.category)
    ? baseCategories
    : [line.category, ...baseCategories];

  const handleChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Validation contexte repas obligatoire
    if (["restaurant", "repas"].includes(formData.category?.toLowerCase()) && !mealContext) {
      setContextError("Veuillez sélectionner le contexte du repas.");
      return;
    }
    setContextError(null);
    // Ajout des champs au metadata
    const newMetadata = {
      ...line.metadata,
      guests: guests || null,
      mealContext: mealContext || null,
    };
    onSave({ ...formData, metadata: newMetadata, guests, mealContext });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-sm font-medium mb-1">Date</label>
        <input
          type="date"
          value={formData.date}
          onChange={(e) => handleChange('date', e.target.value)}
          className="w-full p-2 border rounded-md"
          required
        />
      </div>
      
      <div>
        <label className="block text-sm font-medium mb-1">Catégorie</label>
        <select
          value={formData.category}
          onChange={(e) => handleChange('category', e.target.value)}
          className="w-full p-2 border rounded-md"
          required
        >
          {categories.map(cat => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>
      </div>
      
      {/* Champs spécifiques restaurant/repas */}
      {["restaurant", "repas"].includes(formData.category?.toLowerCase()) && (
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Liste des invités (optionnel)
            </label>
            <input
              type="text"
              className="mt-1 block w-full border rounded p-2"
              placeholder="Ex: Jean Dupont, Alice Martin"
              value={guests}
              onChange={e => setGuests(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Contexte du repas <span className="text-red-500">*</span>
            </label>
            <div className="flex flex-col gap-2">
              <label className="flex items-center">
                <input
                  type="radio"
                  name="mealContext"
                  value="solo"
                  checked={mealContext === "solo"}
                  onChange={() => setMealContext("solo")}
                />
                <span className="ml-2">Déplacement professionnel seul (pas de TVA récupérable)</span>
              </label>
              <label className="flex items-center">
                <input
                  type="radio"
                  name="mealContext"
                  value="client_team"
                  checked={mealContext === "client_team"}
                  onChange={() => setMealContext("client_team")}
                />
                <span className="ml-2">Repas client ou équipe (TVA récupérable)</span>
              </label>
            </div>
            {contextError && <div className="text-red-500 text-xs mt-1">{contextError}</div>}
          </div>
        </div>
      )}
      
      <div>
        <label className="block text-sm font-medium mb-1">Fournisseur</label>
        <input
          type="text"
          value={formData.supplier}
          onChange={(e) => handleChange('supplier', e.target.value)}
          className="w-full p-2 border rounded-md"
          required
        />
      </div>
      
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="block text-sm font-medium mb-1">Montant HT (€)</label>
          <input
            type="number"
            step="0.01"
            value={formData.amount_before_tax}
            onChange={(e) => handleChange('amount_before_tax', e.target.value)}
            className="w-full p-2 border rounded-md"
            required
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium mb-1">TVA (€)</label>
          <input
            type="number"
            step="0.01"
            value={formData.tax}
            onChange={(e) => handleChange('tax', e.target.value)}
            className="w-full p-2 border rounded-md"
            required
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium mb-1">Total TTC (€)</label>
          <input
            type="number"
            step="0.01"
            value={formData.total_amount}
            onChange={(e) => handleChange('total_amount', e.target.value)}
            className="w-full p-2 border rounded-md"
            required
          />
        </div>
      </div>
      
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Annuler
        </Button>
        <Button type="submit" className="bg-primary text-white">
          Sauvegarder
        </Button>
      </DialogFooter>
    </form>
  );
}; 