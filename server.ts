import type { BbPluginApi } from "@get-bb/plugin-sdk";

const serviceName = "Custom AI for Titles & Commits";
const apiFormats = ["openai-chat", "anthropic-messages"] as const;
type ApiFormat = (typeof apiFormats)[number];

type EndpointSettings = {
  apiFormat: string;
  baseUrl: string;
  apiKey?: string;
  model: string;
};

type EndpointConfig = {
  apiFormat: ApiFormat;
  url: URL;
  apiKey: string;
  model: string;
};

function getConfig(settings: EndpointSettings): EndpointConfig | string {
  const { apiFormat } = settings;
  const baseUrl = settings.baseUrl.trim();
  const apiKey = settings.apiKey?.trim();
  const model = settings.model.trim();

  if (!baseUrl || !apiKey || !model) {
    const missing = [
      !baseUrl && "Base URL",
      !apiKey && "API key",
      !model && "Model",
    ].filter(Boolean);
    return `Fill in ${missing.join(", ")} in the plugin settings.`;
  }
  if (apiFormat !== "openai-chat" && apiFormat !== "anthropic-messages") {
    return "Choose an API format in the plugin settings.";
  }

  const url = URL.parse(baseUrl);
  if (
    !url ||
    (url.protocol !== "https:" && url.protocol !== "http:") ||
    url.username ||
    url.password ||
    url.hash
  ) {
    return "Enter an absolute HTTP(S) Base URL without credentials or a fragment.";
  }
  if (/[^\x20-\x7e]/u.test(apiKey)) {
    return "Enter an API key that can be used in an HTTP header.";
  }

  const resource = apiFormat === "openai-chat" ? "/chat/completions" : "/messages";
  const path = url.pathname.replace(/\/+$/, "");
  url.pathname = path.endsWith(resource) ? path : (path || "/v1") + resource;

  return { apiFormat, url, apiKey, model };
}

function httpError(status: number): string {
  if (status >= 300 && status < 400) {
    return `The endpoint redirected the request (HTTP ${status}). Use the final URL.`;
  }
  switch (status) {
    case 401:
    case 403:
      return `The endpoint denied access (HTTP ${status}). Check the API key and model access.`;
    case 400:
    case 404:
    case 422:
      return `The endpoint rejected the request (HTTP ${status}). Check the API format, Base URL, and Model.`;
    case 429:
      return "The endpoint reported a rate or quota limit (HTTP 429).";
    default:
      return `The endpoint returned HTTP ${status}.`;
  }
}

async function requestCompletion(
  config: EndpointConfig,
  prompt: string,
  signal: AbortSignal,
): Promise<string> {
  const { apiFormat, url, model, apiKey } = config;
  const anthropic = apiFormat === "anthropic-messages";
  const headers = new Headers({ "content-type": "application/json" });
  const request = { model, messages: [{ role: "user", content: prompt }] };
  const body = anthropic ? { ...request, max_tokens: 1024 } : request;

  if (anthropic) {
    headers.set("x-api-key", apiKey);
    headers.set("anthropic-version", "2023-06-01");
  } else {
    headers.set("authorization", `Bearer ${apiKey}`);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      redirect: "manual",
      signal,
    });
  } catch {
    signal.throwIfAborted();
    throw new Error("Could not reach the endpoint from the BB server.");
  }
  if (!response.ok) {
    void response.body?.cancel().catch(() => undefined);
    throw new Error(httpError(response.status));
  }

  const result = await response.json().catch(() => {
    signal.throwIfAborted();
    throw new Error("The endpoint did not return valid JSON.");
  }) as {
    choices?: Array<{ message?: { content?: unknown } }>;
    content?: Array<{ type?: string; text?: unknown } | null>;
  } | null;

  let text: unknown;
  if (anthropic) {
    text = Array.isArray(result?.content)
      ? result.content.flatMap((block) =>
        block?.type === "text" && typeof block.text === "string" ? [block.text] : [],
      ).join("")
      : null;
  } else {
    text = result?.choices?.[0]?.message?.content;
  }

  if (typeof text !== "string" || !text.trim()) {
    throw new Error("The endpoint returned no assistant text.");
  }
  return text;
}

export default function plugin(bb: BbPluginApi) {
  const settings = bb.settings.define({
    apiFormat: {
      type: "select",
      label: "API format",
      options: [...apiFormats],
      experimental_optionLabels: {
        "openai-chat": "OpenAI Chat Completions",
        "anthropic-messages": "Anthropic Messages",
      },
      default: "openai-chat",
    },
    baseUrl: {
      type: "string",
      label: "Base URL",
      description: "The provider's API base URL or full endpoint URL.",
      default: "",
    },
    apiKey: {
      type: "string",
      label: "API key",
      description: "The API key issued for this endpoint.",
      secret: true,
    },
    model: {
      type: "string",
      label: "Model",
      description: "The model ID or alias accepted by the endpoint.",
      default: "",
    },
  });

  bb.experimental_aiServices.register({
    id: "custom-ai-endpoints",
    displayName: serviceName,
    async status() {
      const config = getConfig(await settings.get());
      return typeof config === "string"
        ? { ready: false, message: config }
        : { ready: true };
    },
    async complete(prompt, { signal }) {
      const config = getConfig(await settings.get());
      if (typeof config === "string") throw new Error(config);
      return requestCompletion(config, prompt, signal);
    },
  });
}
