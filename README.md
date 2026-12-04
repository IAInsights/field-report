# Field Report

Site mobile de collecte et de gestion des rapports terrain de GLOBE Travel Retail. Le site utilise Supabase pour les comptes, les autorisations et les données. Le code du site est servi par GitHub Pages depuis `main/docs`.

## Utilisation

1. Ouvrir [Field Report](https://iainsights.github.io/field-report/), saisir l’adresse e-mail et le mot de passe de son compte Supabase Authentication, puis sélectionner **Se connecter**.
2. Depuis **Mes rapports**, créer un questionnaire ou dupliquer un rapport existant.
3. Enregistrer, prévisualiser et publier le formulaire. Depuis **Gérer les accès**, sélectionner les adresses des membres de l’équipe dans la liste des comptes existants, puis copier le lien terrain.

Les questionnaires et leurs réponses sont conservés dans Supabase. Les utilisateurs voient les rapports qui leur sont attribués. Les fichiers statiques sont dans `docs/`.

## Ajouter des photos

Le bouton **Ajouter des photos**, visible aussi sur mobile, ouvre un formulaire indépendant. Il contient une date modifiable (aujourd’hui à Paris par défaut), une agence, un secteur, une boutique, un promoteur, une marque, des photos et une légende par photo choisie dans la liste Stand, Promoter, Competiton, Backwall, Gondola, Other (Stand par défaut). Il fonctionne sans choisir ni ouvrir de rapport ou de prise de poste. Les boutiques utilisent les liens agence/secteur du catalogue et les promoteurs leur appartenance à l’agence. Aucune affectation planning n’est nécessaire. Les champs sont communs aux photos de l’envoi ; les listes utilisent le catalogue GI visible, sans marque prédéfinie.

La légende ne reprend jamais le nom du fichier ni son extension. Les noms de dossiers sont encodés pour les espaces et accents, et figés lors de la réservation pour conserver les reprises si le catalogue change. Les anciennes réservations gardent leur destination initiale.

Le formulaire accepte jusqu’à cinq JPEG, PNG ou WebP de 5 Mo chacune, avec aperçu et retrait individuel. Convertir les HEIC avant leur ajout. Changer la date, la boutique ou la marque conserve les photos sélectionnées.

Le stockage conserve le conteneur Azure existant et le préfixe Globe TR/Gallerypictures/<nom de marque>/<nom de boutique>/<photo_id>.<ext>. Les métadonnées de galerie sont enregistrées dans public.pictures : guid, brand_id, brand_guid, store_id, date, label, url et ext. labeljson contient source=field-report-photos, uploaded_by, request_id, nom original, type, taille et SHA-256. Le promoteur sélectionné est enregistré dans pictures.promoter_id et son nom dans labeljson.promoter_name. Les commentaires facultatifs (2 000 caractères maximum) sont copiés dans pictures.comments pour chaque photo. Agence et secteur sont conservés dans labeljson avec leurs noms. Aucun identifiant de rapport ou de session n’est écrit. La date enregistrée est exactement celle du formulaire.

Le serveur exige un compte Field Report actif et confirmé, vérifie que la boutique et la marque sont visibles dans le catalogue et réserve chaque envoi avec un identifiant unique. Une marque doit posséder un GUID pour être compatible avec les galeries. Après contrôle du type réel et du SHA-256 des images, le serveur transfère les fichiers Azure puis écrit les métadonnées et le reçu dans une seule transaction. La finalisation est réservée au service serveur et revérifie les droits. Aucun secret Azure n’est envoyé au navigateur.

### Installation et activation

1. Tester database/add_photos.sql sur une base de développement avec le catalogue et le schéma Field Report, puis l’appliquer au projet cible lors du déploiement. C’est une installation unique, non réexécutable. Elle ajoute uniquement la table privée photo_submissions et les fonctions photo. Aucune table de rapport ou session n’est nécessaire au flux photo.
2. Déployer supabase/functions/field-report-photos/index.js et upload-handler.js. La configuration verify_jwt=false s’applique uniquement à cette fonction ; le handler vérifie lui-même le bearer auprès de /auth/v1/user avant toute réservation ou tout transfert.
3. Réutiliser le secret serveur AZURE_BLOB_SAS_TOKEN ou AZURE_STORAGE_SAS_TOKEN et les variables Supabase standard. Le SAS doit autoriser le conteneur photo et ses dossiers de marques/boutiques. Ne jamais ajouter de secret aux fichiers du site.
4. Publier docs après l’activation du serveur. Le site utilise GitHub Pages depuis main/docs : fusionner la branche publie donc le site.

Les imports historiques peuvent laisser la séquence pictures en retard : la finalisation la réaligne sous verrou avant de créer les identifiants. Une reprise avec le même identifiant ne crée pas de doublons. Après un échec, garder l’onglet ouvert et utiliser **Réessayer le même envoi**. Les fichiers et les champs restent figés jusqu’au reçu ou à l’effacement explicite. La navigation interne conserve la sélection ; une fermeture ou actualisation peut la perdre malgré l’avertissement du navigateur.

Un abandon après transfert peut laisser des fichiers Azure sans lignes pictures. La réservation privée conserve le manifeste pour une reprise ou un nettoyage administrateur ultérieur. Effacer la sélection ne supprime aucun fichier déjà reçu.

### Vérification sans production

Après pnpm install --frozen-lockfile, pnpm test exécute les tests du handler avec réseau simulé et du SQL dans PostgreSQL embarqué local (PGlite). Les tests SQL créent uniquement les comptes, le catalogue et pictures, sans aucune table de rapport/session, pour vérifier l’indépendance du formulaire, la date choisie, les droits, l’atomicité et les reprises.

node tests/photo-mobile.mjs utilise Playwright et un navigateur local. Les variables optionnelles PLAYWRIGHT_MODULE, PLAYWRIGHT_EXECUTABLE et PHOTO_SCREENSHOT_DIR sélectionnent le runtime, le navigateur et le dossier des captures. Tous les fichiers du site et appels distants sont servis par interception, sans réseau. Le test vérifie les largeurs 320/390/768 px, les champs indépendants, l’aperçu compatible CSP, les limites de sélection et la reprise après erreur/navigation. L’écriture Azure réelle n’est pas exercée par ces simulations.

Pour une base où le formulaire est déjà installé, appliquer uniquement database/photo_named_folders.sql pour ajouter les dossiers nommés et les catégories. Les anciennes lignes pictures et objets Azure ne sont pas déplacés.

Les boutiques suivent Agence → Secteur → Boutique. Le promoteur dépend uniquement de l’agence : tous ses promoteurs actifs sont proposés, même sans affectation à une boutique ou à un secteur. Les marques restent indépendantes. Les noms affichés sont nettoyés et triés ; les lignes répétées du même ID sont regroupées. Des personnes ou lieux distincts ayant le même nom restent distingués par leur ID, sans modifier les données sources. Un changement d’agence efface secteur, boutique et promoteur ; changer de secteur ou de boutique conserve le promoteur. Les photos et commentaires sont conservés. Seule l’appartenance active à l’agence est requise pour les promoteurs ; une liste vide affiche un message explicite. Aucune adresse e-mail, téléphone ou autre donnée de contact n’est exposée.

Pour mettre à jour la version avec dossiers nommés, appliquer uniquement database/photo_dynamic_catalogue.sql. Les réservations antérieures restent rejouables avec leur format initial. Les nouveaux envois exigent les choix agence/secteur/promoteur et le champ commentaires (vide autorisé).

Chaque liste déroulante, y compris la légende, affiche une seule commande fermée. À son ouverture, la recherche apparaît dans le panneau avec les choix, sans champ séparé au-dessus. La recherche ignore la casse et les accents et conserve la sélection tant qu’un choix n’est pas validé. Les flèches, Début/Fin et Entrée permettent la sélection au clavier ; Échap ferme le panneau et rend le focus à la commande. Tabulation et un clic extérieur le ferment également. Les sélections, IDs et règles métier existants sont conservés. Le bouton « Prendre une photo » est retiré ; les commentaires sont placés juste après les photos.

Depuis la version agence/secteur, appliquer uniquement database/photo_promoters_by_agency.sql pour assouplir le filtre promoteur côté serveur.
