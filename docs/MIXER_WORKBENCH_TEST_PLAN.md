# Recette console
- Ancien projet : EQ paramétrique et compresseur désactivés par défaut ; comparer WAV avant/après. Le nouvel EQ est en série avec l'ancien EQ rapide, cinq bandes en cloche réglables. La courbe représente uniquement ces cinq bandes.
- EQ : activer, glisser un point, choisir Q, vérifier courbe et son. Pendant lecture, spectre gris après fader et vumètres de pistes (analyse mono du signal stéréo, pas true peak). Réinitialiser, annuler, sauvegarder et rouvrir.
- Compression : seuil, ratio, attaque, release, knee et makeup ; comparer bypass. Traitement global par piste après les FX locaux et avant panoramique, sidechain et fader. La compression peut introduire la latence native du navigateur.
- Console : volumes, mute/solo et sélection ; vérifier cohérence avec arrangement. Tester lecture, export WAV et stem. Le clavier MIDI en monitoring direct reste hors mixer.
- Tests Node de calcul et graphe simulé ; pas d'écoute ni validation navigateur physique.
