import { createElement as h, Fragment, useSyncExternalStore } from 'react'
import { FishLogo, IconPanelLeftOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'

export const inject = ['slots', 'locale', 'layout']

export function apply(ctx) {
  const nativeWindows = document.documentElement.hasAttribute('data-windows-titlebar')
  const nativeMac = document.documentElement.dataset.platform === 'darwin'
  const listeners = new Set()
  let collapsed = true
  const sidebarState = {
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener) },
    getSnapshot: () => collapsed,
  }
  ctx.effect(() => ctx.locale.register('workbenchShell', {
    zh: { conversations: '对话', expand: '展开对话列表', collapse: '收起对话列表' },
    en: { conversations: 'Conversations', expand: 'Expand conversations', collapse: 'Collapse conversations' },
  }))
  const t = ctx.locale.bind('workbenchShell')

  ctx.effect(() => {
    document.body.setAttribute('data-workbench-shell', '1.11.4')
    if (nativeMac || nativeWindows) document.body.setAttribute('data-workbench-native', nativeWindows ? 'win32' : 'darwin')
    const frames = new Set(), titles = new Map(), wheelTargets = new Set()
    const stopPanelWheel = event => { event.stopPropagation() }
    const sync = () => {
      const app = ctx.layout.panelInfo.getSnapshot().activePanelId !== null
      const page = app ? 'app' : 'conversation'
      if (document.body.dataset.workbenchPage !== page) document.body.dataset.workbenchPage = page
      const frame = document.querySelector('[data-slot="sidebar"]')?.closest('[style*="grid-template-columns"]')
      if (frame) {
        frames.add(frame)
        // rc.2 has no public sidebar width setter. Project only the first grid
        // track into CSS, retaining the native preferred width and right tracks.
        // Never change the native inline template or toggle layout on routing.
        const columns = frame.style.gridTemplateColumns.replace(/^\d+(?:\.\d+)?px(?=\s)/, '56px')
        if (frame.style.getPropertyValue('--workbench-app-columns') !== columns) frame.style.setProperty('--workbench-app-columns', columns)
        if (!frame.hasAttribute('data-workbench-frame')) frame.setAttribute('data-workbench-frame', '')
        const first = frame.style.gridTemplateColumns.match(/^(\d+(?:\.\d+)?)px(?=\s)/)?.[1]
        const effective = app || frame.hasAttribute('data-sidebar-collapsed') ? '56px' : `${first ?? 280}px`
        if (frame.style.getPropertyValue('--workbench-effective-sidebar-width') !== effective) frame.style.setProperty('--workbench-effective-sidebar-width', effective)
        const next = frame.hasAttribute('data-sidebar-collapsed')
        if (next !== collapsed) { collapsed = next; for (const listener of listeners) listener() }
      }
      // Native tooltips are disabled in the expanded sidebar. Keep the original
      // accessible names available on this always-compact app rail.
      for (const button of document.querySelectorAll('[data-slot="sidebar"] button[class*="_panelRow"]')) {
        const label = button.getAttribute('aria-label')
        if (!label || (!titles.has(button) && button.hasAttribute('title'))) continue
        titles.set(button, label)
        if (button.title !== label) button.title = label
      }
      // rc.3 binds scrollHandoff wheel handling on _scrollArea (ancestor of _panelList).
      // Stop bubbling on _panelList without preventing default so the rail keeps native wheel scrolling.
      for (const panelList of document.querySelectorAll('[data-slot="sidebar"] [class*="_panelList"]')) {
        if (wheelTargets.has(panelList)) continue
        panelList.addEventListener('wheel', stopPanelWheel, { passive: true })
        wheelTargets.add(panelList)
      }
      for (const panelList of wheelTargets) {
        if (panelList.isConnected === false) {
          panelList.removeEventListener('wheel', stopPanelWheel)
          wheelTargets.delete(panelList)
        }
      }
    }
    sync()
    const unsubscribe = ctx.layout.panelInfo.subscribe(sync)
    const observer = new MutationObserver(sync)
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'data-sidebar-collapsed', 'aria-label'] })
    return () => {
      unsubscribe(); observer.disconnect(); listeners.clear()
      document.body.removeAttribute('data-workbench-page')
      document.body.removeAttribute('data-workbench-shell')
      if (nativeMac || nativeWindows) document.body.removeAttribute('data-workbench-native')
      for (const frame of frames) { frame.removeAttribute('data-workbench-frame'); frame.style.removeProperty('--workbench-app-columns'); frame.style.removeProperty('--workbench-effective-sidebar-width') }
      for (const [button, title] of titles) if (button.title === title) button.removeAttribute('title')
      for (const panelList of wheelTargets) panelList.removeEventListener('wheel', stopPanelWheel)
      wheelTargets.clear()
    }
  })

  function ConversationEntry({ renderSlot }) {
    const { activePanelId } = useSyncExternalStore(ctx.layout.panelInfo.subscribe, ctx.layout.panelInfo.getSnapshot)
    const closed = useSyncExternalStore(sidebarState.subscribe, sidebarState.getSnapshot)
    return h(Fragment, null,
      h(Tooltip, { label: t('conversations'), side: 'right' },
        h('button', { className: 'wbConversationEntry', type: 'button', 'aria-label': t('conversations'), 'aria-current': activePanelId === null ? 'page' : undefined, onClick: () => ctx.layout.selectPanel(null) }, renderSlot('workbench.brand.mark', { size: 30 }, { fallback: h(FishLogo, { size: 30 }) }))),
      activePanelId === null && !closed ? h('span', { className: 'wbConversationHeading' }, t('conversations')) : null,
      nativeMac && (activePanelId !== null || closed) ? h('div', { className: 'wbDesktopChrome', 'data-window-drag': '' },
        h(ConversationToggle, { fromApp: activePanelId !== null })) : null,
    )
  }
  function ConversationToggle({ fromApp = false } = {}) {
    const closed = useSyncExternalStore(sidebarState.subscribe, sidebarState.getSnapshot)
    const label = t(fromApp || closed ? 'expand' : 'collapse')
    return h(Tooltip, { label }, h('button', {
      type: 'button', className: 'wbConversationToggle', 'aria-label': label,
      'aria-expanded': !fromApp && !closed, onClick: () => {
        if (fromApp) { ctx.layout.selectPanel(null); if (closed) ctx.layout.toggleSidebar() }
        else ctx.layout.toggleSidebar()
      },
    }, h(IconPanelLeftOutlineRegular, { size: 16 })))
  }
  ctx.slots.inject('shell.overlay', () => ctx.slots.register({ name: 'shell.overlay', id: 'workbench.conversation-entry', locale: 'workbenchShell', children: { 'workbench.brand.mark': { kind: 'single', scope: 'root' } } }, ConversationEntry))
  // macOS already has a native top-strip toggle when expanded; our leading
  // control replaces the hidden native seat only while the rail is alone.
  if (!nativeMac) ctx.slots.inject('conversation.header.leading', () => ctx.slots.register({ name: 'conversation.header.leading', priority: -100, locale: 'workbenchShell' }, ConversationToggle))
}
