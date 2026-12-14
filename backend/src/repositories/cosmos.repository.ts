// Prepared repository boundary only. Cosmos is disabled by default and this
// adapter must not be instantiated or contacted until COSMOS_ENABLED=true.
export class CosmosRepositoryUnavailableError extends Error {
  constructor() {
    super('Cosmos DB repository is not enabled. Use the in-memory repository.');
  }
}
