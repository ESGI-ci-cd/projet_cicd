# projet_cicd

## Intégration continue

Le workflow [`.github/workflows/ci.yml`](.github/workflows/ci.yml) se déclenche au push sur
toutes les branches **sauf** `main` et `develop`.

Il enchaîne trois jobs ; un échec arrête la suite :

| Job            | Rôle                                                                                                                                                 |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `build`        | `npm ci` puis `npm run build` (type-check + `vite build`), vérifie la présence de `dist/index.html`, publie `app/dist/` en artefact `application`. |
| `test`         | Télécharge l'artefact, lance les linters (`npm run check`) et les tests unitaires.                                                                  |
| `Image Docker` | Construit le stage `deploy` du [`Dockerfile`](Dockerfile) (nginx + l'artefact testé) et le publie sur le registry GitHub `ghcr.io/esgi-ci-cd/projet_cicd`. |

### Images publiées

| Événement                       | Tags de l'image                                     |
| ------------------------------- | --------------------------------------------------- |
| Push sur une branche            | `sha-<commit complet>` (déployé en recette)         |
| Push d'un tag `vX.Y.Z`          | `X.Y.Z`, `X.Y` et `latest` (déployé en production)  |

Sur un tag `vX.Y.Z`, un dernier job `Production` déploie l'image `X.Y.Z` (voir
[Production](#production-versions-publiées)).

Les images sont visibles dans l'onglet **Packages** de l'organisation. Le job s'authentifie avec le `GITHUB_TOKEN`
du run : aucun secret à créer.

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

## Déploiement de recette (une URL par PR)

Le workflow [`.github/workflows/deploy-recette.yml`](.github/workflows/deploy-recette.yml) déploie automatiquement
chaque **PR vers `develop`** sur sa propre URL :

```
https://<branche>.<DEPLOY_URL>/
```

Par exemple, la branche `feat/Login_2` avec `DEPLOY_URL=recette.example.com` est servie sur
`https://feat-login-2.recette.example.com/`. Le nom de branche est passé en minuscules, chaque suite de caractères
autres que `a-z` et `0-9` devient un `-`, et le résultat est tronqué à 63 caractères (limite d'un label DNS).

### Déclenchement

Ouverture, réouverture ou nouveau commit d'une PR vers `develop`. Les PR venant d'un fork ne sont pas déployées
(pas d'accès aux secrets).

La CI n'est pas relancée : le push du commit a déjà déclenché [`ci.yml`](.github/workflows/ci.yml). Le job
`Déploiement <branche>` :

1. attend que le job `Image Docker` de la CI de ce commit ait réussi (échoue sinon, rien n'est déployé) ;
2. se connecte en SSH au démon Docker du serveur et vérifie que le réseau `web` de son Traefik existe ;
3. fait télécharger au serveur l'image `ghcr.io/esgi-ci-cd/projet_cicd:sha-<commit>` et la démarre ;
4. vérifie que l'URL répond en HTTPS.

L'application déployée est donc exactement l'image que la CI a construite après les tests : rien n'est construit
sur le serveur. Le lien vers l'URL de la branche apparaît dans la PR (**View deployment**, environnement `recette`).

### Coupure automatique

Quand la PR est fermée, fusionnée ou non, le workflow
[`.github/workflows/cleanup-recette.yml`](.github/workflows/cleanup-recette.yml) coupe sa recette :

1. il arrête et supprime la stack `projet-cicd-recette-<branche>` du serveur, et uniquement celle-là ;
2. il supprime du serveur l'image `sha-<commit>` qu'elle utilisait, sauf si une autre stack s'en sert encore ;
3. il marque les déploiements GitHub de la branche comme inactifs : le lien **View deployment** disparaît de la PR.

Si la branche n'a jamais été déployée, il n'y a rien à couper et le job réussit. Les images restent dans le registry
ghcr.io. Rouvrir la PR la redéploie.

### Architecture sur le serveur

Chaque branche, ainsi que la production, a sa propre stack sur le même serveur, derrière le Traefik **déjà en place**
sur le serveur. Le projet ne démarre, n'installe ni ne modifie aucun service en dehors de ses propres stacks.

| Fichier                                                    | Rôle                                                                                                                                                                                  |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`docker-compose.deploy.yml`](docker-compose.deploy.yml)   | Un déploiement, sur le modèle de `docker-compose.yml`, avec l'image `ghcr.io/esgi-ci-cd/projet_cicd:$IMAGE_TAG`. Projet `projet-cicd-$DEPLOY_NAME` (`recette-<branche>` ou `production`), branché sur le réseau externe `web` et routé par Traefik sur `Host($DEPLOY_HOST)` (router `projet-cicd-$DEPLOY_NAME`). |
| [`.github/actions/remote-docker`](.github/actions/remote-docker/action.yml) | Action partagée par les deux workflows de déploiement : clé SSH, `DOCKER_HOST=ssh://…`, connexion à ghcr.io, vérification du réseau `web`. |
| [`Dockerfile`](Dockerfile), stage `deploy`                 | Image nginx qui ne contient que l'artefact de la CI (`app/dist`, passé en contexte de build nommé `dist`) et [`docker/nginx/default.conf`](docker/nginx/default.conf). Ni Node ni les sources. |

### Prérequis serveur

- Docker installé ; l'utilisateur SSH fait partie du groupe `docker` (Compose tourne sur le runner GitHub, pas sur le
  serveur).
- Un Traefik déjà démarré sur le serveur, qui :
  - découvre les containers via Docker, uniquement ceux qui portent `traefik.enable=true` ;
  - est branché sur le réseau Docker externe `web` (`--providers.docker.network=web`) ;
  - a un point d'entrée HTTPS par défaut (`--entrypoints.websecure.asdefault=true`) avec un certresolver Let's Encrypt
    par défaut (`--entrypoints.websecure.http.tls.certresolver=…`) et redirige HTTP vers HTTPS.

  Les labels du projet ne déclarent donc que le domaine et le port : HTTPS et certificat viennent de ces réglages par
  défaut.
- Un enregistrement DNS joker `*.<DEPLOY_URL de recette>` et le nom `<DEPLOY_URL de production>` pointent vers le
  serveur. Chaque nom obtient son propre certificat Let's Encrypt (challenge HTTP), dans la limite de 50 certificats par
  domaine enregistré et par semaine.

### Secrets et variables GitHub

Dans **Settings → Secrets and variables → Actions** (niveau dépôt) :

| Nom               | Type     | Contenu                                                                    |
| ----------------- | -------- | -------------------------------------------------------------------------- |
| `SSH_PRIVATE_KEY` | secret   | Clé privée dont la clé publique est dans `authorized_keys` sur le serveur. |
| `SSH_HOST`        | secret   | Adresse du serveur (IP ou nom, sans `user@` ni `ssh://`).                  |
| `SSH_USER`        | secret   | Utilisateur SSH (membre du groupe `docker`).                               |

Dans **Settings → Environments**, une variable `DEPLOY_URL` par environnement, sans `https://` :

| Environnement | `DEPLOY_URL`                                                                          |
| ------------- | ------------------------------------------------------------------------------------- |
| `recette`     | Domaine de base : chaque branche est servie sur `<branche>.<DEPLOY_URL>` (ex. `recette.example.com`). |
| `production`  | Nom d'hôte complet de la production (ex. `app.example.com`).                          |

Les trois valeurs de connexion SSH sont des secrets : elles sont masquées dans les logs des runs. L'empreinte du serveur est récupérée à chaque run (`ssh-keyscan`). L'accès au registry utilise le
`GITHUB_TOKEN` du run ; les identifiants restent sur le runner et ne sont pas enregistrés sur le serveur.

Pour exiger une validation humaine avant chaque mise en production, ajouter des **Required reviewers** à
l'environnement `production`.

### Tester la stack de déploiement en local

L'image de déploiement embarque `app/dist` : il faut d'abord compiler l'application, puis construire l'image comme
le fait la CI.

```sh
docker compose run --rm app npm run build
docker build --target deploy --build-context dist=app/dist -t projet-cicd:local .
docker run --rm -d -p 8080:80 --name projet-cicd-local projet-cicd:local
curl http://localhost:8080/
docker stop projet-cicd-local
```

Le routage HTTPS par domaine dépend du Traefik du serveur : il n'est pas reproduit en local.

## Production (versions publiées)

Le workflow [`.github/workflows/deploy-production.yml`](.github/workflows/deploy-production.yml) déploie une version
publiée sur `https://<DEPLOY_URL de l'environnement production>/` (lien **View deployment** dans l'onglet
**Environments** du dépôt).

### Publier et déployer une version

Depuis le commit à publier (en général sur `main`) :

```sh
git tag v1.2.0
git push origin v1.2.0
```

La CI enchaîne alors `Build` → `Tests` → `Image Docker` (publie `ghcr.io/esgi-ci-cd/projet_cicd:1.2.0`) →
`Production` (déploie `1.2.0`). Un échec à n'importe quelle étape arrête la suite : une version dont les tests échouent
n'est ni publiée ni déployée.

### Retour arrière

**Automatique.** Avant de déployer, le workflow note l'image en service. Si la nouvelle version ne démarre pas
(healthcheck nginx) ou ne répond pas en HTTPS, il redéploie l'image notée, puis le run échoue. La production reste
sur la version précédente.

**Manuel** (par exemple pour un bug découvert après coup). Toutes les versions restent dans le registry, il suffit de
redéployer la précédente :

1. **Actions → Deploy production → Run workflow** ;
2. saisir la version à remettre en service, sans le `v` (ex. `1.1.0`) ;
3. **Run workflow**.

Ou en ligne de commande :

```sh
gh workflow run deploy-production.yml -f version=1.1.0
```

Rien n'est recompilé : c'est exactement l'image testée et publiée lors du tag `v1.1.0`. Les versions publiées sont
listées dans l'onglet **Packages** de l'organisation.
