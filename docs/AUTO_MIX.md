# Mix automatique – première version

Ouvrir **Mixage > Mix automatique**. Vérifier les rôles proposés (kick/rack, basse, acid, lead, voix, percussions, ambiance, autre audio). Le rôle est modifiable, notamment pour un sample WAV dont le nom n'est pas explicite. La plage par défaut correspond aux 16 mesures les plus chargées, ou à la durée utile si elle est plus courte. Le choix de plage ne change pas la boucle ni le projet. Un solo actif bloque l'ouverture jusqu'à sa désactivation.

## Analyse et proposition
- Rendu stéréo hors ligne à 44,1 kHz, piste par piste, à gain de fader unitaire, avec instruments, effets, pan, automation, sidechain et samples du projet. Mastering et gain master sont exclus.
- RMS des fenêtres actives de 50 ms et crête mesurée, cibles différenciées selon le rôle, correction adaptée au nombre de pistes de rôle identique. Un boost de fader est limité à +6 dB, avec fader maximum 100 %.
- Si activé : léger retrait du grave sur les sources non basses avec un excès mesuré ; compression douce d'une voix présentant un fort facteur de crête. Les EQ paramétriques et compresseurs déjà configurés sont conservés. Le centrage kick/basse est également optionnel.
- Addition des signaux stéréo proposés puis réduction commune si la crête dépasse -6 dBFS avant master. Marge indicative pour la section mesurée, pas une garantie pour tout le morceau ni une cible LUFS.
- Comparaison audio Avant/Après à gain de monitoring identique et tableau des changements. Aucun changement de projet avant **Appliquer le mix**. Les modifications sont groupées dans un seul pas d'historique.
- Pistes muettes, à zéro, sans son chargé ou absent de l'extrait non modifiées. Les notes, automations, effets créatifs, routages et mastering ne sont pas modifiés. Les faders restent globaux à la piste.

## Validation manuelle
1. Ouvrir un projet de test avec kick, basse, acid, lead, percussions ; une piste audio très forte, une piste muette et une piste hors extrait.
2. Choisir les rôles et analyser. Vérifier les crêtes, le rapport et les pistes inchangées ; modifier les choix puis vérifier que l'application exige une nouvelle analyse.
3. Écouter Avant et Après, appliquer, vérifier les faders, EQ/compresseur et pan, puis annuler/rétablir en une fois.
4. Exporter le projet JSON, recharger, vérifier le mix ; exporter des stems et WAV. Vérifier les autres passages et ajuster à l'oreille.
5. Tester une piste audio importée, un projet silencieux, un solo actif, et une plage vide.
6. Tester Acid Needle, Acid Pulse, Psy Rolling Bass, Neuro FM Bass, Techno Stab, Rawstyle Buzz, Metallic FM Pluck et Dark Cinematic Pad dans le piano roll, le Lead Designer, la préécoute, l'export et les presets JSON. Ces huit modèles sont natifs Web Audio, pas des fichiers VST/VST3 tiers.
