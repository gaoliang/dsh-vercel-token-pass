# Vercel Token Pass meter

Adds a compact **Token Pass** reading to the chat composer dock. It shows the
Vercel AI Gateway Token Pass monthly allowance remaining as a percentage, with
the fixed 5-hour window beside it when Vercel reports one.

Open the reading for the detail panel:

- Monthly allowance used and remaining, the ledger pool, and the reset time.
- 5-hour window remaining, usage, and reset time (Token Pass, not Plus).
- AI Gateway credit balance.
- Last update time and a manual **Refresh** action.

The pill also reports loading, an unconfigured credential, an upstream failure,
an active reading that could not be refreshed, and a team without a Token Pass.

## Install

In the DSH Web UI, open **Plugins** → **Add plugin** and enter:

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

- The reading appears only inside a chat session, in the composer dock.
- It reads the team balance tied to the configured credential; it does not
  change routing, budgets, or API keys.
- The percentage uses the ledger's `granted` and `remaining` fields. The dollar
  pool shown beside it is not the list-price usage equivalent for a model; the
  percentage is the precise allowance reading.
- The 5-hour window is shown when the credits reply includes a window object;
  otherwise the detail panel says that no 5-hour window is active.
