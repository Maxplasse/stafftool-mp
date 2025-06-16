import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Sidebar } from "@/components/Sidebar";
import Login from "./pages/Login";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import NotFound from "./pages/NotFound";
import Missions from "./pages/Missions";
import Activities from "./pages/Activities";
import Clients from "./pages/Clients";
import Dashboard from "./pages/Dashboard";
import Approbation from "./pages/Approbation";
import Expertises from "./pages/Expertises";
import Forecast from "./pages/Forecast";
import Admin from "@/pages/Admin";
import Profile from "./pages/Profile";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import FeedbackButton from "@/components/feedback/FeedbackButton";
import { useState, useEffect } from "react";
import { NotificationProvider } from "@/contexts/NotificationContext";
import Expenses from "./pages/Expenses";
import ExpenseDetail from "./pages/ExpenseDetail";

const queryClient = new QueryClient();

// Global handler for preventing modal close when in feedback mode
function FeedbackModeHandler() {
  useEffect(() => {
    const isFeedbackMode = () => window.location.pathname.includes('/feedback');

    // This is a more direct approach - intercept all click events at the document level
    const handleGlobalEvent = (e: MouseEvent | KeyboardEvent) => {
      if (!isFeedbackMode()) return;

      // For mouse clicks, check if the target has any of these classes or attributes
      // that would indicate it's trying to close a dialog
      if (e.type === 'click') {
        const targetEl = e.target as HTMLElement;

        // Check if the click is inside the feedback dialog itself
        // We should allow clicks inside the feedback dialog to work normally
        const isInsideFeedbackDialog = (() => {
          // Walk up the DOM tree to find if any parent is the feedback dialog
          let current = targetEl;
          while (current && current !== document.body) {
            // Check if this is the feedback dialog content
            if (current.classList.contains('sm:max-w-md') || // Feedback dialog has this class
                current.closest('[role="dialog"].sm\\:max-w-md')) {
              return true;
            }
            
            // Also check for specific UI elements within the feedback dialog
            if (current.getAttribute('id') === 'feedback-text' || 
                current.classList.contains('text-2xl') || // Emoji elements
                current.textContent?.includes('Signaler un bug') ||
                current.textContent?.includes('Suggérer une idée')) {
              return true;  
            }
            
            current = current.parentElement as HTMLElement;
          }
          return false;
        })();
        
        // If the click is inside the feedback dialog, allow it
        if (isInsideFeedbackDialog) {
          console.log('Allowing click inside feedback dialog');
          return;
        }

        // Find if the click is targeting a dialog overlay (the background that closes dialogs)
        const isDialogOverlay = 
          targetEl.hasAttribute('data-state') && 
          targetEl.getAttribute('data-state') === 'open' &&
          (targetEl.classList.contains('fixed') || 
            targetEl.classList.contains('inset-0') ||
            targetEl.classList.contains('bg-black/80') ||
            targetEl.hasAttribute('data-radix-popper-content-wrapper') ||
            targetEl.getAttribute('data-radix-dialog-overlay') === '' ||
            targetEl.getAttribute('aria-hidden') === 'true');

        if (isDialogOverlay) {
          console.log('Preventing dialog close via overlay click in feedback mode');
          e.stopImmediatePropagation();
          e.preventDefault();
          return false;
        }
      }

      // For keyboard events, check if it's the Escape key
      if (e.type === 'keydown' && (e as KeyboardEvent).key === 'Escape') {
        // Find if there's an active dialog
        const hasOpenDialog = document.querySelector('[role="dialog"][data-state="open"]');
        if (hasOpenDialog) {
          console.log('Preventing dialog close via Escape key in feedback mode');
          e.stopImmediatePropagation();
          e.preventDefault();
          return false;
        }
      }
    };

    // Add global event listeners with capture to catch events before they reach components
    document.addEventListener('click', handleGlobalEvent as EventListener, { capture: true });
    document.addEventListener('keydown', handleGlobalEvent as EventListener, { capture: true });

    // Also add a listener to prevent Radix DialogOverlay from closing via its native event
    const preventRadixCloseEvent = (e: Event) => {
      if (isFeedbackMode()) {
        // Allow clicks inside the feedback dialog
        if (e.target instanceof HTMLElement) {
          const target = e.target;
          // Check if click is inside feedback dialog
          const isInsideFeedbackDialog = (() => {
            let current = target;
            while (current && current !== document.body) {
              if (current.classList.contains('sm:max-w-md') || 
                  current.closest('[role="dialog"].sm\\:max-w-md')) {
                return true;
              }
              current = current.parentElement as HTMLElement;
            }
            return false;
          })();
          
          if (isInsideFeedbackDialog) {
            console.log('Allowing Radix event inside feedback dialog');
            return;
          }
        }
        
        console.log('Preventing Radix UI dialog close in feedback mode');
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    };

    // Create a MutationObserver to attach event listeners to newly created dialog overlays
    const observer = new MutationObserver((mutations) => {
      if (isFeedbackMode()) {
        for (const mutation of mutations) {
          if (mutation.addedNodes.length) {
            // Look for dialog overlays among added nodes
            mutation.addedNodes.forEach((node) => {
              if (node instanceof HTMLElement) {
                // Find dialog overlay elements
                const overlays = [
                  ...node.querySelectorAll('[data-radix-dialog-overlay]'),
                  ...node.querySelectorAll('[aria-hidden="true"][data-state="open"]')
                ];
                
                // Add event listeners to prevent close
                overlays.forEach(overlay => {
                  overlay.addEventListener('click', preventRadixCloseEvent, { capture: true });
                });

                // Also, if the node itself is a dialog overlay or content
                if (node.hasAttribute('data-radix-dialog-overlay') || 
                    node.getAttribute('role') === 'dialog') {
                  node.addEventListener('click', preventRadixCloseEvent, { capture: true });
                }
              }
            });
          }
        }
      }
    });

    // Start observing
    observer.observe(document.body, { childList: true, subtree: true });

    // Add special handling for Radix UI's pointerdownoutside event
    // This patch overrides the native behavior
    const originalAddEventListener = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function(type, listener, options) {
      if (type === 'pointerdownoutside' || type === 'dismissableLayer.pointerDownOutside') {
        const wrappedListener = function(event) {
          if (isFeedbackMode()) {
            // Check if click relates to the feedback dialog
            if (event.target instanceof HTMLElement) {
              const target = event.target;
              // Check if target is part of the feedback dialog
              const isFeedbackDialogEvent = (() => {
                // The .sm:max-w-md class is specific to the feedback dialog
                if (target.classList.contains('sm:max-w-md') || 
                    target.closest('[role="dialog"].sm\\:max-w-md')) {
                  return true;
                }
                
                // If the event is for a different dialog, prevent it
                return false;
              })();
              
              // If this is for the feedback dialog itself, let the event proceed
              if (isFeedbackDialogEvent) {
                console.log('Allowing pointerdownoutside for feedback dialog');
                if (typeof listener === 'function') {
                  return listener.call(this, event);
                }
                return;
              }
            }
            
            console.log('Intercepted pointerdownoutside event in feedback mode');
            event.preventDefault();
            return;
          }
          // Cast listener to Function to access apply method
          if (typeof listener === 'function') {
            return listener.call(this, event);
          }
        };
        return originalAddEventListener.call(this, type, wrappedListener, options);
      }
      return originalAddEventListener.call(this, type, listener, options);
    };

    return () => {
      // Clean up
      document.removeEventListener('click', handleGlobalEvent as EventListener, { capture: true });
      document.removeEventListener('keydown', handleGlobalEvent as EventListener, { capture: true });
      observer.disconnect();
      
      // Restore original addEventListener
      EventTarget.prototype.addEventListener = originalAddEventListener;
    };
  }, []);
  
  return null; // This component doesn't render anything
}

const DashboardLayout = ({ children }: { children: React.ReactNode }) => {
  const [sidebarWidth, setSidebarWidth] = useState(240);

  // Listen for sidebar collapse/expand events
  useEffect(() => {
    const handleSidebarResize = () => {
      // Check the actual width of the sidebar element
      const sidebarEl = document.querySelector('.sidebar-container');
      if (sidebarEl) {
        setSidebarWidth(sidebarEl.getBoundingClientRect().width);
      }
    };

    // Initial check
    handleSidebarResize();

    // Set up observer to detect sidebar width changes
    const observer = new ResizeObserver(handleSidebarResize);
    const sidebarEl = document.querySelector('.sidebar-container');
    if (sidebarEl) {
      observer.observe(sidebarEl);
    }

    return () => {
      if (sidebarEl) {
        observer.unobserve(sidebarEl);
      }
    };
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <div className="fixed left-0 top-0 h-screen z-30 sidebar-container">
        <Sidebar />
      </div>
      <main style={{ marginLeft: `${sidebarWidth}px` }} className="p-6">
        {children}
      </main>
    </div>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <NotificationProvider>
          {/* Add our global feedback mode handler */}
          <FeedbackModeHandler />
          
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route
              path="/dashboard"
              element={
                <DashboardLayout>
                  <Dashboard />
                </DashboardLayout>
              }
            />
            <Route
              path="/forecast"
              element={
                <DashboardLayout>
                  <Forecast />
                </DashboardLayout>
              }
            />
            <Route
              path="/missions"
              element={
                <DashboardLayout>
                  <Missions />
                </DashboardLayout>
              }
            />
            <Route
              path="/activities"
              element={
                <DashboardLayout>
                  <Activities />
                </DashboardLayout>
              }
            />
            <Route
              path="/expenses"
              element={
                <DashboardLayout>
                  <Expenses />
                </DashboardLayout>
              }
            />
            <Route
              path="/expenses/:id"
              element={
                <DashboardLayout>
                  <ExpenseDetail />
                </DashboardLayout>
              }
            />
            <Route
              path="/clients"
              element={
                <DashboardLayout>
                  <Clients />
                </DashboardLayout>
              }
            />
            <Route
              path="/approbation"
              element={
                <DashboardLayout>
                  <Approbation />
                </DashboardLayout>
              }
            />
            <Route
              path="/expertises"
              element={
                <DashboardLayout>
                  <Expertises />
                </DashboardLayout>
              }
            />
            <Route
              path="/profile"
              element={
                <DashboardLayout>
                  <Profile />
                </DashboardLayout>
              }
            />
            <Route
              path= "/admin"
              element={
                <ProtectedRoute>
                  <Admin />
                </ProtectedRoute>
              }
              />
            <Route path="/" element={<Navigate to="/login" replace />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          
          {/* Feedback button displayed on all pages */}
          <FeedbackButton />
        </NotificationProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
