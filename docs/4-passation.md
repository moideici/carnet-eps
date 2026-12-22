# Passation

_claude, 2026-12-22_

## Fait
Vraie application sur `feature/vraie-app` : comptes profs, entrée des élèves vérifiée par le serveur, base SQLite, copies, export, suppression, IA par `/mcp` (29 outils). Marche sur un PC ; testée aussi avec `wrangler dev`.

## Reste
1. Accord de la personne pour la mise en ligne sur Cloudflare, puis essai avec des élèves inventés.
2. Droits des images venues des classeurs, et accord de l'établissement (données de mineurs), avant une vraie classe.
3. Règles de points des Excel à confirmer avec un prof ; cours et notes des autres sports ; 14 images manquantes ; import des Excel remplis.

## Pièges
- `exemples/` contient des prénoms d'élèves et reste hors de git.
- Les outils pc-steward écrivent dans `main` : reporter sur la branche.
- La région Union européenne n'existe pas dans le simulateur de wrangler : à vérifier à la première mise en ligne.
- Chez Cloudflare, aucun hasard au chargement d'un module : seulement pendant une requête.
- Dépôt public : les images venues des classeurs restent hors de git (`app/img/`, sauf `c9`). L'historique d'origine, avec les images, est gardé sur le PC sous `refs/sauvegarde/avec-images` : ne jamais l'envoyer.
