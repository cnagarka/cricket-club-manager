import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const runner = fileURLToPath(new URL("../supabase/tests/run_ci.sh", import.meta.url));
const shellOnly = { skip: process.platform === "win32" ? "Requires Bash and a POSIX psql stub" : false };
const bootstrap = "supabase/tests/bootstrap_ci.sql";
const migration = "supabase/migrations/202612240001_base.sql";
const firstTest = "supabase/tests/access_control.sql";

function run(files: string[], failFile = "") {
  const root = mkdtempSync(join(tmpdir(), "ccm-sql-ci-"));
  try {
    for (const file of files) {
      const path = join(root, file);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, "-- synthetic fixture\n");
    }

    const bin = join(root, "bin");
    const log = join(root, "psql.log");
    mkdirSync(bin);
    writeFileSync(log, "");
    writeFileSync(join(bin, "psql"), [
      "#!/bin/bash",
      "set -eu",
      'printf "%s\\t" "$@" >> "$CCM_PSQL_LOG"',
      'printf "\\n" >> "$CCM_PSQL_LOG"',
      'if [[ "${@: -1}" == "$CCM_FAIL_SQL" ]]; then exit 3; fi',
    ].join("\n") + "\n", { mode: 0o755 });

    const result = spawnSync("bash", [runner], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, PATH: bin + ":" + process.env.PATH, CCM_PSQL_LOG: log, CCM_FAIL_SQL: failFile },
    });
    assert.ifError(result.error);
    const calls = readFileSync(log, "utf8").trimEnd().split("\n").filter(Boolean)
      .map(line => line.replace(/\t$/, "").split("\t"));
    return { status: result.status, stderr: result.stderr, calls };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("database CI discovers new SQL tests after the bootstrap and sorted migrations", shellOnly, () => {
  const laterMigration = "supabase/migrations/202612240002_next.sql";
  const newTest = "supabase/tests/tournament enrollment.sql";
  const result = run([newTest, laterMigration, firstTest, bootstrap, migration, "supabase/tests/README.md"]);
  assert.equal(result.status, 0, result.stderr);
  const expected = [bootstrap, migration, laterMigration, firstTest, newTest];
  assert.deepEqual(result.calls, expected.map(file => [
    "-X", "-w", "-h", "127.0.0.1", "-p", "5432", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-f", file,
  ]));
});

test("database CI stops at a failing SQL script", shellOnly, () => {
  const laterTest = "supabase/tests/role_invites.sql";
  const result = run([bootstrap, migration, firstTest, laterTest], firstTest);
  assert.equal(result.status, 3);
  assert.deepEqual(result.calls.map(args => args.at(-1)), [bootstrap, migration, firstTest]);
});

test("database CI fails before contacting PostgreSQL if a required phase is missing", shellOnly, () => {
  for (const files of [[migration, firstTest], [bootstrap, firstTest], [bootstrap, migration]]) {
    const result = run(files);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Missing CI bootstrap SQL|Expected at least one migration and one SQL regression test/);
    assert.deepEqual(result.calls, []);
  }
});
