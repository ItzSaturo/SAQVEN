import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
export function database(file) {
  const db = new DatabaseSync(file);
  db.exec(readFileSync(new URL("schema.sql", import.meta.url), "utf8"));
  return {
    prepare(q) {
      let stmt = db.prepare(q);
      return {
        first: () => stmt.get() || null, run: () => stmt.run(),
        bind(...params) {
          return {
            first: () => stmt.get(...params) || null,
            run: () => stmt.run(...params),
          };
        },
      };
    },
  };
}
