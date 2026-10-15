import { drizzle } from "drizzle-orm/node-postgres";
import {
  Client,
  type ClientConfig,
  type QueryArrayConfig,
  type QueryArrayResult,
  type QueryConfig,
  type QueryConfigValues,
  type QueryResult,
  type QueryResultRow,
  type Submittable,
} from "pg";
import * as schema from "./schema/index.js";

export interface HyperdriveBinding {
  connectionString: string;
}

export type DatabaseBindingInput =
  | { HYPERDRIVE: HyperdriveBinding }
  | HyperdriveBinding
  | string;

export function resolveConnectionString(input: DatabaseBindingInput): string {
  if (typeof input === "string") return input;
  if ("HYPERDRIVE" in input) return input.HYPERDRIVE.connectionString;
  return input.connectionString;
}

export class RequestScopedClient extends Client {
  #connectPromise: Promise<Client> | null = null;
  #queryChain: Promise<unknown> = Promise.resolve();

  async #ensureConnected(): Promise<Client> {
    if (!this.#connectPromise) {
      this.#connectPromise = super.connect().catch((err) => {
        this.#connectPromise = null;
        throw err;
      });
    }
    return this.#connectPromise;
  }

  override query<T extends Submittable>(queryStream: T): T;
  override query<R extends any[] = any[], I = any[]>(
    queryConfig: QueryArrayConfig<I>,
    values?: QueryConfigValues<I>,
  ): Promise<QueryArrayResult<R>>;
  override query<R extends QueryResultRow = any, I = any>(
    queryConfig: QueryConfig<I>,
  ): Promise<QueryResult<R>>;
  override query<R extends QueryResultRow = any, I = any[]>(
    queryTextOrConfig: string | QueryConfig<I>,
    values?: QueryConfigValues<I>,
  ): Promise<QueryResult<R>>;
  override query<R extends any[] = any[], I = any[]>(
    queryConfig: QueryArrayConfig<I>,
    callback: (err: Error, result: QueryArrayResult<R>) => void,
  ): void;
  override query<R extends QueryResultRow = any, I = any[]>(
    queryTextOrConfig: string | QueryConfig<I>,
    callback: (err: Error, result: QueryResult<R>) => void,
  ): void;
  override query<R extends QueryResultRow = any, I = any[]>(
    queryText: string,
    values: QueryConfigValues<I>,
    callback: (err: Error, result: QueryResult<R>) => void,
  ): void;
  override query(...args: any[]): any {
    const last = args[args.length - 1];
    const callback =
      typeof last === "function"
        ? (last as (err?: unknown) => void)
        : undefined;
    const run = async () => {
      try {
        await this.#ensureConnected();
      } catch (err) {
        if (callback) {
          callback(err);
          return;
        }
        throw err;
      }
      return Reflect.apply(super.query, this, args);
    };
    const result = this.#queryChain.then(run, run);
    this.#queryChain = result.catch(() => {});
    return result;
  }

  override connect(): Promise<Client>;
  override connect(
    callback: ((err: Error) => void) | ((err: null, c: Client) => void),
  ): void;
  override connect(
    callback?: ((err: Error) => void) | ((err: null, c: Client) => void),
  ): Promise<Client> | void {
    if (!this.#connectPromise) {
      this.#connectPromise = super.connect();
    }
    if (callback) {
      this.#connectPromise
        .then((client) => {
          (callback as (err: null, c: Client) => void)(null, client);
        })
        .catch((err) => {
          this.#connectPromise = null;
          (callback as (err: Error) => void)(err);
        });
      return;
    }
    return this.#connectPromise.catch((err) => {
      this.#connectPromise = null;
      throw err;
    });
  }

  override end(): Promise<void>;
  override end(callback: (err: Error) => void): void;
  override end(callback?: (err: Error) => void): Promise<void> | void {
    const finish = async () => {
      if (
        !this.#connectPromise &&
        !(this as unknown as { _connected: boolean })._connected
      ) {
        return;
      }
      if (this.#connectPromise) {
        try {
          await this.#connectPromise;
        } catch {
          return;
        }
      }
      await this.#queryChain;
      await super.end();
    };

    if (callback) {
      finish()
        .then(() => callback(undefined as never))
        .catch(callback);
      return;
    }
    return finish();
  }
}

export function createDatabaseClient(
  connectionStringOrConfig: string | ClientConfig,
): RequestScopedClient {
  const config =
    typeof connectionStringOrConfig === "string"
      ? { connectionString: connectionStringOrConfig }
      : connectionStringOrConfig;
  return new RequestScopedClient(config);
}

export function createDb(input: DatabaseBindingInput) {
  const connectionString = resolveConnectionString(input);
  const client = createDatabaseClient(connectionString);
  return drizzle(client, { schema });
}

// The shared query contract accepts both staged callers and owned pg.Client scopes.
export type Database = ReturnType<typeof drizzle<typeof schema, Client>>;
export type DatabaseClient = RequestScopedClient;
