import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const OPENAI_API_KEY = Deno.env.get('OPENAI_API_KEY');

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const VALID_CATEGORIES = [
  'transport', 'repas', 'hebergement', 'fournitures', 'outils', 
  'logiciel', 'service', 'internet', 'telephonie', 'navigo', 'autre'
];

function normalizeCategory(category: string): string {
  if (!category) return 'autre';
  
  const normalized = category.toLowerCase().trim();
  
  if (VALID_CATEGORIES.includes(normalized)) {
    return normalized;
  }
  
  const mappings = {
    'outils': [
      'supabase', 'aws', 'google cloud', 'azure', 'vercel', 'netlify',
      'cloud', 'compute', 'hosting', 'database', 'github', 'stripe',
      'api', 'storage', 'cdn', 'monitoring', 'saas'
    ],
    'transport': ['train', 'taxi', 'uber', 'sncf', 'avion', 'bus', 'metro'],
    'repas': ['restaurant', 'cafe', 'nourriture', 'brasserie', 'bistrot'],
    'hebergement': ['hotel', 'airbnb', 'logement', 'ibis', 'accor'],
    'fournitures': ['papeterie', 'bureau', 'materiel', 'fourniture'],
    'logiciel': ['software', 'licence', 'abonnement'],
    'internet': ['fibre', 'adsl', 'box', 'freebox', 'connexion'],
    'telephonie': ['mobile', 'telephone', 'forfait'],
    'service': ['conseil', 'formation', 'prestation']
  };
  
  for (const [validCategory, keywords] of Object.entries(mappings)) {
    if (keywords.some(keyword => normalized.includes(keyword))) {
      return validCategory;
    }
  }
  
  return 'autre';
}

// Function to get historical exchange rate
async function getExchangeRate(fromCurrency: string, toCurrency: string, date: string): Promise<number> {
  console.log(`[Edge Function] Getting exchange rate ${fromCurrency} to ${toCurrency} for date ${date}`);
  
  try {
    // Use exchangerate-api.com (free tier available)
    const response = await fetch(`https://api.exchangerate-api.com/v4/history/${fromCurrency}/${date}`);
    
    if (!response.ok) {
      console.warn(`[Edge Function] Exchange rate API failed, using fallback rates`);
      // Fallback rates if API fails
      const fallbackRates: { [key: string]: number } = {
        'USD': 0.92,
        'GBP': 1.15,
        'CHF': 1.02,
        'CAD': 0.68,
        'JPY': 0.0062
      };
      return fallbackRates[fromCurrency] || 1;
    }
    
    const data = await response.json();
    const rate = data.rates?.[toCurrency];
    
    if (!rate) {
      console.warn(`[Edge Function] No rate found for ${fromCurrency} to ${toCurrency}, using fallback`);
      const fallbackRates: { [key: string]: number } = {
        'USD': 0.92,
        'GBP': 1.15,
        'CHF': 1.02,
        'CAD': 0.68,
        'JPY': 0.0062
      };
      return fallbackRates[fromCurrency] || 1;
    }
    
    console.log(`[Edge Function] Exchange rate ${fromCurrency} to ${toCurrency} on ${date}: ${rate}`);
    return rate;
    
  } catch (error) {
    console.error(`[Edge Function] Error fetching exchange rate:`, error);
    // Fallback rates
    const fallbackRates: { [key: string]: number } = {
      'USD': 0.92,
      'GBP': 1.15,
      'CHF': 1.02,
      'CAD': 0.68,
      'JPY': 0.0062
    };
    return fallbackRates[fromCurrency] || 1;
  }
}

// Function to detect and convert currency
async function convertToEuros(amount: number, currencyText: string, invoiceDate: string): Promise<{ amount: number, originalCurrency: string, exchangeRate: number }> {
  console.log(`[Edge Function] Converting amount ${amount} with currency text "${currencyText}" for date ${invoiceDate}`);
  
  // Detect currency from text
  const currencyPatterns = {
    'USD': /\$|USD|dollar/i,
    'GBP': /£|GBP|pound|sterling/i,
    'CHF': /CHF|franc/i,
    'CAD': /CAD|C\$/i,
    'JPY': /¥|JPY|yen/i,
    'EUR': /€|EUR|euro/i
  };
  
  let detectedCurrency = 'EUR'; // Default to EUR
  
  for (const [currency, pattern] of Object.entries(currencyPatterns)) {
    if (pattern.test(currencyText)) {
      detectedCurrency = currency;
      break;
    }
  }
  
  console.log(`[Edge Function] Detected currency: ${detectedCurrency}`);
  
  // If already in EUR, no conversion needed
  if (detectedCurrency === 'EUR') {
    return {
      amount: amount,
      originalCurrency: 'EUR',
      exchangeRate: 1
    };
  }
  
  // Get historical exchange rate for the invoice date
  const exchangeRate = await getExchangeRate(detectedCurrency, 'EUR', invoiceDate);
  const convertedAmount = parseFloat((amount * exchangeRate).toFixed(2));
  
  console.log(`[Edge Function] Converted ${amount} ${detectedCurrency} to ${convertedAmount} EUR (rate: ${exchangeRate})`);
  
  return {
    amount: convertedAmount,
    originalCurrency: detectedCurrency,
    exchangeRate: exchangeRate
  };
}

// Create Assistant for PDF analysis
async function createAssistant(): Promise<string> {
  console.log('[Edge Function] Creating OpenAI Assistant');
  
  const response = await fetch('https://api.openai.com/v1/assistants', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${OPENAI_API_KEY}`,
      'Content-Type': 'application/json',
      'OpenAI-Beta': 'assistants=v2'
    },
    body: JSON.stringify({
      name: 'Invoice Analyzer',
      instructions: `Tu es un expert en analyse de factures et reçus en français et anglais.

Analyse le document PDF fourni et extrait les informations suivantes, en retournant UNIQUEMENT un objet JSON valide :

{
  "date": "format YYYY-MM-DD",
  "supplier": "nom de l'entreprise qui a émis la facture",
  "category": "une de ces catégories EXACTES: transport, repas, hebergement, fournitures, outils, logiciel, service, internet, telephonie, navigo, autre",
  "amountBeforeTax": nombre (sans symbole monétaire),
  "tax": nombre (montant TVA),
  "totalAmount": nombre (total TTC),
  "currency": "devise détectée (USD, EUR, GBP, CHF, CAD, JPY, etc.)",
  "currencySymbols": "tous les symboles monétaires trouvés dans le document (ex: $, €, £)"
}

RÈGLES IMPORTANTES:
- Utilise les noms de catégories EXACTS de la liste
- Pour les montants, utilise uniquement des nombres (ex: 42.50, pas "42.50€")
- GARDE LA DEVISE ORIGINALE - ne convertis PAS les montants
- Détecte la devise à partir des symboles ($, €, £, ¥) ou du texte (USD, EUR, GBP, etc.)
- Format de date: YYYY-MM-DD
- Cherche les mots-clés: "Total", "Amount due", "Subtotal", "Tax", "VAT", "TVA", "Invoice Date"
- Mapping des catégories:
  * Supabase, AWS, Google Cloud, Azure, Vercel, Netlify → "outils"
  * Free Mobile, Orange Mobile, SFR Mobile → "telephonie"
  * Free (Freebox), Orange Fiber, SFR Box → "internet"
  * SNCF, Taxi, Uber → "transport"
  * Noms de restaurants → "repas"
  * Noms d'hôtels → "hebergement"

Retourne UNIQUEMENT l'objet JSON, aucun texte supplémentaire.`,
      model: 'gpt-4o',
      tools: [{ type: 'file_search' }]
    })
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('[Edge Function] Error creating assistant:', errorText);
    throw new Error(`Failed to create assistant: ${response.status}`);
  }

  const result = await response.json();
  console.log('[Edge Function] Assistant created:', result.id);
  return result.id;
}

// Upload PDF to OpenAI Files API
async function uploadPdfToOpenAI(pdfBuffer: ArrayBuffer, fileName: string): Promise<string> {
  console.log('[Edge Function] Uploading PDF to OpenAI Files API');
  
  try {
    const formData = new FormData();
    const blob = new Blob([pdfBuffer], { type: 'application/pdf' });
    formData.append('file', blob, fileName);
    formData.append('purpose', 'assistants');

    const response = await fetch('https://api.openai.com/v1/files', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${OPENAI_API_KEY}`,
      },
      body: formData
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[Edge Function] OpenAI Files API error:', errorText);
      throw new Error(`Failed to upload PDF to OpenAI: ${response.status}`);
    }

    const result = await response.json();
    console.log('[Edge Function] PDF uploaded successfully, file ID:', result.id);
    
    return result.id;

  } catch (error) {
    console.error('[Edge Function] Error uploading PDF to OpenAI:', error);
    throw error;
  }
}

// Create thread and run analysis
async function analyzeWithAssistant(assistantId: string, fileId: string, fileName: string): Promise<any> {
  console.log('[Edge Function] Creating thread and running analysis');
  
  try {
    // Create thread
    const threadResponse = await fetch('https://api.openai.com/v1/threads', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
        'OpenAI-Beta': 'assistants=v2'
      },
      body: JSON.stringify({
        messages: [{
          role: 'user',
          content: `Analyse cette facture/reçu PDF: ${fileName}`,
          attachments: [{
            file_id: fileId,
            tools: [{ type: 'file_search' }]
          }]
        }]
      })
    });

    if (!threadResponse.ok) {
      const errorText = await threadResponse.text();
      console.error('[Edge Function] Error creating thread:', errorText);
      throw new Error(`Failed to create thread: ${threadResponse.status}`);
    }

    const thread = await threadResponse.json();
    console.log('[Edge Function] Thread created:', thread.id);

    // Run the assistant
    const runResponse = await fetch(`https://api.openai.com/v1/threads/${thread.id}/runs`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
        'OpenAI-Beta': 'assistants=v2'
      },
      body: JSON.stringify({
        assistant_id: assistantId
      })
    });

    if (!runResponse.ok) {
      const errorText = await runResponse.text();
      console.error('[Edge Function] Error running assistant:', errorText);
      throw new Error(`Failed to run assistant: ${runResponse.status}`);
    }

    const run = await runResponse.json();
    console.log('[Edge Function] Run started:', run.id);

    // Wait for completion
    let runStatus = run;
    let attempts = 0;
    const maxAttempts = 30;

    while (runStatus.status === 'queued' || runStatus.status === 'in_progress') {
      if (attempts >= maxAttempts) {
        throw new Error('Analysis timeout');
      }

      await new Promise(resolve => setTimeout(resolve, 2000));
      
      const statusResponse = await fetch(`https://api.openai.com/v1/threads/${thread.id}/runs/${run.id}`, {
        headers: {
          'Authorization': `Bearer ${OPENAI_API_KEY}`,
          'OpenAI-Beta': 'assistants=v2'
        }
      });

      if (!statusResponse.ok) {
        throw new Error(`Failed to check run status: ${statusResponse.status}`);
      }

      runStatus = await statusResponse.json();
      console.log('[Edge Function] Run status:', runStatus.status);
      attempts++;
    }

    if (runStatus.status !== 'completed') {
      throw new Error(`Analysis failed with status: ${runStatus.status}`);
    }

    // Get messages
    const messagesResponse = await fetch(`https://api.openai.com/v1/threads/${thread.id}/messages`, {
      headers: {
        'Authorization': `Bearer ${OPENAI_API_KEY}`,
        'OpenAI-Beta': 'assistants=v2'
      }
    });

    if (!messagesResponse.ok) {
      throw new Error(`Failed to get messages: ${messagesResponse.status}`);
    }

    const messages = await messagesResponse.json();
    const assistantMessage = messages.data.find((msg: any) => msg.role === 'assistant');
    
    if (!assistantMessage || !assistantMessage.content[0]?.text?.value) {
      throw new Error('No response from assistant');
    }

    const content = assistantMessage.content[0].text.value;
    console.log('[Edge Function] Assistant response:', content);

    // Extract JSON from response
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.error('[Edge Function] No JSON found in response:', content);
      throw new Error('Pas de JSON valide dans la réponse de l\'assistant');
    }

    const analysisData = JSON.parse(jsonMatch[0]);
    
    // Convert amounts to EUR using historical exchange rates
    const invoiceDate = analysisData.date || new Date().toISOString().split('T')[0];
    const currencyInfo = analysisData.currencySymbols || analysisData.currency || '';
    
    const totalConversion = await convertToEuros(
      parseFloat(analysisData.totalAmount) || 0, 
      currencyInfo, 
      invoiceDate
    );
    
    const beforeTaxConversion = await convertToEuros(
      parseFloat(analysisData.amountBeforeTax) || 0, 
      currencyInfo, 
      invoiceDate
    );
    
    const taxConversion = await convertToEuros(
      parseFloat(analysisData.tax) || 0, 
      currencyInfo, 
      invoiceDate
    );
    
    const normalizedData = {
      date: invoiceDate,
      supplier: analysisData.supplier || 'Fournisseur inconnu',
      category: normalizeCategory(analysisData.category),
      amountBeforeTax: beforeTaxConversion.amount,
      tax: taxConversion.amount,
      totalAmount: totalConversion.amount,
      originalCurrency: totalConversion.originalCurrency,
      exchangeRate: totalConversion.exchangeRate,
      originalAmounts: {
        amountBeforeTax: parseFloat(analysisData.amountBeforeTax) || 0,
        tax: parseFloat(analysisData.tax) || 0,
        totalAmount: parseFloat(analysisData.totalAmount) || 0
      },
      isPdfAnalysis: true
    };

    // Calculate missing amounts if needed
    if (normalizedData.totalAmount > 0 && normalizedData.amountBeforeTax === 0) {
      normalizedData.amountBeforeTax = parseFloat((normalizedData.totalAmount / 1.2).toFixed(2));
      normalizedData.tax = parseFloat((normalizedData.totalAmount - normalizedData.amountBeforeTax).toFixed(2));
    } else if (normalizedData.amountBeforeTax > 0 && normalizedData.totalAmount === 0) {
      normalizedData.tax = parseFloat((normalizedData.amountBeforeTax * 0.2).toFixed(2));
      normalizedData.totalAmount = parseFloat((normalizedData.amountBeforeTax + normalizedData.tax).toFixed(2));
    }

    return normalizedData;

  } catch (error) {
    console.error('[Edge Function] Error in assistant analysis:', error);
    throw error;
  }
}

// Clean up resources
async function cleanup(assistantId?: string, fileId?: string): Promise<void> {
  try {
    if (fileId) {
      await fetch(`https://api.openai.com/v1/files/${fileId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${OPENAI_API_KEY}`,
        }
      });
      console.log('[Edge Function] File deleted:', fileId);
    }

    if (assistantId) {
      await fetch(`https://api.openai.com/v1/assistants/${assistantId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${OPENAI_API_KEY}`,
          'OpenAI-Beta': 'assistants=v2'
        }
      });
      console.log('[Edge Function] Assistant deleted:', assistantId);
    }
  } catch (error) {
    console.error('[Edge Function] Error during cleanup:', error);
  }
}

// Process PDF using OpenAI Assistants API
async function processPdfWithOpenAI(fileUrl: string, fileName: string): Promise<any> {
  console.log('[Edge Function] Processing PDF with OpenAI Assistants API');
  
  if (!OPENAI_API_KEY) {
    throw new Error('OpenAI API key is missing');
  }

  let assistantId: string | null = null;
  let fileId: string | null = null;

  try {
    // Download the PDF file
    console.log('[Edge Function] Downloading PDF from:', fileUrl);
    const response = await fetch(fileUrl);
    
    if (!response.ok) {
      throw new Error(`Failed to download PDF: ${response.status}`);
    }
    
    const pdfBuffer = await response.arrayBuffer();
    console.log('[Edge Function] PDF downloaded, size:', pdfBuffer.byteLength);
    
    // Create assistant
    assistantId = await createAssistant();
    
    // Upload PDF to OpenAI Files API
    fileId = await uploadPdfToOpenAI(pdfBuffer, fileName);
    
    // Analyze with assistant
    const result = await analyzeWithAssistant(assistantId, fileId, fileName);
    
    console.log('[Edge Function] Final PDF analysis:', result);
    return result;

  } catch (error) {
    console.error('[Edge Function] Error in PDF processing:', error);
    throw error;
  } finally {
    // Clean up resources
    await cleanup(assistantId || undefined, fileId || undefined);
  }
}

// Traitement des images avec OpenAI Vision
async function analyzeImageWithOpenAI(imageUrl: string, fileName: string) {
  console.log('[Edge Function] Analyzing image with OpenAI Vision');
  
  if (!OPENAI_API_KEY) {
    throw new Error('OpenAI API key is missing');
  }
  
  const systemPrompt = `Tu es un expert en analyse de factures et reçus en français et anglais.

Analyse cette image de facture/reçu et extrait les informations suivantes. Retourne UNIQUEMENT un objet JSON valide :

{
  "date": "format YYYY-MM-DD",
  "supplier": "nom de l'entreprise qui a émis la facture",
  "category": "une de ces catégories EXACTES: transport, repas, hebergement, fournitures, outils, logiciel, service, internet, telephonie, navigo, autre",
  "amountBeforeTax": nombre (sans symbole monétaire),
  "tax": nombre (montant TVA),
  "totalAmount": nombre (total TTC),
  "currency": "devise détectée (USD, EUR, GBP, CHF, CAD, JPY, etc.)",
  "currencySymbols": "tous les symboles monétaires trouvés dans le document (ex: $, €, £)"
}

RÈGLES IMPORTANTES:
- Utilise les noms de catégories EXACTS de la liste
- Pour les montants, utilise uniquement des nombres (ex: 42.50, pas "42.50€")
- GARDE LA DEVISE ORIGINALE - ne convertis PAS les montants
- Détecte la devise à partir des symboles ($, €, £, ¥) ou du texte (USD, EUR, GBP, etc.)
- Format de date: YYYY-MM-DD
- Mapping des catégories:
  * Supabase, AWS, Google Cloud, Azure, Vercel, Netlify → "outils"
  * Free Mobile, Orange Mobile, SFR Mobile → "telephonie"
  * Free (Freebox), Orange Fiber, SFR Box → "internet"
  * SNCF, Taxi, Uber → "transport"
  * Noms de restaurants → "repas"
  * Noms d'hôtels → "hebergement"

Retourne UNIQUEMENT l'objet JSON avec les vraies données extraites de l'image.`;

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${OPENAI_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: systemPrompt
          },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `Analyse cette facture/reçu: ${fileName}`
              },
              {
                type: 'image_url',
                image_url: {
                  url: imageUrl,
                  detail: 'high'
                }
              }
            ]
          }
        ],
        max_tokens: 500,
        temperature: 0.1
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[Edge Function] OpenAI Vision API error:', errorText);
      throw new Error(`OpenAI API error: ${response.status}`);
    }

    const result = await response.json();
    const content = result.choices[0]?.message?.content;
    
    if (!content) {
      throw new Error('Pas de réponse d\'OpenAI Vision');
    }

    console.log('[Edge Function] OpenAI Vision response:', content);

    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('Pas de JSON valide dans la réponse OpenAI');
    }

    const analysisData = JSON.parse(jsonMatch[0]);
    
    // Convert amounts to EUR using historical exchange rates
    const invoiceDate = analysisData.date || new Date().toISOString().split('T')[0];
    const currencyInfo = analysisData.currencySymbols || analysisData.currency || '';
    
    const totalConversion = await convertToEuros(
      parseFloat(analysisData.totalAmount) || 0, 
      currencyInfo, 
      invoiceDate
    );
    
    const beforeTaxConversion = await convertToEuros(
      parseFloat(analysisData.amountBeforeTax) || 0, 
      currencyInfo, 
      invoiceDate
    );
    
    const taxConversion = await convertToEuros(
      parseFloat(analysisData.tax) || 0, 
      currencyInfo, 
      invoiceDate
    );
    
    const normalizedData = {
      date: invoiceDate,
      supplier: analysisData.supplier || 'Fournisseur inconnu',
      category: normalizeCategory(analysisData.category),
      amountBeforeTax: beforeTaxConversion.amount,
      tax: taxConversion.amount,
      totalAmount: totalConversion.amount,
      originalCurrency: totalConversion.originalCurrency,
      exchangeRate: totalConversion.exchangeRate,
      originalAmounts: {
        amountBeforeTax: parseFloat(analysisData.amountBeforeTax) || 0,
        tax: parseFloat(analysisData.tax) || 0,
        totalAmount: parseFloat(analysisData.totalAmount) || 0
      },
      isImageAnalysis: true
    };

    // Calculate missing amounts if needed
    if (normalizedData.totalAmount > 0 && normalizedData.amountBeforeTax === 0) {
      normalizedData.amountBeforeTax = parseFloat((normalizedData.totalAmount / 1.2).toFixed(2));
      normalizedData.tax = parseFloat((normalizedData.totalAmount - normalizedData.amountBeforeTax).toFixed(2));
    } else if (normalizedData.amountBeforeTax > 0 && normalizedData.totalAmount === 0) {
      normalizedData.tax = parseFloat((normalizedData.amountBeforeTax * 0.2).toFixed(2));
      normalizedData.totalAmount = parseFloat((normalizedData.amountBeforeTax + normalizedData.tax).toFixed(2));
    }

    console.log('[Edge Function] Final image analysis:', normalizedData);
    return normalizedData;

  } catch (error) {
    console.error('[Edge Function] Error in image analysis:', error);
    throw error;
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log('[Edge Function] Request received');

    const requestData = await req.json();
    console.log('[Edge Function] Request data:', { 
      hasFileUrl: !!requestData.fileUrl, 
      fileName: requestData.fileName 
    });

    const { fileUrl, fileName } = requestData;

    if (!fileUrl || !fileName) {
      throw new Error('URL du fichier et nom requis');
    }

    // Détection du type de fichier
    const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
    const pdfExtensions = ['.pdf'];
    
    const isImage = imageExtensions.some(ext => 
      fileName.toLowerCase().endsWith(ext)
    );
    
    const isPdf = pdfExtensions.some(ext => 
      fileName.toLowerCase().endsWith(ext)
    );

    if (!isImage && !isPdf) {
      throw new Error('Seuls les fichiers image (JPG, JPEG, PNG, GIF, WebP) et PDF sont supportés.');
    }

    let analysisResult;

    if (isImage) {
      console.log('[Edge Function] Processing image:', fileName);
      analysisResult = await analyzeImageWithOpenAI(fileUrl, fileName);
    } else if (isPdf) {
      console.log('[Edge Function] Processing PDF with OpenAI Assistants API:', fileName);
      analysisResult = await processPdfWithOpenAI(fileUrl, fileName);
    }

    return new Response(JSON.stringify({
      success: true,
      data: analysisResult
    }), {
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json'
      }
    });

  } catch (error) {
    console.error('[Edge Function] Global error:', error);
    
    return new Response(JSON.stringify({
      success: false,
      error: error.message || 'Erreur inconnue'
    }), {
      status: 500,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json'
      }
    });
  }
}); 