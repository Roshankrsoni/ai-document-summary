export const typeDefs = `#graphql
  type SummaryJob {
    jobId: ID!
    documentId: ID!
    status: String!
    progress: Int!
    summary: String
    chunksProcessed: Int
    error: String
  }

  type Query {
    documentSummary(jobId: ID!): SummaryJob
  }

  type Mutation {
    summarizeDocument(documentId: ID!): SummaryJob!
  }
`;
