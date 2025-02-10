
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Sidebar } from "@/components/Sidebar";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";
import Missions from "./pages/Missions";
import Activities from "./pages/Activities";

const queryClient = new QueryClient();

const DashboardLayout = ({ children }: { children: React.ReactNode }) => (
  <div className="flex h-screen bg-background">
    <Sidebar />
    <main className="flex-1 overflow-y-auto p-6">{children}</main>
  </div>
);

const Dashboard = () => (
  <div className="animate-fade-in">
    <h1 className="text-2xl font-bold">Tableau de bord</h1>
    <p>Contenu du tableau de bord à venir...</p>
  </div>
);

const Clients = () => (
  <div className="animate-fade-in">
    <h1 className="text-2xl font-bold">Clients</h1>
    <p>Page des clients à venir...</p>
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
          <Route
            path="/dashboard"
            element={
              <DashboardLayout>
                <Dashboard />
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
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
