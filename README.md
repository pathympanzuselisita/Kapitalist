# 🎲 Le Grand Jeu du 95

Un jeu de plateau d'achat de propriétés avec les villes du **Val-d'Oise**, jouable directement dans le navigateur.
Les propriétés les plus chères sont **La Collégiale** (350 €) et **Poinca** (400 €) !

## Jouer

- De 2 à 6 joueurs sur le même écran, humains ou ordinateurs.
- Lancez les dés, achetez des villes, complétez des groupes de couleur, construisez maisons et hôtels.
- Gares, services publics, cartes « Coup de bol » et « Caisse du 95 », prison, hypothèques, échanges entre joueurs.
- La partie est sauvegardée automatiquement dans le navigateur.
- Astuce : ajoutez `?rapide` à l'adresse pour que les ordinateurs jouent plus vite.

Aucune installation n'est nécessaire : ouvrez simplement `index.html` dans un navigateur.

## Mettre en ligne avec GitHub Pages

1. Créez un nouveau dépôt sur GitHub (par exemple `grand-jeu-du-95`).
2. Envoyez-y les fichiers :
   ```bash
   git remote add origin https://github.com/VOTRE-PSEUDO/grand-jeu-du-95.git
   git push -u origin main
   ```
3. Sur GitHub : **Settings → Pages → Build and deployment**, choisissez **Deploy from a branch**, branche `main`, dossier `/ (root)`, puis **Save**.
4. Après une minute, le jeu est en ligne sur `https://VOTRE-PSEUDO.github.io/grand-jeu-du-95/`.

## Personnaliser

Tout se règle en haut du fichier `game.js`, dans la section **CONFIGURATION** :

- `SPACES` : les 40 cases du plateau (nom des villes, prix, loyers).
- `GROUPS` : les couleurs et le prix des maisons de chaque groupe.
- `CHANCE` et `CHEST` : le texte et l'effet des cartes.
- `START_MONEY`, `GO_SALARY`, `JAIL_FINE` : l'argent de départ, la prime de la case Départ, l'amende de prison.

## Fichiers

| Fichier      | Rôle                                   |
|--------------|----------------------------------------|
| `index.html` | La page du jeu                         |
| `style.css`  | L'apparence (plateau, panneaux, mobile)|
| `game.js`    | Les règles, les ordinateurs, l'affichage |
