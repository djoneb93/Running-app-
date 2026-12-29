# Run App

Une promenade 3D au bord de la mer, façon Miami Beach, qui défile à la vitesse de ton tapis de course.

## Utiliser

Ouvrir `dist/run-app.html` dans Chrome ou Edge sur ordinateur. Rien à installer.

- **Tapis Bluetooth (standard FTMS) ou capteur de foulée** : « Connecter le tapis ». L'application lit la vitesse, elle ne commande jamais le tapis.
- **Sans tapis** : flèches haut/bas pour la vitesse, espace pour s'arrêter, F pour le plein écran.

## Développer

    npm install
    npm run build   # crée dist/run-app.html
    npm test        # décodage des données du tapis

| Fichier | Rôle |
|---|---|
| `src/relief.js` | tracé de la promenade, altitude, plage |
| `src/modeles.js` | hôtels, tours, palmiers, mobilier |
| `src/textures.js` | pavés, sable, écume |
| `src/monde.js` | rendu, lumière, mer, génération du décor |
| `src/tapis.js` | Bluetooth |
| `src/son.js` | mer, vent, mouettes, pas |

Crédits : three.js (MIT, dont `waternormals.jpg`) ; textures de sol et herbe d'ez-tree (MIT, voir `assets/LICENCE-ez-tree.txt`).
