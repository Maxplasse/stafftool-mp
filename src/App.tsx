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

const queryClient = new QueryClient();

const DashboardLayout = ({ children }: { children: React.ReactNode }) => (
  <div className="flex h-screen bg-background">
    <Sidebar />
    <main className="flex-1 overflow-y-auto p-6">{children}</main>
  </div>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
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
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
