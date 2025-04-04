import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate, useLocation } from "react-router-dom";

const ResetPassword = () => {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isValidReset, setIsValidReset] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();

  useEffect(() => {
    // Handle access_token from the URL hash if present
    const hashParams = new URLSearchParams(location.hash.substring(1));
    const accessToken = hashParams.get("access_token");
    const tokenType = hashParams.get("type");
    
    if (accessToken && tokenType === "recovery") {
      console.log("Valid reset token found in URL");
      setIsValidReset(true);
      // Set the session
      supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: hashParams.get("refresh_token") || "",
      }).then(({ error }) => {
        if (error) {
          console.error("Error setting session:", error);
          toast({
            variant: "destructive",
            title: "Erreur",
            description: "Lien de réinitialisation invalide ou expiré.",
          });
          navigate("/login");
        }
      });
    } else {
      // Only set up the auth state change listener if we don't have a token in the URL
      const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
        console.log("Auth event:", event);
        if (event === "PASSWORD_RECOVERY") {
          console.log("Password recovery event received");
          setIsValidReset(true);
        }
        // Don't navigate away if we're on the reset password page and have a valid access token
        // We'll only redirect to login if the user manually navigates to this page without a token
        else if (event === "SIGNED_OUT" && !accessToken) {
          console.log("User is signed out and no token in URL, redirecting to login");
          navigate("/login");
        }
      });

      return () => {
        subscription.unsubscribe();
      };
    }
  }, [navigate, location, toast]);

  const validatePasswords = () => {
    if (password.length < 6) {
      setError("Le mot de passe doit contenir au moins 6 caractères.");
      return false;
    }
    
    if (password !== confirmPassword) {
      setError("Les mots de passe ne correspondent pas.");
      return false;
    }
    
    setError(null);
    return true;
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validatePasswords()) {
      return;
    }
    
    setIsLoading(true);

    try {
      const { data, error } = await supabase.auth.updateUser({
        password,
      });

      if (error) {
        toast({
          variant: "destructive",
          title: "Erreur",
          description: error.message,
        });
        return;
      }

      setIsSuccess(true);
      toast({
        title: "Mot de passe mis à jour",
        description: "Votre mot de passe a été modifié avec succès.",
      });
      
      // Redirect to login after 3 seconds
      setTimeout(() => {
        navigate("/login");
      }, 3000);
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: "Une erreur est survenue lors de la réinitialisation du mot de passe.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary-light via-background to-background p-4">
      <div className="w-full max-w-md space-y-8 animate-fade-in">
        <div className="text-center">
          <img src="/stafftool.png" alt="StaffTool Logo" className="h-12 mx-auto mb-4" />
          <p className="mt-2 text-sm text-gray-600">
            Réinitialisation de mot de passe
          </p>
        </div>

        <Card className="backdrop-blur-sm bg-white/90">
          <CardHeader>
            <CardTitle>Définir un nouveau mot de passe</CardTitle>
            <CardDescription>
              {isSuccess 
                ? "Votre mot de passe a été mis à jour. Vous allez être redirigé vers la page de connexion."
                : "Veuillez entrer votre nouveau mot de passe."}
            </CardDescription>
          </CardHeader>
          
          {!isSuccess ? (
            <form onSubmit={handleResetPassword}>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="password">Nouveau mot de passe</Label>
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="w-full"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">Confirmer le mot de passe</Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    className="w-full"
                  />
                </div>
                {error && (
                  <div className="text-red-500 text-sm">{error}</div>
                )}
              </CardContent>
              <CardFooter className="flex flex-col space-y-2">
                <Button
                  type="submit"
                  className="w-full bg-primary hover:bg-primary-dark transition-colors"
                  disabled={isLoading}
                >
                  {isLoading ? "Mise à jour..." : "Mettre à jour le mot de passe"}
                </Button>
              </CardFooter>
            </form>
          ) : (
            <CardFooter>
              <div className="w-full text-center text-green-600">
                Redirection vers la page de connexion...
              </div>
            </CardFooter>
          )}
        </Card>
      </div>
    </div>
  );
};

export default ResetPassword; 