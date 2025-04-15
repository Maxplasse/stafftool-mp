import { useState, useRef, FC, useEffect } from 'react';
import { Dialog, DialogHeader, DialogTitle, DialogPortal, DialogOverlay } from '@/components/ui/dialog';
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { cn } from "@/lib/utils";
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import html2canvas from 'html2canvas';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import * as React from 'react';

// Custom DialogContent without the close button
const DialogContentWithoutCloseButton = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        "fixed left-[50%] top-[50%] z-50 grid w-full max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 border bg-background p-6 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] sm:rounded-lg",
        className
      )}
      {...props}
    >
      {children}
      {/* No close button here */}
    </DialogPrimitive.Content>
  </DialogPortal>
));
DialogContentWithoutCloseButton.displayName = DialogPrimitive.Content.displayName;

// Airtable configuration from environment variables
const AIRTABLE_BASE_ID = import.meta.env.VITE_AIRTABLE_BASE_ID;
const AIRTABLE_TABLE_ID = import.meta.env.VITE_AIRTABLE_TABLE_ID;
const AIRTABLE_API_TOKEN = import.meta.env.VITE_AIRTABLE_API_TOKEN;

type FeedbackStep = 'type' | 'screenshot' | 'form';

const FeedbackButton: FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [step, setStep] = useState<FeedbackStep>('type');
  const [feedbackType, setFeedbackType] = useState<'Bug' | 'Suggestion' | null>(null);
  const [name, setName] = useState('');
  const [feedback, setFeedback] = useState('');
  const [bugSeverity, setBugSeverity] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [screenshotData, setScreenshotData] = useState<string | null>(null);
  const [isFeedbackMode, setIsFeedbackMode] = useState(false);
  const selectionBoxRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const { toast } = useToast();
  const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

  // Add a style element to hide the close button when component mounts
  useEffect(() => {
    const style = document.createElement('style');
    style.innerHTML = `
      [role="dialog"] > button[data-state] {
        display: none !important;
      }
    `;
    document.head.appendChild(style);
    
    return () => {
      if (document.head.contains(style)) {
        document.head.removeChild(style);
      }
    };
  }, []);

  // Check if URL contains /feedback
  useEffect(() => {
    const checkFeedbackMode = () => {
      setIsFeedbackMode(window.location.pathname.includes('/feedback') || isOpen);
    };
    
    checkFeedbackMode();
    
    // Listen for navigation events
    window.addEventListener('popstate', checkFeedbackMode);
    
    return () => {
      window.removeEventListener('popstate', checkFeedbackMode);
    };
  }, [isOpen]);

  // Functions for URL manipulation on hover
  const handleMouseEnter = () => {
    if (!window.location.pathname.includes('/feedback')) {
      const newUrl = window.location.pathname + (window.location.pathname.endsWith('/') ? '' : '/') + 'feedback' + window.location.search;
      window.history.replaceState({}, '', newUrl);
    }
  };

  const handleMouseLeave = () => {
    if (window.location.pathname.includes('/feedback') && !isOpen) {
      const newUrl = window.location.pathname.replace('/feedback', '') + window.location.search;
      window.history.replaceState({}, '', newUrl);
    }
  };

  const exitFeedbackMode = () => {
    if (window.location.pathname.includes('/feedback')) {
      const newUrl = window.location.pathname.replace('/feedback', '') + window.location.search;
      window.history.replaceState({}, '', newUrl);
    }
    setIsFeedbackMode(false);
    if (isOpen) {
      handleClose();
    }
  };

  // Use a global click handler to capture clicks on modals
  useEffect(() => {
    const handleGlobalClick = (e: MouseEvent) => {
      if (!buttonRef.current) return;
      
      // Get feedback button position
      const buttonRect = buttonRef.current.getBoundingClientRect();
      
      // Check if click is in the area of the feedback button
      // Add a little extra space around the button for easier clicking
      const buffer = 10;
      const isInButtonArea = (
        e.clientX >= buttonRect.left - buffer &&
        e.clientX <= buttonRect.right + buffer &&
        e.clientY >= buttonRect.top - buffer &&
        e.clientY <= buttonRect.bottom + buffer
      );
      
      if (isInButtonArea) {
        // Prevent the original click and trigger our feedback button
        e.stopPropagation();
        e.preventDefault();
        
        // If there's a dialog overlay active, this will stop it from closing
        if (e.target instanceof HTMLElement && 
           (e.target.classList.contains('dialog-overlay') || 
            e.target.getAttribute('data-state') === 'open' && 
            (e.target.getAttribute('role') === 'dialog' || 
             e.target.classList.contains('backdrop')))) {
          e.stopImmediatePropagation();
        }
        
        // Add /feedback to the URL if it's not there
        if (!window.location.pathname.includes('/feedback')) {
          const newUrl = window.location.pathname + (window.location.pathname.endsWith('/') ? '' : '/') + 'feedback' + window.location.search;
          window.history.replaceState({}, '', newUrl);
        }
        
        // Trigger the feedback dialog
        setIsOpen(true);
        
        return false;
      }
    };
    
    // Capture clicks at the document level, in the capture phase
    // This ensures we get the click before other handlers
    document.addEventListener('click', handleGlobalClick, { capture: true });
    
    return () => {
      document.removeEventListener('click', handleGlobalClick, { capture: true });
    };
  }, []);

  const handleOpen = () => {
    // Add /feedback to the URL if it's not there
    if (!window.location.pathname.includes('/feedback')) {
      const newUrl = window.location.pathname + (window.location.pathname.endsWith('/') ? '' : '/') + 'feedback' + window.location.search;
      window.history.replaceState({}, '', newUrl);
    }
    setIsOpen(true);
    setIsFeedbackMode(true);
  };

  const handleClose = () => {
    // No need to modify URL here as it's now handled in the Dialog's onOpenChange
    
    setIsOpen(false);
    // Reset form
    setStep('type');
    setFeedbackType(null);
    setName('');
    setFeedback('');
    setBugSeverity('');
    setScreenshotData(null);
    setIsFeedbackMode(false);
    if (selectionBoxRef.current && selectionBoxRef.current.parentNode) {
      selectionBoxRef.current.parentNode.removeChild(selectionBoxRef.current);
      selectionBoxRef.current = null;
    }
    document.body.style.border = '';
    document.body.style.cursor = 'default';
  };

  const handleTypeSelect = (type: 'Bug' | 'Suggestion') => {
    setFeedbackType(type);
    if (isMobile) {
      // Skip screenshot on mobile devices
      setStep('form');
    } else {
      setStep('screenshot');
    }
  };

  const startScreenshotSelection = () => {
    setIsCapturing(true);
    setIsOpen(false); // Close dialog while capturing

    // Add a border to indicate screenshot mode
    document.body.style.border = '2px solid #F44242';
    document.body.style.cursor = 'crosshair';

    // Create a small tag to indicate screenshot mode
    const instructionTag = document.createElement('div');
    instructionTag.textContent = 'Sélectionnez une zone pour la capture d\'écran';
    Object.assign(instructionTag.style, {
      position: 'fixed',
      top: '10px',
      left: '10px',
      background: '#F44242',
      color: 'white',
      padding: '8px 12px',
      borderRadius: '4px',
      zIndex: '9999',
      fontSize: '14px',
      fontWeight: 'bold'
    });
    document.body.appendChild(instructionTag);

    const handleMouseDown = (e: MouseEvent) => {
      const startX = e.clientX;
      const startY = e.clientY;
      
      const selectionBox = document.createElement('div');
      Object.assign(selectionBox.style, {
        position: 'fixed',
        border: '2px dashed #F44242',
        background: 'rgba(244, 66, 66, 0.1)',
        zIndex: '10000',
        top: `${startY}px`,
        left: `${startX}px`,
        width: '0',
        height: '0'
      });
      document.body.appendChild(selectionBox);
      selectionBoxRef.current = selectionBox;

      const handleMouseMove = (e: MouseEvent) => {
        if (selectionBoxRef.current) {
          const endX = e.clientX;
          const endY = e.clientY;
          
          selectionBoxRef.current.style.left = `${Math.min(startX, endX)}px`;
          selectionBoxRef.current.style.top = `${Math.min(startY, endY)}px`;
          selectionBoxRef.current.style.width = `${Math.abs(endX - startX)}px`;
          selectionBoxRef.current.style.height = `${Math.abs(endY - startY)}px`;
        }
      };
      
      const handleMouseUp = () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
        
        // Capture the screenshot of the selected area
        if (selectionBoxRef.current) {
          const rect = selectionBoxRef.current.getBoundingClientRect();
          
          if (rect.width > 10 && rect.height > 10) {
            captureScreenshot(rect);
          } else {
            toast({
              variant: 'destructive',
              title: 'Sélection trop petite',
              description: 'Veuillez sélectionner une zone plus grande.'
            });
            
            // Clear selection and restart
            if (selectionBoxRef.current && selectionBoxRef.current.parentNode) {
              selectionBoxRef.current.parentNode.removeChild(selectionBoxRef.current);
              selectionBoxRef.current = null;
            }
          }
        }
      };
      
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    };
    
    document.addEventListener('mousedown', handleMouseDown, { once: true });

    // Allow user to cancel with escape key
    const escHandler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        document.body.style.border = '';
        document.body.style.cursor = 'default';
        if (instructionTag.parentNode) {
          instructionTag.parentNode.removeChild(instructionTag);
        }
        if (selectionBoxRef.current && selectionBoxRef.current.parentNode) {
          selectionBoxRef.current.parentNode.removeChild(selectionBoxRef.current);
          selectionBoxRef.current = null;
        }
        document.removeEventListener('keydown', escHandler);
        setIsCapturing(false);
        setIsOpen(true);
      }
    };
    document.addEventListener('keydown', escHandler);
  };

  const captureScreenshot = async (rect: DOMRect) => {
    try {
      const canvas = await html2canvas(document.body, {
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height,
        backgroundColor: null
      });
      
      setScreenshotData(canvas.toDataURL('image/png'));
    } catch (error) {
      console.error('Error capturing screenshot:', error);
      toast({
        variant: 'destructive',
        title: 'Erreur',
        description: 'Erreur lors de la capture d\'écran.'
      });
    } finally {
      // Clean up
      document.body.style.border = '';
      document.body.style.cursor = 'default';
      
      // Remove instruction tag
      const instructionTag = document.querySelector('div[style*="position: fixed"][style*="background: rgb(244, 66, 66)"]');
      if (instructionTag && instructionTag.parentNode) {
        instructionTag.parentNode.removeChild(instructionTag);
      }
      
      if (selectionBoxRef.current && selectionBoxRef.current.parentNode) {
        selectionBoxRef.current.parentNode.removeChild(selectionBoxRef.current);
        selectionBoxRef.current = null;
      }
      
      setIsCapturing(false);
      setStep('form');
      setIsOpen(true);
    }
  };

  const skipScreenshot = () => {
    setStep('form');
  };

  // Function to send feedback to Airtable
  const sendToAirtable = async (feedbackData: any) => {
    const baseUrl = `https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/${AIRTABLE_TABLE_ID}`;
    
    // Simple function to get severity emoji
    const getSeverityEmoji = (severity: string): string => {
      const emojiMap = {
        "Aesthetic Issue": "👀", // Eyes for aesthetic issues
        "Minor Bug": "🔵",      // Blue circle for minor
        "Major Bug": "🟠",      // Orange circle for major
        "Blocking Bug": "🔴",   // Red circle for blocking
      };
      return emojiMap[severity] || "❓"; // Question mark for unspecified
    };
    
    // Get translated severity
    const translateSeverity = (severity: string): string => {
      const translationMap = {
        "Aesthetic Issue": "Problème esthétique",
        "Minor Bug": "Bug mineur",
        "Major Bug": "Bug majeur",
        "Blocking Bug": "Bug bloquant"
      };
      return translationMap[severity] || "Non spécifié";
    };
    
    // Format data for Airtable - only include fields that exist in the table
    const record = {
      fields: {
        "Feedback": feedbackData.feedbackText,
        "Feedback Type": feedbackData.type,
        "Bug Severity": feedbackData.type === "Bug" 
          ? (feedbackData.severity 
              ? `${getSeverityEmoji(feedbackData.severity)} ${translateSeverity(feedbackData.severity)}` 
              : "❓ Non spécifié") 
          : "💡 Suggestion"
      }
    };
    
    // Add additional context in the feedback text if needed
    const contextInfo = [
      `Submitted by: ${feedbackData.name || 'Anonymous'}`,
      feedbackData.type === "Bug" 
        ? `Sévérité: ${feedbackData.severity ? getSeverityEmoji(feedbackData.severity) + ' ' + translateSeverity(feedbackData.severity) : '❓ Non spécifié'}`
        : '',
      `URL: ${feedbackData.url}`,
      `Date: ${new Date(feedbackData.timestamp).toLocaleString()}`
    ].filter(Boolean).join('\n');
    
    // Append context to feedback
    record.fields["Feedback"] = `${record.fields["Feedback"]}\n\n--- Additional Info ---\n${contextInfo}`;
    
    try {
      // Step 1: Create the record first
      const createResponse = await fetch(baseUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${AIRTABLE_API_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ records: [record] })
      });
      
      if (!createResponse.ok) {
        const errorData = await createResponse.json();
        console.error('Airtable error creating record:', errorData);
        throw new Error(errorData.error?.message || 'Failed to submit feedback');
      }
      
      const responseData = await createResponse.json();
      const recordId = responseData.records[0].id;
      
      // Step 2: If there's a screenshot, upload it as an attachment
      if (feedbackData.screenshot && recordId) {
        try {
          // Remove the "data:image/png;base64," prefix from the data URL
          const base64Data = feedbackData.screenshot.split(',')[1];
          
          // Upload the attachment using Airtable's attachment upload endpoint
          const attachmentUrl = `https://content.airtable.com/v0/${AIRTABLE_BASE_ID}/${recordId}/Screenshot/uploadAttachment`;
          
          const attachmentResponse = await fetch(attachmentUrl, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${AIRTABLE_API_TOKEN}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              contentType: 'image/png',
              file: base64Data,
              filename: `screenshot_${new Date().getTime()}.png`
            })
          });
          
          if (!attachmentResponse.ok) {
            console.error('Failed to upload screenshot attachment:', await attachmentResponse.json());
            // Don't throw an error here - we already created the record successfully
            // Just log the error but allow the submission to be considered successful
          } else {
            console.log('Screenshot uploaded successfully');
          }
        } catch (attachmentError) {
          console.error('Error uploading attachment:', attachmentError);
          // Again, don't throw, just log the error
        }
      }
      
      return responseData;
    } catch (error) {
      console.error('Error sending to Airtable:', error);
      throw error;
    }
  };

  const handleSubmit = async () => {
    if (!feedbackType) {
      toast({
        variant: 'destructive',
        title: 'Erreur',
        description: 'Veuillez sélectionner un type de feedback.'
      });
      return;
    }

    if (!feedback.trim()) {
      toast({
        variant: 'destructive',
        title: 'Erreur',
        description: 'Veuillez décrire votre feedback.'
      });
      return;
    }

    setIsSubmitting(true);

    try {
      // Prepare feedback data
      const feedbackData = {
        type: feedbackType,
        name: name || 'Anonymous',
        feedbackText: feedback,
        severity: feedbackType === 'Bug' ? bugSeverity : null,
        url: window.location.href,
        userAgent: navigator.userAgent,
        screenSize: `${window.innerWidth}x${window.innerHeight}`,
        timestamp: new Date().toISOString(),
        screenshot: screenshotData
      };

      // Send to Airtable
      await sendToAirtable(feedbackData);

      // Remove /feedback from URL immediately after successful submission
      if (window.location.pathname.includes('/feedback')) {
        const newUrl = window.location.pathname.replace('/feedback', '') + window.location.search;
        window.history.replaceState({}, '', newUrl);
      }

      toast({
        title: 'Merci pour votre feedback!',
        description: 'Votre feedback a été envoyé avec succès.'
      });
      
      handleClose();
    } catch (error) {
      console.error('Error submitting feedback:', error);
      toast({
        variant: 'destructive',
        title: 'Erreur',
        description: 'Une erreur est survenue lors de l\'envoi du feedback.'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Effect to start screenshot capture when entering screenshot step
  useEffect(() => {
    if (step === 'screenshot' && !isCapturing) {
      startScreenshotSelection();
    }
  }, [step, isCapturing]);

  return (
    <>
      {createPortal(
        <div 
          className="fixed top-0 right-0 h-full flex items-center pointer-events-none"
          style={{ zIndex: 99999 }}
        >
          <button
            ref={buttonRef}
            className="transform -translate-y-1/2 rotate-[270deg] origin-right text-white border-none py-3 px-6 rounded-t-lg cursor-pointer font-medium pointer-events-auto"
            onClick={(e) => {
              e.stopPropagation();
              handleOpen();
            }}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            style={{ 
              backgroundColor: '#F44242',
              marginRight: '14px'
            }}
          >
            Feedback
          </button>
          
          {isFeedbackMode && (
            <button
              className="fixed top-4 right-4 bg-red-500 text-white rounded-full w-10 h-10 flex items-center justify-center cursor-pointer shadow-lg pointer-events-auto z-[100000] hover:bg-red-600"
              onClick={exitFeedbackMode}
              title="Exit feedback mode"
            >
              <span className="text-xl font-bold">✕</span>
            </button>
          )}
        </div>,
        document.body
      )}

      {isOpen && (
        <Dialog open={isOpen} onOpenChange={(open) => {
          if (!open) {
            // Remove /feedback from URL when closing the dialog
            if (window.location.pathname.includes('/feedback')) {
              const newUrl = window.location.pathname.replace('/feedback', '') + window.location.search;
              window.history.replaceState({}, '', newUrl);
              setIsFeedbackMode(false);
            }
            handleClose();
          }
        }}>
          <DialogContentWithoutCloseButton className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>
                {step === 'type' 
                  ? 'Choisissez le type de feedback'
                  : step === 'screenshot'
                  ? 'Capture d\'écran'
                  : 'Soumettez votre feedback'}
              </DialogTitle>
            </DialogHeader>

            {step === 'type' ? (
              // Step 1: Choose feedback type
              <div className="space-y-4 mt-4">
                <div 
                  className="p-4 border rounded-md cursor-pointer transition-colors hover:border-red-500"
                  onClick={() => handleTypeSelect('Bug')}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">🐞</span>
                    <div>
                      <h4 className="font-medium">Signaler un bug</h4>
                      <p className="text-sm text-gray-500">Quelque chose ne fonctionne pas comme prévu ?</p>
                    </div>
                  </div>
                </div>

                <div 
                  className="p-4 border rounded-md cursor-pointer transition-colors hover:border-red-500"
                  onClick={() => handleTypeSelect('Suggestion')}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">💡</span>
                    <div>
                      <h4 className="font-medium">Suggérer une idée</h4>
                      <p className="text-sm text-gray-500">Vous avez une suggestion pour améliorer l'application ?</p>
                    </div>
                  </div>
                </div>
              </div>
            ) : step === 'screenshot' ? (
              // Step 2: Screenshot capture (this is a placeholder, actual capture happens outside the dialog)
              <div className="space-y-4 mt-4 text-center">
                <p>Sélectionnez une zone de l'écran à capturer</p>
                <p className="text-sm text-gray-500">Le mode capture est actif. Cliquez et glissez pour capturer une zone.</p>
                <Button onClick={skipScreenshot}>Ignorer cette étape</Button>
              </div>
            ) : (
              // Step 3: Feedback form
              <div className="space-y-4 mt-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Votre nom</Label>
                  <Input 
                    id="name" 
                    placeholder="Prénom Nom" 
                    value={name} 
                    onChange={(e) => setName(e.target.value)} 
                  />
                </div>

                {feedbackType === 'Bug' && (
                  <div className="space-y-2">
                    <Label htmlFor="bug-severity">Sévérité du bug</Label>
                    <select 
                      id="bug-severity" 
                      className="w-full p-2 border border-input rounded-md text-destructive"
                      value={bugSeverity}
                      onChange={(e) => setBugSeverity(e.target.value)}
                    >
                      <option value="" disabled>Catégorisez votre bug</option>
                      <option value="Aesthetic Issue">👀 Problème esthétique</option>
                      <option value="Minor Bug">🔵 Bug mineur</option>
                      <option value="Major Bug">🟠 Bug majeur</option>
                      <option value="Blocking Bug">🔴 Bug bloquant</option>
                    </select>
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="feedback-text">Décrivez votre feedback</Label>
                  <Textarea 
                    id="feedback-text" 
                    placeholder="Décrivez votre feedback ici..."
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    rows={5}
                  />
                </div>

                {screenshotData && (
                  <div className="space-y-2">
                    <Label>Capture d'écran</Label>
                    <div className="border rounded-md p-2 max-h-[150px] overflow-hidden relative group">
                      <img 
                        src={screenshotData} 
                        alt="Screenshot" 
                        className="max-w-full mx-auto"
                      />
                      <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Button 
                          variant="destructive" 
                          size="sm" 
                          onClick={() => setScreenshotData(null)}
                          className="h-6 w-6 p-0"
                        >
                          ✕
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-4">
                  <Button variant="outline" onClick={() => {
                    // Remove /feedback from URL when canceling
                    if (window.location.pathname.includes('/feedback')) {
                      const newUrl = window.location.pathname.replace('/feedback', '') + window.location.search;
                      window.history.replaceState({}, '', newUrl);
                    }
                    handleClose();
                  }}>
                    Annuler
                  </Button>
                  <Button 
                    onClick={handleSubmit} 
                    style={{ backgroundColor: '#F44242' }}
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? 'Envoi...' : 'Envoyer le feedback'}
                  </Button>
                </div>
                
                <div className="text-right text-sm font-semibold" style={{ color: '#F44242' }}>
                  Powered by Digilityx
                </div>
              </div>
            )}
          </DialogContentWithoutCloseButton>
        </Dialog>
      )}
    </>
  );
};

export default FeedbackButton; 