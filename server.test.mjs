import assert from "node:assert/strict";
import test from "node:test";
import plugin from "./server.ts";

function register() {
  let descriptors;
  let service;
  let settings = {};
  plugin({
    settings: {
      define(fields) {
        descriptors = fields;
        return {
          get: async () => ({
            apiFormat: fields.apiFormat.default,
            baseUrl: fields.baseUrl.default,
            model: fields.model.default,
            ...settings,
          }),
        };
      },
    },
    experimental_aiServices: {
      register(value) {
        service = value;
      },
    },
  });
  return { service, descriptors, configure: (value) => { settings = value; } };
}

const openAiSettings = {
  baseUrl: "https://example.com/proxy/v1/",
  apiKey: "test-api-key",
  model: "test-model",
};

test("loads without configuration and reports the required settings", async () => {
  const { service, descriptors, configure } = register();
  assert.equal(service.id, "custom-ai-endpoints");
  assert.equal(descriptors.apiKey.secret, true);
  assert.equal(descriptors.apiKey.default, undefined);
  assert.deepEqual(await service.status(), {
    ready: false,
    message: "Fill in Base URL, API key, Model in the plugin settings.",
  });
  assert.equal(service.transcribe, undefined);
  await assert.rejects(service.complete("prompt", { signal: new AbortController().signal }), /Fill in/);

  configure({ ...openAiSettings, baseUrl: "https://user:pass@example.com" });
  assert.equal((await service.status()).ready, false);
  configure(openAiSettings);
  assert.deepEqual(await service.status(), { ready: true });
});

test("OpenAI preserves the gateway path and reads edited settings without a reload", async (t) => {
  const { service, configure } = register();
  const signal = new AbortController().signal;
  const requests = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ choices: [{ message: { content: "Generated text" } }] }),
  );

  configure(openAiSettings);
  assert.equal(await service.complete("Title prompt", { signal }), "Generated text");
  const [firstUrl, firstOptions] = requests.mock.calls[0].arguments;
  assert.equal(firstUrl.href, "https://example.com/proxy/v1/chat/completions");
  assert.equal(firstOptions.method, "POST");
  assert.equal(firstOptions.headers.get("authorization"), "Bearer test-api-key");
  assert.equal(firstOptions.headers.get("x-api-key"), null);
  assert.equal(firstOptions.redirect, "manual");
  assert.equal(firstOptions.signal, signal);
  assert.deepEqual(JSON.parse(firstOptions.body), {
    model: "test-model",
    messages: [{ role: "user", content: "Title prompt" }],
  });

  configure({
    baseUrl: "https://example.net/v1/chat/completions/?version=2",
    apiKey: "other-test-api-key",
    model: "other-test-model",
  });
  assert.equal(await service.complete("Commit prompt", { signal }), "Generated text");
  const [secondUrl, secondOptions] = requests.mock.calls[1].arguments;
  assert.equal(secondUrl.href, "https://example.net/v1/chat/completions?version=2");
  assert.equal(secondOptions.headers.get("authorization"), "Bearer other-test-api-key");
  assert.equal(JSON.parse(secondOptions.body).model, "other-test-model");
});

test("Anthropic sends a Messages request and returns text blocks in order", async (t) => {
  const { service, configure } = register();
  configure({
    apiFormat: "anthropic-messages",
    baseUrl: "https://example.org",
    apiKey: "test-messages-api-key",
    model: "test-messages-model",
  });
  const requests = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      content: [
        { type: "thinking", thinking: "Internal thoughts" },
        { type: "text", text: "Generated " },
        { type: "text", text: "text" },
      ],
    }),
  );

  assert.equal(
    await service.complete("Commit prompt", { signal: new AbortController().signal }),
    "Generated text",
  );
  const [url, options] = requests.mock.calls[0].arguments;
  assert.equal(url.href, "https://example.org/v1/messages");
  assert.equal(options.headers.get("x-api-key"), "test-messages-api-key");
  assert.equal(options.headers.get("anthropic-version"), "2023-06-01");
  assert.equal(options.headers.get("authorization"), null);
  const { max_tokens, ...body } = JSON.parse(options.body);
  assert.ok(Number.isInteger(max_tokens) && max_tokens > 0);
  assert.deepEqual(body, {
    model: "test-messages-model",
    messages: [{ role: "user", content: "Commit prompt" }],
  });
});

test("maps endpoint failures without disclosing the response body", async (t) => {
  const { service, configure } = register();
  configure(openAiSettings);
  const complete = () => service.complete("prompt", { signal: new AbortController().signal });
  const fetch = t.mock.method(globalThis, "fetch");
  for (const [response, expectedError] of [
    [new Response("test-api-key", { status: 401 }), /denied access/],
    [new Response("test-api-key", { status: 429 }), /rate or quota/],
    [new Response("test-api-key", { status: 307 }), /redirected/],
    [new Response("test-api-key"), /valid JSON/],
    [Response.json({ choices: [{ message: { content: " " } }] }), /no assistant text/],
  ]) {
    fetch.mock.mockImplementationOnce(async () => response);
    await assert.rejects(complete(), (error) => {
      assert.match(error.message, expectedError);
      assert.doesNotMatch(error.message, /test-api-key/);
      return true;
    });
  }
});

test("keeps cancellation intact when fetch is aborted", async (t) => {
  const { service, configure } = register();
  configure(openAiSettings);
  t.mock.method(globalThis, "fetch", async (_url, { signal }) => signal.throwIfAborted());
  const cancellation = new Error("Cancelled by BB");
  await assert.rejects(service.complete("prompt", { signal: AbortSignal.abort(cancellation) }), cancellation);
});
