import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";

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
  const MIN_GRADE = 3; // Minimum grade to display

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

  // Filter and group expertises by category and only include those with grade >= MIN_GRADE
  const groupedByCategory = profile.expertises?.expertises
    ?.filter(exp => exp.grade >= MIN_GRADE)
    ?.reduce((acc, exp) => {
      const details = expertiseDetails[exp.id];
      if (!details) return acc;

      const category = details.category || 'Uncategorized';
      
      if (!acc[category]) {
        acc[category] = [];
      }
      
      acc[category].push({ 
        ...exp, 
        details, 
        displayName: details.subcategory || exp.name 
      });
      
      return acc;
    }, {} as Record<string, Array<any>>) || {};

  // Sort each category's expertises by grade (highest to lowest)
  Object.keys(groupedByCategory).forEach(category => {
    groupedByCategory[category].sort((a, b) => b.grade - a.grade);
  });

  // Sort categories alphabetically
  const sortedCategories = Object.keys(groupedByCategory).sort();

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

        <div className="space-y-2">
          <h1 className="text-2xl font-bold">{profile.full_name}</h1>
          <p className="text-sm text-muted-foreground">
            Expertises avec un niveau ≥ {MIN_GRADE}
          </p>
        </div>
      </div>

      {sortedCategories.length > 0 ? (
        <div className="space-y-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[200px]">Catégorie</TableHead>
                <TableHead>Expertises</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedCategories.map(category => (
                <TableRow key={category}>
                  <TableCell className="font-medium">{category}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      {groupedByCategory[category].map(exp => (
                        <Badge 
                          key={exp.id} 
                          variant={exp.grade === 5 ? "default" : "secondary"}
                          className="flex items-center gap-1"
                        >
                          <span>{exp.displayName}</span>
                          <span className="ml-1 px-1 bg-white/50 rounded text-xs">
                            {exp.grade}
                          </span>
                          {exp.grade === 5 && (
                            <span className="ml-1 px-1.5 py-0.5 bg-primary text-primary-foreground rounded text-xs font-medium">
                              Super Expert
                            </span>
                          )}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div className="py-8 text-center text-muted-foreground">
          Aucune expertise de niveau {MIN_GRADE} ou supérieur
        </div>
      )}

      <div>
        <h2 className="text-lg font-semibold mb-4">Ressources</h2>
        {/* Add resources content here */}
      </div>
    </div>
  );
} 