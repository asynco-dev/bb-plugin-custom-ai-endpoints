# Custom AI for Titles & Commits

Use your own API endpoint to generate thread titles and commit messages in BB. Requires BB 0.51 or later.

## Install

Run these commands from the plugin directory.

```sh
npm ci
bb plugin build .
bb plugin install .
```

## Configure

Open **Settings → Installed plugins → Custom AI for Titles & Commits** and choose the API format your endpoint supports. **Base URL**, **API key**, and **Model** start empty. Enter your endpoint's base URL, replace `YOUR_API_KEY` with its API key, and replace `your-model-id` with a model ID or alias it accepts. BB stores the API key as a server-side secret.

| API format | Example base URL | Request path with this base | Authentication |
| --- | --- | --- | --- |
| OpenAI Chat Completions | `https://example.com/v1` | `/v1/chat/completions` | Bearer API key |
| Anthropic Messages | `https://example.org` | `/v1/messages` | `x-api-key` |

Replace the example URLs with your endpoint's URL. For a base URL with a path, include the gateway's API prefix, such as `https://example.com/gateway/v1`. A host-only base URL uses `/v1`. You can also enter the full URL ending in `/chat/completions` or `/messages`. The server running BB must be able to reach the URL.

In **Settings → AI services**, select **Custom AI for Titles & Commits** for **Thread titles**, **Commit messages**, or both. Both tasks use the same configuration. BB sends its title and commit prompts, which can include thread text and Git diffs, to the endpoint you specify.

## Check the connection

After selecting the service, run BB's built-in samples.

```sh
bb settings ai-services test thread-title
bb settings ai-services test commit-message
```

BB 0.51 gives each text task eight seconds. The service's readiness status shows whether the settings are complete. The sample commands verify that the endpoint accepts them.
