import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";

interface ProfileShowProps {
  profile: {
    id: string;
    full_name: string;
    avatar_url?: string;
    expertises: string[];
  };
  onBack: () => void;
}

export function ProfileShow({ profile, onBack }: ProfileShowProps) {
  return (
    <div className="space-y-8">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <span className="text-sm text-muted-foreground">Retour</span>
      </div>

      <div className="flex items-start gap-6">
        <Avatar className="h-24 w-24">
          <AvatarImage src={profile.avatar_url} />
          <AvatarFallback className="text-lg">
            {profile.full_name.split(' ').map(n => n[0]).join('')}
          </AvatarFallback>
        </Avatar>

        <div className="space-y-4">
          <h1 className="text-2xl font-bold">{profile.full_name}</h1>
          
          <div className="flex flex-wrap gap-2">
            {profile.expertises.map((expertise) => (
              <Badge key={expertise} variant="secondary">
                {expertise}
              </Badge>
            ))}
          </div>
        </div>
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-4">Ressources</h2>
        {/* Add resources content here */}
      </div>
    </div>
  );
} 