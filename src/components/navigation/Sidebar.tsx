import { useLocation, Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useQuery } from "@tanstack/react-query";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Activity,
  BarChart3,
  Briefcase,
  Calendar,
  CheckSquare,
  ChevronLeft,
  LogOut,
  Menu,
  Users,
  Code2,
  User,
  Settings,
  FileText,
} from "lucide-react";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type NavItem = {
  title: string;
  icon: React.ElementType;
  href: string;
  roles: string[];
};

const navItems: NavItem[] = [
  {
    title: "Activités",
    icon: Activity,
    href: "/activities",
    roles: ["admin", "manager", "consultant"],
  },
  {
    title: "Note de frais",
    icon: FileText,
    href: "/expenses",
    roles: ["admin", "manager", "consultant"],
  },
  // ... rest of your navItems
];

// Add Profile type
interface Profile {
  full_name: string;
  avatar_url?: string;
  can_access_feature?: boolean;
}

export function Sidebar() {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const location = useLocation();

  // Récupération du profil avec la colonne can_access_feature
  useEffect(() => {
    async function fetchProfile() {
      const { data } = await supabase
        .from("profiles")
        .select("full_name, avatar_url, can_access_feature")
        .single();
      setProfile(data);
    }
    fetchProfile();
  }, []);

  // Affiche rien tant que le profil n'est pas chargé (évite le flash)
  if (profile === null) return null;

  return (
    <div
      className={cn(
        "fixed left-0 hidden md:flex flex-col h-screen border-r bg-white/50 backdrop-blur-sm transition-all duration-300",
        isCollapsed ? "w-[80px]" : "w-[240px]"
      )}
    >
      <div className="flex h-14 items-center justify-between px-4 border-b">
        {!isCollapsed && (
          <img src="/stafftool.png" alt="StaffTool Logo" className="h-6" />
        )}
        <Button
          variant="ghost"
          size="icon"
          className="ml-auto"
          onClick={() => setIsCollapsed(!isCollapsed)}
        >
          {isCollapsed ? <Menu className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </Button>
      </div>
      <ScrollArea className="flex-1 py-2">
        <nav className="grid gap-1 px-2">
          {navItems
            .filter((item) => {
              // Masquer "Note de frais" si le profil n'a pas l'accès
              if (item.title === "Note de frais" && !profile?.can_access_feature) {
                return false;
              }
              return true;
            })
            .map((item, index) => {
              const isActive = location.pathname === item.href;
              return (
                <Link key={index} to={item.href}>
                  <Button
                    variant={isActive ? "secondary" : "ghost"}
                    className={cn(
                      "w-full justify-start gap-2",
                      isCollapsed && "justify-center"
                    )}
                  >
                    <item.icon className="h-4 w-4" />
                    {!isCollapsed && <span>{item.title}</span>}
                  </Button>
                </Link>
              );
            })}
        </nav>
      </ScrollArea>
      {/* ... rest of your profile dropdown code */}
    </div>
  );
} 