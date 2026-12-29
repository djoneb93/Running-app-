# Run App

Une promenade 3D au bord de la mer, façon Miami Beach, qui défile à la vitesse de ton tapis de course.

## Utiliser

Ouvrir `dist/run-app.html` dans Chrome ou Edge sur ordinateur. Rien à installer.

- **Tapis Bluetooth (standard FTMS) ou capteur de foulée** : « Connecter le tapis ». L'application lit la vitesse, elle ne commande jamais le tapis.
- **Sans tapis** : flèches haut/bas pour la vitesse, espace pour s'arrêter, F pour le plein écran.
- **Regarder autour de soi** : glisser avec la souris.

## Développer

    npm install
    npm run build   # crée dist/run-app.html
    npm test        # décodage des données du tapis

| Fichier | Rôle |
|---|---|
| `src/relief.js` | tracé de la promenade, altitude, plage |
| `src/batiments.js` | immeubles générés, tous différents |
| `src/gens.js` | passants, joggeurs, cyclistes |
| `src/plage.js` | vie de la plage : baigneurs, volley, danse, feu de camp, bateaux |
| `src/route.js`, `src/voitures.js` | rue, stationnement et voitures d'époque |
| `src/evenements.js` | avions, hélicoptère, dauphins, feu d'artifice, défilé, course-poursuite |
| `src/diagnostic.js` | explique pourquoi une connexion Bluetooth échoue |
| `src/ciel.js` | ciel du crépuscule et de la nuit |
| `src/modeles.js` | palmiers, haies, mobilier |
| `src/textures.js` | pavés, sable, écume |
| `src/monde.js` | lumière, mer, reflets, génération du décor |
| `src/rendu.js` | effets d'image (occlusion, halo, rayons, étalonnage) |
| `src/tapis.js` | Bluetooth |
| `src/son.js` | pas, pluie, vagues, tonnerre, ambiance du soir |

Crédits : three.js (MIT, dont `waternormals.jpg`) ; textures de sol et herbe d'ez-tree (MIT, voir `assets/LICENCE-ez-tree.txt`) ; personnages et animations Microsoft Rocketbox (MIT, voir `assets/gens/LICENCE-rocketbox.md`) ; sons : voir `assets/sons/CREDITS.md` (CC0, CC BY et domaine public) ; effets postprocessing (Zlib) et n8ao (CC0).

## Tapis utilisé : Citysports CS-WP8

Il s'annonce sous le nom `CITYSPORTS-Linker` et parle le standard FTMS (service 0x1826) : vitesse, distance, calories, durée et nombre de pas, environ deux fois par seconde. Le format a été vérifié avec les relevés publics du projet [OpenEQiSports](https://github.com/qhga/OpenEQiSports/tree/HEAD/protocol/CS-WP8). Le tapis se démarre et se règle avec sa télécommande ; l'application ne fait que lire. Fermer l'application EQiSports du téléphone avant de se connecter.
