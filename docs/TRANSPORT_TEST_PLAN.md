# Recette transport et export de boucle
Branche de développement uniquement. Tester sur une origine locale distincte de GitHub Pages et un projet factice.

1. Créer 16 mesures et importer une voix ou un WAV synthétique couvrant plusieurs mesures. Régler un décalage et un rognage. Lire depuis le milieu du clip : l'audio doit repartir au bon endroit, sans redémarrer au premier échantillon.
2. Sélectionner la boucle 9–12. Vérifier deux tours avec un clip audio traversant la mesure 9 et la fin de la mesure 12 : pas de doublon de source à la reprise.
3. Ajouter une note MIDI tenue traversant la première mesure de la boucle, puis refaire le test en legato avec une suite de notes. Vérifier que les notes sont réamorcées et bornées à la plage ; l'enveloppe de synthèse est réattaquée au point de reprise.
4. Appuyer sur Espace en lecture : pause. Espace de nouveau : reprise au pas courant. Stop : retour au début du projet.
5. Désactiver la boucle et lire jusqu'à la fin : la dernière subdivision ne doit pas être coupée par l'anticipation du moteur.
6. Définir 9–12 puis cliquer sur « Exporter la boucle ». Vérifier le fichier suffixé -boucle-9-12.wav : quatre mesures à partir de la mesure 9, plus les queues d'effets prévues par le moteur. L'export complet doit rester disponible.
7. Créer un nouveau projet et vérifier que la plage précédente est effacée. Enregistrer et rouvrir un ancien projet pour contrôler la compatibilité.

Les tests Node valident les calculs et les appels simulés du moteur, pas le rendu sonore réel. L'export de boucle inclut les queues d'effets et ne garantit donc pas un WAV prêt à boucler sans retouche.
