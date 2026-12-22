# Carnet EPS
Remplace les carnets Excel d'EPS, pour tous les sports : comptes profs, classes, séances, résultats, et un MCP pour les IA.

## Sur un PC
Double-cliquer sur `Ouvrir le carnet.cmd` (ou `npm start`), puis créer son compte. Rien à installer à part Node 22 ou plus.
- Données : `%LOCALAPPDATA%\carnet-eps`, avec une copie par jour dans `copies/`, 14 gardées. Pour revenir en arrière : fermer le carnet, supprimer `carnet.db`, `carnet.db-wal` et `carnet.db-shm`, puis mettre une copie à la place sous le nom `carnet.db`.
- Le carnet n'est ouvert qu'à ce PC. Pour les téléphones, il faut la mise en ligne.
- Démonstration sans serveur, avec des élèves inventés : ouvrir `app/index.html`.

## En ligne (Cloudflare)
Même code, données gardées dans l'Union européenne, retour en arrière possible sur 30 jours. **Pas encore en ligne.**
```
npx wrangler deploy
npx wrangler secret put CLE_INSTALLATION
```
La clé doit être longue et tirée au hasard : elle permet de créer un nouvel établissement. Sans elle, seule une invitation permet de créer un compte. Essai local : `.dev.vars` avec `CLE_INSTALLATION=…` et `UE=non`, puis `npx wrangler dev`.

## IA
Page IA → « Relier une IA » donne la commande à coller. La clé ne voit que l'espace du prof et se retire au même endroit. L'IA ne touche ni aux notes, ni aux codes, ni à ce qu'un élève a déjà rempli.

## Qui voit quoi
- Prof : son espace, partagé avec les collègues invités.
- Élève : sa classe, ses séances publiées, son carnet, et celui de son binôme une fois lié. Code classe, prénom, code secret ; 5 erreurs bloquent.
- Le code classe montre les prénoms de la classe. Le changer s'il circule.

## Fichiers
| Fichier | Rôle |
|---|---|
| `app/coeur.js` | règles de points, saisies acceptées, modèles |
| `app/app.js` | interface |
| `src/carnet.mjs` | comptes, droits, données |
| `src/mcp.mjs` | outils pour les IA |
| `src/serveur-pc.mjs`, `src/nuage.mjs` | le même serveur sur un PC et chez Cloudflare |
| `exemples/` | classeurs d'origine, hors de git (prénoms d'élèves) |

Tests : `npm test`. `CIBLE=http://… node --test tests/securite.test.mjs` lance les tests de sécurité contre un serveur ouvert dont la clé est `cle-de-test`, jamais contre un vrai.

Polices sous licence OFL. L'image `c9` est générée par ChatGPT. Les autres images d'exercices viennent des classeurs d'origine : leurs droits ne sont pas connus, elles ne sont donc pas dans ce dépôt. Sans elles, l'app affiche une icône, et le prof peut ajouter les siennes.
