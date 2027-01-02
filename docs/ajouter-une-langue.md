# Ajouter une langue

L'application existe en français et en anglais. Ce guide dit comment en proposer une autre, de la première issue à la publication. Il s'adresse à une personne qui traduit, avec ou sans l'aide d'une personne qui développe. Les règles d'écriture du catalogue sont dans [textes-et-langues.md](textes-et-langues.md).

Dans les commandes, `de` et `Deutsch` sont un exemple : mettez le code à deux lettres de votre langue et son nom dans cette langue.

## Ce qui est à traduire

| Quoi | Où | À faire |
|---|---|---|
| Pages et emails des personnes qui s'inscrivent | `messages/<code>/public`, `signup`, `personal`, `emails`, `shared` | oui, en premier |
| Espace d'organisation | les autres dossiers de `messages/<code>/` | oui |
| Mots d'un cours ou d'un atelier | `messages/<code>/activity/` | oui : seulement les phrases qui changent |
| Modèles de messages et d'événements, exemples de postes, convention par défaut | `src/i18n/ready-made/<code>/` | oui : à récrire, pas à traduire mot à mot |
| Site public, guides, vidéos | `content/`, `videos/` | pas maintenant : toute langue autre que le français y lit l'anglais |
| Écrans du super admin | `messages/fr/operator/` | non : français seulement |

L'application n'a été essayée qu'avec l'alphabet latin, de gauche à droite. Une langue d'un autre alphabet demande d'abord de vérifier les polices des écrans et des PDF ; une langue qui s'écrit de droite à gauche, de revoir les écrans. Parlez-en dans l'issue.

## 1. Ouvrir une issue

Dites quelle langue, pour quel pays, et **qui la relira** : une personne dont c'est la langue, et qui n'est pas celle qui a traduit. Attendez l'accord du mainteneur avant de commencer. C'est aussi dans l'issue que se décident le glossaire et le ton.

## 2. Écrire le glossaire et le ton

Avant la première phrase, fixez dans l'issue la traduction de ces mots, puis gardez-la partout :

| Français | Anglais | Sens |
|---|---|---|
| bénévole | volunteer | la personne qui s'inscrit |
| créneau | shift (activité : session) | un poste à des heures données |
| poste | role (activité : activity) | ce que l'on fait |
| secteur | sector | un groupe de postes |
| inscription | sign-up | prendre un créneau |
| sur validation | needs approval | l'organisateur accepte ou refuse |
| liste d'attente | waiting list | le créneau est complet |
| lien personnel | personal link | l'adresse propre à chaque bénévole |
| convention des bénévoles | volunteer agreement | le texte accepté à l'inscription |
| responsable de secteur | sector leader | |
| Jour J | Event day | l'écran du jour de l'événement |
| frise | timeline | le planning en barres |
| étiquette | tag | |
| envoi groupé | group message | |
| attestation | volunteering certificate | les heures faites |

Le ton :

- **Aux bénévoles** : jeune, chaleureux, direct, comme un message d'une personne de l'association. Si la langue a deux formes (« tu » et « vous »), c'est la plus proche. Jamais raide, jamais moralisateur.
- **Aux organisateurs** : poli, simple, précis. Si la langue a deux formes, c'est la plus polie.
- Pas de genre supposé, ni pour la personne qui lit, ni pour une personne nommée.
- « Un grand M E R C I » est le remerciement des emails aux bénévoles : trouvez son équivalent, avec les lettres espacées (« A huge T H A N K  Y O U »).

## 3. Copier les textes

```bash
node scripts/add-language.mjs texts de
```

La commande copie les textes anglais dans `messages/de/` et `src/i18n/ready-made/de/`. Elle n'écrase jamais un fichier déjà là. Ces fichiers ne servent à rien tant que l'étape 5 n'est pas faite : vous pouvez donc traduire en plusieurs pull requests, un dossier à la fois.

## 4. Traduire

Partez du français, qui fait foi ; l'anglais aide à comprendre.

- Ne changez jamais une clé, seulement le texte à sa droite.
- Gardez les variables (`{eventTitle}`) et les balises (`<strong>…</strong>`) : vous pouvez les déplacer, pas les renommer.
- Un pluriel s'écrit avec toutes les formes de la langue : `{count, plural, one {# …} other {# …}}`.
- Doublez une apostrophe devant une variable ou une balise (`l''{nom}`).
- Une phrase qui cite un bouton doit donner le mot exact du bouton.
- Dans `ready-made/`, les variables sont celles que l'organisateur tape : elles portent le nom choisi à l'étape 5 (`{first name}` en anglais).
- La convention est un engagement : elle doit dire la même chose que le texte français, ni plus ni moins.

Une première version écrite par un outil de traduction est possible, si chaque phrase est ensuite relue. Dites-le dans la pull request.

Où en est-on ?

```bash
node scripts/add-language.mjs status de
```

La commande compte, fichier par fichier, les phrases encore en anglais, les clés absentes et les clés qui n'existent plus. Un mot identique dans les deux langues (« Email ») compte comme encore en anglais : c'est une aide, pas une note.

## 5. Brancher la langue

Cette étape demande d'avoir installé le projet ([CONTRIBUTING.md](../CONTRIBUTING.md#mise-en-place-locale)). Si vous ne développez pas, dites dans l'issue que les textes sont prêts.

```bash
node scripts/add-language.mjs wire de Deutsch
npx tsc --noEmit
```

La première commande ajoute la langue à `src/i18n/locales.ts` et branche ses fichiers. La seconde nomme les endroits qui restent, moins de vingt. Ce sont des mots écrits dans le code, parce qu'ils dépendent de la grammaire ou de l'usage : « du … au … » entre deux dates, la virgule des nombres, la majuscule d'un nom de jour, les noms de variables des messages. Écrivez chacun à côté du français et de l'anglais.

Dans `src/i18n/__tests__/catalogue.test.ts`, `LEFT_OVER` demande aussi les signes d'un mot français oublié : des mots ou des lettres qui n'existent pas dans votre langue.

Vérifiez enfin à l'œil `src/i18n/clock.ts` : les heures s'écrivent « 09:30 » partout sauf en français.

## 6. Vérifier

```bash
npx tsc --noEmit
npx eslint --max-warnings 0 src
npx vitest run src/i18n src/lib/notifications
```

Les tests comparent la langue au français : mêmes clés, mêmes variables, mêmes balises, aucune phrase copiée d'une autre langue, rien de français resté. Ils ne jugent pas le sens.

Puis regardez l'application, sur votre poste : avec un compte super admin, ouvrez **Fonctions bêta** et publiez la langue. Le bouton de langue apparaît sur les pages d'une association. Parcourez :

- la page d'un événement, une inscription, l'email reçu, la page « Mes inscriptions », une annulation ;
- un événement de type « Activité » ;
- le planning, Jour J et un envoi groupé, côté organisation ;
- les mêmes pages à la largeur d'un téléphone : un mot long ne doit ni déborder ni être coupé.

## 7. Faire relire

La personne qui relit lit en entier, dans l'application plutôt que dans les fichiers :

1. les pages des bénévoles et tous les emails ;
2. la convention par défaut, le consentement aux données et les textes sur les données personnelles ;
3. les écrans d'organisation les plus utilisés : création d'un événement, planning, inscriptions, messages.

Notez dans la pull request qui a relu quoi. Ajoutez une ligne au `CHANGELOG.md`.

## 8. Publier

La fusion ne montre rien à personne. L'opérateur publie la langue depuis **Super admin → Fonctions bêta**, quand :

- la relecture ci-dessus est faite ;
- les tests passent ;
- une personne est d'accord pour répondre aux questions sur cette langue.

Chaque association a alors la langue, sans réglage : chaque bénévole peut la choisir, et un événement peut s'ouvrir dans cette langue. L'opérateur peut la retirer de la même façon.

## Ensuite

Une phrase ajoutée à l'application l'est dans toutes les langues, dans la même pull request : les tests échouent sinon. Si vous ne connaissez pas une des langues, proposez une traduction et demandez une relecture dans la pull request.
