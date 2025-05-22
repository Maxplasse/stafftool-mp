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
    team?: string;
    departure_date?: string;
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
      if (!Array.isArray(expertisesArray) || expertisesArray.length === 0) return;
      
      // Get unique expertise IDs
      const expertiseIds = expertisesArray.map(e => e.id);
      
      // Fetch only for categorization purposes
      const { data: expertises } = await supabase
        .from('expertises')
        .select('id, category, pole, subcategory')
        .in('id', expertiseIds);

      if (expertises) {
        // Create a map of expertise IDs to their category details
        const detailsMap = {};
        
        // Just create a simple lookup for categorization
        expertises.forEach(exp => {
          // If we haven't stored this ID yet, add it
          if (!detailsMap[exp.id]) {
            detailsMap[exp.id] = exp;
          }
        });
        
        console.log('Profile expertises:', expertisesArray);
        console.log('Expertise details map:', detailsMap);
        
        setExpertiseDetails(detailsMap);
      }
    };

    if (profile.expertises?.expertises?.length) {
      fetchExpertiseDetails();
    }
  }, [profile.expertises]);

  // Group expertises by category without filtering by grade
  const groupedByCategory = profile.expertises?.expertises
    ?.reduce((acc, exp) => {
      const details = expertiseDetails[exp.id];
      if (!details) return acc;

      // Only include expertises with grade 3 or higher
      if (exp.grade < 3) return acc;

      const category = details.category || 'Uncategorized';
      
      if (!acc[category]) {
        acc[category] = [];
      }
      
      // Use the expertise name and grade directly from the profile data
      acc[category].push({ 
        id: exp.id, 
        grade: exp.grade,
        name: exp.name,
        details, 
        // Use the subcategory from details for display if available, otherwise fall back to name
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
          {profile.team && (
            <p className="text-sm">Team: <span className="font-medium capitalize">{profile.team}</span></p>
          )}
          {profile.departure_date && (
            <p className="text-sm">
              Départ prévu: <span className="font-medium">{new Date(profile.departure_date).toLocaleDateString('fr-FR')}</span>
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            Toutes les expertises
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
                        exp.grade === 5 ? (
                          <Badge 
                            key={exp.id} 
                            variant="outline"
                            className="inline-flex items-center gap-2 px-2 py-1 whitespace-nowrap bg-primary/10 border-primary/20 text-primary text-xs"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3 h-3 text-primary">
                              <path fillRule="evenodd" d="M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.007 5.404.433c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.433 2.082-5.006z" clipRule="evenodd" />
                            </svg>
                            <span className="font-medium max-w-[120px] truncate" title={exp.displayName}>
                              {exp.displayName.length > 20 
                                ? exp.displayName.substring(0, 20) + "..." 
                                : exp.displayName}
                            </span>
                            <span className="inline-flex items-center justify-center min-w-[18px] h-4 rounded-full bg-primary text-primary-foreground text-xs font-semibold">
                              {exp.grade}
                            </span>
                          </Badge>
                        ) : exp.grade >= 3 ? (
                          <Badge 
                            key={exp.id} 
                            variant="secondary"
                            className="inline-flex items-center gap-1 px-2 py-0.5 whitespace-nowrap text-xs"
                          >
                            <span className="font-medium max-w-[120px] truncate" title={exp.displayName}>
                              {exp.displayName.length > 20 
                                ? exp.displayName.substring(0, 20) + "..." 
                                : exp.displayName}
                            </span>
                            <span className="ml-1 px-1 py-0.5 rounded-full bg-muted text-muted-foreground text-[10px] font-medium">
                              {exp.grade}
                            </span>
                          </Badge>
                        ) : (
                          <Badge 
                            key={exp.id} 
                            variant="outline"
                            className="inline-flex items-center gap-1 px-2 py-0.5 whitespace-nowrap text-xs opacity-70"
                          >
                            <span className="font-medium max-w-[120px] truncate" title={exp.displayName}>
                              {exp.displayName.length > 20 
                                ? exp.displayName.substring(0, 20) + "..." 
                                : exp.displayName}
                            </span>
                            <span className="ml-1 px-1 py-0.5 rounded-full bg-muted text-muted-foreground text-[10px] font-medium">
                              {exp.grade}
                            </span>
                          </Badge>
                        )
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
          Aucune expertise trouvée
        </div>
      )}

      <div>
        <h2 className="text-lg font-semibold mb-4">Ressources</h2>
        {/* Add resources content here */}
      </div>
    </div>
  );
} 