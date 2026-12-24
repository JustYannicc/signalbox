const assert = require("node:assert/strict");
const { readdirSync, readFileSync } = require("node:fs");
const { createRequire } = require("node:module");
const { join } = require("node:path");
const { test } = require("node:test");

// yaml is a dependency of the scripts package, not of the root.
const { parse } = createRequire(join(__dirname, "../../scripts/package.json"))("yaml");

const secret = /MACOS_SELF_SIGNED_P12/;

/** Where a workflow names the self-signed certificate outside a `desktop-signing` job. */
function violations(name, source) {
  const { jobs = {}, ...workflow } = parse(source, { merge: true });
  const found = secret.test(JSON.stringify(workflow)) ? [name] : [];
  for (const [id, job] of Object.entries(jobs)) {
    const environment = job.environment?.name ?? job.environment;
    if (secret.test(JSON.stringify(job)) && environment !== "desktop-signing")
      found.push(`${name}/${id}`);
  }
  return found;
}

test("only a desktop-signing job may name the self-signed certificate", () => {
  const directory = join(__dirname, "../workflows");
  const files = readdirSync(directory).filter((name) => /\.ya?ml$/.test(name));
  assert.ok(files.length > 0);
  assert.deepEqual(
    files.flatMap((name) => violations(name, readFileSync(join(directory, name), "utf8"))),
    [],
  );
  const job = (environment) =>
    `jobs:\n  sign:\n${environment}    env:\n      P12: \${{ secrets.MACOS_SELF_SIGNED_P12 }}\n`;
  assert.deepEqual(violations("a.yml", job("    environment: desktop-signing\n")), []);
  assert.deepEqual(violations("a.yml", job("")), ["a.yml/sign"]);
  assert.deepEqual(violations("a.yml", "env:\n  P: ${{ secrets.MACOS_SELF_SIGNED_P12 }}\n"), [
    "a.yml",
  ]);
});
