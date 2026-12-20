# Backend Outils IA : du pattern à l'implémentation

Socle livré par la PR #208 (issue #196). Code dans `src/features/ai/`.

## 1. Vue d'ensemble

```
Client ──tRPC──▶ ai-router ──▶ ai-runs.startRetouche ──▶ start(workflow)
                     │               │ (consent, owner, spend)      │
                     │               ▼                              ▼
                     │          Credit ledger            aiRunWorkflow (durable)
                     │                                    ├ generateStep → Gateway
                     │                                    ├ saveStep     → DB
                     │                                    ├ failStep     → refund
                     │                                    └ deleteImports
                     └──▶ export-route (PDF/DOCX)
```

Le code est découpé en couches, chacune avec un seul rôle :

- **`lib/`** : constantes et schémas Zod. Du code pur, sans base de données.
- **`server/`** : la logique métier. Elle reçoit `db` en paramètre.
- **router** : une mince couche d'adaptation entre tRPC et cette logique.

## 2. Les patterns et où ils vivent

### a) Une seule source de vérité pour la config — `ai/lib/model.ts`

```ts
export const AI_CALL = { model: AI_MODEL, reasoning: 'none',
  providerOptions: { gateway: { zeroDataRetention: true, disallowPromptTraining: true } } } as const;
```

- Chaque appel fait `generateText({ ...AI_CALL, ... })`.
- Pour changer de modèle, on modifie une ligne.
- Personne ne peut oublier le ZDR, puisqu'il fait partie de l'objet.
- Le repli vers un autre fournisseur pour le même modèle est géré par le Gateway, pas par notre code.

### b) Valider une fois, à l'entrée — `ai/lib/limits.ts`

- Les entrées passent par des schémas Zod (`retoucheInput`, `documentSaveInput`…).
- Exemple : `.refine` vérifie que `end - start === passage.length`. Une requête incohérente est rejetée avant de toucher la base.
- Les limites (10 MB, 20 pages, 3 Retouches gratuites) sont des constantes nommées, jamais des nombres en dur dans le code.
- Les coûts en crédits ne sont jamais dans le code. Ils viennent du catalogue du dashboard.

### c) Injection de dépendances

`startRetouche(db, accountId, input, startJob)` reçoit `db` et `startJob` en paramètres :

- En prod, le router passe `prisma` et `(job) => start(aiRunWorkflow, [job])`.
- En test, on passe une base en mémoire et un `startJob` qui exécute le workflow tout de suite.

C'est ce qui permet de tester le débit et le remboursement sans base réelle ni appel à l'IA.

### d) Le pattern Saga : chaque action a son action inverse

| Étape | Action | Inverse si un échec arrive plus tard |
|---|---|---|
| 1 | `retouchesUsed++` (atomique) | `retouchesUsed--` |
| 2 | création de l'`AiRun` en RUNNING | statut FAILED |
| 3 | `spend` (débit des crédits) | `refund` |
| 4 | génération IA | rien à défaire |
| 5 | sauvegarde du texte | `FatalError`, qui déclenche les inverses |

Dans le workflow, le bloc `try / catch → failStep` exécute la colonne « inverse ».

### e) Idempotence : un retry ne débite jamais deux fois

- `spend` écrit une ligne de registre de référence `spend:<runId>`, et `refund` une ligne `refund:<runId>`. Ces références sont uniques en base.
- Si le workflow rejoue une étape (il réessaie 3 fois par défaut), la deuxième écriture ne fait rien.
- `failRun` fait `updateMany where status = RUNNING`. Un run déjà terminé n'est donc jamais « échoué » deux fois.

**Règle** : tout ce qui peut être réessayé doit pouvoir être rejoué sans effet.

### f) Concurrence : verrou et opérations atomiques

- `spend` prend un verrou consultatif Postgres (advisory lock) par compte. Deux Retouches lancées en même temps ne peuvent pas passer toutes les deux sur un solde qui n'en paie qu'une.
- Le quota gratuit utilise `increment: 1`, puis lit la valeur que la base renvoie (`used ≤ 3 → free`).
- On ne fait jamais « lire, puis décider, puis écrire » : deux requêtes simultanées liraient la même valeur.

### g) Concurrence optimiste sur le texte

- Le client envoie le `passage` qu'il a sélectionné.
- Le serveur vérifie que `content.slice(start, end) === passage`, au départ et de nouveau à la sauvegarde.
- Si le document a changé entre-temps, il répond `PASSAGE_CHANGED`, et la Retouche est remboursée.
- C'est plus simple qu'un verrou sur le document, et ça suffit puisqu'un seul utilisateur modifie son document.

### h) Exécution durable — Vercel Workflow (`ai-run-workflow.ts`)

```ts
export async function aiRunWorkflow(job) { 'use workflow';
  try { const r = await generateStep(job); await saveStep(job, r); }
  catch (e) { await failStep(job, e); }
  finally { if (job.importIds.length) await deleteImportsStep(job.importIds); }
}
```

- Chaque fonction `'use step'` est un point de reprise. Si la fonction serverless s'arrête, l'exécution reprend après la dernière étape réussie.
- `FatalError` veut dire « ne réessaie pas, l'échec est définitif ». Exemple : le passage a changé.
- Les étapes chargent leur code avec des `import()` dynamiques, pour que le bundle du workflow n'embarque pas Prisma.
- Le `job` ne transporte que des identifiants et le passage, pas le document entier. Les entrées des étapes sont stockées, donc on y met le minimum.

### i) Contrôle d'accès dans la requête elle-même

On ne fait jamais `findUnique({ id })` suivi d'une vérification du propriétaire. On filtre directement dans la requête :

```ts
findFirst({ where: { id, accountId } })
```

- Pour un autre compte, le document n'existe tout simplement pas : on renvoie 404, pas 403.
- Le 404 ne révèle même pas que l'identifiant existe.
- La même règle s'applique à l'export, aux runs et aux imports.

### j) Fichiers chiffrés, cloisonnés, éphémères (`ai-imports.ts`)

1. Le client chiffre le fichier et l'envoie dans `ai-imports/<accountId>/`. `acceptEncryptedUpload` refuse toute clé hors de ce dossier : impossible de faire traiter le fichier d'un autre compte.
2. Le serveur déchiffre le fichier et compte ses pages avec pdf-lib. S'il dépasse 20 pages ou s'il est illisible, le fichier est supprimé et le client reçoit un code d'erreur clair.
3. Le fichier est supprimé après l'action, dans le `finally` du workflow.
4. Filet de sécurité : le cron quotidien purge tout import de plus de 24 h.

### k) Observabilité

- On émet `metric('ai.run', 1, { action, outcome })` et une métrique de latence.
- Les attributs restent peu nombreux et à faible cardinalité : jamais d'identifiant de compte.
- Le coût en dollars est récupéré au mieux avec `gateway.getGenerationInfo`. Si cette lecture échoue, la Retouche reste réussie.

### l) Export : le texte du client est une donnée (`document-export.ts`)

- **PDF** : pdf-lib `drawText` en Helvetica, avec découpage des lignes par `wrap`. Les caractères que la police ne sait pas dessiner (emoji, par exemple) sont retirés au lieu de faire planter l'export.
- **Word** : la bibliothèque `docx` échappe elle-même le texte. On ne construit jamais de XML à la main.
- Le nom du fichier est assaini par `exportName`.
- La réponse porte l'en-tête `private, no-store` : aucun cache partagé ne garde le document.

## 3. Le parcours d'une Retouche

1. `ai.retouche` (`humanOnly`) valide l'entrée avec Zod.
2. `requireConsent` vérifie `aiConsentAt`. S'il manque, la réponse est `AI_CONSENT_REQUIRED`.
3. Le document est chargé avec le filtre propriétaire, puis le serveur vérifie que le passage correspond toujours.
4. `retouchesUsed++` détermine si la Retouche est gratuite (`free`).
5. L'`AiRun` est créé en RUNNING, puis `spend(free)` débite. Si le solde est insuffisant, le run passe en FAILED et le client reçoit `PRECONDITION_FAILED`.
6. `start(workflow)` lance le travail, et la réponse `{ runId, free }` part tout de suite. Le client suit l'avancement avec `ai.run`.
7. Dans le workflow : appel au Gateway, puis sauvegarde dans une transaction (statut `SUCCEEDED`, tokens, latence), puis métriques.
8. En cas d'échec, `failRun` rembourse, rend le quota gratuit, passe le run en FAILED et envoie une métrique.

## 4. Ce que les tests prouvent

- **`ai-runs.test`** :
  - consentement exigé ;
  - un autre compte est refusé ;
  - 3 Retouches gratuites, puis un débit ;
  - un échec du modèle rembourse ;
  - un solde insuffisant et un passage modifié sont refusés.
- **`ai-imports.test`** :
  - un PDF de 20 pages est accepté ;
  - un PDF de 40 pages est refusé et le fichier supprimé ;
  - un fichier illisible est refusé ;
  - une clé hors du dossier du compte est refusée.
- **`document-export.test`** :
  - le PDF s'étale sur plusieurs pages ;
  - le DOCX est valide ;
  - le nom de fichier est sûr ;
  - seul le propriétaire peut exporter (404 pour un autre compte, 401 sans session).
