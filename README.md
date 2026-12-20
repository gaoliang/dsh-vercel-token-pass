# Vercel Token Pass meter

![Vercel Token Pass meter in the DSH composer](docs/promo.png)

Adds a compact **Token Pass** reading to the chat composer dock in both the
DeepSeek Harness **Web UI** and the **Desktop app**. The same Client bundle
runs in both surfaces.

A small Vercel mark and a concise reading show the Vercel AI Gateway Token Pass
monthly allowance and 5-hour window remaining. The dock entry defaults to a
compact reading and can switch between **Compact** and **Full** in its detail
panel:

- **Compact** — the Vercel mark plus short `month` and `5h` percentages, so both
  limits stay visible without long labels.
- **Full** — the Vercel mark plus the full monthly and 5-hour descriptions.

The choice is remembered in the browser or Desktop renderer.

Open the reading for the detail panel:

- Monthly allowance used and remaining, the ledger pool, and the reset time.
- 5-hour window remaining, usage, start time, and reset time (Token Pass, not
  Plus).
- AI Gateway credit balance and lifetime Gateway usage.
- Last update time and a manual **Refresh** action.

The pill also reports loading, an unconfigured credential, an upstream failure,
an active reading that could not be refreshed, and a team without a Token Pass.

## Install

In the DSH Web UI or Desktop app, open **Plugins** → **Add plugin** and enter:

```text
github:gaoliang/dsh-vercel-token-pass
```

Select the installed bundle and confirm that it is enabled.

## Data and permissions

The Host reads `GET https://ai-gateway.vercel.sh/v1/credits` with the
`VERCEL_AI_GATEWAY_API_KEY` credential resolved through the Harness credential
service, so the key never enters the browser. The Client calls the same-origin
`/vercel-token-pass/status` route; that route requires authentication and only
answers an owner principal.

The widget polls while a chat session is visible, refreshes when the page gains
focus, and keeps the last successful reading on screen when a refresh fails.
The Host caches a successful upstream read for 15 seconds; the panel's
**Refresh** action bypasses that cache.

The low-allowance color is a visual cue; the text always states the remaining
percentage and the panel's bars carry the full details.

The plugin accepts an optional row config field, `apiKeyEnv`, when the Vercel
provider uses a credential reference other than
`VERCEL_AI_GATEWAY_API_KEY`:

```yaml
- id: vercel-token-pass
  name: '@local/vercel-token-pass'
  config:
    apiKeyEnv: MY_VERCEL_GATEWAY_KEY
```

## Limitations

- The reading appears only inside a chat session, in the composer dock, in both
  the Web UI and the Desktop app.
- It reads the team balance tied to the configured credential; it does not
  change routing, budgets, or API keys.
- The percentage uses the ledger's `granted` and `remaining` fields. The dollar
  pool shown beside it is not the list-price usage equivalent for a model; the
  percentage is the precise allowance reading.
- The 5-hour window is shown when the credits reply includes a window object;
  otherwise the detail panel says that no 5-hour window is active.

## Trademarks

Vercel and the Vercel logo are trademarks of Vercel, Inc. This plugin is an
independent community project and is not affiliated with or endorsed by Vercel.
