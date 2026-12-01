<p align="center"><img src="public/img/logo-512.png" alt="Kapitalist" width="260"></p>

# Kapitalist

Un jeu de plateau d'achat de propriétés **en 3D** avec les villes du Val-d'Oise (95), jouable dans le navigateur,
avec **comptes joueurs**, **liste d'amis** et statistiques.
Les propriétés les plus chères sont **La Collégiale** (350 €) et **Poinca** (400 €) !

## Le jeu

- **Menu principal** : Nouvelle partie, Profil, Amis, Paramètres. Un compte est nécessaire pour jouer.
- **Profil** : pseudo, pion préféré, code ami, statistiques (parties, victoires, record de fortune), mot de passe, suppression du compte.
- **Amis** : ajout par pseudo ou code ami (`KAP-XXXX`), demandes reçues / envoyées, acceptation, retrait.
  Les amis peuvent être ajoutés comme joueurs dans une nouvelle partie (sur le même écran).
- **Jeu en ligne avec ses amis** : l'hôte crée un salon, invite ses amis connectés (ou partage le code à 5 lettres),
  ajoute des ordinateurs s'il veut, et chacun joue depuis son téléphone ou son ordinateur. Discussion intégrée,
  joueurs « en ligne / hors ligne », reprise automatique après une déconnexion. Si un joueur quitte la partie,
  un ordinateur prend sa place.
- Plateau 3D de 44 cases : 25 villes du 95, 4 gares, 2 services publics, un **monument en 3D** par ville.
- Animations (dés, pions, cartes), **enchères**, échanges, maisons, hôtels, hypothèques, prison, faillite.
- **Musique d'ambiance détente** et bruitages (dés, achats, cartes…), générés en direct dans le navigateur :
  aucun fichier audio, aucun droit d'auteur. Volume réglable dans les paramètres, bouton 🔊 sur le plateau.
- **Paramètres** accessibles à tout moment, même en pleine partie (⚙️ sur le plateau) : qualité graphique Élevée / Moyenne / Basse / Plateau 2D, animations, vitesse des ordinateurs.

## Héberger sur Render

Le projet contient un fichier `render.yaml` qui crée automatiquement le site **et** la base de données.

1. Mettez le projet sur GitHub :
   ```bash
   git remote add origin https://github.com/VOTRE-PSEUDO/kapitalist.git
   git push -u origin main
   ```
2. Créez un compte sur [render.com](https://render.com) (connexion avec GitHub).
3. Dans le tableau de bord Render : **New → Blueprint**, choisissez le dépôt `kapitalist`, puis **Apply**.
   Render crée le service web `kapitalist` et la base PostgreSQL `kapitalist-db`.
4. Après quelques minutes, le jeu est en ligne sur `https://kapitalist.onrender.com` (ou une adresse proche).

À savoir sur l'offre gratuite de Render :
- le serveur se met en veille après un moment sans visite ; le premier chargement suivant prend environ une minute ;
- la base de données gratuite a une durée de vie limitée : vérifiez les conditions actuelles sur render.com
  et passez-la sur une offre payante pour garder les comptes durablement.

## Lancer chez soi

Il faut [Node.js](https://nodejs.org) 20 ou plus et une base PostgreSQL.

```bash
npm install
DATABASE_URL=postgres://utilisateur:motdepasse@localhost:5432/kapitalist npm start
```

Puis ouvrez `http://localhost:3000`.
Sans serveur (en ouvrant simplement le dossier `public/` avec un petit serveur web), le jeu fonctionne aussi :
les comptes sont alors enregistrés dans le navigateur uniquement.

## Organisation

| Fichier              | Contenu |
|----------------------|---------|
| `server.js`          | Serveur Node.js : API des comptes, des amis et des statistiques (PostgreSQL) |
| `render.yaml`        | Configuration d'hébergement Render |
| `public/config.js`   | Villes, prix, loyers, couleurs, lieux emblématiques |
| `public/game.js`     | Règles, cartes, enchères, ordinateurs, interface de jeu |
| `online.js`          | Salons en ligne, invitations, relais de la partie (WebSocket) |
| `public/net.js`      | Partie en ligne côté navigateur |
| `public/menu.js`     | Menu principal, connexion, profil, amis, nouvelle partie |
| `public/accounts.js` | Comptes : version en ligne (serveur) ou locale (navigateur) |
| `public/board3d.js`  | Plateau 3D et monuments |
| `public/board2d.js`  | Plateau 2D (mode léger) |
| `public/style.css`   | Apparence |

## Profil PGU (Pathy's Gaming Universe)

En ligne, les comptes se créent sur le launcher **PGU** : un seul profil pour tous les jeux.
Le launcher ouvre Kapitalist avec un badge signé (`#pgu=…`) ; le serveur le vérifie (`pgu.js`, clé publique
du launcher sur `/api/public-key`) puis connecte le joueur à son compte Kapitalist, créé au premier passage
avec le pseudo et la photo du profil PGU. Les amis, statistiques et parties restent propres à Kapitalist.

- Variable d'environnement facultative : `PGU_URL` (adresse du launcher, par défaut `https://pathysgaminguniverse.netlify.app`).
- `/api/signup`, `/api/login`, le changement de pseudo et de mot de passe répondent maintenant « 410 ».
- Supprimer son compte : confirmation en retapant son pseudo.
- Sans serveur (mode local), les comptes dans le navigateur fonctionnent comme avant.
