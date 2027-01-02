import assert from "node:assert/strict";
import test from "node:test";
import { checkContracts, driftRows } from "../scripts/contracts.mjs";

const OWNER = '{"title":"dirgha.spend-envelope/v1"}\n';

function fakeFetch(files) {
  return async (url) => {
    for (const [key, body] of Object.entries(files)) {
      if (url.endsWith(key)) return { ok: true, status: 200, text: async () => body };
    }
    return { ok: false, status: 404, text: async () => "" };
  };
}

const CONTRACT = [
  {
    name: "dirgha.spend-envelope/v1",
    owner: { repo: "o/dirgha", ref: "main", file: "a/schema.json" },
    copies: [{ repo: "o/abundance", ref: "main", file: "b/schema.json" }],
  },
];

test("a byte-identical copy passes (line endings and trailing newline ignored)", async () => {
  const rows = await checkContracts(
    CONTRACT,
    fakeFetch({ "o/dirgha/main/a/schema.json": OWNER, "o/abundance/main/b/schema.json": OWNER.replace(/\n/g, "\r\n") }),
  );
  assert.deepEqual(driftRows(rows), []);
});

test("a drifted copy is reported", async () => {
  const rows = await checkContracts(
    CONTRACT,
    fakeFetch({ "o/dirgha/main/a/schema.json": OWNER, "o/abundance/main/b/schema.json": '{"title":"old"}\n' }),
  );
  assert.deepEqual(driftRows(rows), [
    { contract: "dirgha.spend-envelope/v1", owner: "o/dirgha/a/schema.json", copy: "o/abundance/b/schema.json" },
  ]);
});

test("a missing file fails closed", async () => {
  await assert.rejects(() => checkContracts(CONTRACT, fakeFetch({ "o/dirgha/main/a/schema.json": OWNER })), /HTTP 404/);
});
