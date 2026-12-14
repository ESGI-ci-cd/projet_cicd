# syntax=docker/dockerfile:1.29.0
# Frontend figé : le build (dont le contexte nommé du stage deploy) ne dépend
# pas de la version de Docker du serveur de déploiement.

# ---------------------------------------------------------------
# base : Node + dépendances (partagé par tous les stages)
# ---------------------------------------------------------------
# Version figée (Node 24 LTS "Krypton", npm 11.21.3, Alpine 3.25).
# Doit rester alignée avec NODE_VERSION dans .github/workflows/ci.yml
FROM node:24.23.0-alpine3.25 AS base

WORKDIR /app
RUN chown node:node /app
USER node

# Dépendances d'abord pour profiter du cache Docker
COPY --chown=node:node app/package.json app/package-lock.json ./
RUN npm ci

# ---------------------------------------------------------------
# dev : serveur Vite
# ---------------------------------------------------------------
FROM base AS dev

COPY --chown=node:node app/ .

EXPOSE 5173

# --host 0.0.0.0 pour que Vite soit joignable depuis l'extérieur du container
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]

# ---------------------------------------------------------------
# build : vérification des types + compilation dans /app/dist
# ---------------------------------------------------------------
FROM base AS build

COPY --chown=node:node app/ .

RUN npm run build

# ---------------------------------------------------------------
# deploy : artefact de la CI servi par nginx (image publiée sur ghcr.io)
# ---------------------------------------------------------------
# Rien n'est recompilé : l'image ne contient que l'artefact "application"
# (app/dist) compilé et testé par la CI, ni Node ni les sources. Il est fourni
# par le contexte de build nommé "dist", hors du contexte principal (qui
# ignore dist/) ; le job « Image Docker » de ci.yml fait l'équivalent de :
#   docker build --target deploy --build-context dist=app/dist .
FROM nginx:1.30.8-alpine3.24 AS deploy

COPY docker/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=dist / /usr/share/nginx/html/

EXPOSE 80

HEALTHCHECK --interval=10s --timeout=3s --retries=3 \
  CMD wget --quiet --spider http://127.0.0.1/ || exit 1
