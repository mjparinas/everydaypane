import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Turso's edge answering 502 or dropping a connection for a moment (Sentry, 2026-12-08/09) should cost one retry,
// not a failed wall request, and a failed first migration must not poison the instance until it is recycled.

const calls: { kind: "batch" | "execute"; sql?: string }[] = [];
let failures: unknown[] = [];

function http502() {
  const cause = Object.assign(new Error("Server returned HTTP status 502"), { status: 502 });
  return Object.assign(new Error("SERVER_ERROR: Server returned HTTP status 502"), { code: "SERVER_ERROR", cause });
}

function connectTimeout() {
  const cause = Object.assign(new Error("Connect Timeout Error"), { code: "UND_ERR_CONNECT_TIMEOUT" });
  return Object.assign(new TypeError("fetch failed"), { cause });
}

vi.mock("@libsql/client", () => ({
  createClient: () => ({
    batch: async () => {
      calls.push({ kind: "batch" });
      const next = failures.shift();
      if (next) throw next;
      return [];
    },
    execute: async (stmt: string | { sql: string }) => {
      const sql = typeof stmt === "string" ? stmt : stmt.sql;
      calls.push({ kind: "execute", sql });
      if (sql.startsWith("ALTER")) return { rows: [], rowsAffected: 0 };
      const next = failures.shift();
      if (next) throw next;
      return { rows: [{ n: 1 }], rowsAffected: 1 };
    },
    close: () => undefined,
  }),
}));

const { dbTiming, isTransientDbError, query, resetForTests, run } = await import("./db");

const statements = () => calls.filter((c) => c.kind === "execute" && !c.sql?.startsWith("ALTER")).map((c) => c.sql);

describe("database retries", () => {
  beforeEach(() => {
    resetForTests();
    calls.length = 0;
    failures = [];
    vi.spyOn(dbTiming, "pause").mockResolvedValue(undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it("knows a passing outage from a real error", () => {
    expect(isTransientDbError(http502())).toBe(true);
    expect(isTransientDbError(connectTimeout())).toBe(true);
    expect(isTransientDbError(Object.assign(new Error("no such table: x"), { code: "SQLITE_ERROR" }))).toBe(false);
  });

  it("reads again after a 502", async () => {
    await query("SELECT 1"); // migrate first, so the failure lands on the read
    failures = [http502()];
    expect(await query("SELECT n FROM t")).toEqual([{ n: 1 }]);
    expect(statements()).toEqual(["SELECT 1", "SELECT n FROM t", "SELECT n FROM t"]);
  });

  it("doesn't repeat a write that may have reached the database", async () => {
    await query("SELECT 1");
    failures = [http502()];
    await expect(run("UPDATE t SET n = 2")).rejects.toThrow(/502/);
    expect(statements()).toEqual(["SELECT 1", "UPDATE t SET n = 2"]);
  });

  it("repeats a write whose connection never opened", async () => {
    await query("SELECT 1");
    failures = [connectTimeout()];
    expect(await run("UPDATE t SET n = 2")).toBe(1);
    expect(statements()).toEqual(["SELECT 1", "UPDATE t SET n = 2", "UPDATE t SET n = 2"]);
  });

  it("tries the schema again after a failed first migration", async () => {
    failures = [http502(), http502()];
    // Both the first try and its retry hit a failing migration; the instance must not stay broken after that.
    await expect(run("UPDATE t SET n = 2")).rejects.toThrow(/502/);
    expect(await run("UPDATE t SET n = 2")).toBe(1);
    expect(calls.filter((c) => c.kind === "batch")).toHaveLength(3);
  });
});
