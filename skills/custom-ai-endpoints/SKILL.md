---
name: custom-ai-endpoints
description: Configure or troubleshoot Custom AI for Titles & Commits in BB.
---

In Settings → Installed plugins → Custom AI for Titles & Commits, choose the API format the provider accepts and enter the base URL, API key, and model ID. Enter the key directly in the plugin settings.

For OpenAI Chat Completions, the example base `https://example.com/v1` resolves to `/v1/chat/completions`. For Anthropic Messages, the example base `https://example.org` resolves to `/v1/messages`. Use your endpoint's URL, including any gateway prefix, or enter the full endpoint URL.

Select Custom AI for Titles & Commits for either text task in Settings → AI services. Use `bb settings ai-services show` to inspect selection and readiness, and `bb settings ai-services test thread-title` or `bb settings ai-services test commit-message` to send a sample prompt through the selected service.
