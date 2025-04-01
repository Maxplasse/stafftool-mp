import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

interface Expertise {
  id: string;
  pole: string;
  category: string;
  subcategory: string;
}

interface ProfileExpertise {
  id: string;
  name: string;
  grade: number;
}

interface ProfileExpertises {
  expertises: ProfileExpertise[];
}

interface ProfileShowProps {
  profile: {
    id: string;
    full_name: string;
    avatar_url?: string;
    expertises: ProfileExpertises;
  };
  onBack: () => void;
}

export function ProfileShow({ profile, onBack }: ProfileShowProps) {
  const [expertiseDetails, setExpertiseDetails] = useState<Record<string, Expertise>>({});

  useEffect(() => {
    const fetchExpertiseDetails = async () => {
      // Access the expertises array correctly
      const expertisesArray = profile.expertises?.expertises;
      if (!Array.isArray(expertisesArray)) return;
      
      const { data: expertises } = await supabase
        .from('expertises')
        .select('*')
        .in('id', expertisesArray.map(e => e.id));

      if (expertises) {
        const detailsMap = expertises.reduce((acc, exp) => ({
          ...acc,
          [exp.id]: exp
        }), {});
        setExpertiseDetails(detailsMap);
      }
    };

    if (profile.expertises?.expertises?.length) {
      fetchExpertiseDetails();
    }
  }, [profile.expertises]);

  // Access the expertises array correctly
  const groupedExpertises = profile.expertises?.expertises?.reduce((acc, exp) => {
    const details = expertiseDetails[exp.id];
    if (!details) return acc;

    if (!acc[details.pole]) {
      acc[details.pole] = [];
    }
    acc[details.pole].push({ ...exp, details });
    return acc;
  }, {} as Record<string, Array<any>>) || {};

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

        <div className="space-y-6">
          <h1 className="text-2xl font-bold">{profile.full_name}</h1>
          
          {Object.entries(groupedExpertises).map(([pole, expertises]) => (
            <div key={pole} className="space-y-2">
              <h3 className="text-sm font-medium text-muted-foreground">{pole}</h3>
              <div className="flex flex-wrap gap-2">
                {expertises.map((exp) => (
                  <Badge 
                    key={exp.id} 
                    variant="secondary"
                    className="flex items-center gap-1"
                  >
                    <span>{exp.details.subcategory}</span>
                    <span className="ml-1 px-1 bg-primary/10 rounded text-xs">
                      {exp.grade}
                    </span>
                  </Badge>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-4">Ressources</h2>
        {/* Add resources content here */}
      </div>
    </div>
  );
} 