# Recette interface et sauvegardes
- Avant mise à jour, exporter un projet réel en .boomify.json. Sur la même URL, actualiser sans effacer les données du site. Vérifier la restauration IndexedDB (projet et samples séparés) puis ouvrir le fichier historique.
- Le format version 1, le sérialiseur, les deux chemins de restauration et storage.js ne sont pas modifiés. Les onglets sont uniquement des préférences d'affichage.
- Vérifier les onglets Édition, Instrument, Effets, Automations, Mixage, Mastering ; double-clic clip retourne à Édition. Les menus Projet, Exporter, Clips et Boucle gardent les actions existantes. Vérifier raccourcis Ctrl+S/C/V/Z, lecture, zoom, mode compact et plein écran.
- Tester Drum Rack, Lead/Bass Designer, Acid et Vocal Lab avec sections repliées ; les commandes restent dans leurs conteneurs d'origine. Vérifier Academy, en particulier le lien vers les exports et les effets.
- Vérifier sauvegarde/rechargement de notes, hits, effets locaux, automations, EQ/compresseur, fichiers audio et références IndexedDB. Aucun test automatisé ne remplace un essai sur le projet réel de Thomas.
