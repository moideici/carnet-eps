# Décisions

## AAAA-MM-JJ — {{décision}}
Pourquoi : 
Écarté :

## 2026-12-21 — Les points suivent exactement les formules des Excel
Pourquoi : Les profs doivent retrouver leurs notes. En AMRAP et EMOM le coefficient ne multiplie que le bonus, en FOR TIME il n'est pas appliqué, et le permis ne dépend que de posture, amplitude et symétrie. À confirmer avec le prof : certaines de ces règles ressemblent à des oublis.
Écarté : Appliquer le coefficient au total partout ; Exiger les cinq critères pour le permis

## 2026-12-21 — Une séance créée par une IA est un brouillon que le prof publie
(Changé le même jour : voir « L'IA gère tout ».)
Pourquoi : Les élèves sont mineurs et une charge mal choisie blesse. Le prof coupe aussi l'accès aux séances, aux designs et aux prénoms depuis la page IA.
Écarté : Publication directe par l'IA

## 2026-12-21 — Le coach est validé par le binôme, avec un code saisi des deux côtés
Pourquoi : Demandé par la personne. Le binôme est facultatif. Une fois lié, chacun remplit les séances et les permis de l'autre ; sa première saisie dans une séance le note comme coach. Le prof peut toujours choisir un coach à la main, sans la coche.
Écarté : Un élève qui choisit lui-même son coach dans une liste ; Un lien avec un seul code
Fait le 2026-12-22 : le serveur vérifie le lien et note lui-même le coach.

## 2026-12-21 — Les autres sports partagent un seul type de séance
Pourquoi : La personne trouve l'app peu pratique hors muscu. Une séance de sport est une liste d'épreuves ; chaque épreuve a une mesure (temps, mètres, nombre, réussi, match) et des essais. Choisir un sport donne une séance déjà prête. Les écrans propres à la muscu tiennent dans un onglet, caché aux classes qui n'en font pas.
Écarté : Un écran différent par sport ; Faire entrer les sports dans les circuits

## 2026-12-21 — Entrée des élèves : code classe, prénom, code secret à 4 chiffres
Pourquoi : Pas d'e-mail ni de numéro demandés à des mineurs, et rien à préparer pour le prof. L'élève choisit son code à la première entrée, le téléphone s'en souvient, 5 erreurs bloquent, le prof remet à zéro.
Écarté : Compte avec e-mail ; Code classe seul, car chacun pourrait ouvrir le carnet d'un autre
Fait le 2026-12-22 : le serveur vérifie le code, qui n'est gardé que haché.

## 2026-12-21 — L'IA gère tout
Pourquoi : Demandé par la personne. Le MCP gère établissements, classes, élèves, sports, séances (publication comprise), exercices et designs. Une séance naît en brouillon et l'IA ne la publie que si le prof le demande. Chaque accès se coupe dans la page IA.
Gardé pour le prof : les notes, les codes d'accès, et la suppression de ce qu'un élève a déjà rempli.

## 2026-12-21 — Le navigateur garde tout ce qui n'est pas encore envoyé
Pourquoi : Demandé par la personne. Le téléphone retient l'élève, la page, le chrono et les saisies faites sans réseau, puis les envoie au retour du serveur.

## 2026-12-22 — Le prof et l'IA ajoutent des images
Pourquoi : Demandé par la personne. Une image se pose sur un exercice, une séance, une épreuve ou l'en-tête d'un carnet. La page la réduit avant de la garder, ce qui retire aussi le lieu et l'appareil d'une photo. L'IA ajoute un fichier du PC, sans réduction.
Essai : « Pompes sur les genoux » générée avec ChatGPT. Gemini a échoué. Une image générée doit être vérifiée par le prof.

## 2026-12-22 — Le carnet se compose par classe
Pourquoi : La personne veut une interface bien plus modulable. Un design règle couleurs, police, dispositions, formes et parties affichées, avec un vrai écran d'élève en aperçu. Des couleurs illisibles ne s'enregistrent pas. Le prof choisit aussi l'affichage de son écran.
Écarté : Un réglage par élève

## 2026-12-22 — La musculation est un sport parmi les autres
Pourquoi : Demandé par la personne. On choisit un sport, puis ses séances. Tous ont la même tuile, le même écran, le même menu, et sont classés par ordre alphabétique. Permis, exercices, cours et niveau sont dans Musculation ; les autres sports ont Records. La couleur d'un thème de musculation n'apparaît que dans la séance. L'app s'affiche « Carnet EPS ».
Écarté : Un onglet Muscu à côté des autres sports ; Une liste où toutes les séances se mélangent

## 2026-12-22 — Un seul serveur, sur un PC ou chez Cloudflare
Pourquoi : La personne veut une app utilisable. `src/carnet.mjs` tient comptes, droits et données ; deux petits fichiers le font tourner sur SQLite de Node ou dans un Durable Object placé dans l'Union européenne. Les mêmes tests de sécurité passent sur les deux.
Écarté : Deux serveurs différents ; Un service de base de données à part

## 2026-12-22 — Compte prof par e-mail et mot de passe, sur invitation
Pourquoi : Personne ne peut s'inscrire seul. Aucun e-mail n'est envoyé : un code de secours, affiché une fois, remplace « mot de passe oublié ». Les collègues invités partagent le même espace.
Écarté : Inscription ouverte ; Compte Google ou Microsoft, à revoir si l'établissement le demande

## 2026-12-22 — Un élève n'envoie que des saisies prévues
Pourquoi : Le serveur refuse toute valeur qu'un écran d'élève ne peut pas produire, et n'envoie à un élève que ce qui le concerne. Retirer un élève efface tout ce qui est à lui.
