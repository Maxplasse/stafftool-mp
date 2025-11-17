import React from "react";
import { Button } from "@/components/ui/button";
import { FileText, Eye, Pencil, Filter, Plus, Upload } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { CreateExpenseReportModal } from "@/components/expenses/CreateExpenseReportModal";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ChevronDown, Check } from "lucide-react";
import ValidatorExpensesView from "@/components/expenses/ValidatorExpensesView";

// Fonction utilitaire pour nettoyer les noms de fichiers
function sanitizeFileName(fileName: string): string {
  // Remplacer les espaces par des underscores
  let sanitized = fileName.replace(/\s+/g, '_');
  // Remplacer les accents par leur équivalent sans accent
  sanitized = sanitized.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // Supprimer les caractères non alphanumériques (sauf . _ -)
  sanitized = sanitized.replace(/[^a-zA-Z0-9._-]/g, '');
  return sanitized;
}

export default function Expenses() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [modalOpen, setModalOpen] = React.useState(false);
  const [expenseReports, setExpenseReports] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [importModalOpen, setImportModalOpen] = React.useState(false);
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = React.useState<any | null>(null);
  const [sortOrder, setSortOrder] = React.useState<'recent' | 'oldest'>('recent');
  const [profile, setProfile] = React.useState<any>(null);
  const [profileLoading, setProfileLoading] = React.useState(true);
  const [actionLoading, setActionLoading] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [guests, setGuests] = React.useState("");
  const [mealContext, setMealContext] = React.useState<"solo" | "client_team" | null>(null);
  const [contextError, setContextError] = React.useState<string | null>(null);
  const [createdExpenseLine, setCreatedExpenseLine] = React.useState<any>(null);

  // Gestion manuelle des URLs de l'Edge Function (pas de variable d'environnement)
  const SUPABASE_FUNCTION_URL =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
      ? "https://czwuvdzigpqotktwygji.supabase.co/functions/v1/clever-endpoint"
      : "https://fflrtslsujuweggxylbd.supabase.co/functions/v1/process-receipt";

  const fetchReports = async () => {
    if (!user?.id) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("expense_reports")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    setExpenseReports(data || []);
    setLoading(false);
  };

  React.useEffect(() => {
    fetchReports();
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
    // eslint-disable-next-line
  }, [user]);

  const handleSuccess = (expenseReportId?: string) => {
    fetchReports();
    setModalOpen(false);
    // Rediriger vers la page de détail de la note de frais créée
    if (expenseReportId) {
      navigate(`/expenses/${expenseReportId}`);
    }
  };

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
    const safeName = sanitizeFileName(file.name);
    const filePath = `receipts/${userId}/${Date.now()}-${safeName}`;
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
    
    console.log('Calling Edge Function with:', { fileUrl, fileName });
    
    const response = await fetch(SUPABASE_FUNCTION_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session?.access_token}`,
      },
      body: JSON.stringify({ fileUrl, fileName }),
    });

    const responseText = await response.text();
    console.log('Edge Function response:', responseText);

    if (!response.ok) {
      console.error('Edge function error:', responseText);
      throw new Error(`Server error: ${response.status} - ${responseText}`);
    }

    try {
      const result = JSON.parse(responseText);
      if (!result.success) {
        console.error('Edge function returned error:', result.error);
        
        // Provide more specific error messages
        if (result.error.includes('OpenAI API: Bad Request')) {
          throw new Error('Erreur lors de l\'analyse du document. Les PDFs ne sont pas supportés actuellement. Veuillez utiliser une image (JPG/PNG).');
        }
        
        throw new Error(result.error || 'Erreur inconnue lors du traitement');
      }
      return result.data;
    } catch (parseError) {
      console.error('Failed to parse response:', parseError);
      throw new Error('Réponse invalide du serveur');
    }
  }

  const handleUpload = async () => {
    if (!selectedFile || !user?.id) return;
    // Validation contexte restaurant
    if (
      ["restaurant", "repas"].includes(analysisResult?.category?.toLowerCase()) &&
      !mealContext
    ) {
      setContextError("Veuillez sélectionner le contexte du repas.");
      return;
    }
    setContextError(null);
    setUploading(true);
    setUploadError(null);
    setAnalysisResult(null);
    try {
      // 1. Upload sur Supabase Storage
      const fileUrl = await uploadReceiptToSupabase(selectedFile, user.id);
      console.log('File uploaded to:', fileUrl);
      
      // 2. Appel de l'Edge Function
      const data = await processReceipt(fileUrl, selectedFile.name);
      setAnalysisResult(data);
      
      // 3. Créer l'entrée en base de données
      await createExpenseLine(data, fileUrl, selectedFile.name, guests, mealContext);
      
    } catch (e: any) {
      console.error('Upload error:', e);
      setUploadError(e.message || "Erreur lors de l'import");
    } finally {
      setUploading(false);
    }
  };

  // Nouvelle fonction pour créer l'entrée en base
  async function createExpenseLine(analysisData: any, receiptUrl: string, fileName: string, guests?: string, mealContext?: "solo" | "client_team") {
    if (!user?.id) return;
    
    try {
      // Récupérer le dernier expense_report de l'utilisateur (le plus récent)
      let { data: latestReport, error: fetchError } = await supabase
        .from("expense_reports")
        .select("id")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      if (fetchError && fetchError.code !== 'PGRST116') { // PGRST116 = no rows returned
        console.error('Error fetching expense reports:', fetchError);
        throw new Error('Erreur lors de la récupération des notes de frais');
      }

      let expenseReportId: string;

      if (latestReport) {
        // Utiliser le dernier rapport existant
        expenseReportId = latestReport.id;
        console.log('Using latest expense report:', expenseReportId);
      } else {
        // Créer un nouveau rapport de frais si aucun n'existe
        const currentDate = new Date();
        const currentQuarter = Math.ceil((currentDate.getMonth() + 1) / 3);
        
        const { data: newReport, error: createError } = await supabase
          .from("expense_reports")
          .insert({
            user_id: user.id,
            report_type: "trimestriel",
            status: "draft",
            quarter: `Q${currentQuarter}-${currentDate.getFullYear()}`
          })
          .select("id")
          .single();

        if (createError || !newReport) {
          console.error('Error creating expense report:', createError);
          throw new Error('Erreur lors de la création de la note de frais');
        }

        expenseReportId = newReport.id;
        console.log('Created new expense report:', expenseReportId);
      }

      // Préparer les métadonnées
      const metadata = {
        originalCurrency: analysisData.originalCurrency || 'EUR',
        exchangeRate: analysisData.exchangeRate || 1,
        originalAmounts: analysisData.originalAmounts || null,
        isPdfAnalysis: analysisData.isPdfAnalysis || false,
        isImageAnalysis: analysisData.isImageAnalysis || false,
        fileName: fileName,
        analysisTimestamp: new Date().toISOString(),
        guests: guests || null,
        mealContext: mealContext || null,
      };

      // Gestion TVA restaurant
      let taxValue = analysisData.tax || 0;
      if (["restaurant", "repas"].includes(analysisData.category?.toLowerCase())) {
        if (mealContext === "solo") {
          taxValue = 0;
        }
        // sinon, garder la valeur extraite
      }

      // Créer l'entrée expense_line
      const { data: expenseLine, error: insertError } = await supabase
        .from("expense_lines")
        .insert({
          expense_report_id: expenseReportId,
          date: analysisData.date || new Date().toISOString().split('T')[0],
          category: analysisData.category || 'autre',
          amount_before_tax: analysisData.amountBeforeTax || 0,
          tax: taxValue,
          total_amount: analysisData.totalAmount || 0,
          receipt_url: receiptUrl,
          format: selectedFile.type,
          supplier: analysisData.supplier || 'Fournisseur inconnu',
          metadata: metadata,
          guests: guests || null,
          meal_context: mealContext || null
        })
        .select()
        .single();

      if (insertError) {
        console.error('Error creating expense line:', insertError);
        throw new Error('Erreur lors de la sauvegarde de la ligne de frais');
      }

      console.log('Expense line created successfully:', expenseLine);
      
      // Rafraîchir la liste des rapports
      fetchReports();
      
      // Afficher un message de succès
      setAnalysisResult({
        ...analysisData,
        saved: true,
        expenseLineId: expenseLine.id,
        expenseReportId: expenseReportId
      });
      setCreatedExpenseLine(expenseLine);

    } catch (error) {
      console.error('Error in createExpenseLine:', error);
      throw error;
    }
  }

  const handleCloseModal = () => {
    setImportModalOpen(false);
    setSelectedFile(null);
    setUploadError(null);
    setAnalysisResult(null);
    setCreatedExpenseLine(null);
  };

  // Fonction pour trier les rapports
  const sortReports = (reports: any[]) => {
    return [...reports].sort((a, b) => {
      const dateA = new Date(a.created_at).getTime();
      const dateB = new Date(b.created_at).getTime();
      return sortOrder === 'recent' ? dateB - dateA : dateA - dateB;
    });
  };

  // Organiser les rapports par statut avec tri
  const draftReports = sortReports(expenseReports.filter(report => 
    report.status === 'draft' || report.status === 'en cours'
  ));
  const submittedReports = sortReports(expenseReports.filter(report => 
    report.status === 'soumis'
  ));
  const correctionReports = sortReports(expenseReports.filter(report => 
    report.status === 'a_corriger'
  ));
  const validatedReports = sortReports(expenseReports.filter(report => 
    report.status === 'validé'
  ));

  const handleValidateOrReject = async (reportId: string, status: 'validé' | 'rejeté') => {
    setActionLoading(reportId + status);
    setActionError(null);
    try {
      const { error } = await supabase
        .from('expense_reports')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', reportId);
      if (error) {
        setActionError(error.message || 'Erreur lors de la mise à jour');
      } else {
        fetchReports();
      }
    } catch (e: any) {
      setActionError(e.message || 'Erreur inconnue');
    } finally {
      setActionLoading(null);
    }
  };

  const renderReportCard = (report: any) => (
    <div key={report.id} className="bg-white rounded-lg border p-4 flex flex-col gap-3 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-center gap-3">
        <FileText className="h-6 w-6 text-muted-foreground flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-lg font-bold truncate">{report.quarter || report.month || report.specific_date || "-"}</span>
            <span className={`text-white text-xs font-medium rounded-full px-2 py-1 flex-shrink-0 ${
              report.status === 'soumis' 
                ? 'bg-blue-500' 
                : report.status === 'validé'
                ? 'bg-green-500'
                : 'bg-orange-400'
            }`}>
              {report.status}
            </span>
          </div>
          <div className="text-muted-foreground text-sm truncate">{report.report_type}</div>
        </div>
      </div>
      <div className="flex gap-2 flex-wrap">
        <Button variant="outline" size="sm" className="flex items-center gap-1 flex-1" onClick={() => navigate(`/expenses/${report.id}`)}>
          <Eye className="h-4 w-4" />
          Détails
        </Button>
        {(report.status === 'draft' || report.status === 'en cours') && (
          <Button size="sm" className="flex items-center gap-1 flex-1 bg-primary text-white" onClick={() => navigate(`/expenses/${report.id}`)}>
            <Pencil className="h-4 w-4" />
            Modifier
          </Button>
        )}
        {/* Actions de validation/refus pour validateur */}
        {profile?.role === 'validateur' && report.status === 'soumis' && (
          <>
            <Button
              size="sm"
              className="bg-green-500 text-white flex-1"
              disabled={actionLoading === report.id + 'validé'}
              onClick={() => handleValidateOrReject(report.id, 'validé')}
            >
              {actionLoading === report.id + 'validé' ? 'Validation...' : 'Valider'}
            </Button>
            <Button
              size="sm"
              className="bg-red-500 text-white flex-1"
              disabled={actionLoading === report.id + 'rejeté'}
              onClick={() => handleValidateOrReject(report.id, 'rejeté')}
            >
              {actionLoading === report.id + 'rejeté' ? 'Rejet...' : 'Rejeter'}
            </Button>
            {actionError && (
              <div className="text-red-600 text-xs w-full mt-1">{actionError}</div>
            )}
          </>
        )}
      </div>
    </div>
  );

  if (profileLoading) {
    return <div className="p-6">Chargement du profil...</div>;
  }
  if (!profile) {
    return <div className="p-6 text-red-600">Profil utilisateur introuvable</div>;
  }
  if (profile.role === "validateur") {
    return <ValidatorExpensesView />;
  }

  return (
    <div className="animate-fade-in space-y-8 p-6">
      <CreateExpenseReportModal open={modalOpen} onClose={() => setModalOpen(false)} onSuccess={handleSuccess} />
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-bold">Notes de frais</h1>
        </div>
        <div className="flex flex-col md:flex-row md:items-center md:justify-end gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="flex items-center gap-2">
                <Filter className="h-5 w-5" />
                Trier
                <ChevronDown className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem 
                onClick={() => setSortOrder('recent')}
                className="flex items-center justify-between cursor-pointer"
              >
                <span>Plus récent d'abord</span>
                {sortOrder === 'recent' && <Check className="h-4 w-4" />}
              </DropdownMenuItem>
              <DropdownMenuItem 
                onClick={() => setSortOrder('oldest')}
                className="flex items-center justify-between cursor-pointer"
              >
                <span>Plus ancien d'abord</span>
                {sortOrder === 'oldest' && <Check className="h-4 w-4" />}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button className="flex items-center gap-2 bg-primary text-white" onClick={() => setModalOpen(true)}>
            <Plus className="h-5 w-5" />
            Nouvelle note de frais
          </Button>
          <Button className="flex items-center gap-2 bg-primary text-white" onClick={() => setImportModalOpen(true)}>
            <Upload className="h-5 w-5" />
            Import de factures
          </Button>
        </div>
      </div>
      <p className="text-muted-foreground text-base">Gérez vos notes de frais et factures</p>
      
      {loading ? (
        <div className="text-muted-foreground">Chargement...</div>
      ) : (
        <div className="space-y-8">
          {/* Section Brouillon */}
          <div>
            <h2 className="text-xl font-bold mb-4">Brouillon</h2>
            {draftReports.length === 0 ? (
              <div className="text-muted-foreground">Aucune note de frais en cours</div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {draftReports.map(renderReportCard)}
              </div>
            )}
          </div>

          {/* Section Soumises */}
          <div>
            <h2 className="text-xl font-bold mb-4">Soumises</h2>
            {submittedReports.length === 0 ? (
              <div className="text-muted-foreground">Aucune note de frais soumise</div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {submittedReports.map(renderReportCard)}
              </div>
            )}
          </div>

          {/* Section A corriger */}
          <div>
            <h2 className="text-xl font-bold mb-4">A corriger</h2>
            {correctionReports.length === 0 ? (
              <div className="text-muted-foreground">Aucune note de frais à corriger</div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {correctionReports.map(renderReportCard)}
              </div>
            )}
          </div>

          {/* Section Validées */}
          <div>
            <h2 className="text-xl font-bold mb-4">Validées</h2>
            {validatedReports.length === 0 ? (
              <div className="text-muted-foreground">Aucune note de frais validée</div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {validatedReports.map(renderReportCard)}
              </div>
            )}
          </div>
        </div>
      )}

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
                  onClick={() => document.getElementById('file-input-main')?.click()}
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
                  id="file-input-main"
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
                
                {/* Champs spécifiques restaurant */}
                {["restaurant", "repas"].includes(analysisResult.category?.toLowerCase()) && (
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
                
                {/* Message de succès si sauvegardé */}
                {analysisResult.saved && (
                  <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                    <div className="flex items-start space-x-3">
                      <div className="flex-shrink-0">
                        <svg className="w-5 h-5 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                      </div>
                      <div className="text-sm text-green-800">
                        <strong>Ligne de frais créée avec succès !</strong><br/>
                        La facture a été analysée et ajoutée à votre note de frais.
                      </div>
                    </div>
                  </div>
                )}
                
                {/* Message spécial pour les PDFs avec fallback */}
                {analysisResult.isPdfFallback && (
                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                    <div className="flex items-start space-x-3">
                      <div className="text-yellow-600">⚠️</div>
                      <div>
                        <div className="text-yellow-800 font-medium mb-2">
                          PDF non analysable automatiquement
                        </div>
                        <div className="text-yellow-700 text-sm space-y-2">
                          <p>Les PDFs ne peuvent pas être analysés automatiquement pour le moment.</p>
                          <p><strong>Solution recommandée :</strong></p>
                          <ol className="list-decimal list-inside space-y-1 ml-2">
                            <li>Ouvrez votre PDF</li>
                            <li>Prenez une capture d'écran ou exportez en PNG/JPG</li>
                            <li>Importez l'image à la place du PDF</li>
                          </ol>
                          <p className="text-xs mt-2">
                            L'analyse d'images fonctionne parfaitement et donnera des résultats précis !
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
                
                {/* Show currency conversion info if applicable */}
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
                
                {/* Note additionnelle si présente */}
                {analysisResult.note && (
                  <div className="text-sm text-gray-600 mt-2 italic">
                    {analysisResult.note}
                  </div>
                )}

                {/* Affichage des champs repas/restaurant si présents (après création) */}
                {createdExpenseLine && ["restaurant", "repas"].includes(createdExpenseLine.category?.toLowerCase()) && (createdExpenseLine.guests || createdExpenseLine.meal_context) && (
                  <div className="space-y-1 text-sm mt-2">
                    {createdExpenseLine.guests && (
                      <div>
                        <span className="text-gray-500">Invités :</span>
                        <span className="ml-2 font-medium">{createdExpenseLine.guests}</span>
                      </div>
                    )}
                    {createdExpenseLine.meal_context && (
                      <div>
                        <span className="text-gray-500">Contexte :</span>
                        <span className="ml-2 font-medium">{createdExpenseLine.meal_context === "solo" ? "Déplacement professionnel seul" : "Repas client ou équipe"}</span>
                      </div>
                    )}
                  </div>
                )}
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
              <>
                <Button 
                  onClick={handleCloseModal} 
                  className="w-full bg-primary text-white"
                  disabled={
                    ["restaurant", "repas"].includes(analysisResult.category?.toLowerCase()) && !mealContext
                  }
                >
                  Fermer
                </Button>
                {(["restaurant", "repas"].includes(analysisResult.category?.toLowerCase()) && !mealContext) && (
                  <div className="text-red-500 text-xs mt-2 text-center w-full">Veuillez renseigner le contexte du repas pour finaliser l'ajout.</div>
                )}
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
} 