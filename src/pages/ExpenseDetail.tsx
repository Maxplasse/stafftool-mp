import React from "react";
import { Button } from "@/components/ui/button";
import { Upload, FileText, ArrowLeft, Pencil, MessageCircle } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";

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
      // Récupérer le rapport de frais
      const { data: report, error: reportError } = await supabase
        .from("expense_reports")
        .select("*")
        .eq("id", id)
        .eq("user_id", user.id)
        .single();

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
    fetchExpenseData();
  }, [id, user]);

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
    if (!user?.id || !id) return;
    
    try {
      const metadata = {
        originalCurrency: analysisData.originalCurrency || 'EUR',
        exchangeRate: analysisData.exchangeRate || 1,
        originalAmounts: analysisData.originalAmounts || null,
        isPdfAnalysis: analysisData.isPdfAnalysis || false,
        isImageAnalysis: analysisData.isImageAnalysis || false,
        fileName: fileName,
        analysisTimestamp: new Date().toISOString()
      };

      const { data: expenseLine, error: insertError } = await supabase
        .from("expense_lines")
        .insert({
          expense_report_id: id, // Utiliser l'ID du rapport actuel
          date: analysisData.date || new Date().toISOString().split('T')[0],
          category: analysisData.category || 'autre',
          amount_before_tax: analysisData.amountBeforeTax || 0,
          tax: analysisData.tax || 0,
          total_amount: analysisData.totalAmount || 0,
          receipt_url: receiptUrl,
          format: selectedFile?.type,
          supplier: analysisData.supplier || 'Fournisseur inconnu',
          metadata: metadata
        })
        .select()
        .single();

      if (insertError) {
        throw new Error('Erreur lors de la sauvegarde de la ligne de frais');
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
    
    try {
      const { error } = await supabase
        .from("expense_lines")
        .delete()
        .eq("id", lineId);

      if (error) {
        console.error('Error deleting expense line:', error);
        throw new Error('Erreur lors de la suppression de la ligne de frais');
      }

      // Rafraîchir les données
      await fetchExpenseData();
      
    } catch (error) {
      console.error('Error in handleDeleteLine:', error);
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
          <span className={`text-white text-sm font-semibold rounded-full px-4 py-1 border shadow-sm ${
            expenseReport.status === 'soumis' 
              ? 'bg-blue-500 border-blue-400' 
              : expenseReport.status === 'validé'
              ? 'bg-green-500 border-green-400'
              : 'bg-orange-400 border-orange-300'
          }`}>
            {expenseReport.status}
          </span>
        </div>
      </div>
      {validatorComment && (
        <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 my-4 rounded">
          <div className="flex items-center gap-2 mb-1">
            <span className="font-semibold text-yellow-800">Commentaire du validateur</span>
            <span className="text-xs text-gray-500">{validatorComment.profiles?.full_name || 'Validateur'} • {new Date(validatorComment.created_at).toLocaleString('fr-FR')}</span>
          </div>
          <div className="text-yellow-900 text-sm">{validatorComment.comment}</div>
        </div>
      )}
      <div className="bg-white rounded-xl border p-6 flex flex-col gap-6 w-full shadow-sm">
        <div>
          <h2 className="text-xl font-bold mb-2">Détails</h2>
          <div className="text-muted-foreground text-sm mb-4">
            Créée le {new Date(expenseReport.created_at).toLocaleDateString('fr-FR')}
          </div>
          
          {(expenseReport.status === 'draft' || expenseReport.status === 'en cours') && (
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
          <div className="text-muted-foreground text-sm mb-4">Toutes les dépenses ajoutées à cette note de frais</div>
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
                {expenseLines.map((line) => (
                  <tr key={line.id} className="border-b">
                    <td className="p-2">{line.category}</td>
                    <td className="p-2">{new Date(line.date).toLocaleDateString('fr-FR')}</td>
                    <td className="p-2">{line.supplier}</td>
                    <td className="text-right p-2">{line.amount_before_tax?.toFixed(2)} €</td>
                    <td className="text-right p-2">{line.tax?.toFixed(2)} €</td>
                    <td className="text-right p-2">{line.total_amount?.toFixed(2)} €</td>
                    <td className="text-center p-2">
                      {line.receipt_url && (
                        <a href={line.receipt_url} target="_blank" rel="noopener noreferrer">
                          <FileText className="inline h-5 w-5 mr-1 align-middle" />Voir
                        </a>
                      )}
                    </td>
                    <td className="text-center p-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Commentaires"
                        title="Commentaires"
                        onClick={() => openCommentModal(line.id)}
                        className="mb-1 text-blue-600 hover:bg-blue-100"
                      >
                        <MessageCircle className="h-4 w-4" />
                      </Button>
                      {(expenseReport.status === 'draft' || expenseReport.status === 'en cours') && (
                        <>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Modifier"
                            title="Modifier"
                            className="ml-1 text-gray-600 hover:bg-gray-200"
                            onClick={() => handleEditLine(line)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Supprimer"
                            title="Supprimer"
                            className="ml-1 text-red-600 hover:bg-red-100"
                            onClick={() => handleDeleteLine(line.id)}
                          >
                            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M1 7h22M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2" />
                            </svg>
                          </Button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
                {expenseLines.length === 0 && (
                  <tr>
                    <td colSpan={8} className="text-center p-4 text-muted-foreground">
                      Aucune ligne de frais ajoutée
                    </td>
                  </tr>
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
              <Button className="bg-red-500 text-white" onClick={async () => {
                await supabase.from('expense_reports').update({ status: 'rejeté' }).eq('id', expenseReport.id);
                fetchExpenseData();
              }}>Rejeter</Button>
              <Button className="bg-green-500 text-white" onClick={async () => {
                await supabase.from('expense_reports').update({ status: 'validé' }).eq('id', expenseReport.id);
                fetchExpenseData();
              }}>Valider</Button>
            </>
          )}
          {/* Flow classique pour consultant */}
          {profile?.role !== 'validateur' && expenseReport.status !== 'soumis' && expenseReport.status !== 'validé' && (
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

      {(expenseReport.status === 'draft' || expenseReport.status === 'en cours') && (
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
    total_amount: line.total_amount?.toString() || '0'
  });

  const categories = [
    'transport',
    'hebergement', 
    'restauration',
    'materiel',
    'formation',
    'outils',
    'autre'
  ];

  const handleChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(formData);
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