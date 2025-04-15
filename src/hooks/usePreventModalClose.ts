import { useState, useEffect, useCallback } from 'react';

/**
 * Hook to prevent modal dialogs from closing when the URL contains a specific pattern.
 * 
 * @param urlPattern - The URL pattern to check for (default: '/feedback')
 * @returns An object with the isFeedbackMode flag and event handler functions
 * 
 * @example
 * // Basic usage with Dialog component
 * const { isFeedbackMode, handleOpenChange, preventClose } = usePreventModalClose();
 * 
 * // With Radix UI Dialog
 * return (
 *   <Dialog open={isOpen} onOpenChange={(open) => handleOpenChange(open, setIsOpen)}>
 *     <DialogContent
 *       onPointerDownOutside={preventClose}
 *       onEscapeKeyDown={preventClose}
 *     >
 *       Dialog content here
 *     </DialogContent>
 *   </Dialog>
 * );
 */
export function usePreventModalClose(urlPattern = '/feedback') {
  // Check if URL contains pattern
  const [isFeedbackMode, setIsFeedbackMode] = useState<boolean>(
    typeof window !== 'undefined' && window.location.pathname.includes(urlPattern)
  );
  
  // Listen for URL changes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    
    const checkFeedbackMode = () => {
      setIsFeedbackMode(window.location.pathname.includes(urlPattern));
    };
    
    // Check initially
    checkFeedbackMode();
    
    // Listen for navigation events
    window.addEventListener('popstate', checkFeedbackMode);
    
    // Override history methods to detect URL changes
    const originalPushState = window.history.pushState.bind(window.history);
    const originalReplaceState = window.history.replaceState.bind(window.history);
    
    // Define types for history method arguments
    type HistoryArgs = [data: any, unused: string, url?: string | URL | null];
    
    window.history.pushState = function(...args: HistoryArgs) {
      originalPushState.apply(window.history, args);
      checkFeedbackMode();
    };
    
    window.history.replaceState = function(...args: HistoryArgs) {
      originalReplaceState.apply(window.history, args);
      checkFeedbackMode();
    };
    
    return () => {
      window.removeEventListener('popstate', checkFeedbackMode);
      window.history.pushState = originalPushState;
      window.history.replaceState = originalReplaceState;
    };
  }, [urlPattern]);
  
  // Handle dialog open state changes
  const handleOpenChange = useCallback((open: boolean, setStateFn: (open: boolean) => void) => {
    // If attempting to close while in feedback mode, prevent closing
    if (!open && isFeedbackMode) {
      console.log(`Preventing modal from closing because URL contains ${urlPattern}`);
      return;
    }
    
    // Otherwise proceed with normal close behavior
    setStateFn(open);
  }, [isFeedbackMode, urlPattern]);
  
  // Generic event preventer for Radix UI components
  const preventClose = useCallback((event: Event) => {
    if (isFeedbackMode) {
      event.preventDefault();
      console.log(`Preventing modal interaction because URL contains ${urlPattern}`);
    }
  }, [isFeedbackMode, urlPattern]);
  
  return { 
    isFeedbackMode, 
    handleOpenChange,
    preventClose
  };
}

export default usePreventModalClose; 