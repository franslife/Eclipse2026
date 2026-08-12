import assert from "node:assert/strict";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(
    new Request("http://localhost/", { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("renders the eclipse tracker shell", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Eclipse 2026 · Cuenta atrás desde España/);
  assert.match(html, /Los cinco momentos clave/);
  assert.match(html, /Protege tus ojos/);
  assert.match(html, /Modo test/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton/);
});
