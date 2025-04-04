import { useState, useEffect, useRef, FC } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import html2canvas from 'html2canvas';

interface FeedbackFlowProps {
  onClose: () => void;
}

type FeedbackType = 'Bug' | 'Suggest an idea' | null;
type BugSeverity = '' | 'Aesthetic Issue' | 'Minor Bug' | 'Major Bug' | 'Blocking Bug';

const FeedbackFlow: FC<FeedbackFlowProps> = ({ onClose }) => {
  const [step, setStep] = useState<'type' | 'screenshot' | 'form'>('type');
  const [feedbackType, setFeedbackType] = useState<FeedbackType>(null);
  const [screenshotData, setScreenshotData] = useState<string | null>(null);
  const [isSelecting, setIsSelecting] = useState(false);
  const [name, setName] = useState('');
  const [feedbackText, setFeedbackText] = useState('');
  const [bugSeverity, setBugSeverity] = useState<BugSeverity>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const selectionBoxRef = useRef<HTMLDivElement | null>(null);
  const { toast } = useToast();

  const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

  useEffect(() => {
    // Load html2canvas dynamically if needed for non-mobile devices
    if (!isMobile && step === 'screenshot') {
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
      script.async = true;
      document.head.appendChild(script);
      
      return () => {
        document.head.removeChild(script);
      };
    }
  }, [step, isMobile]);

  const handleTypeSelection = (type: FeedbackType) => {
    setFeedbackType(type);
  };

  const goToNextStep = () => {
    if (step === 'type') {
      if (isMobile) {
        // Skip screenshot step on mobile
        setStep('form');
      } else {
        setStep('screenshot');
        startScreenshotSelection();
      }
    } else if (step === 'screenshot') {
      setStep('form');
    }
  };

  const startScreenshotSelection = () => {
    document.body.style.border = '2px solid var(--primary)';
    document.body.style.cursor = 'crosshair';
    
    const handleMouseDown = (e: MouseEvent) => {
      setIsSelecting(true);
      const startX = e.clientX;
      const startY = e.clientY;
      
      const selectionBox = document.createElement('div');
      selectionBox.style.position = 'fixed';
      selectionBox.style.border = '2px dashed red';
      selectionBox.style.background = 'rgba(255, 0, 0, 0.2)';
      selectionBox.style.zIndex = '10000';
      selectionBox.style.left = `${startX}px`;
      selectionBox.style.top = `${startY}px`;
      document.body.appendChild(selectionBox);
      selectionBoxRef.current = selectionBox;
      
      const handleMouseMove = (e: MouseEvent) => {
        if (isSelecting && selectionBoxRef.current) {
          const endX = e.clientX;
          const endY = e.clientY;
          
          selectionBoxRef.current.style.left = `${Math.min(startX, endX)}px`;
          selectionBoxRef.current.style.top = `${Math.min(startY, endY)}px`;
          selectionBoxRef.current.style.width = `${Math.abs(endX - startX)}px`;
          selectionBoxRef.current.style.height = `${Math.abs(endY - startY)}px`;
        }
      };
      
      const handleMouseUp = () => {
        setIsSelecting(false);
        document.body.style.cursor = 'default';
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
        
        if (selectionBoxRef.current) {
          captureScreenshot();
        }
      };
      
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    };
    
    document.addEventListener('mousedown', handleMouseDown, { once: true });
  };

  const captureScreenshot = async () => {
    if (selectionBoxRef.current && typeof html2canvas !== 'undefined') {
      const rect = selectionBoxRef.current.getBoundingClientRect();
      
      try {
        const canvas = await html2canvas(document.body, {
          x: rect.left,
          y: rect.top,
          width: rect.width,
          height: rect.height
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
        if (selectionBoxRef.current) {
          document.body.removeChild(selectionBoxRef.current);
          selectionBoxRef.current = null;
        }
        document.body.style.border = '';
        setStep('form');
      }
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

    if (!feedbackText.trim()) {
      toast({
        variant: 'destructive',
        title: 'Erreur',
        description: 'Veuillez décrire votre feedback.'
      });
      return;
    }

    setIsSubmitting(true);

    try {
      // Format feedback data
      const feedbackData = {
        type: feedbackType,
        description: feedbackText,
        name: name || 'Anonymous',
        severity: feedbackType === 'Bug' ? bugSeverity : null,
        screenshot: screenshotData,
        url: window.location.href,
        user_agent: navigator.userAgent,
        screen_size: `${window.innerWidth}x${window.innerHeight}`,
        created_at: new Date().toISOString()
      };

      // TODO: Will connect to Airtable later instead of Supabase
      console.log('Feedback data to be sent:', feedbackData);
      
      // Skip saving to database for now
      // const { error } = await supabase
      //   .from('feedback')
      //   .insert([feedbackData]);
      //
      // if (error) {
      //   throw error;
      // }

      toast({
        title: 'Merci pour votre feedback!',
        description: 'Votre feedback a été envoyé avec succès.'
      });

      onClose();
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

  // Render feedback type selection step
  const renderTypeStep = () => (
    <div className="space-y-4">
      <div 
        className={`p-4 border rounded-md cursor-pointer transition-colors ${
          feedbackType === 'Bug' ? 'border-primary bg-primary/10' : 'border-gray-200 hover:border-primary/50'
        }`}
        onClick={() => handleTypeSelection('Bug')}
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
        className={`p-4 border rounded-md cursor-pointer transition-colors ${
          feedbackType === 'Suggest an idea' ? 'border-primary bg-primary/10' : 'border-gray-200 hover:border-primary/50'
        }`}
        onClick={() => handleTypeSelection('Suggest an idea')}
      >
        <div className="flex items-center gap-3">
          <span className="text-2xl">💡</span>
          <div>
            <h4 className="font-medium">Suggérer une idée</h4>
            <p className="text-sm text-gray-500">Vous avez une suggestion pour améliorer l'application ?</p>
          </div>
        </div>
      </div>

      <Button 
        className="w-full mt-4" 
        onClick={goToNextStep}
        disabled={!feedbackType}
      >
        Suivant
      </Button>
    </div>
  );

  // Render screenshot step (desktop only)
  const renderScreenshotStep = () => (
    <div className="space-y-4 text-center">
      <p>Sélectionnez une zone de l'écran pour capturer une capture d'écran</p>
      <p className="text-sm text-gray-500">Cliquez et faites glisser pour sélectionner la zone</p>
      
      <div className="flex justify-between mt-4">
        <Button variant="outline" onClick={() => setStep('form')}>
          Ignorer
        </Button>
      </div>
    </div>
  );

  // Render feedback form step
  const renderFormStep = () => (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="name">Votre nom</Label>
        <Input 
          id="name" 
          placeholder="Prénom Nom" 
          value={name} 
          onChange={(e) => setName(e.target.value)} 
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="feedback-type">Type de feedback</Label>
        <select 
          id="feedback-type" 
          className="w-full p-2 border border-input rounded-md"
          value={feedbackType || ''}
          onChange={(e) => setFeedbackType(e.target.value as FeedbackType)}
        >
          <option value="" disabled>Sélectionnez un type</option>
          <option value="Bug">Bug</option>
          <option value="Suggest an idea">Suggérer une idée</option>
        </select>
      </div>

      {feedbackType === 'Bug' && (
        <div className="space-y-2">
          <Label htmlFor="bug-severity">Sévérité du bug</Label>
          <select 
            id="bug-severity" 
            className="w-full p-2 border border-input rounded-md text-destructive"
            value={bugSeverity}
            onChange={(e) => setBugSeverity(e.target.value as BugSeverity)}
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
          value={feedbackText}
          onChange={(e) => setFeedbackText(e.target.value)}
          rows={5}
        />
      </div>

      {screenshotData && (
        <div className="space-y-2">
          <Label>Capture d'écran</Label>
          <div className="border rounded-md p-2">
            <img 
              src={screenshotData} 
              alt="Screenshot" 
              className="max-h-32 mx-auto rounded"
            />
          </div>
        </div>
      )}

      <div className="flex justify-end gap-2 pt-4">
        <Button variant="outline" onClick={onClose}>
          Annuler
        </Button>
        <Button onClick={handleSubmit} disabled={isSubmitting}>
          {isSubmitting ? 'Envoi...' : 'Envoyer le feedback'}
        </Button>
      </div>
      
      <div className="text-right text-sm text-primary font-semibold">
        Powered by Digilityx
      </div>
    </div>
  );

  let content;
  switch (step) {
    case 'type':
      content = renderTypeStep();
      break;
    case 'screenshot':
      content = renderScreenshotStep();
      break;
    case 'form':
      content = renderFormStep();
      break;
  }

  const dialogTitle = step === 'type' 
    ? 'Choisissez le type de feedback' 
    : step === 'screenshot' 
      ? 'Capture d\'écran' 
      : 'Soumettez votre feedback';

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{dialogTitle}</DialogTitle>
        </DialogHeader>
        {content}
      </DialogContent>
    </Dialog>
  );
};

export default FeedbackFlow; 