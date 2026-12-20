/**
 * Client half of @local/vercel-token-pass.
 *
 * Adds one compact Token Pass reading to the chat composer dock. The pill
 * opens an anchored detail panel with the monthly allowance, the 5-hour
 * window when Vercel reports one, reset times, and the Gateway credit balance.
 * The Host route owns the credential and upstream request.
 */
window.__ModuleLoader__.load({
  id: '@local/vercel-token-pass',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement
    const { useCallback, useEffect, useId, useRef, useState } = React
    const createPortal = ReactDOM.createPortal

    const NS = 'vercelTokenPass'
    const STATUS_PATH = '/vercel-token-pass/status'
    const CREDENTIAL_REF = 'VERCEL_AI_GATEWAY_API_KEY'
    const POLL_INTERVAL_MS = 60_000
    const MODE_STORAGE_KEY = 'vercel-token-pass:display-mode'

    const EN = {
      'pill.loading': 'loading…',
      'pill.noKey': 'not configured',
      'pill.unavailable': 'unavailable',
      'pill.noPass': 'not subscribed',
      'pill.unknown': 'unknown',
      'pill.monthCompact': 'month {pct}',
      'pill.windowCompact': '5h {pct}',
      'pill.monthly': 'this month {pct} left',
      'pill.window': '5h {pct} left',
      'panel.title': 'Vercel Token Pass',
      'panel.monthly': 'Monthly allowance',
      'panel.monthlyLeft': '{pct} left',
      'panel.window': '5-hour window',
      'panel.windowLeft': '{pct} left',
      'panel.windowInactive': 'No active 5-hour window.',
      'panel.windowStarted': 'Window started {date}',
      'panel.used': '{pct} used',
      'panel.pool': 'Subscription ledger {remaining} / {granted}',
      'panel.reset': 'Resets {date}',
      'panel.credits': 'AI Gateway credits',
      'panel.gatewayUsed': 'AI Gateway lifetime used',
      'panel.updated': 'Updated {time}',
      'panel.refresh': 'Refresh',
      'panel.refreshing': 'Refreshing…',
      'panel.close': 'Close',
      'panel.loading': 'Reading Token Pass usage…',
      'panel.noPass': 'No active Token Pass subscription.',
      'panel.noKey': 'No {ref} credential is configured. Add it in Models settings.',
      'panel.error': 'Could not read Token Pass usage: {message}',
      'panel.stale': 'Showing the last successful reading. {message}',
      'panel.unknownRemaining': 'AI Gateway could not read the remaining allowance.',
      'panel.unknownError': 'Unknown error',
      'panel.display': 'Display',
      'panel.modeCompact': 'Compact',
      'panel.modeFull': 'Full',
      'error.owner': 'Owner access is required.',
      'error.unauthorized': 'AI Gateway rejected the credential (401). Check the credential value.',
      'error.forbidden': 'AI Gateway refused the request (403).',
      'error.rate-limited': 'AI Gateway rate limited the request (429). Try again shortly.',
      'error.timeout': 'AI Gateway did not answer in time.',
      'error.network': 'Could not reach AI Gateway.',
      'error.invalid-response': 'AI Gateway returned an unrecognized response.',
      'error.upstream': 'AI Gateway returned an error: {message}',
      'meter.monthly': 'Monthly allowance: {pct} left',
      'meter.window': '5-hour window: {pct} left',
    }

    const ZH = {
      'pill.loading': '读取中…',
      'pill.noKey': '未配置',
      'pill.unavailable': '不可用',
      'pill.noPass': '未订阅',
      'pill.unknown': '未知',
      'pill.monthCompact': '月 {pct}',
      'pill.windowCompact': '5h {pct}',
      'pill.monthly': '本月剩余 {pct}',
      'pill.window': '5 小时剩余 {pct}',
      'panel.title': 'Vercel Token Pass 额度',
      'panel.monthly': '月度额度',
      'panel.monthlyLeft': '剩余 {pct}',
      'panel.window': '5 小时窗口',
      'panel.windowLeft': '剩余 {pct}',
      'panel.windowInactive': '当前没有活动的 5 小时窗口。',
      'panel.windowStarted': '窗口开始于 {date}',
      'panel.used': '已用 {pct}',
      'panel.pool': '订阅额度池 {remaining} / {granted}',
      'panel.reset': '{date} 重置',
      'panel.credits': 'AI Gateway 余额',
      'panel.gatewayUsed': 'AI Gateway 累计使用',
      'panel.updated': '更新于 {time}',
      'panel.refresh': '刷新',
      'panel.refreshing': '刷新中…',
      'panel.close': '关闭',
      'panel.loading': '正在读取 Token Pass 额度…',
      'panel.noPass': '当前没有生效的 Token Pass 订阅。',
      'panel.noKey': '未找到 {ref} 凭据。请在“模型”设置中添加。',
      'panel.error': '读取 Token Pass 额度失败：{message}',
      'panel.stale': '正在显示上次成功读取的数据。{message}',
      'panel.unknownRemaining': 'AI Gateway 暂时无法读取剩余额度。',
      'panel.unknownError': '未知错误',
      'panel.display': '显示方式',
      'panel.modeCompact': '简洁',
      'panel.modeFull': '完整',
      'error.owner': '需要所有者权限。',
      'error.unauthorized': 'AI Gateway 拒绝了凭据 (401)。请检查凭据值。',
      'error.forbidden': 'AI Gateway 拒绝了请求 (403)。',
      'error.rate-limited': 'AI Gateway 请求过于频繁 (429)，请稍后再试。',
      'error.timeout': 'AI Gateway 未在规定时间内响应。',
      'error.network': '无法连接 AI Gateway。',
      'error.invalid-response': 'AI Gateway 返回了无法识别的响应。',
      'error.upstream': 'AI Gateway 返回错误：{message}',
      'meter.monthly': '月度额度：剩余 {pct}',
      'meter.window': '5 小时窗口：剩余 {pct}',
    }

    const CSS = `
      .vtp-root {
        display: inline-flex;
        min-width: 0;
        max-width: 100%;
        font-size: calc(var(--dsh-content-font-size-secondary, 13px) - 1px);
        line-height: calc(20px + var(--dsh-content-font-delta-secondary, 0px));
      }
      .vtp-trigger {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        box-sizing: border-box;
        max-width: 100%;
        padding: 1px 8px;
        border: none;
        border-radius: var(--dsw-radius-sm);
        background: transparent;
        color: var(--dsw-alias-label-secondary);
        font: inherit;
        font-variant-numeric: tabular-nums;
        line-height: inherit;
        white-space: nowrap;
        cursor: pointer;
      }
      .vtp-trigger[aria-expanded='true'] {
        background: var(--dsw-alias-interactive-bg-hover);
        color: var(--dsw-alias-label-secondary);
      }
      @media (hover: hover) {
        .vtp-trigger:hover {
          background: var(--dsw-alias-interactive-bg-hover);
          color: var(--dsw-alias-label-secondary);
        }
      }
      .vtp-trigger:focus-visible,
      .vtp-action:focus-visible,
      .vtp-icon-button:focus-visible,
      .vtp-mode:focus-visible {
        outline: 2px solid var(--dsw-alias-brand-primary);
        outline-offset: 1px;
      }
      .vtp-vercel {
        width: 14px;
        height: 12px;
        flex: none;
      }
      .vtp-name {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        font-weight: 500;
      }
      .vtp-reading {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        color: var(--dsw-alias-label-primary);
      }
      .vtp-trigger[data-tone='warn'] .vtp-reading,
      .vtp-trigger[data-tone='warn'] .vtp-vercel {
        color: var(--dsw-alias-state-warn-label);
      }
      .vtp-trigger[data-tone='error'] .vtp-reading,
      .vtp-trigger[data-tone='error'] .vtp-vercel {
        color: var(--dsw-alias-state-error-primary);
      }
      .vtp-sep {
        margin: 0 6px;
        color: var(--dsw-alias-label-secondary);
      }
      .vtp-window {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        color: var(--dsw-alias-label-secondary);
      }
      .vtp-dot {
        width: 6px;
        height: 6px;
        flex: none;
        border-radius: 50%;
        background: var(--dsw-alias-state-warn-primary);
      }
      .vtp-panel {
        position: fixed;
        z-index: 1100;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        gap: 12px;
        max-height: calc(100dvh - 16px);
        overflow-x: hidden;
        overflow-y: auto;
        padding: 14px;
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: var(--dsw-radius-lg);
        background: var(--dsw-alias-bg-layer-3);
        box-shadow: 0 8px 24px var(--dsw-alias-border-l1);
        color: var(--dsw-alias-label-primary);
        font-size: 12px;
        line-height: 18px;
      }
      .vtp-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .vtp-mode-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .vtp-mode-group {
        display: inline-flex;
        flex: none;
        gap: 2px;
        padding: 1px;
        border: 1px solid var(--dsw-alias-border-l2);
        border-radius: var(--dsw-radius-sm);
      }
      .vtp-mode {
        appearance: none;
        border: none;
        border-radius: calc(var(--dsw-radius-sm) - 2px);
        background: transparent;
        color: var(--dsw-alias-label-secondary);
        font: inherit;
        font-size: 11px;
        line-height: 16px;
        padding: 2px 8px;
        cursor: pointer;
      }
      .vtp-mode[aria-pressed='true'] {
        background: var(--dsw-alias-interactive-bg-hover);
        color: var(--dsw-alias-label-primary);
        font-weight: 500;
      }
      @media (hover: hover) {
        .vtp-mode:hover:not([aria-pressed='true']) {
          color: var(--dsw-alias-label-primary);
        }
      }
      .vtp-title {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 13px;
        font-weight: 600;
      }
      .vtp-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex: none;
      }
      .vtp-action,
      .vtp-icon-button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        box-sizing: border-box;
        border: 1px solid var(--dsw-alias-border-l2);
        border-radius: var(--dsw-radius-sm);
        background: transparent;
        color: var(--dsw-alias-label-primary);
        font: inherit;
        line-height: 18px;
        cursor: pointer;
      }
      .vtp-action {
        padding: 3px 8px;
      }
      .vtp-icon-button {
        width: 28px;
        height: 28px;
        padding: 0;
      }
      @media (hover: hover) {
        .vtp-action:hover:not(:disabled),
        .vtp-icon-button:hover {
          background: var(--dsw-alias-interactive-bg-hover);
        }
      }
      .vtp-action:disabled {
        opacity: 0.5;
        cursor: default;
      }
      .vtp-action svg,
      .vtp-icon-button svg {
        width: 14px;
        height: 14px;
        flex: none;
      }
      .vtp-section {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .vtp-section-divided {
        padding-top: 10px;
        border-top: 1px solid var(--dsw-alias-border-l1);
      }
      .vtp-row {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 12px;
      }
      .vtp-label {
        color: var(--dsw-alias-label-secondary);
      }
      .vtp-value {
        flex: none;
        color: var(--dsw-alias-label-primary);
        font-variant-numeric: tabular-nums;
        font-weight: 500;
      }
      .vtp-bar {
        height: 6px;
        overflow: hidden;
        border-radius: 999px;
        background: var(--dsw-alias-border-l1);
      }
      .vtp-bar > span {
        display: block;
        height: 100%;
        border-radius: inherit;
        background: var(--dsw-alias-brand-primary);
      }
      .vtp-meta {
        color: var(--dsw-alias-label-secondary);
        font-size: 11px;
        line-height: 16px;
        font-variant-numeric: tabular-nums;
      }
      .vtp-notice {
        padding: 8px 10px;
        border-radius: 8px;
        background: var(--dsw-alias-bg-layer-1);
        color: var(--dsw-alias-label-secondary);
      }
      .vtp-notice-warn {
        color: var(--dsw-alias-state-warn-label);
      }
      .vtp-notice-error {
        color: var(--dsw-alias-state-error-primary);
      }
      .vtp-footer {
        color: var(--dsw-alias-label-secondary);
        font-size: 11px;
        line-height: 16px;
        font-variant-numeric: tabular-nums;
      }
      @media (max-width: 640px) {
        .vtp-root[data-mode='full'] .vtp-window,
        .vtp-root[data-mode='full'] .vtp-sep {
          display: none;
        }
      }
    `

    /** @param {number} value @returns {number} clamped percentage. */
    function clampPercent(value) {
      return Math.max(0, Math.min(100, value))
    }

    /** @param {number} value @returns {string} percentage with at most two decimals. */
    function formatPercent(value) {
      if (!Number.isFinite(value)) return '—'
      return `${Number(clampPercent(value).toFixed(2))}%`
    }

    /** @param {number} value @returns {string} USD amount without hiding very small readings. */
    function formatMoney(value) {
      if (!Number.isFinite(value)) return '—'
      const magnitude = Math.abs(value)
      if (magnitude !== 0 && magnitude < 0.01) return `$${value.toFixed(4)}`
      return `$${value.toFixed(2)}`
    }

    /** @param {string | null} value @param {Intl.DateTimeFormatOptions} options @returns {string | null} */
    function formatTimestamp(value, options) {
      if (typeof value !== 'string' || value === '') return null
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return null
      const locale = typeof document !== 'undefined' && typeof document.documentElement.lang === 'string'
        && document.documentElement.lang !== ''
        ? document.documentElement.lang
        : undefined
      try {
        return new Intl.DateTimeFormat(locale, options).format(date)
      } catch {
        return date.toLocaleString()
      }
    }

    /** @param {string | null} value @returns {string | null} */
    function formatReset(value) {
      const date = typeof value === 'string' && value !== '' ? new Date(value) : null
      if (date === null || Number.isNaN(date.getTime())) return null
      const sameYear = date.getFullYear() === new Date().getFullYear()
      return formatTimestamp(value, {
        ...(sameYear ? {} : { year: 'numeric' }),
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    }

    /** @param {number | null} value @returns {string | null} */
    function formatUpdated(value) {
      if (!Number.isFinite(value)) return null
      return formatTimestamp(new Date(value).toISOString(), {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    }

    /** @param {object | null} tokenPass @returns {{ left: number, used: number } | null} */
    function monthlyProgress(tokenPass) {
      if (tokenPass === null || typeof tokenPass.granted !== 'number' || typeof tokenPass.remaining !== 'number') {
        return null
      }
      if (!(tokenPass.granted > 0)) return null
      // Keep a tiny nonzero use from rounding up to a misleading 100% left.
      const left = Math.floor(clampPercent((tokenPass.remaining / tokenPass.granted) * 100) * 100) / 100
      return { left, used: Math.round((100 - left) * 100) / 100 }
    }

    /** @param {object | null} quotaWindow @returns {{ left: number, used: number } | null} */
    function windowProgress(quotaWindow) {
      if (quotaWindow === null || typeof quotaWindow.limit !== 'number' || typeof quotaWindow.used !== 'number') {
        return null
      }
      if (!(quotaWindow.limit > 0)) return null
      const left = Math.floor(clampPercent(100 - (quotaWindow.used / quotaWindow.limit) * 100) * 100) / 100
      return { left, used: Math.round((100 - left) * 100) / 100 }
    }

    /** @param {string[]} parts @returns {string} */
    function joinParts(parts) {
      return parts.filter((part) => typeof part === 'string' && part !== '').join(' · ')
    }

    /**
     * @param {{ code?: string, message?: string, credentialRef?: string } | null} error - failed status.
     * @param {Function} t - locale translator.
     * @returns {string} localized, actionable failure text.
     */
    function describeError(error, t) {
      if (error === null || typeof error !== 'object') return t('panel.unknownError')
      switch (error.code) {
        case 'missing-credential':
          return t('panel.noKey', { ref: error.credentialRef || CREDENTIAL_REF })
        case 'owner-required':
          return t('error.owner')
        case 'unauthorized':
          return t('error.unauthorized')
        case 'forbidden':
          return t('error.forbidden')
        case 'rate-limited':
          return t('error.rate-limited')
        case 'timeout':
          return t('error.timeout')
        case 'network':
          return t('error.network')
        case 'invalid-response':
          return t('error.invalid-response')
        case 'upstream':
          return t('error.upstream', { message: error.message || t('panel.unknownError') })
        default:
          return t('panel.error', { message: error.message || t('panel.unknownError') })
      }
    }

    /** @returns {'compact' | 'full'} the persisted dock reading mode. */
    function readStoredDisplayMode() {
      try {
        const stored = typeof window !== 'undefined'
          ? window.localStorage.getItem(MODE_STORAGE_KEY)
          : null
        return stored === 'full' ? 'full' : 'compact'
      } catch {
        return 'compact'
      }
    }

    /** @returns {object} the small Vercel mark used by the dock entry. */
    function VercelLogo() {
      return h('svg', {
        className: 'vtp-vercel',
        viewBox: '0 0 76 65',
        fill: 'none',
        'aria-hidden': true,
        focusable: 'false',
      }, h('path', {
        d: 'M37.5274 0L75.0548 65H0L37.5274 0Z',
        fill: 'currentColor',
      }))
    }

    /** @returns {object} a small refresh glyph. */
    function RefreshIcon() {
      return h('svg', { viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true, focusable: 'false' },
        h('path', {
          d: 'M13 8a5 5 0 1 1-1.46-3.54',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
        }),
        h('path', {
          d: 'M13 3v3h-3',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }))
    }

    /** @returns {object} a small close glyph. */
    function CloseIcon() {
      return h('svg', { viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true, focusable: 'false' },
        h('path', {
          d: 'M4 4l8 8M12 4l-8 8',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
        }))
    }

    /**
     * @param {object} props - slot-owned props; `t` comes from the registered locale namespace.
     * @returns {object} the composer dock entry.
     */
    function TokenPassWidget({ t }) {
      const [state, setState] = useState({
        data: null,
        error: null,
        loading: true,
        refreshing: false,
        fetchedAt: null,
        stale: false,
      })
      const [open, setOpen] = useState(false)
      const [position, setPosition] = useState(null)
      const [displayMode, setDisplayMode] = useState(readStoredDisplayMode)
      const triggerRef = useRef(null)
      const panelRef = useRef(null)
      const inflightRef = useRef(null)
      const mountedRef = useRef(true)
      const panelFocusedRef = useRef(false)
      const panelId = useId()

      useEffect(() => {
        mountedRef.current = true
        return () => {
          mountedRef.current = false
        }
      }, [])

      useEffect(() => {
        try {
          if (typeof window !== 'undefined') {
            window.localStorage.setItem(MODE_STORAGE_KEY, displayMode)
          }
        } catch {
          // A browser that refuses storage still keeps the in-memory choice.
        }
      }, [displayMode])

      const load = useCallback(async (force) => {
        if (inflightRef.current !== null) return
        setState((previous) => ({
          ...previous,
          loading: previous.data === null,
          refreshing: previous.data !== null,
        }))
        const run = (async () => {
          try {
            const response = await fetch(`${STATUS_PATH}${force === true ? '?refresh=1' : ''}`, {
              method: 'GET',
              credentials: 'same-origin',
              cache: 'no-store',
              headers: { Accept: 'application/json' },
            })
            let body = null
            try {
              body = await response.json()
            } catch {
              body = null
            }
            if (!response.ok || body === null || typeof body !== 'object' || body.ok !== true) {
              const remoteError = body !== null && typeof body === 'object'
                && body.error !== null && typeof body.error === 'object'
                ? body.error
                : null
              const error = new Error(
                remoteError !== null && typeof remoteError.message === 'string' && remoteError.message !== ''
                  ? remoteError.message
                  : `HTTP ${response.status}`,
              )
              error.code = remoteError !== null && typeof remoteError.code === 'string'
                ? remoteError.code
                : 'unknown'
              error.credentialRef = remoteError !== null && typeof remoteError.credentialRef === 'string'
                ? remoteError.credentialRef
                : undefined
              throw error
            }
            if (!mountedRef.current) return
            setState({
              data: body.data ?? null,
              error: null,
              loading: false,
              refreshing: false,
              fetchedAt: typeof body.fetchedAt === 'number' ? body.fetchedAt : Date.now(),
              stale: false,
            })
          } catch (error) {
            if (!mountedRef.current) return
            const message = error instanceof Error && typeof error.message === 'string' && error.message !== ''
              ? error.message
              : 'Request failed'
            const code = error instanceof Error && typeof error.code === 'string' ? error.code : 'network'
            const credentialRef = error instanceof Error && typeof error.credentialRef === 'string'
              ? error.credentialRef
              : undefined
            setState((previous) => ({
              ...previous,
              loading: false,
              refreshing: false,
              error: { code, message, credentialRef },
              stale: previous.data !== null,
            }))
          } finally {
            inflightRef.current = null
          }
        })()
        inflightRef.current = run
        await run
      }, [])

      useEffect(() => {
        void load(false)
        const interval = setInterval(() => {
          if (typeof document === 'undefined' || document.visibilityState === 'visible') void load(false)
        }, POLL_INTERVAL_MS)
        const onVisibility = () => {
          if (typeof document !== 'undefined' && document.visibilityState === 'visible') void load(false)
        }
        const onFocus = () => {
          void load(false)
        }
        if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)
        if (typeof window !== 'undefined') window.addEventListener('focus', onFocus)
        return () => {
          clearInterval(interval)
          if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
          if (typeof window !== 'undefined') window.removeEventListener('focus', onFocus)
        }
      }, [load])

      useEffect(() => {
        if (!open) {
          setPosition(null)
          return undefined
        }
        const measure = () => {
          const element = triggerRef.current
          if (element === null || typeof window === 'undefined') return
          const rect = element.getBoundingClientRect()
          const margin = 8
          const viewportWidth = window.innerWidth
          const viewportHeight = window.innerHeight
          const width = Math.min(360, Math.max(0, viewportWidth - margin * 2))
          const left = Math.min(
            Math.max(8, rect.left + rect.width / 2 - width / 2),
            Math.max(8, viewportWidth - width - margin),
          )
          const spaceAbove = rect.top - margin * 2
          const spaceBelow = viewportHeight - rect.bottom - margin * 2
          const placeBelow = spaceBelow > spaceAbove
          const available = Math.max(0, placeBelow ? spaceBelow : spaceAbove)
          setPosition({
            left,
            width,
            maxHeight: Math.max(100, Math.min(420, viewportHeight - margin * 2, available)),
            ...(placeBelow
              ? { top: rect.bottom + margin }
              : { bottom: viewportHeight - rect.top + margin }),
          })
        }
        measure()
        window.addEventListener('resize', measure)
        window.addEventListener('scroll', measure, true)
        return () => {
          window.removeEventListener('resize', measure)
          window.removeEventListener('scroll', measure, true)
        }
      }, [open])

      useEffect(() => {
        if (!open) return undefined
        const onOutside = (event) => {
          const target = event.target
          if (triggerRef.current !== null && triggerRef.current.contains(target)) return
          if (panelRef.current !== null && panelRef.current.contains(target)) return
          setOpen(false)
        }
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          setOpen(false)
          if (triggerRef.current !== null) triggerRef.current.focus()
        }
        document.addEventListener('pointerdown', onOutside, true)
        document.addEventListener('click', onOutside, true)
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('pointerdown', onOutside, true)
          document.removeEventListener('click', onOutside, true)
          document.removeEventListener('keydown', onKeyDown)
        }
      }, [open])

      useEffect(() => {
        if (!open) {
          panelFocusedRef.current = false
          return undefined
        }
        if (panelFocusedRef.current || position === null) return undefined
        const panel = panelRef.current
        if (panel === null) return undefined
        panelFocusedRef.current = true
        try {
          panel.focus({ preventScroll: true })
        } catch {
          panel.focus()
        }
        return undefined
      }, [open, position])

      const data = state.data
      const tokenPass = data !== null && typeof data === 'object' && data.tokenPass !== null
        && typeof data.tokenPass === 'object'
        ? data.tokenPass
        : null
      const monthly = monthlyProgress(tokenPass)
      const tokenWindow = tokenPass !== null && tokenPass.window !== null && typeof tokenPass.window === 'object'
        ? tokenPass.window
        : null
      const windowMeter = windowProgress(tokenWindow)

      let reading = t('pill.unknown')
      let tone = 'normal'
      let busy = state.loading || state.refreshing
      const monthlySummary = tokenPass !== null && monthly !== null
        ? t('pill.monthly', { pct: formatPercent(monthly.left) })
        : null
      const windowSummary = windowMeter !== null
        ? t('pill.window', { pct: formatPercent(windowMeter.left) })
        : null
      const monthCompact = monthly !== null
        ? t('pill.monthCompact', { pct: formatPercent(monthly.left) })
        : null
      const windowCompact = windowMeter !== null
        ? t('pill.windowCompact', { pct: formatPercent(windowMeter.left) })
        : null

      if (state.loading && data === null) {
        reading = t('pill.loading')
        tone = 'muted'
      } else if (state.error !== null && data === null) {
        reading = state.error.code === 'missing-credential' ? t('pill.noKey') : t('pill.unavailable')
        tone = state.error.code === 'missing-credential' ? 'warn' : 'error'
      } else if (data !== null && tokenPass === null) {
        reading = t('pill.noPass')
        tone = 'muted'
      } else if (tokenPass !== null && monthly !== null) {
        reading = displayMode === 'full'
          ? monthlySummary
          : monthCompact
      } else if (tokenPass !== null && typeof tokenPass.remaining === 'number') {
        reading = formatMoney(tokenPass.remaining)
      } else if (tokenPass !== null) {
        reading = t('pill.unknown')
        tone = 'warn'
      } else if (state.error !== null) {
        reading = t('pill.unavailable')
        tone = 'error'
      }

      if (tone === 'normal') {
        const lowMeters = [monthly, windowMeter].filter((meter) => meter !== null)
        if (lowMeters.some((meter) => meter.left <= 0)) tone = 'error'
        else if (lowMeters.some((meter) => meter.left < 10)) tone = 'warn'
      }

      const windowText = displayMode === 'full' ? windowSummary : windowCompact
      const showName = displayMode === 'full' || monthly === null
      const ariaLabel = joinParts([
        'Token Pass',
        monthlySummary ?? reading,
        windowSummary,
        state.stale ? t('panel.stale', { message: describeError(state.error, t) }) : null,
      ])

      const togglePanel = () => {
        setOpen((value) => !value)
      }

      const refresh = () => {
        void load(true)
      }

      const closePanel = () => {
        setOpen(false)
        if (triggerRef.current !== null) triggerRef.current.focus()
      }

      let body = null
      if (data === null) {
        if (state.loading) {
          body = h('div', { className: 'vtp-notice' }, t('panel.loading'))
        } else if (state.error !== null) {
          const warning = state.error.code === 'missing-credential' || state.error.code === 'rate-limited'
          body = h('div', {
            className: `vtp-notice ${warning ? 'vtp-notice-warn' : 'vtp-notice-error'}`,
          }, describeError(state.error, t))
        } else {
          body = h('div', { className: 'vtp-notice' }, t('panel.loading'))
        }
      } else {
        const sections = []
        if (state.stale && state.error !== null) {
          sections.push(h('div', {
            key: 'stale',
            className: 'vtp-notice vtp-notice-warn',
          }, t('panel.stale', { message: describeError(state.error, t) })))
        }
        if (tokenPass === null) {
          sections.push(h('div', { key: 'no-pass', className: 'vtp-notice' }, t('panel.noPass')))
        } else {
          const monthlyParts = []
          if (monthly !== null) monthlyParts.push(t('panel.used', { pct: formatPercent(monthly.used) }))
          if (typeof tokenPass.granted === 'number' && typeof tokenPass.remaining === 'number') {
            monthlyParts.push(t('panel.pool', {
              remaining: formatMoney(tokenPass.remaining),
              granted: formatMoney(tokenPass.granted),
            }))
          }
          const monthlyReset = formatReset(tokenPass.resetsAt)
          if (monthlyReset !== null) monthlyParts.push(t('panel.reset', { date: monthlyReset }))
          if (monthly === null && tokenPass.remaining === null) {
            monthlyParts.push(t('panel.unknownRemaining'))
          }
          const monthlyValue = monthly !== null
            ? t('panel.monthlyLeft', { pct: formatPercent(monthly.left) })
            : typeof tokenPass.remaining === 'number'
              ? formatMoney(tokenPass.remaining)
              : '—'
          sections.push(h('section', { key: 'monthly', className: 'vtp-section' },
            h('div', { className: 'vtp-row' },
              h('span', { className: 'vtp-label' }, t('panel.monthly')),
              h('span', { className: 'vtp-value' }, monthlyValue)),
            monthly !== null
              ? h('div', {
                className: 'vtp-bar',
                role: 'progressbar',
                'aria-label': t('meter.monthly', { pct: formatPercent(monthly.left) }),
                'aria-valuemin': 0,
                'aria-valuemax': 100,
                'aria-valuenow': Math.round(monthly.left),
              }, h('span', { style: { width: `${monthly.left}%` } }))
              : null,
            monthlyParts.length > 0
              ? h('div', { className: 'vtp-meta' }, joinParts(monthlyParts))
              : null))

          if (tokenWindow !== null) {
            const windowParts = []
            if (windowMeter !== null) windowParts.push(t('panel.used', { pct: formatPercent(windowMeter.used) }))
            const windowStarted = formatReset(tokenWindow.startedAt)
            if (windowStarted !== null) windowParts.push(t('panel.windowStarted', { date: windowStarted }))
            const windowReset = formatReset(tokenWindow.resetsAt)
            if (windowReset !== null) windowParts.push(t('panel.reset', { date: windowReset }))
            if (windowMeter === null) windowParts.push(t('panel.windowInactive'))
            sections.push(h('section', { key: 'window', className: 'vtp-section' },
              h('div', { className: 'vtp-row' },
                h('span', { className: 'vtp-label' }, t('panel.window')),
                h('span', { className: 'vtp-value' },
                  windowMeter !== null
                    ? t('panel.windowLeft', { pct: formatPercent(windowMeter.left) })
                    : typeof tokenWindow.used === 'number'
                      ? formatMoney(tokenWindow.used)
                      : '—')),
              windowMeter !== null
                ? h('div', {
                  className: 'vtp-bar',
                  role: 'progressbar',
                  'aria-label': t('meter.window', { pct: formatPercent(windowMeter.left) }),
                  'aria-valuemin': 0,
                  'aria-valuemax': 100,
                  'aria-valuenow': Math.round(windowMeter.left),
                }, h('span', { style: { width: `${windowMeter.left}%` } }))
                : null,
              windowParts.length > 0
                ? h('div', { className: 'vtp-meta' }, joinParts(windowParts))
                : null))
          } else {
            sections.push(h('section', { key: 'window', className: 'vtp-section' },
              h('div', { className: 'vtp-row' },
                h('span', { className: 'vtp-label' }, t('panel.window')),
                h('span', { className: 'vtp-value' }, '—')),
              h('div', { className: 'vtp-meta' }, t('panel.windowInactive'))))
          }
        }
        if (typeof data.balance === 'number' || typeof data.totalUsed === 'number') {
          const creditRows = []
          if (typeof data.balance === 'number') {
            creditRows.push(h('div', { key: 'balance', className: 'vtp-row' },
              h('span', { className: 'vtp-label' }, t('panel.credits')),
              h('span', { className: 'vtp-value' }, formatMoney(data.balance))))
          }
          if (typeof data.totalUsed === 'number') {
            creditRows.push(h('div', { key: 'used', className: 'vtp-row' },
              h('span', { className: 'vtp-label' }, t('panel.gatewayUsed')),
              h('span', { className: 'vtp-value' }, formatMoney(data.totalUsed))))
          }
          sections.push(h('section', {
            key: 'credits',
            className: 'vtp-section vtp-section-divided',
          }, creditRows))
        }
        const updated = formatUpdated(state.fetchedAt)
        if (updated !== null) {
          sections.push(h('div', { key: 'updated', className: 'vtp-footer' },
            t('panel.updated', { time: updated })))
        }
        body = sections
      }

      const modeRow = h('div', { className: 'vtp-mode-row' },
        h('span', { className: 'vtp-label' }, t('panel.display')),
        h('div', {
          className: 'vtp-mode-group',
          role: 'group',
          'aria-label': t('panel.display'),
        },
        h('button', {
          type: 'button',
          className: 'vtp-mode',
          'aria-pressed': displayMode === 'compact',
          onClick: () => setDisplayMode('compact'),
        }, t('panel.modeCompact')),
        h('button', {
          type: 'button',
          className: 'vtp-mode',
          'aria-pressed': displayMode === 'full',
          onClick: () => setDisplayMode('full'),
        }, t('panel.modeFull'))))

      const panel = open && position !== null && typeof document !== 'undefined'
        ? createPortal(
          h('div', {
            ref: panelRef,
            id: panelId,
            className: 'vtp-panel',
            role: 'dialog',
            'aria-label': t('panel.title'),
            tabIndex: -1,
            style: {
              left: `${position.left}px`,
              width: `${position.width}px`,
              maxHeight: `${position.maxHeight}px`,
              ...(position.top !== undefined
                ? { top: `${position.top}px` }
                : { bottom: `${position.bottom}px` }),
            },
          },
          h('div', { className: 'vtp-head' },
            h('div', { className: 'vtp-title' }, t('panel.title')),
            h('div', { className: 'vtp-actions' },
              h('button', {
                type: 'button',
                className: 'vtp-action',
                onClick: refresh,
                disabled: busy,
                'aria-label': t('panel.refresh'),
              },
              h(RefreshIcon),
              busy ? t('panel.refreshing') : t('panel.refresh')),
              h('button', {
                type: 'button',
                className: 'vtp-icon-button',
                onClick: closePanel,
                'aria-label': t('panel.close'),
              }, h(CloseIcon)))),
          modeRow,
          body),
          document.body,
        )
        : null

      return h(React.Fragment, null,
        h('style', null, CSS),
        h('span', { className: 'vtp-root', 'data-mode': displayMode },
          h('button', {
            ref: triggerRef,
            type: 'button',
            className: 'vtp-trigger',
            'data-tone': tone,
            'aria-haspopup': 'dialog',
            'aria-expanded': open,
            'aria-controls': open ? panelId : undefined,
            'aria-label': ariaLabel,
            'aria-busy': busy,
            onClick: togglePanel,
          },
          h(VercelLogo),
          showName
            ? h('span', { className: 'vtp-name' }, 'Token Pass')
            : null,
          h('span', { className: 'vtp-reading' }, reading),
          windowText !== null
            ? h(React.Fragment, null,
              h('span', { className: 'vtp-sep', 'aria-hidden': true }, '·'),
              h('span', { className: 'vtp-window' }, windowText))
            : null,
          state.stale
            ? h('span', { className: 'vtp-dot', 'aria-hidden': true })
            : null),
          panel))
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { en: EN, zh: ZH }), 'vercel-token-pass: locale')
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'vercel-token-pass',
          order: 5,
          locale: NS,
        }, TokenPassWidget))
      },
    }
  },
})
