# Test audio V2 — Kick Classic / Punch

**Statut :** fonction développée sur `feature/editable-clips` ; tests de structure et de rendu hors ligne effectués ; **écoute et validation sur le PC utilisateur à faire** avant de fermer l'issue #5 ou de fusionner.

## Pourquoi cette amélioration ?
La première composition Acid a révélé que le kick généré était perçu comme « creux ». Le kick d'origine est une unique sinusoïde dont la fréquence descend de 165 à 45 Hz. L'utilisateur a besoin d'un point de départ plus expressif, sans perdre le son des morceaux précédents.

## Fonctionnement
- Dans un clip **Drum Rack**, l'éditeur affiche **Son du kick** avec deux options : `Classic (original)` et `Punch (nouveau)`.
- `Classic` conserve exactement l'ancien algorithme audio (une seule sinusoïde).
- `Punch` assemble un grave sinusoïdal avec descente de hauteur, un transient médium très court et un click de bruit filtré. Les trois voix s'arrêtent automatiquement. Le même moteur est utilisé pendant la lecture et pour le rendu WAV hors ligne.
- Les nouvelles pistes Drum Rack et le nouveau projet commencent en `Punch`.
- **Compatibilité :** lorsque `kickStyle` n'existe pas dans un ancien fichier JSON ou une ancienne sauvegarde locale, la valeur par défaut est `Classic`. On ne modifie pas silencieusement le rendu des projets préexistants.
- Le réglage est enregistré avec la piste dans le JSON et l'autosave. L'annulation et le rétablissement conservent l'historique des états de piste.

## Tests automatisés et limites
- `tests/kick-engine.test.cjs` vérifie l'identité des enveloppes du Classic, le nombre de voix, l'absence de voix non arrêtée et le comportement sans preset.
- Tests locaux Node : OK.
- Test Chromium (interface chargée comme contenu intégré car navigation locale bloquée dans l'environnement de test) : choix du preset, export JSON, import d'un JSON ancien sans preset (retour `Classic`), export WAV, aucune erreur JS.
- Rendu `OfflineAudioContext` sur les deux versions, sans saturation dans le test isolé : Classic peak 0,369 / rms 0,038 ; Punch peak 0,406 / rms 0,045 (volume de test identique). Cela ne prouve **pas** une qualité sonore supérieure ; seul le jugement musical dans le mix peut le confirmer.
- La persistance IndexedDB réelle sur le PC utilisateur a déjà été testée pour les projets précédents, mais **ce nouveau paramètre** n'a pas encore été vérifié par l'utilisateur.

## Retest utilisateur ciblé
1. Sauvegarder les projets précédents via **⇩ Projet**, puis ouvrir la V2 de test depuis une origine locale identique si l'on souhaite reprendre un autosave. Un nouveau dossier / port peut ne pas partager l'autosave.
2. Ouvrir la démo ou créer un nouveau projet ; double-cliquer un clip **Drum Rack** et sélectionner **Classic** puis **Punch**.
3. Écouter le kick seul (Solo de sa piste) puis avec le synthé **Acid 303** ; décrire attaque, grave, rendu dans le mix et volume. Tester au casque si possible.
4. Sauvegarder un JSON, actualiser, vérifier que le preset est conservé, puis réouvrir le JSON et vérifier de nouveau.
5. Exporter un WAV et écouter : le rendu doit correspondre à l'écoute dans l'application.
6. En cas de problème, noter exactement le test, le comportement et une capture si nécessaire.

## Critère de réussite
Le nouveau kick offre un point de départ utile, sans écraser l'ancien son. Les exports et projets se restaurent correctement. Si le son est encore trop creux, ajuster le synthé puis retester au lieu de prétendre que le problème est résolu.
