# Prototype jetable du connecteur MCP (#1742, lot 0)

Jamais déployé, jamais importé par l'application. Données fictives en mémoire, aucune base. Dépendances propres à ce dossier (`npm install` ici), pas dans le `package.json` de l'application.

```
npm install
node scenarios.mjs     # 22 scénarios, serveur lancé dans le processus
node server.mjs        # serveur seul sur http://127.0.0.1:4390/mcp, pour un client réel
```

## Ce qu'il fait

- Serveur MCP sans état (transport HTTP « streamable », réponses JSON) avec trois outils : `list_events`, `list_shifts`, `list_registrations`.
- Serveur d'autorisation OAuth 2.1 bâti sur les briques du SDK officiel (`@modelcontextprotocol/sdk` 1.32.2) : métadonnées de ressource protégée (RFC 9728), métadonnées du serveur d'autorisation, PKCE S256 seul, `resource` (RFC 8707) lié au code et au jeton, `iss` dans la redirection (RFC 9207).
- Clients : un client préenregistré, et les documents de métadonnées de client (CIMD) avec garde SSRF. Pas d'enregistrement dynamique.
- Droits revérifiés à chaque appel ; interrupteurs global et par organisation ; journal d'accès qui fait échouer l'appel s'il ne peut pas écrire.

## Résultat des scénarios (15 décembre 2026) : 22 sur 22

Découverte (401 et `resource_metadata`, métadonnées, pas de DCR) ; parcours complet avec écran de consentement ; isolation entre organisations ; step-up 403 `insufficient_scope` ; coordonnées absentes sans `read:contacts` ; commentaires exclus par défaut et marqués non fiables ; PKCE faux, rejeu de code, redirection non enregistrée, mauvaise ressource, refus, CSRF manquant ; rotation du jeton de rafraîchissement et révocation de la famille au rejeu ; rôle retiré, interrupteurs coupés : jeton existant refusé ; journal en panne : appel refusé ; jeton dans l'URL refusé ; CIMD : http, chemin racine, adresses privées, locales et de métadonnées cloud refusés.

## Constats pour la suite

1. **Le SDK couvre la partie standard** : validation PKCE, correspondance exacte des redirections, limite d'appels sur `/authorize` et `/token`, défi 401/403, vérification de l'audience (`expectedResource`). C'est du code de sécurité que l'on n'écrit pas à la main.
2. **Le CIMD côté serveur n'existe pas dans le SDK** : il passe par `clientsStore.getClient()`. Il faut l'écrire, avec la garde SSRF. Le prototype la fait au niveau de la connexion (`undici`, résolution DNS revérifiée à chaque connexion, contre le « DNS rebinding »), sans suivre les redirections, avec délai de 3 s et taille plafonnée à 16 Ko.
3. **Pas de DCR** : il suffit de ne pas fournir `registerClient`, le SDK retire alors l'adresse d'enregistrement des métadonnées.
4. **Le step-up par outil** ne vient pas du SDK : un intermédiaire lit l'appel `tools/call` avant le transport et répond 403 avec l'union des droits. Simple, à garder.
5. **Le SDK s'appuie sur Express.** L'application est en Next.js (routes « App Router »). Au lot 2, il faudra soit adapter ces handlers aux routes Next.js, soit reprendre leur logique. À trancher : c'est le principal point d'architecture restant.
6. **Écran de consentement** : le cookie anti-CSRF devra porter le préfixe `__Host-` avec `Secure` en production (impossible en http local).

## Pas encore vérifié

- **Clients réels.** Claude Code peut se connecter en local au serveur seul (`node server.mjs`), mais l'ajout d'un serveur MCP modifie sa configuration : c'est au mainteneur de le lancer. Claude.ai et ChatGPT exigent une adresse HTTPS publique : pas avant un environnement de test hébergé, décidé à part.
- **CIMD avec un vrai client** : demande un document publié en HTTPS par le client.
- Charge, déni de service par réponses lourdes.
