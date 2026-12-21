# Carnet muscu
Remplace les carnets de musculation Excel d'EPS : établissements, classes, séances, permis, évaluation, et un MCP pour les IA.

## Voir la maquette
- Seule : ouvrir `design/maquettes/2026-12-21-application/A.html`. Les données restent dans le navigateur.
- Avec le MCP : `npm start`, puis http://localhost:4870. Page et MCP partagent `data/etat.json`. Supprimer ce fichier remet les données d'exemple.

Rien à installer, Node 22 ou plus. Tests : `npm test`.

## MCP
```
claude mcp add --scope user carnet-muscu -- node "C:/Users/G/Dev/1-produits/carnet-muscu/src/mcp.mjs"
```
Une séance créée par une IA est un brouillon : le prof la publie depuis la page IA, où il règle aussi les accès.

## Fichiers
| Fichier | Rôle |
|---|---|
| `design/maquettes/2026-12-21-application/coeur.js` | règles de points, validation, données d'exemple |
| `design/maquettes/2026-12-21-application/app.js` | interface |
| `src/magasin.mjs`, `src/serveur.mjs`, `src/mcp.mjs` | données, serveur local, MCP |
| `exemples/` | les deux classeurs d'origine, hors de git (prénoms d'élèves) |

Police Archivo, licence OFL. Les images d'exercices viennent des classeurs : droits à vérifier avant une mise en ligne.
