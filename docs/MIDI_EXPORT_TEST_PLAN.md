# Export MIDI
- Créer deux pistes synthé et un Drum Rack, avec des notes sur des mesures différentes. Exporter le .mid puis l'ouvrir dans Cakewalk ou un autre DAW ; vérifier tempo, noms, notes, vélocités et placement.
- Les drums sont regroupés sur canal GM 10. Les sons natifs, samples, réglages de synthèse, pitch de kick, automations, effets et audio ne sont pas inclus. Toutes les pistes MIDI non vides, même muettes, sont exportées. Pas de changement de programme imposé.
- Jusqu'à 15 pistes synthé, 480 PPQN, tempo fixe, 4/4. Le fichier couvre la durée de l'arrangement. Les attaques simultanées d'une même note sont fusionnées et les chevauchements de même hauteur raccourcis avant la nouvelle attaque pour éviter les notes bloquées.
- Vérification automatisée par lecture des chunks SMF et événements ; l'ouverture dans un DAW externe reste à tester manuellement.
