import { handle } from "./engine.mjs";
const runtime = (
  globalThis as unknown as {
    Deno: {
      serve: (fn: (request: Request) => Promise<Response>) => void;
      env: { get: (name: string) => string | undefined };
    };
  }
).Deno;
runtime.serve((request: Request) =>
  handle(request, (name: string) => runtime.env.get(name)),
);
