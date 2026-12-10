# API Fastify + Prisma + TypeScript

API backend construite avec :

- [Fastify](https://www.fastify.io/)
- [Prisma ORM](https://www.prisma.io/)
- [TypeScript](https://www.typescriptlang.org/)

---

### base de donnée et outils:
- PostgreSQL (via prisma)
- Bucket storage (images)
- redis (rate-limit + token-reset)

## 🚀 Commandes de développement

### Démarrer l’API en mode dev (reload automatique)
```bash
npm run dev
```

### Compiler TypeScript
```bash
npm run build
```

### Démarrer l’API compilée (prod)
```bash
npm start
```

---

## 🧪 Tests

Vitest + `app.inject()` de Fastify. Les tests tournent contre un vrai Postgres 18 et un Redis
démarrés automatiquement dans Docker par Testcontainers (Docker doit tourner), avec les
migrations Prisma appliquées. Les emails sont simulés. Aucun `.env` n'est nécessaire.

```bash
npm test               # tous les tests
npm run test:watch     # relance à chaque modification
npm run test:coverage  # avec la couverture de code
npm run test:types     # vérifie les types des fichiers de test
```

Sur chaque PR, le job `tests (api)` de la CI lance la vérification des types et
`npm run test:coverage`, puis publie la couverture dans un commentaire de la PR (mis à jour
à chaque push) et dans le résumé du job. Il échoue si la couverture passe sous les seuils
de `vitest.config.ts` (`coverage.thresholds`, 60 %).

Les tests sont dans `test/`. `test/helpers.ts` fournit l'app (`buildTestApp`), la remise à
zéro de la base entre deux tests (`resetState`), la création d'utilisateurs (`createUser`,
mot de passe `PASSWORD`) et la connexion (`loginAsUser`, `loginAsAdmin`).

---

## 🛠 Commandes Prisma (via npm scripts)

### Générer le client Prisma
```bash
npm run prisma:generate
```

### Ouvrir Prisma Studio (interface admin web)
```bash
npm run prisma:studio
```

---

## ⚙️ Configuration `.env` (exemple)

Crée un fichier `.env` à la racine :

```env
DATABASE_URL="postgresql://postgres:password@localhost:5432/nom_de_la_bdd"
```
