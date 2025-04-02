# Configuration de Postmark avec Supabase pour la récupération de mot de passe

Ce guide vous explique comment configurer Postmark comme service d'envoi d'email pour votre projet Supabase, permettant ainsi d'envoyer des emails de récupération de mot de passe à vos utilisateurs.

## Étape 1 : Créer un compte Postmark

1. Rendez-vous sur [Postmark](https://postmarkapp.com/) et créez un compte
2. Une fois connecté, créez un nouveau serveur dans Postmark (par exemple, "StaffTool")
3. Prenez note de votre "Server API Token" depuis les paramètres de votre serveur

## Étape 2 : Configurer un expéditeur vérifié

1. Dans le tableau de bord de Postmark, accédez à "Sender Signatures"
2. Cliquez sur "Add domain" ou "Add sender" selon vos besoins
3. Suivez les étapes pour vérifier votre domaine ou votre adresse email
4. Une fois vérifié, notez l'adresse email qui sera utilisée comme expéditeur (par exemple, no-reply@votredomaine.com)

## Étape 3 : Configurer Supabase pour utiliser Postmark (SMTP)

1. Connectez-vous à votre projet Supabase et accédez au tableau de bord
2. Allez dans "Authentication" > "Email Templates" puis dans l'onglet "SMTP Settings"
3. Activez "Custom SMTP"
4. Remplissez les champs avec les informations suivantes :
   - **SMTP Host**: `smtp.postmarkapp.com`
   - **Port**: `587` (ou `2525` si nécessaire)
   - **Username**: `[Votre Server API Token Postmark]`
   - **Password**: `[Votre Server API Token Postmark]` (Oui, le même que le nom d'utilisateur)
   - **Sender Email**: L'adresse email que vous avez configurée comme expéditeur vérifié

5. Cliquez sur "Save"

## Étape 4 : Personnaliser les modèles d'emails

1. Dans Supabase, toujours dans "Authentication" > "Email Templates", vous pouvez personnaliser les templates suivants :
   - **Confirmation**: Email envoyé lors de l'inscription
   - **Invitation**: Email envoyé pour inviter un utilisateur
   - **Magic Link**: Email pour connexion sans mot de passe
   - **Password Recovery**: Email de récupération de mot de passe (celui qui nous intéresse principalement)

2. Pour chaque template, vous pouvez modifier :
   - Le sujet de l'email
   - Le contenu (vous pouvez utiliser des variables comme `{{ .ConfirmationURL }}` pour le lien de réinitialisation)

## Étape 5 : Tester

1. Utilisez la fonctionnalité "Mot de passe oublié" sur votre application
2. Vérifiez que l'email est bien envoyé (vous pouvez consulter les logs d'envoi dans Postmark)
3. Suivez le lien de réinitialisation et assurez-vous que vous pouvez définir un nouveau mot de passe

## Notes importantes

- N'oubliez pas d'ajuster les limites de débit (Rate Limits) dans Supabase si nécessaire
- Si vous êtes en mode développement, assurez-vous que votre propre adresse email est autorisée à recevoir des emails (ajoutez-la à l'équipe du projet Supabase)
- Les emails de récupération de mot de passe contiennent un jeton JWT qui expire après un certain temps (généralement 24 heures)

## Dépannage

Si les emails ne sont pas envoyés :

1. Vérifiez les logs dans Postmark pour voir s'il y a des erreurs
2. Assurez-vous que vos paramètres SMTP sont corrects
3. Vérifiez que l'expéditeur est bien vérifié dans Postmark
4. En développement, vérifiez que l'adresse du destinataire est autorisée dans Supabase 