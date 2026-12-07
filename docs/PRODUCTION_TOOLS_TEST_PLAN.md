# Recette production : niveau, batterie et kicks
Sur une origine locale distincte de la version publique, utiliser un projet factice.
- Qualité WAV : analyser un projet faible puis un projet fort, comparer les pics et RMS à l'oreille et dans un éditeur audio. L'analyse indique le pic d'échantillon et le RMS (pas LUFS ni true peak). Normalisation facultative −1 dBFS, gain maximum +18 dB, sans modifier le mix. Elle n'élimine pas les distorsions déjà présentes.
- Export : vérifier WAV PCM stéréo 16 et 24 bits à 44,1 kHz, sur morceau et plage de boucle. Le fichier 24 bits est 1,5 fois plus volumineux à durée égale.
- Batterie : sélectionner huit clips contigus et appliquer Hardcore, avec fills toutes les quatre mesures. Comparer les mesures 4 et 8. Vérifier mode ajouter/remplacer, undo/redo et réouverture. Les presets sont des points de départ rythmiques, pas des morceaux masterisés.
- Kick : passer de Hardcore à Tribe puis revenir à Hardcore, modifier fréquence/decay/punch/drive/sweep, préécouter et réinitialiser. Classic/Punch restent fixes ; Hardstyle conserve son ancien réglage ; chaque autre profil mémorise ses propres valeurs. Un sample importé remplace le son synthétique du pad et ne réagit donc pas au designer.
- Les tests automatisés contrôlent les calculs, les fichiers et les appels simulés du moteur. La qualité subjective nécessite une écoute dans un navigateur.
