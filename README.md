# projet_cicd

## Intégration continue

Le workflow [`.github/workflows/ci.yml`](.github/workflows/ci.yml) se déclenche au push sur
toutes les branches **sauf** `main`, `develop` et celles qui commencent par `draft`
(quelle que soit la casse : `Draft/…`, `DRAFT-…`, etc.).

Il enchaîne deux jobs :

| Job     | Rôle                                                                                                                                                 |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `build` | `npm ci` puis `npm run build` (type-check + `vite build`), vérifie la présence de `dist/index.html`, publie `app/dist/` en artefact `application`. |
| `test`  | Télécharge l'artefact, lance les linters (`npm run check`) et les tests unitaires.                                                                  |

### Versions

La version de Node est figée sur celle de l'image Docker (`node:24.23.0-alpine3.25`).
Le job `build` échoue si `NODE_VERSION` dans le workflow et le `FROM` du `Dockerfile` divergent :
les deux doivent être mis à jour ensemble.

### Reproduire la CI en local

```sh
docker compose build
docker compose run --rm app npm run build
docker compose run --rm app npm run check
docker compose run --rm app npm run test:unit -- --run
```
