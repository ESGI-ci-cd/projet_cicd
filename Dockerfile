# ---------------------------------------------------------------
# base : Node + dépendances (partagé par tous les stages)
# ---------------------------------------------------------------
FROM node:24-alpine AS base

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
