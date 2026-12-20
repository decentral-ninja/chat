// @ts-check
import Dialog from '../../../../../web-components-toolbox/src/es/components/molecules/dialog/Dialog.js'
import { escapeHTML } from '../../../../../event-driven-web-components-prototypes/src/helpers/Helpers.js'

/* global self */
/* global Environment */

/**
* @export
* @class Dialog
* https://developer.mozilla.org/en-US/docs/Web/HTML/Element/dialog
* @type {CustomElementConstructor}
*/
export default class JitsiDialog extends Dialog {
  constructor (options = {}, ...args) {
    super({ ...options }, ...args)

    const superShow = this.show
    this.show = command => {
      this.start()
      this.show = superShow
      return superShow(command)
    }

    const superShowEventListener = this.showEventListener
    this.showEventListener = event => {
      if (event.detail?.this?.hasAttribute('src') && JitsiDialog.isAllowedSrc(event.detail.this.getAttribute('src'))) {
        this.iframeSrc = event.detail?.this.getAttribute('src')
        this.link.setAttribute('href', this.iframeSrc)
        if (this.iframe && this.iframe.getAttribute('src') !== this.iframeSrc) this.iframe.setAttribute('src', this.iframeSrc)
        if (this.iframeWrapper && this.iframeWrapper.getAttribute('src') !== this.iframeSrc) this.iframeWrapper.setAttribute('src', this.iframeSrc)
      }
      return superShowEventListener(event)
    }

    this.startClickEventListener = event => this.start()
    this.stopClickEventListener = event => this.stop()
    this.linkClickEventListener = event => this.stop(false)

    /** @type {(any)=>void} */
    this.roomResolve = map => map
    /** @type {Promise<{ locationHref: string, room: Promise<string> & {done: boolean} }>} */
    this.roomPromise = new Promise(resolve => (this.roomResolve = resolve))
  }

  connectedCallback () {
    if (this.shouldRenderCustomHTML()) this.renderCustomHTML()
    const result = super.connectedCallback()
    if (this.isConnected) this.connectedCallbackOnce()
    this.startIcon.addEventListener('click', this.startClickEventListener)
    this.stopIcon.addEventListener('click', this.stopClickEventListener)
    this.link.addEventListener('click', this.linkClickEventListener)
    return result
  }

  connectedCallbackOnce () {
    this.dispatchEvent(new CustomEvent('yjs-get-room', {
      detail: {
        resolve: this.roomResolve
      },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
    this.connectedCallbackOnce = () => {}
  }

  disconnectedCallback () {
    super.disconnectedCallback()
    this.startIcon.removeEventListener('click', this.startClickEventListener)
    this.stopIcon.removeEventListener('click', this.stopClickEventListener)
    this.link.removeEventListener('click', this.linkClickEventListener)
    this.stop()
    this.close()
  }

  /**
     * evaluates if a render is necessary
     *
     * @return {boolean}
     */
  shouldRenderCustomHTML () {
    return !this.root.querySelector(this.cssSelector + ' > dialog')
  }

  /**
   * renders the css
   */
  renderCSS () {
    const result = super.renderCSS()
    this.setCss(/* css */`
      :host > dialog {
        --dialog-top-slide-in-a-text-decoration: underline;
        scrollbar-color: var(--color) var(--background-color);
        scrollbar-width: thin;
        transition: height 0.3s ease-out;
      }
      :host([started]) > dialog > wct-icon-mdx {
        display: none;
      }
      :host([started]) > dialog > #stop {
        display: block;
      }
      :host([stopped]) > dialog > wct-icon-mdx {
        display: none;
      }
      :host([stopped]) > dialog > #start {
        display: block;
      }
    `, undefined, false)
    return result
  }

  /**
   * Render HTML
   * @returns Promise<void>
   */
  renderCustomHTML () {
    this.html = /* html */`
      <dialog>
        <wct-menu-icon id="close" no-aria class="open sticky" namespace="menu-icon-close-" no-click background style="--outline-style-focus-visible: none;"></wct-menu-icon>
        <h4>Video conference:</h4>
        <p class=font-size-tiny>("click: Join in browser")</p>
        <wct-icon-mdx id="start" title="Restart voice call" icon-url="../../../../../../img/icons/video-plus.svg" size="3em"></wct-icon-mdx>
        <wct-icon-mdx id="stop" title="Stop voice call" icon-url="../../../../../../img/icons/video-off.svg" size="3em"></wct-icon-mdx>
        <a ${this.iframeSrc ? `href="${this.iframeSrc}"` : ''} target="_blank">If the video call does not work 100%, click this link!</a>
      </dialog>
    `
    // alternative: https://meet.mgrs.dev/
    this.roomPromise.then(async ({ locationHref, room }) => {
      this.root.querySelector('dialog').insertAdjacentHTML('beforeend', /* html */`
        <wct-iframe>
          <template>
            {
              "width": "${self.innerWidth}",
              "height": "${self.innerHeight}",
              "src": ${escapeHTML(JSON.stringify(this.iframeSrc || (this.iframeSrc = `${
                // @ts-ignore
                Environment?.jitsis?.[0] || 'https://meet.mgrs.dev'}/${await room}`)))},
              "frameborder": "0",
              "allow": "autoplay; display-capture; encrypted-media; picture-in-picture; web-share; clipboard-write; fullscreen; screen-wake-lock; microphone; camera; window-management;",
              "allowfullscreen": "",
              "referrerpolicy": "no-referrer-when-downgrade"
            }
          </template>
        </wct-iframe>
      `)
      this.link.setAttribute('href', this.iframeSrc)
    })
    return this.fetchModules([
      {
        // @ts-ignore
        path: `${this.importMetaUrl}../../atoms/menuIcon/MenuIcon.js?${Environment?.version || ''}`,
        name: 'wct-menu-icon'
      },
      {
        // @ts-ignore
        path: `${this.importMetaUrl}../../atoms/iframe/Iframe.js?${Environment?.version || ''}`,
        name: 'wct-iframe'
      }
    ])
  }

  start (dispatchEvent = true) {
    if (dispatchEvent) {
      this.dispatchEvent(new CustomEvent('jitsi-video-started', {
        detail: {
          iframe: this.iframe,
          iframeSrc: this.iframeSrc
        },
        bubbles: true,
        cancelable: true,
        composed: true
      }))
    }
    this.setAttribute('started', '')
    this.removeAttribute('stopped')
    if (this.dialog && this.iframeWrapper) this.dialog.appendChild(this.iframeWrapper) // wct-iframe exists only once the room is known
  }

  stop (dispatchEvent = true) {
    if (dispatchEvent) {
      this.dispatchEvent(new CustomEvent('jitsi-video-stopped', {
        detail: {
          iframe: this.iframe,
          iframeSrc: this.iframeSrc
        },
        bubbles: true,
        cancelable: true,
        composed: true
      }))
    }
    this.setAttribute('stopped', '')
    this.removeAttribute('started')
    if (this.iframeWrapper) this.iframeWrapper.remove()
  }

  static isAllowedSrc (src) {
    try {
      const url = new URL(src)
      return url.protocol.includes('http')
    } catch (error) {
      return false
    }
  }

  get iframeWrapper () {
    return this._iframeWrapper || (this._iframeWrapper = this.root.querySelector('wct-iframe'))
  }

  get iframe () {
    return this.iframeWrapper?.root.querySelector('iframe')
  }

  get startIcon () {
    return this.root.querySelector('#start')
  }

  get stopIcon () {
    return this.root.querySelector('#stop')
  }

  get link () {
    return this.root.querySelector('a')
  }
}
