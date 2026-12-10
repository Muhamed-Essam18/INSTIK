// A stand-in for the Prisma client that records every call as "model.method" with its arguments, so a test can say which tables a piece
// of code wrote to. `returns` gives the answer for a given "model.method"; everything else answers null or an empty list.

export type Call = { op: string; args: unknown };

export function recordingDb(returns: Record<string, unknown> = {}) {
  const calls: Call[] = [];
  const answer = (op: string, args: unknown) => {
    calls.push({ op, args });
    const given = returns[op];
    if (typeof given === "function") return (given as (a: unknown) => unknown)(args);
    if (given !== undefined) return given;
    return op.endsWith("findMany") ? [] : op.endsWith("count") ? 0 : op.endsWith("aggregate") ? { _sum: {} } : null;
  };
  const model = (name: string) =>
    new Proxy({}, { get: (_t, method: string) => async (args: unknown) => answer(`${name}.${method}`, args) });
  const client: Record<string, unknown> = {};
  const proxy: unknown = new Proxy(client, {
    get(_t, prop: string) {
      if (prop === "$transaction") return async (fn: (tx: unknown) => unknown) => fn(proxy);
      if (prop === "$executeRaw" || prop === "$queryRaw") return async (strings: TemplateStringsArray) => answer(`${prop}`, strings.join("?"));
      return model(prop);
    },
  });
  const writes = () => calls.filter((c) => /\.(create|createMany|update|updateMany|upsert|delete|deleteMany)$/.test(c.op)).map((c) => c.op);
  return { db: proxy, calls, writes };
}
