import { ApolloServer } from "@apollo/server";
import { startStandaloneServer } from "@apollo/server/standalone";
import { resolvers } from "./resolvers";
import { typeDefs } from "./schema";
import { documentQueue, redisConnection } from "./queue";

async function main() {
  const server = new ApolloServer({ typeDefs, resolvers });
  const { url } = await startStandaloneServer(server, {
    listen: {
      host: "0.0.0.0",
      port: Number(process.env.PORT ?? 4000)
    }
  });
  console.log(`GraphQL Gateway ready at ${url}`);
}

async function shutdown() {
  await documentQueue.close();
  await redisConnection.quit();
  process.exit(0);
}

process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);

main().catch((error) => {
  console.error("Gateway startup failed:", error);
  process.exit(1);
});
