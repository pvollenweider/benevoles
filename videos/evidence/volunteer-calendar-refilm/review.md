STATUS: READY

# VOLUNTEER_CALENDAR — revue de la reprise

- Produit : main `ccb563b1e1b2026d6d393b5c3a85f0813c7407ea`, build vérifié `HurUXuUFkPX1d6LX8ZRjS`. Capture en français suisse, fuseau Europe/Zurich, avec données fictives example.org.
- Narration du manifeste inchangée. Les WAV précédents étant absents, narration Puck régénérée en une seule prise ; quatre frontières recalées sur les silences et réauditées indépendamment.
- Répétition puis deux prises narrées sur jeux réinitialisés. La première a révélé deux clics anticipés dans « online » : repères conservés et attentes ajoutées dans la phrase. Le lanceur Chromium du calendrier a été adapté à la révision 1255 installée. Le mode de capture sur hôte public a corrigé le refus d'origine observé en répétition ; aucun défaut produit constaté.
- MP4 final SHA-256 `b17229cec5ac045dd5743f1ca1c39856abcc893711b78ccce23becf7fd52a9b5` ; planche `review-frames.ts` comparée aux neuf scènes et à la timeline. [Carte à la scène fichier](carte.png) : libellé « Télécharger tout mon planning (fichier pour agenda) » et aide visibles. Affiche à 14 s sur le produit.
- Audit audiovisuel : neuf scènes, clics corrigés sans observation sur « online ». Une observation sur « change » relève que l'email mentionné à 2,5 s n'est pas affiché ; cette phrase explique la notification, tandis que l'image montre la modification réelle et le retour au calendrier. Aucun email à l'écran n'est prétendu ; le flux modifié et ses identifiants sont vérifiés par le recorder. Observation examinée et résolue.
- ASR indépendante multilingue de la bande-son complète : texte conforme au manifeste, aucune parole parasite ; « e-mail » et « .ics » sont des graphies de reconnaissance. L’audit par chapitre signale la dernière phrase à 12,5 % uniquement pour « e-mails » au lieu de « emails » ; aucun mot ne manque. Le tutoiement est attendu pour cette vidéo exclusivement bénévole. Sous-titres issus du manifeste.
- Musique : 13,8 à 18,3 LU sous la voix, aucune anomalie mesurée. `npm run video:validate -- VOLUNTEER_CALENDAR` réussi ; 54 fichiers et 1777 tests Vitest réussis.
- Le flux contient les trois créneaux confirmés, exclut l'attente, conserve les identifiants après changement et correspond au vrai téléchargement. L'agenda externe n'est pas filmé.
