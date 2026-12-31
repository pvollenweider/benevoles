---
name: benevol.app
description: Outil communautaire de gestion de bénévoles pour événements
colors:
  action-blue: "#2563eb"
  action-blue-deep: "#1d4ed8"
  action-blue-tint: "#eff6ff"
  ink-primary: "#111827"
  ink-secondary: "#1f2937"
  ink-muted: "#4b5563"
  ink-subtle: "#6b7280"
  ink-ghost: "#9ca3af"
  surface-page: "#f9fafb"
  surface-card: "#ffffff"
  surface-hover: "#f3f4f6"
  border-default: "#e5e7eb"
  border-input: "#6b7280"
  status-active-bg: "#dcfce7"
  status-active-text: "#15803d"
  status-full-bg: "#dbeafe"
  status-full-text: "#1d4ed8"
  status-cancelled-bg: "#fee2e2"
  status-cancelled-text: "#b91c1c"
  status-waiting-bg: "#fef3c7"
  status-waiting-text: "#92400e"
  status-offered-bg: "#f3e8ff"
  status-offered-text: "#6b21a8"
  status-archived-bg: "#fef9c3"
  status-archived-text: "#a16207"
  status-requested-bg: "#fef3c7"
  status-requested-text: "#78350f"
  status-refused-bg: "#f3f4f6"
  status-refused-text: "#374151"
typography:
  display:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.4
  headline:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0em"
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  full: "9999px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "20px"
  xl: "24px"
  2xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.action-blue}"
    textColor: "{colors.surface-card}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
  button-primary-hover:
    backgroundColor: "{colors.action-blue-deep}"
    textColor: "{colors.surface-card}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.action-blue}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
  card:
    backgroundColor: "{colors.surface-card}"
    rounded: "{rounded.lg}"
    padding: "{spacing.xl}"
  input:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
  badge:
    rounded: "{rounded.full}"
    padding: "2px 8px"
---

# Design System: benevol.app

## 1. Overview

**Creative North Star: "Le carnet de terrain"**

benevol.app est un outil qu'on sort sous la pression d'un événement : à 7h du matin le jour J, sur téléphone, avec des bénévoles qui arrivent en retard. Ce n'est pas une interface qu'on contemple, c'est un outil qu'on consulte vite et qu'on pose. Chaque décision visuelle part de cette scène : l'information doit être lisible d'un coup d'œil, les actions doivent être immédiatement trouvables, et rien ne doit se mettre entre l'organisateur et sa réponse.

Le système est délibérément sobre. La couleur est réservée à l'action et au statut, jamais à la décoration. La typographie est le système sans-serif natif du navigateur : choisir une police web serait ajouter un chargement pour zéro gain expressif sur une interface de gestion. L'espacement crée le rythme ; les bords arrondis signalent la douceur sans chercher à être mignons.

Ce système s'interdit explicitement l'esthétique SaaS corporate : pas de hero-metrics, pas de gradient en arrière-plan, pas de dark mode obsidien pour faire « dev-centric », pas de motion qui distrait. Le design s'efface. Le travail des organisateurs et des bénévoles passe devant.

**Key Characteristics:**
- Hiérarchie forte, densité contrôlée
- Chrome minimal : les bordures font le travail des ombres
- Couleur = action + statut, jamais décoration
- Radius généreux (12–16px) sans être ludique
- Système sans-serif natif : pas de chargement web font pour une interface utilitaire

## 2. Colors: La Palette Carnet

Un bleu d'action unique sur fond blanc/gris très clair. Les couleurs sémantiques de statut et les couleurs des postes sont les seules exceptions au principe de sobriété.

### Primary
- **Bleu Décision** (`#2563eb`): La seule couleur vraiment « vivante » du système. Réservée aux boutons primaires, liens actifs, indicateurs de focus, état sélectionné. Sa rareté est sa puissance : si tout est bleu, rien ne l'est.

### Secondary
- **Bleu Décision Profond** (`#1d4ed8`): État hover/active du bleu primaire, et contour de focus par défaut des boutons. Jamais utilisé comme fond au repos.
- **Bleu Décision Teinté** (`#eff6ff`): Fond très doux pour les états sélectionnés ou les encadrés info. À utiliser avec parcimonie.

### Neutral
- **Encre Principale** (`#111827`): Titres, en-têtes de section, valeurs importantes dans les tableaux.
- **Encre Secondaire** (`#1f2937`): Noms, labels de champs, contenu de formulaire.
- **Encre Atténuée** (`#4b5563`): Corps de texte, descriptions, labels secondaires.
- **Encre Subtile** (`#6b7280`): Métadonnées, sources, horodatages, notes.
- **Encre Fantôme** (`#9ca3af`): Éléments décoratifs et états désactivés uniquement (2,54:1 sur blanc, sous le seuil AA de 4,5:1). Jamais pour du texte porteur d'information, ni pour un placeholder : utiliser Encre Subtile (`#6b7280`, 4,83:1 sur blanc) ; sur fond `#f3f4f6` ou plus foncé, Encre Atténuée.
- **Page** (`#f9fafb`): Fond de page. Gris très légèrement teinté, jamais pur blanc.
- **Carte** (`#ffffff`): Surface des cartes, formulaires, tableaux. Blanc pur pour différencier du fond page.
- **Hover** (`#f3f4f6`): Fond de ligne au survol, état hover des items de liste.
- **Bordure** (`#e5e7eb`): Séparateurs de cartes, divisions de tableaux, cadres de section.
- **Bordure Input** (`#6b7280`, `border-gray-500`): Bord des champs de saisie, listes déroulantes, zones de texte et du sélecteur de créneau à l'état de repos : 4,83:1 sur blanc, 4,63:1 sur `#f9fafb` (au moins 3:1, WCAG 1.4.11, #1123). En thème sombre, `dark:border-gray-400`. Jamais `border-gray-200`, `-300` ou `-400` sur un champ (1,24 à 2,60:1) ; la Bordure (`#e5e7eb`) reste aux cartes et séparateurs. Garde-fou : `src/__tests__/a11y/form-control-border.test.ts`.

### Semantic Status Colors
Les badges de statut (`StatusBadge`) utilisent des combinaisons fond clair / texte foncé dans la même teinte. Chaque statut a une paire dédiée ; mélanger les paires est interdit.

- Actif / Publié / Ouvert : `#dcfce7` / `#15803d`
- Complet : `#dbeafe` / `#1d4ed8`
- Annulé / Erreur : `#fee2e2` / `#b91c1c`
- Liste d'attente : `#fef3c7` / `#92400e`
- Demande à traiter : `#fef3c7` / `#78350f`
- Absent (présence d'une inscription confirmée, #1141) : `#fef3c7` / `#78350f` (`bg-amber-100 text-amber-900`), avec le signe « ✗ » masqué aux lecteurs d'écran devant le mot. Jamais la paire rouge, qui dit une erreur, ni la paire grise de « Pas encore marqué » (`#f3f4f6` / `#4b5563`).
- Parti avant la fin (présence d'une inscription confirmée, #1141, second lot) : `#dbeafe` / `#1d4ed8` (`bg-blue-100 text-blue-700`, la paire de « Complet »), avec la flèche « → » (U+2192) masquée aux lecteurs d'écran devant le mot. Jamais la flèche « ↩ », que iOS rend en emoji, ni la paire ambre de l'absence : un départ est un fait, pas un manque. La paire violette de « Place proposée » ne doit pas se confondre avec elle dans une même liste.

- Nouveau (liste de toutes les fonctionnalités, `/fonctionnalites/toutes`) : `#fae8ff` / `#86198f` (`bg-fuchsia-100 text-fuchsia-800`, en sombre `bg-fuchsia-950 text-fuchsia-200`), juste après le nom de la fonctionnalité, hors de son lien. Une paire à part : la pastille voisine du statut prend déjà les paires vert, ambre et bleu.

Les quatre états de présence se lisent par le mot et le signe (« ✓ Présent », « ✗ Absent », « → Parti avant la fin », « Pas encore marqué »), jamais par la couleur seule. L'admin n'a pas de thème sombre : aucun `dark:` sur ces badges.
- Place proposée : `#f3e8ff` / `#6b21a8`
- Archivé : `#fef9c3` / `#a16207`
- Brouillon / Fermé : `#f3f4f6` / `#4b5563`
- Hors bénévolat (inscriptions et Jour J, #1929) : `bg-gray-100 text-gray-700`. Une classification, pas un état : gris neutre, dit par ses mots.
- Refusée : `#f3f4f6` / `#374151`

**La Règle du Bleu Unique.** `#2563eb` est la seule couleur d'action dans l'interface. Tous les boutons primaires, tous les liens, tous les focus sur fond clair : même bleu (le `#1d4ed8` des boutons et le `#3b82f6` des champs en sont les variantes de focus, voir §4). Introduire un deuxième bleu ou une autre couleur d'action crée de l'ambiguïté sur ce qui est cliquable.

**Exceptions.** La couleur d'accent d'un événement (`src/lib/event-accent.ts`) colore le bandeau de sa page publique : même palette fermée que les postes, texte blanc, AA ; le focus y prend la couleur de l'accent. Les pages de contenu (`/doc`, `/fonctionnalites`, `/logiciel-planning-benevoles` et les autres pages éditoriales, `/nouveautes`, `/blog`, `/accessibilite`, `/videos`, `/legal/*`) partagent un seul en-tête et un seul pied de page (`ContentShell`) et ont un thème sombre, par classe `dark` sur la racine de ce cadre (jamais sur `<html>`), qui suit le système ou le choix du lecteur. La page introuvable (404) suit le système seul (`data-color-scheme="system"`, sans script). Aucune autre surface n'utilise `dark:`.

**Le bleu marine des bandeaux.** `bg-blue-900` est une surface, pas la couleur d'action : le bandeau de clôture « Démarrer » de `/fonctionnalites` (`StartBand`, pleine largeur, texte blanc et `text-blue-100`, bouton blanc à texte `text-blue-900`, liens blancs soulignés, focus `outline-white`) et le fond de la vignette du blog. Rien de cliquable n'y est bleu. Les teintes `blue-50` et `blue-100` servent de fonds (ouverture teintée des pages de contenu, plaques et remplissages des dessins), comme Bleu Décision Teinté ; `blue-700` porte le texte bleu et le bouton en pilule des pages de contenu.

**Pas d'information par la couleur seule.** Le lien actif est souligné, un créneau réservé a un cadenas et le mot « Réservé », un créneau complet est hachuré.

## 3. Typography: Le Système Natif

**Display + Body + Label Font:** `-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`

Pas de web font. Le navigateur charge sa meilleure police système. Sur macOS : SF Pro. Sur Windows : Segoe UI. Sur Android : Roboto. Résultat : interface perçue comme native, temps de chargement nul, lisibilité optimale à toutes les densités de pixel.

**Caractère de la typographie:** Sans-serif propre, légèrement géométrique selon la plateforme, toujours lisible. La hiérarchie est créée par le poids et la taille, jamais par les majuscules décoratives ni le letter-spacing exagéré.

### Hierarchy
Conventions du code (classes Tailwind) :

- **Titre de page** (`<h1>`, `text-xl font-bold`, 1.25rem, 700): Titres de page, admin et public. `text-2xl` (1.5rem) sur quelques pages (connexion et mot de passe, page d'un événement et fiche d'un membre dans l'administration, accueil). Pas de taille fluide (`clamp`), sauf le titre de la page introuvable (404), moment de marque : `clamp()` jusqu'à 5,5rem, `font-extrabold`, interlettrage -0,035em, `text-wrap: balance`.
- **Titre de section** (`<h2>`, `text-sm font-semibold`, 0.875rem, 600, `text-gray-700` ou `text-gray-900`): Titres de section et de carte. `text-lg font-semibold` pour les rares sections qui ouvrent une page longue. La hiérarchie passe par le poids, pas par la taille.
- **Body** (400, `text-sm` 0.875rem, lh 1.6): Contenu principal, descriptions, texte de formulaire. Max 65–75ch sur les blocs de texte prose.
- **Texte de la documentation** (`/doc`, `DOC_PROSE_CLASS` dans `src/components/public/DocFrame.tsx`) : page de lecture, plus grande que l'interface. Corps `text-base` (1rem) `text-gray-700`, interligne 1.75 sans unité, paragraphes et éléments de liste en `max-width: 65ch`, environ 80 caractères par ligne (jamais une largeur fixe) ; `<h1>` `text-3xl`, `<h2>` `text-2xl`, `<h3>` `text-xl`, `<h4>` `text-lg`, tous semibold et coupés (`break-words`) plutôt que de déborder ; aucune hauteur fixe ; liens soulignés. Les autres pages de contenu gardent leur recette (`CONTENT_PROSE_CLASS`).
- **Texte des pages de contenu** (nouveautés, accessibilité, pages légales, `CONTENT_PROSE_CLASS` dans `src/components/public/ContentShell.tsx`) : corps `text-base` (1rem) `text-gray-700` (`gray-300` en sombre), interligne 1.75, comme `/fonctionnalites` et la documentation ; paragraphes et éléments de liste en `max-width: 65ch` (environ 80 caractères), article en `max-width: 65ch` lui aussi, mesuré dans la même taille, donc aussi large que le texte ; titres en rem, jamais fluides, tous `text-gray-900` (`gray-100` en sombre) : `<h1>` 30 px `text-3xl font-bold`, `<h2>` 24 px `text-2xl`, `<h3>` 18 px `text-lg`, `<h4>` 16 px `text-base`, semibold (le `<h4>` se distingue du corps par sa graisse et sa couleur), coupés plutôt que de déborder. Une liste en deux colonnes (`columns-2`, « Toutes les versions ») espace ses éléments par un padding, pas une marge : la marge du premier élément disparaît en haut de la deuxième colonne et non de la première, qui commençait plus bas. En-têtes de tableau en `text-sm font-semibold`, jamais en capitales.
- **Label de champ** (`block text-sm font-medium text-gray-700 mb-1`): au-dessus du champ. `text-xs font-medium text-gray-600` dans les formulaires denses.
- **Label de badge / métadonnée** (500, `text-xs` 0.75rem): Badges, étiquettes de métadonnées, en-têtes de colonnes, chips. Jamais uppercase.

**La Règle No-Caps.** Pas de lettres majuscules décoratives (UPPERCASE avec letter-spacing) sur les labels. C'est le signal le plus immédiatement lisible d'une interface SaaS générique. Si un label doit avoir de l'autorité, c'est par le poids (font-weight: 600), pas par la casse.

## 4. Elevation: Plat par Défaut

Le système est plat. La profondeur est communiquée par la couleur de fond (blanc de carte sur gris de page) et les bordures (1px `#e5e7eb`), pas par des ombres. Une ombre légère (`shadow-sm`) peut apparaître au survol d'une carte cliquable pour signaler l'interactivité : c'est la seule exception.

### Shadow Vocabulary
- **Ombre de Survol** (`0 1px 3px rgba(0,0,0,0.1), 0 1px 2px rgba(0,0,0,0.06)`): Carte cliquable au hover uniquement. Disparaît en dehors de l'état survol.
- **Vignette du blog** (`shadow-2xl`, au repos) : exception validée par le propriétaire à la Règle Plat-par-Défaut, limitée à la fenêtre de navigateur inclinée (`-rotate-3`) de `PostPicture` (`Blog.tsx`), posée sur `bg-blue-900`, qui montre la capture de l'article ; elle imite les vignettes YouTube de la chaîne. Décorative (`alt=""`), le lien reste le titre. Pas un modèle : aucune autre carte ni vignette n'en prend.

### Focus
Le focus n'est pas une ombre : c'est un contour opaque, d'au moins 3:1 contre le fond (WCAG 1.4.11).

- **Contrôles** : `outline: 2px solid` décalé de 2px (`focus-visible:outline-2 outline-offset-2 outline-blue-600`, `#2563eb`) sur fond clair. Les boutons ont par défaut `#1d4ed8` (`globals.css`, dans `@layer base` pour qu'une classe `focus-visible:outline-*` puisse le remplacer). Sur un bandeau coloré, la couleur de focus de l'accent (`focus-visible:outline-white`).
- **Champs `.input`** : `border-color: #3b82f6` et `box-shadow: 0 0 0 2px #3b82f6` (opaque), pas d'outline natif. En couleurs forcées (`@media (forced-colors: active)`, thèmes de contraste Windows), `outline: 2px solid transparent; outline-offset: 2px` : l'ombre y est supprimée, le contour transparent est repeint dans la couleur système.
- **Contraste élevé (couleurs forcées)** : une ombre (`ring-*`, `shadow-*`, `box-shadow`) n'y est pas affichée. Règle : `outline-none`, quel que soit son préfixe (`focus:`, `focus-visible:`, aucun), n'est permis que sur une cible focalisée par le code, avec `tabIndex={-1}` (titre de page, `<main>`, paragraphe de résultat) ; partout ailleurs, `outline-hidden`. `outline-hidden` ne change rien en affichage normal et laisse en couleurs forcées un contour transparent que le système repeint. Les cibles `tabIndex={-1}` sont la seule exception parce qu'elles ne reçoivent jamais le focus clavier, seulement un focus posé par le code après une action : ce ne sont pas des contrôles, et un cadre autour du titre à chaque changement de page serait du bruit. Exception : une cible focalisée par le code qui affiche un anneau `focus-visible:ring-*` en affichage normal (paragraphes de résultat de l'import) prend aussi `focus-visible:outline-hidden`, pour garder un repère en couleurs forcées. Garde-fou : `src/__tests__/a11y/focus-outline-forced-colors.test.ts` (source) et `e2e/forced-colors-focus.spec.ts` (rendu sous Chromium).
- **Boutons pleins en couleurs forcées** (#1717) : le fond et l'ombre d'un bouton plein n'y sont pas affichés. Une règle de `globals.css` donne à tout contrôle plein (`button`, `a`, `[role="button"]`, `summary` portant `text-white`) une bordure transparente de 1 px, repeinte par le système : un nouveau bouton plein n'a rien à ajouter, à condition de porter `text-white`. Une barre fixe qui s'appuie sur un dégradé ou une ombre pour se détacher du contenu prend en plus un fond `Canvas` et un bord (`forced-colors:bg-[Canvas] forced-colors:border-t forced-colors:border-[CanvasText]`).
- **Retour du focus** : quand un formulaire ou un panneau en ligne se ferme, le focus revient sur le bouton qui l'a ouvert, ou, s'il n'est plus affiché, sur le premier repli prévu (`src/lib/focus-return.ts` : la cible et ses replis dans l'ordre, chacun vérifié présent et visible au moment du retour), jamais sur `<body>`. Un contrôle qui garde le focus pendant une requête prend `aria-disabled` (et `aria-disabled:opacity-50`), pas `disabled` : un bouton `disabled` perd le focus.

**La Règle Plat-par-Défaut.** Les surfaces sont plates au repos. Les ombres ne décrivent pas la hiérarchie ; elles décrivent l'interactivité. Si un élément n'est pas cliquable, il ne reçoit jamais d'ombre, quelle que soit son importance visuelle.

## 5. Components

### Buttons
Convention du code : les boutons ont des coins arrondis de 12px (`rounded-xl`), comme les champs ; les cartes sont en 16px (`rounded-2xl`). La forme pill (`rounded-full`) est réservée aux badges et à quelques petits boutons isolés.

- **Primaire:** `bg #2563eb`, `text #fff`, `rounded-xl`, `px-4 py-2` (8px 16px), `text-sm font-medium`. Hover: `bg #1d4ed8` (`hover:bg-blue-700`), transition 150ms ease.
- **CTA pleine largeur** (page publique, étape d'inscription) : `rounded-2xl py-4 text-base font-semibold`.
- **Secondaire/Ghost:** `border: 1px solid #2563eb`, `text #2563eb`, `bg transparent`. Hover: `bg #eff6ff`.
- **Texte (danger):** `text #b91c1c`, pas de fond, pas de bord. Uniquement pour actions destructives dans des tableaux.
- **Petit (inline):** `text-xs`, `px-3 py-1.5`. Utilisé dans les lignes de tableau et les popovers.
- **Bouton texte (cellule dense):** `text-xs font-medium text-blue-700`, sans bord, souligné au survol, `min-h-6` et `px-1` (cible d'au moins 24 × 24 px, 2.5.8), « + » `aria-hidden` devant le mot, nom complet en `sr-only` (« Ajouter une affectation pour … le … »). Réservé aux grilles où un bouton par case ferait du bruit (Affectations en brouillon) ; `min-h-11` dans la vue téléphone. Même vocabulaire en `text-sm` pour **Détails** sous chaque créneau de la vue Liste (page publique) : chevron `aria-hidden` qui tourne à l'ouverture, mot souligné au survol, `min-h-6` et `px-1`, sur sa propre ligne sous la carte pour qu'un doigt qui glisse ne choisisse jamais le créneau. Un élément cliquable de la grille (un brouillon) est lui-même le bouton, bordé `gray-500` au repos.
- **Désactivé:** `disabled:opacity-50`, jamais la seule indication d'un état (le libellé ou un texte voisin dit pourquoi).
- **Ligne de la vue Liste des créneaux** (page publique, `ShiftDayList`) : une ligne qui peut être activée garde l'habitude des 44 px (`min-h-11`) et la carte (fond blanc, cadre de 2 px, `rounded-xl`), avec un bord gauche réel de 6 px à la couleur du poste, la teinte `default` de sa barre de frise. Le créneau déjà pris (ton inscription) est lui aussi une carte à la couleur du poste, mais il ne s'active pas : `aria-disabled`, sans `aria-pressed`, cadre et fond verts, sa coche et son état restant entiers. Une ligne qui ne fait rien quand on l'active (complet sans liste d'attente, fermé, terminé, réservé, en conflit, inscriptions fermées) fait exception : 32 px au moins (`min-h-8`, jamais une hauteur fixe), sans cadre, sans fond et sans couleur de poste (`border-0`, fond transparent, pas de survol), avec au moins 6 px de padding vertical ; elle reste un bouton `aria-disabled` dans l'ordre de tabulation, et deux telles lignes consécutives sont à 4 px au lieu de 8. Ses titres et états sont en gris (`gray-500`, graisse normale, jamais d'opacité, `forced-colors:text-[GrayText]`), le titre à 0.9375rem et l'état à 0.875rem, et son texte commence à la même abscisse que celui d'une carte (padding de la carte + 6 px de bord gauche). La ligne « Sur ce créneau… » sous une ligne grisée garde son propre espacement (`mt-1`), sans suivre le resserrement des lignes grisées.
- **Groupe de boutons accolés** (choix Frise / Liste ; sur la page d'inscription, nommé par un libellé visible à sa gauche, « Affichage des créneaux », et chaque bouton précédé d'une icône de 16 px `aria-hidden`) : un groupe de boutons accolés n'a pas d'`overflow-hidden` (il couperait le contour de focus) : arrondir les boutons d'extrémité (`first:rounded-l-* last:rounded-r-*`). L'état d'un bouton bascule (`aria-pressed`) se marque en couleurs forcées par `forced-colors:aria-pressed:bg-[Highlight]`, sans `text-[HighlightText]` : Chromium y peint une plaque `Canvas` derrière le texte, et `HighlightText`, souvent identique ou proche de `Canvas` (émulation Chromium, thèmes Noir / Blanc), rendrait le libellé invisible ; le texte garde donc `CanvasText`.
- **Interrupteur** (`src/components/public/Switch.tsx`, « Voir qui est inscrit ») : pour un réglage marche / arrêt à effet immédiat, distinct d'une vue (Frise / Liste) et d'une case de formulaire à valider. Un seul `<button role="switch" aria-checked>`, sans cadre, qui contient une piste de 36×20 (`aria-hidden`) puis le libellé visible : toute la ligne est la cible (`min-h-11`), le nom est le libellé, qui ne change jamais avec l'état. Éteint : piste blanche, bord `gray-500`, pastille `gray-600` ; allumé : piste `blue-600`, pastille blanche à droite ; mouvement sous `motion-safe:` seulement. En couleurs forcées, bord `CanvasText` et `Highlight` / `HighlightText` sur la piste et la pastille (`group-aria-checked:`), jamais sur le bouton, dont le texte garde `CanvasText`. Contour de focus standard (§4) autour de toute la ligne. Quand l'état compte (un accord), il est écrit en mots à côté (« Visible : « Léa F. » » en `blue-700` avec une coche, « Masqué » en gris), jamais rouge et vert : la couleur seule ne dit rien (1.4.1) et le rouge signalerait une erreur. Pendant un enregistrement, `aria-disabled` (jamais `disabled`, qui perd le focus) ; il ne bascule qu'après la réponse du serveur. Une action à sens unique (« Le leur montrer aussi ») reste un bouton. L'interrupteur de l'admin (`OrgCharterForm`) suit le même vocabulaire, y compris celui qui demande ou non la convention des bénévoles.

### Badges / Status Chips
Pills compactes avec radius full. Fond teinté + texte sombre dans la même teinte (voir les paires de couleurs sémantiques). `font-size: 0.75rem`, `font-weight: 500`, `padding: 2px 8px`.

**La Règle des Paires de Statut.** Chaque statut a une paire fond/texte figée. Ne jamais mélanger fond vert avec texte orange. Ne jamais utiliser `text-white` sur un fond de statut : le contraste n'est jamais garanti sur les pastels.

### Cards / Containers
- **Radius:** 16px (`rounded-2xl`), 12px (`rounded-xl`) pour les cartes denses
- **Fond:** blanc pur (`#fff`)
- **Bordure:** `1px solid #e5e7eb`
- **Pas d'ombre au repos**
- **Padding interne:** 20–24px (`p-5` / `p-6`)
- **Hover (si cliquable):** `border-color: #bfdbfe`, `box-shadow: 0 1px 3px rgba(0,0,0,0.1)`, transition 150ms

Pas de cartes imbriquées. Si un contenu doit être distingué à l'intérieur d'une carte, utiliser un fond `#f9fafb` et une bordure, pas une carte dans une carte.

### Inputs / Fields
- **Classe globale `.input`:** `border: 1px solid #6b7280`, `border-radius: 12px`, `padding: 8px 12px`, `font-size: 0.875rem`, `background: white`
- **Focus:** voir §4 (`border-color: #3b82f6`, `box-shadow: 0 0 0 2px #3b82f6`)
- **Erreur:** bordure rouge (`!border-red-600`) et message d'erreur en `text-red-700` sous le champ ; au repos, un champ `aria-invalid="true"` reçoit en plus une ombre rouge de 1 px (`globals.css`), car le rouge seul est aussi foncé que la Bordure Input (1,01:1) et ne s'en distingue que par la teinte
- **Désactivé:** pas de style dédié dans `globals.css` ; ne pas compter sur la seule couleur
- **Liste de choix d'une version** (`ReleaseVersionPicker`, `/nouveautes`) : `<select>` natif dans un `<form method="get">`, `border-2 border-gray-500` (`dark:border-gray-400`), `rounded-lg`, `min-h-11`, `focus-visible:border-blue-600` et contour de focus du §4. Exception à la bordure de 1 px et au rayon de 12 px de `.input`, hors de la classe : le cadre `blue-50` qui l'entoure et la page qui change à la sélection demandent un contrôle bien marqué (raison déduite du code, que ne commente pas). Marche sans script (bouton « Afficher » seulement sans JavaScript, `noscript:inline-flex`) ; avec script, un choix à la souris ou au sélecteur du téléphone change de page aussitôt, une touche fléchée ne fait que changer la valeur, Entrée valide. Le texte sous le libellé le dit avant le choix (3.2.2).
- **Label au-dessus:** `block text-sm font-medium text-gray-700 mb-1`
- **Champ obligatoire:** astérisque visible masqué aux lecteurs d'écran, `<span aria-hidden="true">*</span>` dans le label, et `required` sur le champ (`aria-required` sur un contrôle personnalisé, comme le choix du créneau) : c'est l'état du champ qui fait dire « obligatoire », sans « étoile » (`RequiredMark`, `src/components/RequiredMark.tsx`). Un groupe de boutons radio met `required` sur chaque bouton ; un groupe de cases à cocher, qui n'a pas d'état obligatoire (`required` sur chaque case les exigerait toutes), le dit en mots dans sa légende (« (un choix ou plus) », ou « (au moins un choix) » en `sr-only`). Pas de « (obligatoire) » en `sr-only` en plus de `required` : il serait lu deux fois. La note « * champ obligatoire » d'un formulaire est `aria-hidden` : elle n'explique qu'un signe que les lecteurs d'écran n'entendent plus.

### Choix d'une couleur
Pastilles de la palette fermée (`RoleColorPicker`, `src/components/admin/shifts/RoleSettings.tsx`) : boutons bascule (`aria-pressed`) nommés par la couleur, sans `title`, de 32 px (au moins 24 px, 2.5.8), la couleur dans un enfant `aria-hidden`. Le choix est marqué par un bord (`border-2`, `border-0` sinon) et une coche SVG blanche, jamais par un seul anneau (`ring`, une ombre qu'ignorent les couleurs forcées). En couleurs forcées, les pastilles gardent leur couleur (`forced-color-adjust-none`), seulement sur les enfants non focalisables, pour que le contour de focus du bouton reste repeint par le système ; le bord est repeint, la coche reste blanche sur la couleur. Le bouton « Automatique » choisi affiche « ✓ » (`aria-hidden`) et un bord de 2 px. Même règle pour le bouton de couleur d'un poste : cible de 24 px autour du point de 16 px, contour de focus explicite.

### Fenêtres
`DialogShell` (`src/components/DialogShell.tsx`, et `src/components/admin/ModalShell.tsx` sur les écrans des organisateurs) : `role="dialog"` ou `alertdialog`, `aria-modal`, nommée par son titre, Échap ferme, focus piégé, placé dans la fenêtre à l'ouverture et rendu au déclencheur à la fermeture. Le piège ne compte que ce que Tab atteint (ni élément masqué, `inert`, `aria-hidden`, désactivé ou en `tabindex="-1"`, un arrêt par groupe de boutons radio) et ramène dans la fenêtre un focus resté dehors. Le déclencheur est l'élément focalisé à l'ouverture, ou le dernier contrôle touché ou cliqué (y compris activé par VoiceOver sur iOS ou un contacteur) quand Safari a laissé le focus sur `<body>` ou `<main>`. Avec deux fenêtres ouvertes (une confirmation sur une fenêtre, jamais imbriquées dans le DOM), seule la plus récente gère Tab et Échap, et celle du dessous est `inert` tant qu'elle est ouverte (ni le mode navigation ni le rotor n'y vont). À la fermeture, le focus ne lui revient que si personne d'autre ne l'a déplacé : le parent qui place le focus ailleurs l'emporte. Prop `busy` pendant une requête : « Fermer » reste focalisable (`aria-disabled`), et ni lui, ni Échap, ni le fond ne ferment. `ConfirmActionModal` pour les confirmations. Dans l'inscription intégrée au site d'une association (`?embed=1`, #948), le cadre peut être aussi haut que la page : la fenêtre s'ouvre dans la partie du cadre visible à l'écran, mesurée à l'ouverture (`measureEmbedBand`, variables `--embed-view-top` et `--embed-view-height` posées par `EmbedFrame`) ; ailleurs, ces variables n'existent pas et la fenêtre couvre l'écran. Un parent qui place lui-même le focus à la fermeture le fait dans un `useLayoutEffect` (ou avec `flushSync` puis `focus()`) : il passe avant le retour au déclencheur, sans focus intermédiaire.

### Lien d'évitement
`SkipLink` (« Aller au contenu »), premier élément focalisable, vers `<main id="main" tabIndex={-1}>`, sur toute page où un en-tête à liens ou une navigation précède le contenu : administration, espace super admin, pages de contenu (`ContentShell`), pages légales, page publique d'un événement, intégrée ou non au site d'une association (l'en-tête, avec le titre et la session, reste une bannière hors du `<main>`). L'aperçu d'un événement est déjà dans le `<main>` de l'administration : ni second lien, ni second `<main>`. Pas de lien d'évitement là où aucun en-tête de site ni bannière ne précède le contenu (au plus un lien de retour dans le contenu) : page introuvable (404), page personnelle, confirmation d'inscription, liste d'attente, responsable de secteur, désabonnement, pages d'information d'un événement, accueil d'une organisation ; leur contenu est dans un `<main>` (voir `docs/accessibilite.md`). Sous WebKit, toucher un bouton qui ne prend pas le focus le donne au `<main tabIndex={-1}>` : `ModalShell` le gère pour toutes ses fenêtres (déclencheur pris au dernier toucher, focus rendu seulement s'il est resté sur `<body>` ou `<main>`, #585). Le code qui rend le focus après un changement traite `<main>` comme `<body>` (`isFocusDropped` dans `src/lib/focus-return.ts`), comme le panneau « Gérer les postes ».

### Pied de page public
`PublicFooter` (`src/components/PublicFooter.tsx`), rendu côté serveur : un pied de page en colonnes, chaque colonne un titre visible court et une liste verticale de liens, alignée à gauche (pas de lignes centrées qui passent à la ligne, pas de séparateur « · »). Colonnes côte à côte dès `sm` (dès `md` pour les quatre colonnes du site, « Découvrir » comprise, sur le service hébergé), deux par ligne sur téléphone (`gap-x-6`, `sm:gap-x-8`, liens en `break-words` pour tenir à 320 px avec un espacement des lettres agrandi) ; filet `border-t` au-dessus, `text-sm`, liens `gray-600` (`gray-300` en sombre) soulignés d'un trait gris au repos, plein au survol, 24 px de haut au moins, contour de focus du §4 ; titres en `font-semibold` `gray-900`, sans capitales ni espacement de lettres.

- **`embed`** (inscription intégrée au site d'une association, `?embed=1`, #948) : une seule ligne, sans colonnes ni titres, les liens légaux puis « benevol.app » (code source) ; chaque lien s'ouvre dans un nouvel onglet, annoncé « (ouvre dans un nouvel onglet) », pour que la page de l'association reste en place ; les liens légaux portent l'adresse du site, et pas de lien « Propulsé par » (le lien « benevol.app » crédite déjà l'outil). Toujours un `<footer>` et une `<nav>` « Liens utiles », après `</main>`.
- **`site`** (accueil de benevol.app, `ContentShell` et pages légales, toute la largeur du conteneur du site, voir « Conteneur du site ») : sur le service hébergé, d'abord « Découvrir » (Pour qui ?, Tarifs, #872 et #950), puis trois colonnes, « Aide » (Documentation, Tutoriels vidéo, Nouveautés, Blog), « benevol.app » (Espace organisateur, Code source avec la version vers GitHub, Soutenir le projet), « Informations légales » (Confidentialité, CGU, Accessibilité).
- **`event`** (pages d'une organisation et de ses bénévoles, largeur `max-w-xl`) : deux colonnes, « Aide » (Guide bénévole, Espace organisateur) et « Informations légales », puis une petite ligne `text-xs`, hors de la `<nav>`, en `flex-wrap` sans séparateur : « Propulsé par benevol.app » (nom de l'instance, `siteName()`), lien ordinaire vers l'accueil du site dans le même onglet, la phrase entière étant le lien (son nom ne commence pas comme celui du lien suivant), puis benevol.app et sa version vers GitHub ; ni appel au soutien ni nouveautés de la plateforme. Sur le sous-domaine d'une organisation, ses liens vers les pages du site (guide, pages légales, accessibilité, espace organisateur) portent l'adresse du site (`src/lib/apex-links.ts`) : un lien relatif y passait par une redirection.

Structure accessible (choix retenu) : un seul `<footer>` (`contentinfo`), une seule `<nav>` « Liens utiles » (jamais « Pied de page », qui répète le rôle), et chaque colonne est un groupe (`<div role="group" aria-labelledby>`) nommé par son titre visible en `<p id>`, la liste `<ul>` restant sans nom : NVDA annonce le nom du groupe quand Tab y entre, VoiceOver ne le dit qu'une fois. Les id des titres sont préfixés par la variante (`footer-site-help`, `footer-event-legal`), uniques puisqu'un seul pied de page est rendu par page. Pas de titre `<h2>`/`<h3>` : les colonnes restent hors du plan de la page. Un lien externe garde « (ouvre dans un nouvel onglet) » masqué visuellement. Le pied de page est toujours après `</main>`, jamais dedans (il y perdrait son rôle), avec `px-4` autour sur les pages sans conteneur (rien ne touche le bord à 320 px) ; sous une barre fixe en bas d'écran (« Continuer » de la page d'un événement, sous `lg`), il garde une marge basse de la hauteur de la barre (`pb-28 lg:pb-0`), pour qu'un lien focalisé n'y soit jamais caché (2.4.11). Ne pas y ajouter un lien que l'en-tête des pages de contenu porte déjà (Fonctionnalités, guides), à deux exceptions près : « Blog », dans l'en-tête et dans « Aide » à côté de « Nouveautés » (décision du propriétaire, #944), et « Pour qui ? », bouton de l'en-tête et lien vers sa page dans « Découvrir » (#872) ; pas de colonne propre aux pages légales non plus : l'accord de sous-traitance et la liste des sous-traitants sont liés depuis la politique de confidentialité, les CGU et l'un depuis l'autre (ainsi que depuis `/fonctionnalites` et le sitemap), et l'adresse de contact figure dans chacun de ces documents. Les pages légales gardent leur en-tête clair à elles (lien « benevol.app », « Documents légaux ») et placent ce pied de page après leur `<main>`, dans le conteneur du site (`src/app/legal/layout.tsx`).

### Conteneur du site
Une seule largeur pour toutes les pages publiques de benevol.app (accueil, fonctionnalités, page éditoriale `/logiciel-planning-benevoles`, documentation, vidéos, nouveautés, accessibilité, pages légales, page introuvable) : `SITE_CONTAINER_CLASS` (`src/components/public/site-container.ts`), `mx-auto w-full max-w-6xl px-6`, c'est-à-dire 72rem au plus (1104 px de contenu), centré, une gouttière de 24 px à toutes les largeurs (rien ne touche le bord à 320 px). C'est le cadre de `/fonctionnalites`, retenu pour son air. L'en-tête, le contenu et le pied de page d'une page l'utilisent tous les trois : le logo, le titre et la première colonne du pied de page commencent sur le même bord, la navigation et la dernière colonne finissent sur le même bord. Une bande pleine largeur (fond teinté, filet, bandeau « Sur cette page », sections de l'accueil) porte ce conteneur à l'intérieur, jamais une autre largeur.

Le texte garde sa mesure de lecture, jamais étiré à la largeur du conteneur : 65ch (environ 80 caractères) pour la documentation (`DOC_PROSE_CLASS`), pour `/fonctionnalites` (`FEATURES_PROSE_CLASS`) et par paragraphe sur les nouveautés, l'accessibilité et les pages légales (`CONTENT_PROSE_CLASS`, article de 65ch), 70ch pour les textes d'une vidéo, `max-w-3xl` pour la foire aux questions de l'accueil. Sur une page à une seule colonne de lecture (index et guides de la documentation, nouveautés, accessibilité, pages légales), cette colonne est centrée dans le conteneur (`SITE_READING_COLUMN_CLASS`) : sur grand écran, la marge est égale des deux côtés, sans bande vide à droite ; l'en-tête et le pied de page gardent la largeur du conteneur. Les pages dont la composition remplit le conteneur (accueil, `/fonctionnalites`, `/logiciel-planning-benevoles`, vidéos, page introuvable) gardent leur texte sur son bord gauche. Sur une fiche de la documentation, le menu latéral (15rem, à partir de `lg`) et le texte se partagent le même conteneur, le texte au début de sa colonne. Les pages d'une organisation et de ses bénévoles (page d'un événement, page personnelle, responsable de secteur) gardent leurs propres largeurs. Un tableau plus large que l'écran défile dans sa propre zone focalisable (`role="region"`, nommée, `tabIndex={0}`), pas la page. Cette zone est positionnée (`relative`), pour que les morceaux `sr-only` des noms d'actions restent dedans au lieu d'élargir la page. Quand le tableau dépasse vraiment, une phrase visible au-dessus le dit (« faites-le défiler horizontalement… », avec les flèches au clavier) et sert de description à la zone (`aria-describedby`), seulement tant qu'il dépasse (liste des membres, `useHidesColumns`). Dans l'administration, `<main>` a la largeur `max-w-5xl` ; une liste chargée de colonnes (la liste des membres) marque sa racine `data-admin-wide` et `<main>` passe à `max-w-7xl` pour elle, la barre de navigation gardant `max-w-5xl` sur toutes les pages. Ses actions de ligne restent sur une ligne.

### Page de décision (`/fonctionnalites`)
`src/components/public/FeaturesPage.tsx`, dans `ContentShell` (`layout="doc"`), la page dessine son propre `<main>` ; ses sections et son bandeau « Sur cette page » sont dans le conteneur du site. Ouverture en deux colonnes à partir de `lg` : petit libellé « Fonctionnalités » (un seul sur la page, en `text-blue-700`, ni majuscules ni interlettrage), `<h1>` `text-4xl sm:text-5xl font-extrabold`, ouverture en `text-lg sm:text-xl`, bouton principal en pilule (`rounded-full bg-blue-700`, texte blanc ; `bg-blue-300` texte `gray-950` en sombre) et lien secondaire souligné ; à droite l'affiche du produit et le lecteur sur place. Puis un bandeau « Sur cette page » (`<nav>` nommée par son `<h2>`, liens soulignés), et les sections séparées d'un filet, texte et affiche en alternance (6/6 colonnes à partir de `lg`, empilés au-dessous : texte d'abord). Corps 16 px, interligne 1.75, lignes plafonnées à 65ch (`FEATURES_PROSE_CLASS`). Les étapes reprennent le motif de l'accueil, sans ses cartes : gros chiffre décoratif `aria-hidden` au-dessus du `<h3>`, « Étape n : » pour les lecteurs d'écran, pictogramme de `StepIcons.tsx` au-dessus. L'ouverture est posée sur une bande `bg-blue-50` (`dark:bg-blue-950/40`) pleine largeur, son contenu dans le conteneur du site ; la dernière section, « Démarrer », est le bandeau marine de clôture (§2), les autres gardent le conteneur ; chaque section sans capture ni vidéo reçoit un dessin à la place de l'affiche (ci-dessous). L'encadré « Bénévole ? » est une citation dessinée en boîte teintée à bordure de 1 px sur tout le tour, sans guillemets ni italique, jamais un filet latéral. Affiches en `<img>` avec largeur et hauteur réelles (pas de saut de mise en page), chargées en différé sauf la première. Les pages éditoriales (`/logiciel-planning-benevoles`, les pages « Pour qui ? », `/pour-qui` et `/tarifs`, rendues par `EditorialPage`) reprennent ce composant avec leur propre petit libellé (« Pour les associations », « Pour qui ? », « Tarifs ») et une section de questions ; une capture de `public/doc-img` seule sur sa ligne y sert d'affiche, comme celle d'une vidéo : chaque question un `<h3>` `text-xl font-semibold`, sa réponse à côté à partir de `lg` (5/7 colonnes), dessous en dessous, un filet entre les questions, toutes ouvertes (jamais derrière un `<details>`, puisqu'elles sont aussi les données `FAQPage`). Sans affiche ni vidéo en ouverture, l'ouverture est une seule colonne de texte (`max-w-3xl`), jamais une colonne vide à côté. Le manifeste (`/manifeste`) utilise la variante `essay` : une seule colonne de lecture centrée (65ch) du titre aux boutons, sans bandeau « Sur cette page » (les titres gardent leurs ancres), sections séparées par l'espace plutôt que par un filet, grande taille d'ouverture sur le premier paragraphe seulement. Ses citations sont la forme typographique simple, un filet neutre de 2 px côté début de ligne (`border-s-2`, `gray-300`, `gray-600` en sombre) avec un retrait, texte droit sans guillemets ajoutés (`ESSAY_PROSE_CLASS`) ; une question seule en gras ouvre chaque citation avec de l'air au-dessus. Ce filet de citation, neutre et redondant avec le `<blockquote>`, le retrait et les « », n'est pas l'accent latéral coloré interdit plus bas.

### Dessins et surfaces des pages publiques
**Famille de dessins** (`StepIcons.tsx`, `PagePictures.tsx`, `SectionPictures.tsx`) : traits `stroke-blue-600` aux bouts ronds, remplissages `fill-blue-100` (plus `fill-white` pour le papier et `fill-blue-600` pour le plein) sur une plaque `blue-50`. Décoratifs : `aria-hidden`, `focusable="false"`, aucun texte dans le dessin ; le titre ou la liste dit tout. En couleurs forcées, traits en `CanvasText`, remplissages en `Canvas`, plaque bordée de `CanvasText`. Où ils vont : le pictogramme de chaque étape (plaque de 64 px `rounded-2xl`, `bg-white` quand le fond est déjà teinté) ; un petit dessin par page à droite de l'ouverture dès `md` (`PagePictures`) ; un dessin de section dans la place d'une affiche, seulement pour une section sans capture ni vidéo. Le livre ouvert de `DocIcon.tsx` (1,1 em, trait 2, couleur du lien) précède chaque lien vers `/doc` ; le Markdown obtient le même livre par `.doc-more::before` (`globals.css`, masque SVG, `CanvasText` en couleurs forcées) : garder les deux tracés identiques.

**Étapes de l'accueil** (`src/app/page.tsx`, « Prêt en trois étapes ») : liste ordonnée, trois colonnes dès `lg`. Chaque étape est une carte `rounded-xl border-2 border-blue-600 bg-white p-6` (`forced-colors:border-[CanvasText]`) : pictogramme, puis `<h3 text-xl font-semibold>` dont le numéro « n. » (`font-extrabold text-blue-700`, `aria-hidden`) est dans le titre, « Étape n : » en `sr-only`. Une flèche SVG décorative relie chaque carte à la suivante (vers le bas sous `lg`, vers la droite dans l'écart dès `lg`). Une quatrième bande « Ensuite » (`bg-blue-50`, même cadre, `lg:col-span-3`, sans flèche : que faire d'un manque n'est pas un seul chemin) clôt la liste. Exception assumée : le cadre `blue-600` de 2 px, sur une carte qui n'est pas cliquable ; la Règle du Bleu Unique y sert à tenir le fil du parcours, et le cadre redevient `CanvasText` en couleurs forcées. La carte garde un fond blanc : la plaque `blue-50` du pictogramme n'est pas une carte imbriquée.

**Blog** (`Blog.tsx`, `/blog`) : le dernier article est une carte pleine largeur (`rounded-xl border`, image à gauche, texte à droite dès `lg`, titre `text-2xl sm:text-3xl`), les précédents une liste à une colonne séparée de filets, vignette à gauche (`7rem`, `13rem` dès `sm`). La vignette est la fenêtre de navigateur inclinée sur `bg-blue-900` (ombre : §4) ou, sans image, le numéro de version en `font-extrabold` sur `blue-50` ; titre en encre, souligné en bleu au survol et au focus, date au-dessus du titre à l'écran et après lui dans l'ordre de lecture.

**Chiffres** (`src/app/chiffres/page.tsx`, service hébergé seulement) : une ligne par chiffre, lue comme une phrase, « 310 organisations créées, 293 sont actives aujourd'hui » : nombre `text-3xl sm:text-4xl font-extrabold tabular-nums`, libellé `text-lg`, contexte en `text-base text-gray-600`. Un filet entre les lignes, pas de tuiles ; le pictogramme (plaque de 56 px) est masqué sous `sm`. Totaux seulement, jamais une organisation ni une personne.

**Nouveautés** (`ReleaseNotes.tsx`) : une seule version à la fois, choisie par la liste ci-dessus dans un cadre `rounded-xl border border-blue-100 bg-blue-50 p-4` (`dark:bg-blue-950/40`, `CanvasText` en couleurs forcées) ; version précédente et suivante en cartes à filet qui passent au bord `blue-600` au survol, puis « Toutes les versions » en deux colonnes.

### Navigation des pages publiques
`ContentNav` (`src/components/public/ContentNav.tsx`), dans l'en-tête des pages de contenu et des vidéos : Fonctionnalités, « Pour qui ? », puis les guides, en `text-sm`, la page courante marquée par `aria-current="page"`, la graisse et le soulignement. « Pour qui ? » (service hébergé seulement) est un bouton de divulgation (`aria-expanded`, `aria-controls`), jamais un `role="menu"` : il montre ou cache la liste des pages par situation et « Toutes les situations ». Échap la ferme et rend le focus au bouton ; un clic dehors ou le focus qui la quitte la ferment aussi. Sous `lg`, la liste s'ouvre sous tout l'en-tête, à la largeur du conteneur (`inset-x-6`) ; à partir de `lg`, sous le bouton, alignée sur son bord droit. Sans JavaScript, et avant l'hydratation, l'entrée est un simple lien vers `/pour-qui`, qui liste les mêmes pages.

`SiteLoginButton` (`src/components/public/SiteLoginButton.tsx`, #1668) : « Se connecter », le chemin de retour d'un organisateur vers `/admin/login`, dans l'en-tête de `ContentShell` (guides, blog, fonctionnalités, pages légales et d'inscription au site) et en haut à droite du héros de l'accueil, qui n'a pas d'en-tête. C'est le bouton secondaire (contour bleu, `rounded-xl`, `min-h-11`) ; sur le héros bleu marine, contour et texte blancs. Sa cible dit où il mène (« Se connecter à l'espace organisateur », la suite en `sr-only`). Un seul lien dans la page, placé par `order` : sous `lg`, sur la ligne du nom du site, à droite, avec la navigation dessous sur toute la largeur ; à partir de `lg`, après la bascule de thème. Jamais sur une page de bénévole (inscription, lien personnel, lien de responsable) ni dans une inscription intégrée : le bénévole y a une seule tâche. Exception à la règle du pied de page ci-dessus : le lien « Espace organisateur » y reste, parce que la page d'inscription d'un événement n'a pas cet en-tête.

### Navigation (Admin)
- **Structure:** `<nav>` `bg white`, `border-bottom: 1px solid #e5e7eb`, `px-4`, barre `h-14`, jamais sur deux lignes
- **Lien actif:** `text-blue-600 font-medium`, souligné (`underline decoration-2 underline-offset-4`), `aria-current="page"`
- **Liens inactifs:** `text-gray-500`, hover: `text-gray-800`
- **Mobile (sous `md`):** bouton « Menu » (☰/✕, `aria-expanded`, `aria-controls`) qui déplie la liste des liens dans un panneau sous la barre ; pas de tiroir, pas de `role="menu"`

### Signature Component: Timeline Gantt
La timeline Gantt (inscription bénévole + vue admin) est le composant le plus complexe et le plus identitaire du système.

- **Barres de postes:** couleur choisie par l'organisateur dans une palette fermée de 16 teintes (`COLOR_OPTIONS`, `src/lib/roles.tsx`), toutes AA avec texte blanc ; à défaut, teinte déduite d'un mot-clé du nom (billetterie, buvette, loge, photo, vidéo, montage, démontage, préparation), puis d'un hachage du nom sur 8 teintes (indigo, cyan, lime, rose, fuchsia, sky, emerald, yellow). Jamais de couleur libre.
- **Échelle horizontale:** couvre la journée, de l'heure pleine avant le premier début à l'heure pleine après la dernière fin (spectacles compris). Fluide entre 36 px/h (en dessous, défilement horizontal, comme sur téléphone) et 120 px/h. Chaque barre fait au moins 24 px de large (taille de cible AA).
- **Spectacles:** bandes pleine hauteur `bg-indigo-50` bordées `indigo-100`, non interactives, avec une ligne de libellés.
- **Créneaux sélectionnés:** teinte plus foncée + `ring-2` de sélection.
- **Créneaux indisponibles** (conflit, réservé, fermé) : teinte claire du poste (`bg-*-100`), texte `gray-700`, bouton `aria-disabled` (toujours atteignable au clavier, il dit pourquoi dans son nom).
- **Complet sans liste d'attente:** fond blanc hachuré. **Complet avec liste d'attente:** hachures claires sur la couleur du poste.
- **Créneaux déjà pris** (inscription confirmée, demande envoyée, liste d'attente, place proposée) : couleur par défaut du poste, sans effet de survol, sans anneau ni hachures, avec un ✓ cerclé (distinct du ✓ simple de la sélection) ; la ligne sous la barre commence par « Ton créneau », « Demande envoyée », « En liste d'attente » ou « Place proposée ». Bouton `aria-disabled`, sans `aria-pressed`, nommé « Bar 10h–12h : inscription confirmée » (ou « demande envoyée, en attente de validation », « en liste d'attente », « place proposée, à accepter sur ta page personnelle »). Un créneau déjà pris l'emporte sur sélectionné, complet, liste d'attente, conflit et réservé. Les textes des barres viennent de `src/lib/public-timeline.ts`.
- **Couleurs forcées:** chaque barre porte `border border-transparent`, que le système repeint sur les quatre côtés quand il remplace le fond par `Canvas` ; la bordure gauche en style en ligne la remplace à gauche. La barre sélectionnée prend `forced-colors:aria-pressed:bg-[Highlight]`, sans `text-[HighlightText]` (même raison que pour les groupes de boutons accolés).
- **Clavier:** un seul arrêt de Tab par jour, sur la dernière barre focalisée ou touchée (sinon la première qui peut être choisie) ; les flèches passent d'une barre à l'autre (gauche et droite dans le poste, haut et bas au poste voisin, Début et Fin, Ctrl+Début et Ctrl+Fin), y compris celles qui ne peuvent pas être choisies (`src/lib/frise-keyboard.ts`). Les touches, en bref, sous la frise seulement quand une barre a le focus clavier (`peer-has-[:focus-visible]:block`), en `text-sm` `gray-600`, comme la ligne des inscrits. En couleurs forcées, une barre `aria-disabled` prend `GrayText`.
- **Focus:** l'enveloppe de chaque barre porte `focus-within:z-20`, au-dessus de la colonne des postes (`z-10`) et des barres voisines, pour que leur contour de focus ne soit jamais masqué. Aucun élément entre la colonne des postes et les barres ne doit créer de contexte d'empilement (`transform`, `opacity`, `filter`, `z-index`), sinon la règle ne joue plus.

## 6. Do's and Don'ts

### Do:
- **Do** utiliser `#2563eb` comme seule couleur d'action : sa rareté est sa puissance.
- **Do** différencier fond de page (`#f9fafb`) et fond de carte (`#fff`) pour créer de la profondeur sans ombre.
- **Do** utiliser `rounded-xl` (12px) pour les boutons et les champs, `rounded-2xl` (16px) pour les cartes, `rounded-full` pour les badges.
- **Do** placer `scope="col"` sur tous les `<th>` de tableaux de données (WCAG 1.3.1).
- **Do** ajouter `aria-hidden="true"` sur les SVG décoratifs à l'intérieur de boutons avec du texte visible.
- **Do** garder les labels de badges en sentence case, jamais UPPERCASE.
- **Do** tester les contrastes des badges : les paires statut fond/texte sont validées AA ; ne pas en introduire de nouvelles sans vérification.

### Don't:
- **Don't** ajouter un deuxième bleu ou une deuxième couleur d'action. benevol.app n'est pas un SaaS corporate avec une palette de marque étendue.
- **Don't** utiliser des ombres au repos sur les cartes. Flat-par-défaut. L'ombre signale l'interactivité, pas la hiérarchie.
- **Don't** imbriquer des cartes. Un composant fond blanc à l'intérieur d'un composant fond blanc : réécrire avec un `bg-gray-50` et une bordure à la place.
- **Don't** utiliser `border-left` ou `border-right` épais comme accent de couleur sur des cartes ou items de liste. C'est un anti-pattern visuel interdit (side-stripe border). Deux exceptions : le filet neutre de 2 px des citations du manifeste (`ESSAY_PROSE_CLASS`), forme typographique d'une citation, pas un accent de couleur ; et le bord gauche de 6 px à la couleur du poste sur un créneau qui peut être choisi dans la vue Liste de la page publique, où il dit le poste (la teinte `default` de sa barre de frise), jamais un état — un état garde son cadre et son fond (sélection en bleu, créneau déjà pris en vert).
- **Don't** créer de gradient text (`background-clip: text`). Zéro sens dans une interface utilitaire.
- **Don't** mettre de kicker uppercase au-dessus de chaque section ("ÉVÉNEMENTS", "MEMBRES", "PARAMÈTRES"). Si une section a besoin d'un en-tête, c'est un `<h2>` en weight 600.
- **Don't** copier l'esthétique Salesforce / Monday.com : metrics en gros chiffres, palette bleu-gris, jargon de conversion. benevol.app organise des bénévoles, pas des pipelines commerciaux.
- **Don't** introduire de web font pour l'interface admin. La police système est la bonne réponse : native, rapide, lisible. Si un jour une web font est utilisée, ce sera uniquement sur la landing page.
- **Don't** utiliser des animations qui distraient de la tâche. Motion = retour d'état uniquement (transitions 150ms ease, focus ring, hover), et tout mouvement (défilement doux, effet d'échelle, rotation) passe par `motion-safe:`. Pas de scroll-driven animations, pas d'entrées orchestrées sur les dashboards. Deux animations décoratives seulement : la pluie de la page introuvable (404), qui n'accompagne aucune tâche, et l'indication unique sur le bouton « Frise » de la page publique, qui montre une fois qu'on peut changer d'affichage ; toutes deux toujours sous `motion-safe:`.

## 7. Écarts connus du code

Ces règles restent la cible ; le code s'en écarte encore aux endroits suivants, à corriger :

- **Ombres au repos** : CTA collant de la page publique en `shadow-xl` (`EventPageClient.tsx`), toasts et menus déroulants en `shadow-lg`.
- **Forme des boutons** : une douzaine de boutons primaires en `rounded-full` et quelques-uns en `rounded-lg`, hors convention `rounded-xl`.
- **Mouvement non gardé** : glissement du bouton de l'interrupteur de la convention (`OrgCharterForm.tsx`, `transition` avec `translate-x-5`), que le garde-fou `src/__tests__/a11y/motion-safe.test.ts` ne détecte pas encore.
- **Dessins des pages publiques (#1625)** : les mêmes scènes reviennent d'une page à l'autre ; l'épaisseur de trait n'est pas une seule valeur (viewBox et tailles d'affichage différents, de 2 à 5 px à l'écran : pictogrammes d'étape 1,75 sur 32, flèches 2,5, scènes de section 1,5 ou 2,5 sur 400 × 280) ; la plaque `blue-50` et les remplissages n'ont aucune variante `dark:` (`SectionPictures.tsx` et `PagePictures.tsx` n'en contiennent pas), alors que les pages de contenu ont un thème sombre : sombre, la plaque claire reste claire ; certaines sections de texte sont courtes à côté d'un grand dessin, d'où un déséquilibre. Ce ne sont pas des intentions : ne pas les reprendre sur une nouvelle surface.
- **Ombres au repos, suite** : en plus de la liste ci-dessus, les captures de `/fonctionnalites` (`Still`, `shadow-lg`), la capture du bénéfice de l'accueil (`shadow-lg`), le téléphone de l'accueil (`shadow-2xl`) et les images des pages de contenu (`prose-img:shadow-sm`) portent une ombre sans être cliquables ; seule la vignette du blog est une exception validée (§4).
- **Gros chiffres** : `/chiffres` (`text-4xl font-extrabold`) et le chiffre d'étape de `/fonctionnalites` (`text-5xl`) vont contre « pas de hero-metrics » (§1) ; ils sont tolérés comme chiffres d'une phrase ou d'une séquence, sur des pages publiques, pas comme indicateurs de tableau de bord.
- **Commentaire périmé** : `Blog.tsx` dit que les articles précédents sont « en deux colonnes » ; le code les met sur une colonne. Le commentaire de `StartBand` parle du « bleu d'action », le code est `bg-blue-900`.
