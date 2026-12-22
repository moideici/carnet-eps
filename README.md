# Carnet EPS
Remplace les carnets Excel d'EPS, pour tous les sports : établissements, classes, séances, résultats, et un MCP pour les IA. Le dossier et le MCP gardent le nom `carnet-muscu`.

## Voir la maquette
- Seule : ouvrir `design/maquettes/2026-12-21-application/A.html`. Les données restent dans le navigateur.
- Avec le MCP : double-cliquer sur `Ouvrir le carnet.cmd`, ou `npm start` puis http://localhost:4870. Page et MCP partagent `data/etat.json`. Supprimer ce fichier remet les données d'exemple.

Rien à installer, Node 22 ou plus. Tests : `npm test`.

## MCP
```
claude mcp add --scope user carnet-muscu -- node "C:/Users/G/Dev/1-produits/carnet-muscu/src/mcp.mjs"
```
L'IA gère établissements, classes, élèves, sports, séances, exercices, images, designs et l'écran du prof. Le prof règle ses accès dans la page IA. Elle ne touche ni aux notes, ni aux codes d'accès, ni à ce qu'un élève a déjà rempli.

## Fichiers
| Fichier | Rôle |
|---|---|
| `design/maquettes/2026-12-21-application/coeur.js` | règles de points, validation, données d'exemple |
| `design/maquettes/2026-12-21-application/app.js` | interface |
| `src/magasin.mjs`, `src/serveur.mjs`, `src/mcp.mjs` | données, serveur local, MCP |
| `exemples/` | les deux classeurs d'origine, hors de git (prénoms d'élèves) |

Polices Archivo, Fredoka, Atkinson Hyperlegible Next et Roboto Slab, licence OFL. Les images ajoutées vont dans `data/images/`. L'image `c9` est générée par ChatGPT ; les autres viennent des classeurs : droits à vérifier avant une mise en ligne.
