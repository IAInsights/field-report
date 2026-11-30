# Field Report

Site mobile de collecte et de gestion des rapports terrain de GLOBE Travel Retail. Le site utilise Supabase pour les comptes, les autorisations et les données. Le code du site est servi par GitHub Pages depuis `main/docs`.

## Utilisation

1. Ouvrir [Field Report](https://iainsights.github.io/field-report/), saisir l’adresse e-mail et le mot de passe de son compte Supabase Authentication, puis sélectionner **Se connecter**.
2. Depuis **Mes rapports**, créer un questionnaire ou dupliquer un rapport existant.
3. Enregistrer, prévisualiser et publier le formulaire. Depuis **Gérer les accès**, sélectionner les adresses des membres de l’équipe dans la liste des comptes existants, puis copier le lien terrain.

Les questionnaires et leurs réponses sont conservés dans Supabase. Les utilisateurs voient les rapports qui leur sont attribués. Les fichiers statiques sont dans `docs/`.
