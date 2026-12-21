import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
export function database(file) {
  const db = new DatabaseSync(file);
  db.exec(readFileSync(new URL("schema.sql", import.meta.url), "utf8"));
  return {
    batch(statements) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const results = statements.map((s) => s.all());
        db.exec("COMMIT");
        return results;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    prepare(q) {
      let stmt = db.prepare(q);
      return {
        first: () => stmt.get() || null,
        run: () => stmt.run(),
        all: () => ({ results: stmt.all() }),
        bind(...params) {
          return {
            first: () => stmt.get(...params) || null,
            run: () => stmt.run(...params),
            all: () => ({ results: stmt.all(...params) }),
          };
        },
      };
    },
  };
}
