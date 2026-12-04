# Field Report

Site mobile de collecte et de gestion des rapports terrain de GLOBE Travel Retail. Le site utilise Supabase pour les comptes, les autorisations et les données. Le code du site est servi par GitHub Pages depuis `main/docs`.

## Utilisation

1. Ouvrir [Field Report](https://iainsights.github.io/field-report/), saisir l’adresse e-mail et le mot de passe de son compte Supabase Authentication, puis sélectionner **Se connecter**.
2. Depuis **Mes rapports**, créer un questionnaire ou dupliquer un rapport existant.
3. Enregistrer, prévisualiser et publier le formulaire. Depuis **Gérer les accès**, sélectionner les adresses des membres de l’équipe dans la liste des comptes existants, puis copier le lien terrain.

Les questionnaires et leurs réponses sont conservés dans Supabase. Les utilisateurs voient les rapports qui leur sont attribués. Les fichiers statiques sont dans `docs/`.

## Ajouter des photos

Le bouton **Ajouter des photos**, visible aussi sur mobile, ouvre une collecte séparée des réponses. Sélectionner un rapport déjà ouvert ou envoyé, sa boutique, puis jusqu’à cinq images JPEG, PNG ou WebP de 5 Mo chacune. Chaque photo dispose d’un aperçu, d’une légende et d’une marque choisie parmi les campagnes GI de la boutique. Le bouton caméra utilise la caméra arrière lorsque le téléphone le permet ; les photos HEIC doivent être converties.

Le module reprend le flux du projet local **Bollinger Zurich / zurich-store-check** : sélection et aperçus, manifeste SHA-256, réservation authentifiée, transfert Azure côté serveur, puis métadonnées transactionnelles et reçu idempotent. Les règles fixes Bollinger/Delamain et ZRHL1/ZRHL2 sont remplacées par les sessions, boutiques et campagnes du rapport. Il n’enregistre ni visite Zurich ni nouvelle réponse terrain.

Les images restent dans le conteneur Azure existant, sous `Globe TR/Gallerypictures/FieldReport/<brand_id>/<store_id>/<request_id>/<photo_id>.<ext>`. `public.pictures` conserve les colonnes des galeries : `guid`, `brand_id`, `brand_guid`, `store_id`, `promoter_id`, `shift_id`, `date`, `label`, `url`, `ext`. `labeljson` ajoute `source`, `report_id`, `session_id`, `request_id`, nom original, type, taille et SHA-256. La date est la journée travaillée, ou celle du début de session à Paris si aucune journée n’est fournie. Comme dans Bollinger, l’identité de `pictures` est réalignée sous verrou lors de la finalisation pour éviter les collisions avec les imports historiques.

Les contrôles serveur exigent un compte confirmé actif, la propriété de la session et un accès courant au rapport (ou le rôle administrateur). Même un administrateur ne peut ajouter de photos à une session appartenant à un autre compte avec ce module. Les comptes partagés choisissent explicitement la session et le nom affichés. Pour les journées à plusieurs boutiques, seules les marques des segments de chaque boutique sont proposées et acceptées. Une session sans ambassadeur GI, boutique ou marque avec GUID n’est pas proposée. L’écran affiche les 100 sessions éligibles les plus récentes.

### Installation et activation

1. Tester `database/add_photos.sql` sur une base de développement reprenant le schéma existant, puis l’appliquer au projet cible lors du déploiement. Le script est une installation unique, non réexécutable. Il ajoute la table privée `field_reporting.photo_submissions` et les fonctions photo ; il n’altère pas les réponses ni les politiques existantes de `pictures`.
2. Déployer `supabase/functions/field-report-photos/index.js` avec sa dépendance `upload-handler.js`. `supabase/config.toml` désactive le contrôle JWT de la passerelle uniquement pour cette fonction : son handler vérifie lui-même le jeton auprès de `/auth/v1/user` avant toute réservation ou tout transfert.
3. Réutiliser le secret serveur `AZURE_BLOB_SAS_TOKEN` ou `AZURE_STORAGE_SAS_TOKEN` de ReportingDB et les variables Supabase standard. Aucun SAS, mot de passe ou secret de service ne doit être ajouté aux fichiers du site. Le SAS existant doit autoriser le nouveau préfixe `FieldReport/` ; cette capacité ne peut être confirmée par les simulations locales.
4. Publier `docs/` après l’activation du serveur. Le site actuel est publié automatiquement depuis `main/docs` : fusionner une branche constitue donc une mise en production du site.

La finalisation est réservée à `service_role` et contrôle de nouveau les accès. Elle écrit les lignes `pictures` et le reçu dans une même transaction après le succès de tous les transferts. Un échec peut laisser des objets Azure sans métadonnées ; la réservation privée conserve leur manifeste pour une reprise ou un nettoyage administrateur ultérieur. La suppression d’une session ne bloque pas la suppression existante du rapport : elle détache sa réservation, sans supprimer les photos de galerie. Ne pas effacer de fichiers Azure sans vérifier les reçus et références `pictures`.

Après une interruption, garder l’onglet ouvert et utiliser **Réessayer le même envoi**. Les fichiers, métadonnées et identifiant sont figés jusqu’au reçu ou à l’effacement explicite de la sélection. La navigation interne conserve la sélection ; une fermeture ou actualisation peut la perdre malgré l’avertissement du navigateur. Effacer la sélection ne supprime aucun envoi déjà reçu.

### Vérification sans production

`pnpm install --frozen-lockfile` puis `pnpm test` exécute les tests du handler avec réseau simulé et du SQL dans PostgreSQL local embarqué (PGlite). Aucune photo ni requête d’écriture n’est envoyée à ReportingDB ou Azure.

`node tests/photo-mobile.mjs` utilise une installation de Playwright et un navigateur local. Les variables optionnelles `PLAYWRIGHT_MODULE`, `PLAYWRIGHT_EXECUTABLE` et `PHOTO_SCREENSHOT_DIR` permettent de choisir le runtime, le navigateur et le dossier des captures. Tous les appels Supabase sont interceptés. Ce test couvre les largeurs 320/390/768 px, l’accès au module, les aperçus avec la CSP, les limites de sélection et la reprise après échec. La capture caméra réelle iOS/Android et l’écriture Azure restent à vérifier sur un environnement de recette.
