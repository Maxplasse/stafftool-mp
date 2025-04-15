import { useEffect } from 'react';

type PreventDialogCloseProps = {
  /**
   * URL pattern to check for. If present in the current URL, dialog closing will be prevented.
   * @default '/feedback'
   */
  urlPattern?: string;
}

/**
 * A component that prevents Radix UI dialogs from closing when URL contains a specific pattern.
 * 
 * Simply add this component as a child of DialogContent.
 * 
 * Example usage:
 * 
 * ```
 * <Dialog>
 *   <DialogContent>
 *     <PreventDialogClose urlPattern="/feedback" />
 *     Dialog content here
 *   </DialogContent>
 * </Dialog>
 * ```
 */
export function PreventDialogClose({ urlPattern = '/feedback' }: PreventDialogCloseProps) {
  useEffect(() => {
    // Check if URL contains the pattern
    const shouldPrevent = window.location.pathname.includes(urlPattern);
    if (!shouldPrevent) return;

    // Find all elements that could close the dialog
    const preventCloseEvents = (e: Event) => {
      if (shouldPrevent) {
        e.stopPropagation();
        e.preventDefault();
      }
    };

    // Prevent escape key from closing the dialog
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && shouldPrevent) {
        e.stopPropagation();
        e.preventDefault();
      }
    };

    // Handle clicks specifically on overlay elements which would normally close the dialog
    const handleOverlayClick = (e: MouseEvent) => {
      if (!shouldPrevent) return;
      
      const target = e.target as HTMLElement;
      // Check if click is on dialog overlay
      const isOverlay = target.classList.contains('fixed') && 
                         target.classList.contains('inset-0') && 
                         target.classList.contains('z-50');
      
      if (isOverlay) {
        e.stopPropagation();
        e.preventDefault();
      }
    };

    // Prevent clicks outside from closing
    document.addEventListener('pointerdown', preventCloseEvents, true);
    document.addEventListener('click', handleOverlayClick, true);
    document.addEventListener('keydown', handleKeyDown, true);

    // Find and directly patch Radix overlay elements
    const overlays = document.querySelectorAll('[data-radix-dialog-overlay]');
    overlays.forEach(overlay => {
      overlay.addEventListener('click', preventCloseEvents, true);
      overlay.addEventListener('pointerdown', preventCloseEvents, true);
    });

    // Override the Radix UI close button behavior
    const closeButtons = document.querySelectorAll('[data-radix-collection-item]');
    closeButtons.forEach(button => {
      button.addEventListener('click', preventCloseEvents, true);
    });

    return () => {
      document.removeEventListener('pointerdown', preventCloseEvents, true);
      document.removeEventListener('click', handleOverlayClick, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      
      overlays.forEach(overlay => {
        overlay.removeEventListener('click', preventCloseEvents, true);
        overlay.removeEventListener('pointerdown', preventCloseEvents, true);
      });
      
      closeButtons.forEach(button => {
        button.removeEventListener('click', preventCloseEvents, true);
      });
    };
  }, [urlPattern]);

  return null;
}

export default PreventDialogClose; 