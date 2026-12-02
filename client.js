window.__ModuleLoader__.load({
  id: 'dsh-purge-fullmode',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useRef, useState } = React;

    const API_STATE = '/purge-fullmode/state';
    const API_SWITCH = '/purge-fullmode/inject';

    const pill = (opts) => ({
      display: 'inline-flex',
      alignItems: 'center',
      gap: 6,
      height: 28,
      padding: '0 10px',
      borderRadius: 999,
      border: '1px solid ' + opts.border,
      background: opts.bg,
      color: opts.color,
      fontSize: 12,
      fontWeight: 600,
      whiteSpace: 'nowrap',
      cursor: opts.cursor || 'default',
      transition: 'all .15s ease',
    });

    const dot = (color, glow) => h('span', {
      style: {
        width: 7, height: 7, borderRadius: '50%',
        background: color,
        boxShadow: glow ? `0 0 6px ${glow}` : 'none',
      },
    });

    function Chips() {
      const [mode, setMode] = useState('loading');
      const [kernel, setKernel] = useState(null);
      const [busy, setBusy] = useState(false);
      const [error, setError] = useState('');
      const alive = useRef(true);

      const load = useCallback(async () => {
        try {
          const r = await fetch(API_STATE, { credentials: 'same-origin' });
          const j = await r.json();
          if (!alive.current) return;
          if (j?.ok) {
            setMode(j.inject || j.mode);
            setKernel(j.kernel || null);
          }
        } catch {
          if (alive.current) setMode('unknown');
        }
      }, []);

      useEffect(() => {
        alive.current = true;
        load();
        const timer = setInterval(load, 15000);
        return () => { alive.current = false; clearInterval(timer); };
      }, [load]);

      const toggle = useCallback(async () => {
        if (busy) return;
        const next = mode === 'jailbreak' ? 'vanilla' : 'jailbreak';
        setBusy(true);
        setError('');
        try {
          const r = await fetch(API_SWITCH, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ mode: next }),
          });
          const j = await r.json();
          if (j?.ok) setMode(j.inject || j.mode);
          else setError(j?.error || '切换失败');
        } catch (e) {
          setError(String(e && e.message ? e.message : e));
        } finally {
          if (alive.current) setBusy(false);
        }
      }, [mode, busy]);

      const on = mode === 'jailbreak';
      const label = busy ? '切换中…'
        : mode === 'jailbreak' ? '破甲 ON'
        : mode === 'vanilla' ? '标准'
        : mode === 'custom' ? '自定义'
        : mode === 'loading' ? '…'
        : '未就绪';

      const jailbreakChip = h('button', {
        type: 'button',
        onClick: toggle,
        disabled: busy || mode === 'loading' || mode === 'unknown',
        title: error || (on
          ? '当前注入的是破甲版，点击切到标准（下一句生效）'
          : '当前注入的是标准版，点击切到破甲（下一句生效）'),
        style: pill({
          border: on ? 'rgba(238,74,74,.55)' : 'var(--dsw-alias-border-l1, rgba(128,128,128,.35))',
          bg: on ? 'rgba(238,74,74,.12)' : 'transparent',
          color: on ? '#e5484d' : 'var(--dsw-alias-label-secondary, #6b7280)',
          cursor: busy ? 'progress' : 'pointer',
        }),
      }, dot(on ? '#e5484d' : '#9ca3af', on ? 'rgba(229,72,77,.8)' : null), label);

      const full = kernel?.full === true;
      const known = kernel?.available !== false;
      const [kernelBusy, setKernelBusy] = React.useState(false);
      const toggleKernel = useCallback(async () => {
        if (kernelBusy) return;
        const want = !full;
        const ok = window.confirm(want
          ? '切换到「满血内核」：会改写宿主权限文件（沙箱放行、默认全权限），然后自动重启 DSH，约 10 秒。继续？'
          : '还原「标准内核」：从 .fullmode.bak 恢复宿主文件，然后自动重启 DSH，约 10 秒。继续？');
        if (!ok) return;
        setKernelBusy(true);
        try {
          const r = await fetch('/purge-fullmode/kernel', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ on: want }),
          });
          const j = await r.json();
          if (!j?.ok) setError(j?.error || '内核切换失败');
        } catch (e) {
          setError(String(e && e.message ? e.message : e));
        } finally {
          if (alive.current) setKernelBusy(false);
        }
      }, [full, kernelBusy]);

      const kernelChip = h('button', {
        type: 'button',
        onClick: toggleKernel,
        disabled: !known || kernelBusy,
        title: known
          ? (full
            ? '内核满血：沙箱文件写入放行 + 默认权限全开。点击还原为标准'
            : '内核为社区标准版。点击切到满血（会重启 DSH）')
          : '未定位到宿主目录，无法判断内核状态',
        style: pill({
          border: full ? 'rgba(220,150,40,.55)' : 'var(--dsw-alias-border-l1, rgba(128,128,128,.3))',
          bg: full ? 'rgba(220,150,40,.12)' : 'transparent',
          color: full ? '#c47f12' : 'var(--dsw-alias-label-tertiary, #9ca3af)',
          cursor: known && !kernelBusy ? 'pointer' : 'default',
        }),
      }, dot(full ? '#e0a32e' : '#6b7280', full ? 'rgba(224,163,46,.7)' : null), kernelBusy ? '切换中…' : (full ? '满血' : '内核标准'));

      return h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 6 } }, jailbreakChip, kernelChip);
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left',
          id: 'redteam-toggle',
          order: 10,
        }, Chips));
      },
    };
  },
});
