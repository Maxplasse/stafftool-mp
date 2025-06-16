import { useLocation, useNavigate, Link } from "react-router-dom";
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
  LayoutGrid,
  FileText,
  DollarSign,
  Building2,
  ClipboardCheck,
  Code2,
  User,
  Settings,
} from "lucide-react";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useNotifications } from "@/contexts/NotificationContext";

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
    title: "Notes de frais",
    icon: DollarSign,
    href: "/expenses",
    roles: ["admin", "manager", "consultant"],
  },
  {
    title: "Prévisionnel",
    icon: Calendar,
    href: "/forecast",
    roles: ["admin", "manager", "consultant"],
  },
  {
    title: "Missions",
    icon: Briefcase,
    href: "/missions",
    roles: ["admin", "manager", "consultant"],
  },
  {
    title: "Clients",
    icon: Users,
    href: "/clients",
    roles: ["admin", "manager", "consultant"],
  },
  {
    title: "Approbation",
    icon: CheckSquare,
    href: "/approbation",
    roles: ["admin", "manager"],
  },
  {
    title: "Dashboard",
    icon: BarChart3,
    href: "/dashboard",
    roles: ["admin", "manager"],
  },
  {
    title: "Expertises",
    icon: Code2,
    href: "/expertises",
    roles: ["admin", "manager", "consultant"],
  },
];

interface Profile {
  full_name: string;
  avatar_url?: string;
  can_access_feature?: boolean;
}

export function Sidebar() {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const { notifications } = useNotifications();

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          const { data, error } = await supabase
            .from('profiles')
            .select('full_name, avatar_url, can_access_feature')
            .eq('id', user.id)
            .single();

          if (error) {
            console.error("Profile fetch error:", error);
            return;
          }
          
          setProfile(data);
        }
      } catch (err) {
        console.error("Profile fetch failed:", err);
      }
    };
    fetchProfile();
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/login');
  };

  // Récupérer le rôle de l'utilisateur depuis la base de données
  const { data: userRole = "consultant" } = useQuery({
    queryKey: ["userRole"],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return "consultant";

      const { data: roles, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", session.user.id)
        .single();

      if (error) {
        console.error("Error fetching user role:", error);
        return "consultant";
      }

      return roles?.role || "consultant";
    },
  });

  const filteredNavItems = navItems.filter((item) => {
    const hasRole = item.roles.includes(userRole);
    if (item.title === "Notes de frais" && !profile?.can_access_feature) {
      return false;
    }
    return hasRole;
  });

  // Calculate total notifications
  const totalNotifications = notifications.cra + notifications.absence;

  return (
    <div
      className={cn(
        "relative flex flex-col h-screen border-r bg-white/50 backdrop-blur-sm transition-all duration-300",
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
          {filteredNavItems.map((item, index) => {
            const isActive = location.pathname === item.href;
            const isApprobation = item.title === "Approbation";
            const hasNotifications = isApprobation && totalNotifications > 0;
            
            return (
              <Link key={index} to={item.href}>
                <Button
                  variant={isActive ? "secondary" : "ghost"}
                  className={cn(
                    "w-full justify-start gap-2 relative",
                    isCollapsed && "justify-center"
                  )}
                >
                  <item.icon className="h-4 w-4" />
                  {!isCollapsed && (
                    <div className="flex items-center">
                      <span>{item.title}</span>
                      {/* Notification Badge */}
                      {isApprobation && hasNotifications && (
                        <span className="ml-2 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-medium text-white">
                          {totalNotifications}
                        </span>
                      )}
                    </div>
                  )}
                  
                  {/* Notification Badge for collapsed sidebar */}
                  {isCollapsed && hasNotifications && (
                    <span className="absolute top-0 right-0 -mt-1 -mr-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-medium text-white">
                      {totalNotifications}
                    </span>
                  )}
                </Button>
              </Link>
            );
          })}
        </nav>
      </ScrollArea>
      <div className="h-14 border-t flex items-center px-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className={cn(
                "w-full justify-start gap-2",
                isCollapsed && "justify-center"
              )}
            >
              <Avatar className="h-6 w-6">
                <AvatarImage src={profile?.avatar_url} />
                <AvatarFallback>
                  {profile?.full_name?.split(' ').map(n => n[0]).join('') || 'U'}
                </AvatarFallback>
              </Avatar>
              {!isCollapsed && (
                <span className="truncate">
                  {profile?.full_name || 'User'}
                </span>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem onClick={() => navigate('/profile')}>
              <User className="mr-2 h-4 w-4" />
              Mon profil
            </DropdownMenuItem>
            {userRole === 'admin' && (
              <DropdownMenuItem onClick={() => navigate('/admin')}>
                <Settings className="mr-2 h-4 w-4" />
                Admin
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={handleLogout}>
              <LogOut className="mr-2 h-4 w-4" />
              Se déconnecter
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
