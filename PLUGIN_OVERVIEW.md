## Choose your endpoint

In the plugin settings, choose **OpenAI Chat Completions** or **Anthropic Messages** and enter your API URL, key, and model ID. The model can be any ID or alias accepted by that endpoint. BB stores the API key as a server-side secret.

## Select the AI service

Open **Settings → AI services** and select **Custom AI for Titles & Commits** for **Thread titles**, **Commit messages**, or both. Both tasks share the endpoint and model you configured. Use the built-in AI services samples to check that your endpoint responds.

## Requirements

Requires BB 0.51 or later and an API key for a compatible endpoint that your BB server can reach. The endpoint receives BB's generation prompts, which can include thread text or Git diffs. Your provider's usage charges apply.
