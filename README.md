# 🎲 Kapitalist — Édition Val-d'Oise

Un jeu de plateau d'achat de propriétés **en 3D** avec les villes du Val-d'Oise (95), jouable directement dans le navigateur.
Les propriétés les plus chères sont **La Collégiale** (350 €) et **Poinca** (400 €) !

## Le jeu

- Plateau 3D de 44 cases : 25 villes du 95 (dont Montmagny, Groslay et Saint-Brice-sous-Forêt), 4 gares, 2 services publics.
- Un **lieu emblématique en 3D** à côté de chaque ville : l'Axe majeur de Cergy, la cathédrale Saint-Maclou de Pontoise,
  le moulin de Sannois, le lac et le casino d'Enghien, l'hippodrome de Soisy, la plage de L'Isle-Adam, les vergers de Groslay, etc.
- Animations : dés qui roulent, pions qui avancent case par case, cartes qui se retournent, moulin et avions animés.
- **Enchères** : si un joueur refuse d'acheter une propriété, elle est mise aux enchères entre tous les joueurs.
- 2 à 6 joueurs sur le même écran, humains ou ordinateurs. Échanges, maisons, hôtels, hypothèques, prison, faillite.
- **Paramètres** (⚙️) : qualité graphique Élevée / Moyenne / Basse / Plateau 2D, animations activables, vitesse des ordinateurs.
  Pour un ordinateur peu puissant, choisissez « Basse » ou « Plateau 2D ».
- Sauvegarde automatique dans le navigateur.

En 3D : faites glisser pour tourner autour du plateau, molette ou pincement pour zoomer, survolez une case pour voir son monument.

## Mettre en ligne avec GitHub Pages

1. Créez un nouveau dépôt sur GitHub (par exemple `kapitalist`).
2. Envoyez-y les fichiers :
   ```bash
   git remote add origin https://github.com/VOTRE-PSEUDO/kapitalist.git
   git push -u origin main
   ```
3. Sur GitHub : **Settings → Pages → Build and deployment**, choisissez **Deploy from a branch**, branche `main`, dossier `/ (root)`, puis **Save**.
4. Après une minute, le jeu est en ligne sur `https://VOTRE-PSEUDO.github.io/kapitalist/`.

> La 3D utilise la bibliothèque Three.js chargée depuis Internet : le jeu doit être ouvert via une adresse web (GitHub Pages
> ou un petit serveur local), pas en double-cliquant sur le fichier. Pour tester chez vous : `python3 -m http.server`
> dans le dossier, puis ouvrez `http://localhost:8000`.

## Personnaliser

| Fichier       | Contenu |
|---------------|---------|
| `config.js`   | Villes, prix, loyers, couleurs des groupes, lieux emblématiques |
| `game.js`     | Règles, cartes « Coup de bol » / « Caisse du 95 », enchères, ordinateurs, interface |
| `board3d.js`  | Plateau 3D et modèles des monuments |
| `board2d.js`  | Plateau 2D (mode léger) |
| `style.css`   | Apparence |
