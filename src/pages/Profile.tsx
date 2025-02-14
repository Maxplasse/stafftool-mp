import { Layout } from "@/components/layout/Layout";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Pencil, Plus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/components/ui/use-toast";

interface Profile {
  id: string;
  full_name: string;
  avatar_url?: string;
  expertise_ids?: string[];
}

interface Expertise {
  id: string;
  name: string;
}

export default function Profile() {
  const { toast } = useToast();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [expertises, setExpertises] = useState<Expertise[]>([]);
  const [availableExpertises, setAvailableExpertises] = useState<Expertise[]>([]);
  const [isEditing, setIsEditing] = useState(false);
  const [editedName, setEditedName] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchProfile();
    fetchExpertises();
  }, []);

  const fetchProfile = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    if (error) {
      console.error('Error fetching profile:', error);
      return;
    }

    setProfile(data);
    setEditedName(data.full_name);
  };

  const fetchExpertises = async () => {
    const { data, error } = await supabase
      .from('expertises')
      .select('*')
      .order('name');

    if (error) {
      console.error('Error fetching expertises:', error);
      return;
    }

    setAvailableExpertises(data);
    setLoading(false);
  };

  const handleSaveProfile = async () => {
    if (!profile) return;

    const { error } = await supabase
      .from('profiles')
      .update({ full_name: editedName })
      .eq('id', profile.id);

    if (error) {
      console.error('Error updating profile:', error);
      return;
    }

    setProfile({ ...profile, full_name: editedName });
    setIsEditing(false);
  };

  const handleAddExpertise = async (expertiseId: string) => {
    if (!profile) return;

    const newExpertiseIds = [...(profile.expertise_ids || []), expertiseId];
    
    const { error } = await supabase
      .from('profiles')
      .update({ expertise_ids: newExpertiseIds })
      .eq('id', profile.id);

    if (error) {
      console.error('Error adding expertise:', error);
      return;
    }

    setProfile({ ...profile, expertise_ids: newExpertiseIds });
  };

  const handleRemoveExpertise = async (expertiseId: string) => {
    if (!profile) return;

    const newExpertiseIds = profile.expertise_ids?.filter(id => id !== expertiseId) || [];
    
    const { error } = await supabase
      .from('profiles')
      .update({ expertise_ids: newExpertiseIds })
      .eq('id', profile.id);

    if (error) {
      console.error('Error removing expertise:', error);
      return;
    }

    setProfile({ ...profile, expertise_ids: newExpertiseIds });
  };

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    try {
      if (!event.target.files || !event.target.files[0]) return;
      if (!profile) return;

      const file = event.target.files[0];
      const fileExt = file.name.split('.').pop();
      const fileName = `${profile.id}.${fileExt}`;

      // Upload file to Supabase storage
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(fileName, file, { 
          upsert: true,
          contentType: file.type
        });

      if (uploadError) {
        console.error('Upload error:', uploadError);
        toast({
          variant: "destructive",
          title: "Erreur lors de l'upload",
          description: "Impossible de télécharger l'image"
        });
        return;
      }

      // Construct the public URL
      const publicUrl = `${process.env.VITE_SUPABASE_URL}/storage/v1/object/public/avatars/${fileName}`;

      // Update profile with new avatar URL
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrl })
        .eq('id', profile.id);

      if (updateError) {
        console.error('Update error:', updateError);
        return;
      }

      setProfile({ ...profile, avatar_url: publicUrl });
      window.location.reload();
    } catch (error) {
      console.error('Error:', error);
    }
  };

  if (loading) return <div>Loading...</div>;
  if (!profile) return <div>Profile not found</div>;

  const userExpertises = availableExpertises.filter(exp => 
    profile.expertise_ids?.includes(exp.id)
  );

  const addableExpertises = availableExpertises.filter(exp => 
    !profile.expertise_ids?.includes(exp.id)
  );

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Mon Profil</h1>

      <Tabs defaultValue="general">
        <TabsList>
          <TabsTrigger value="general">Infos générales</TabsTrigger>
          <TabsTrigger value="expertises">Mes expertises</TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="mt-6">
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-start gap-6">
                <div className="relative group">
                  <Avatar className="h-20 w-20">
                    <AvatarImage src={profile.avatar_url} />
                    <AvatarFallback className="text-xl">
                      {profile.full_name.split(' ').map(n => n[0]).join('')}
                    </AvatarFallback>
                  </Avatar>
                  <div className="absolute -bottom-2 -right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <label
                      htmlFor="avatar-upload"
                      className="cursor-pointer"
                    >
                      <div className="h-8 w-8 rounded-full bg-background border hover:bg-accent flex items-center justify-center">
                        <Pencil className="h-4 w-4" />
                      </div>
                    </label>
                    <input
                      id="avatar-upload"
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleAvatarUpload}
                    />
                  </div>
                </div>

                <div className="flex-1 space-y-4">
                  <div>
                    <label className="text-sm font-medium">Nom Prénom</label>
                    {isEditing ? (
                      <div className="flex gap-2 mt-1">
                        <Input
                          value={editedName}
                          onChange={(e) => setEditedName(e.target.value)}
                          className="max-w-sm"
                        />
                        <Button onClick={handleSaveProfile}>Enregistrer</Button>
                        <Button variant="ghost" onClick={() => setIsEditing(false)}>
                          Annuler
                        </Button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 mt-1">
                        <p className="text-lg">{profile.full_name}</p>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => setIsEditing(true)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="expertises" className="mt-6">
          <Card>
            <CardContent className="pt-6">
              <div className="space-y-6">
                <div>
                  <h3 className="font-medium mb-3">Mes expertises</h3>
                  <div className="flex flex-wrap gap-2">
                    {userExpertises.map(expertise => (
                      <Badge
                        key={expertise.id}
                        variant="secondary"
                        className="flex items-center gap-1"
                      >
                        {expertise.name}
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-4 w-4 ml-1 hover:bg-transparent"
                          onClick={() => handleRemoveExpertise(expertise.id)}
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </Badge>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="font-medium mb-3">Ajouter une expertise</h3>
                  <div className="flex flex-wrap gap-2">
                    {addableExpertises.map(expertise => (
                      <Badge
                        key={expertise.id}
                        variant="outline"
                        className="flex items-center gap-1 cursor-pointer hover:bg-secondary"
                        onClick={() => handleAddExpertise(expertise.id)}
                      >
                        <Plus className="h-3 w-3" />
                        {expertise.name}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
} 