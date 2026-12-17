import { app } from "./app";
import { env } from "./config/env";
import { logger } from "./lib/logger";
import { prisma } from "./lib/prisma";

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, "Backend démarré");
});

let isShuttingDown = false;

function shutdown(signal: string): void {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  logger.info({ signal }, "Arrêt du backend demandé");

  server.close((error) => {
    if (error) {
      logger.error({ err: error }, "Erreur lors de l'arrêt du serveur HTTP");
      process.exitCode = 1;
    }

    prisma
      .$disconnect()
      .then(() => logger.info("Connexion à la base de données fermée"))
      .catch((disconnectError: unknown) => {
        logger.error(
          { err: disconnectError },
          "Erreur lors de la fermeture de Prisma",
        );
        process.exitCode = 1;
      });
  });
}

process.once("SIGTERM", () => shutdown("SIGTERM"));
