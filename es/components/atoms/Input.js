// @ts-check
import { Shadow } from '../../../../event-driven-web-components-prototypes/src/Shadow.js'
import { escapeHTML } from '../../../../event-driven-web-components-prototypes/src/helpers/Helpers.js'

/* global CustomEvent */
/* global self */
/* global Environment */

export default class Input extends Shadow() {
  constructor (options = {}, ...args) {
    super({ importMetaUrl: import.meta.url, tabindex: 'no-tabindex-style', ...options }, ...args)

    const wormholeUrl = 'https://wormhole.app/'
    let wormholeOpened = false

    this.sendEventListener = async (event, input) => {
      let replyToTextObj = null
      if (this.replyToSection.innerHTML) replyToTextObj = await this.chatMessageEl.textObj
      this.dispatchEvent(new CustomEvent('chat-add', {
        detail: {
          input: input || event.composedPath()[0],
          replyToTextObj
        },
        bubbles: true,
        cancelable: true,
        composed: true
      }))
      if (this.replyToSection.innerHTML) this.clearReplyToSection()
      this.textarea.style.height = 'auto'
    }

    this.inputEventListener = event => {
      this.textarea.style.height = 'auto'
      const emValue = this.textarea.scrollHeight / parseFloat(self.getComputedStyle(this.textarea).fontSize)
      this.textarea.style.height = `max(3em, ${emValue}em)`
    }

    this.keyupEventListener = event => {
      if ((!this.isTouchScreen() || !this.isMobile) && event.key === 'Enter' && event.shiftKey === false) {
        this.textarea.value = this.textarea.value.substring(0, this.textarea.value.length - 1) // cut the last character of enter = \n off
        return this.sendEventListener(undefined, this.textarea)
      }
      if (event.key === 'Escape') return this.textarea.blur()
    }

    this.buttonClickEventListener = event => {
      switch (event.composedPath().find(node => (node.tagName === 'WCT-BUTTON' || node.tagName === 'WCT-ICON-MDX') && node.hasAttribute('id')).getAttribute('id')) {
        case 'send':
          this.sendEventListener(undefined, this.textarea)
          break
        case 'jitsi':
          this.dispatchEvent(new CustomEvent('jitsi-dialog-show-event', {
            detail: {
              command: 'show-modal'
            },
            bubbles: true,
            cancelable: true,
            composed: true
          }))
          break
      }
      event.target.blur()
    }

    this.fileUploadClickEventListener = event => {
      if (this.textarea.value && !this.uploadDialog.textarea.value) this.uploadDialog.textarea.value = this.textarea.value
      this.uploadDialog.show('show-modal')
    }

    this.chatInputUploadEventListener = event => {
      const result = this.uploadFiles(event.detail.files, event.detail.encrypt, event.detail.pause, event.detail.text, event.detail.send, event.detail.callback, event.detail.webtorrentTrackers, event.detail.ipfsTrackers)
      if (typeof event.detail.resolve === 'function') event.detail.resolve(result)
    }

    this.chatInputUploadNextEventListener = event => {
      if (event.detail?.target === this.uploadDialog) this.resetUploadDialog(event.detail.open === undefined ? true : event.detail.open)
    }

    this.emojiClickedEventListener = event => {
      this.textarea.focus()
      this.textarea.setRangeText(
        event.detail?.clickedEmoji || '',
        this.textarea.selectionStart,
        this.textarea.selectionEnd,
        'end'
      )
    }

    // past wormhole url
    const wormholeUrls = []
    this.focusEventListener = async event => {
      clearTimeout(blurTimeoutId)
      this.classList.add('focus')
      this.textarea.classList.add('hover')
      if (wormholeOpened) {
        try {
          const clipboardContents = await navigator.clipboard.read()
          for (const item of clipboardContents) {
            for (const mimeType of item.types) {
              if (mimeType === 'text/plain') {
                const blob = await item.getType('text/plain')
                const text = await blob.text()
                if (text.includes(wormholeUrl) && !wormholeUrls.includes(text)) {
                  this.textarea.setRangeText(
                    (this.textarea.value ? ' ' : '') + text,
                    this.textarea.selectionStart,
                    this.textarea.selectionEnd,
                    'end'
                  )
                  wormholeUrls.push(text)
                }
              }
            }
          }
        } catch (error) {
          console.warn(error)
        }
        wormholeOpened = false
      }
    }

    // this should fix smartphone issue, where blur triggers before the send button click is registered
    let blurTimeoutId
    this.blurEventListener = async event => {
      clearTimeout(blurTimeoutId)
      blurTimeoutId = setTimeout(() => {
        this.classList.remove('focus')
        this.textarea.classList.remove('hover')
      }, 50)
    }

    this.jitsiVideoStartedEventListener = event => {
      this.jitsiButton.setAttribute('custom-notification', '')
      this.dispatchEvent(new CustomEvent('chat-add', {
        detail: {
          type: 'jitsi-video-started',
          iframeSrc: event.detail.iframeSrc
        },
        bubbles: true,
        cancelable: true,
        composed: true
      }))
    }
    this.jitsiVideoStoppedEventListener = event => {
      this.jitsiButton.removeAttribute('custom-notification')
      this.dispatchEvent(new CustomEvent('chat-add', {
        detail: {
          type: 'jitsi-video-stopped',
          iframeSrc: event.detail.iframeSrc
        },
        bubbles: true,
        cancelable: true,
        composed: true
      }))
    }

    this.replyToMessageEventListener = event => {
      this.fetchModules([{
        // @ts-ignore
        path: `${this.importMetaUrl}../../components/molecules/message/Message.js?${Environment?.version || ''}`,
        name: 'chat-m-message'
      },
      {
        // @ts-ignore
        path: `${this.importMetaUrl}../../../../web-components-toolbox/src/es/components/atoms/menuIcon/MenuIcon.js?${Environment?.version || ''}`,
        name: 'wct-menu-icon'
      }]).then(() => {
        if (event.detail.textObj.encrypted) {
          new Promise(resolve => this.dispatchEvent(new CustomEvent('yjs-get-active-room-default-key', {
            detail: {
              resolve
            },
            bubbles: true,
            cancelable: true,
            composed: true
          }))).then(keyContainer => {
            this.beforeReplyDefaultKeyEpoch = keyContainer?.key?.epoch || ''
            this.dispatchEvent(new CustomEvent('yjs-set-active-room-default-key', {
              detail: {
                epoch: event.detail.textObj.encrypted.key.epoch
              },
              bubbles: true,
              cancelable: true,
              composed: true
            }))
          })
        } else {
          this.beforeReplyDefaultKeyEpoch = undefined
        }
        this.replyToSection.innerHTML = /* html */`
          <div id="reply-controls">
            <h4>Reply to:</h4>
            <wct-menu-icon id="reply-close" no-aria class="open" namespace="menu-icon-close-" no-click></wct-menu-icon>
          </div>
          <chat-m-message timestamp="${event.detail.messageClone.getAttribute('timestamp')}"${event.detail.textObj.isSelf ? ' self' : ''} no-dialog>
            <template>${escapeHTML(JSON.stringify(event.detail.textObj))}</template>
          </chat-m-message>
        `
        this.replyClose.addEventListener('click', event => this.clearReplyToSection(), { once: true })
        this.chatMessageEl.addEventListener('click', event => this.dispatchEvent(new CustomEvent('chat-scroll', {
          detail: {
            scrollEl: this.chatMessageEl.getAttribute('timestamp')
          },
          bubbles: true,
          cancelable: true,
          composed: true
        })))
        this.replyToSection.scroll(0, 0)
        this.textarea.focus()
      })
    }

    this.usersEventListener = event => {
      if (event.detail.selfUser?.uid) {
        this.uidResolve(event.detail.selfUser.uid)
        this.globalEventTarget.removeEventListener('yjs-users', this.usersEventListener)
      }
    }

    this.clickEventListener = event => {
      if (event.composedPath()[0].href === wormholeUrl) {
        wormholeOpened = true
        this.uploadDialog.close()
      }
    }

    this.dragoverEventListener = event => event.preventDefault()

    this.dropEventListener = event => {
      if (!this.uploadDialog.dropEventListener(event)) return
      if (this.textarea.value && !this.uploadDialog.textarea.value) this.uploadDialog.textarea.value = this.textarea.value
      this.uploadDialog.show('show-modal')
    }

    this.pasteEventListener = event => {
      if (!this.uploadDialog.pasteEventListener(event)) return
      if (this.textarea.value && !this.uploadDialog.textarea.value) this.uploadDialog.textarea.value = this.textarea.value
      this.uploadDialog.show('show-modal')
    }

    /** @type {(any)=>void} */
    this.uidResolve = map => map
    /** @type {Promise<string>} */
    this.uid = new Promise(resolve => (this.uidResolve = resolve))

    /** @type {(any)=>void} */
    this.roomResolve = map => map
    /** @type {Promise<{ locationHref: string, room: Promise<string> & {done: boolean} }>} */
    this.roomPromise = new Promise(resolve => (this.roomResolve = resolve))
  }

  connectedCallback () {
    if (this.shouldRenderCSS()) this.renderCSS()
    if (this.shouldRenderHTML()) this.renderHTML()
    this.buttons.forEach(button => button.addEventListener('click', this.buttonClickEventListener))
    this.fileUpload.addEventListener('click', this.fileUploadClickEventListener)
    this.root.addEventListener('keyup', this.keyupEventListener)
    this.textarea.addEventListener('input', this.inputEventListener)
    this.addEventListener('chat-input-upload', this.chatInputUploadEventListener)
    this.addEventListener('chat-input-upload-next', this.chatInputUploadNextEventListener)
    this.addEventListener('emoji-clicked', this.emojiClickedEventListener)
    this.textarea.addEventListener('focus', this.focusEventListener)
    this.textarea.addEventListener('blur', this.blurEventListener)
    this.globalEventTarget.addEventListener('jitsi-video-started', this.jitsiVideoStartedEventListener)
    this.globalEventTarget.addEventListener('jitsi-video-stopped', this.jitsiVideoStoppedEventListener)
    this.globalEventTarget.addEventListener('reply-to-message', this.replyToMessageEventListener)
    this.globalEventTarget.addEventListener('yjs-users', this.usersEventListener)
    this.addEventListener('click', this.clickEventListener)
    this.addEventListener('dragover', this.dragoverEventListener)
    this.addEventListener('drop', this.dropEventListener)
    this.addEventListener('paste', this.pasteEventListener)
    if (this.isConnected) this.connectedCallbackOnce()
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
    // @ts-ignore
    this.connectedCallbackOnce = () => {}
  }

  disconnectedCallback () {
    this.buttons.forEach(button => button.removeEventListener('click', this.buttonClickEventListener))
    this.fileUpload.removeEventListener('click', this.fileUploadClickEventListener)
    this.root.removeEventListener('keyup', this.keyupEventListener)
    this.textarea.removeEventListener('input', this.inputEventListener)
    this.removeEventListener('chat-input-upload', this.chatInputUploadEventListener)
    this.removeEventListener('chat-input-upload-next', this.chatInputUploadNextEventListener)
    this.removeEventListener('emoji-clicked', this.emojiClickedEventListener)
    this.textarea.removeEventListener('focus', this.focusEventListener)
    this.textarea.removeEventListener('blur', this.blurEventListener)
    this.globalEventTarget.removeEventListener('jitsi-video-started', this.jitsiVideoStartedEventListener)
    this.globalEventTarget.removeEventListener('jitsi-video-stopped', this.jitsiVideoStoppedEventListener)
    this.globalEventTarget.removeEventListener('reply-to-message', this.replyToMessageEventListener)
    this.globalEventTarget.removeEventListener('yjs-users', this.usersEventListener)
    this.removeEventListener('click', this.clickEventListener)
    this.removeEventListener('dragover', this.dragoverEventListener)
    this.removeEventListener('drop', this.dropEventListener)
    this.removeEventListener('paste', this.pasteEventListener)
  }

  /**
   * Evaluates if a render of CSS is necessary
   *
   * @return {boolean}
   */
  shouldRenderCSS () {
    return !this.root.querySelector(`${this.cssSelector} > style[_css]`)
  }

  /**
   * Evaluates if a render of HTML is necessary
   *
   * @return {boolean}
   */
  shouldRenderHTML () {
    return !this.textarea
  }

  /**
   * Renders the CSS
   *
   * @return {Promise<void>}
   */
  renderCSS () {
    this.css = /* css */`
      :host {
        width: 100%;
      }
      :host > div {
        --button-primary-width: 100%;
        --button-primary-height: 100%;
        --button-primary-font-size: max(16px, 1em);
        --button-primary-font-size-mobile: 1em;
        --color-hover: var(--color-yellow);
        display: flex;
        width: 100%;
        position: relative;
      }
      :host > div > #inline-buttons {
        --padding: 0.25em;
        position: absolute;
        left: 0;
        bottom: 0;
        z-index: 101;
        display: flex;
        flex-direction: column;
        align-items: left;
        gap: 0.25em;
        padding: var(--padding);
      }
      :host > div > * {
        flex-grow: 0; 
      }
      :host > div > textarea {
        flex-grow: 100;        
        font-size: max(16px, 1em); /* 16px ios mobile focus zoom fix */
        transition: height 0.3s ease-out;
        resize: none;
        padding-left: 2.5em;
        padding-bottom: 1em;
        min-height: 4.365em;
        max-height: 50dvh;
        overflow-y: auto;
        outline: none;
        border-radius: 0;
        scrollbar-color: var(--color) var(--background-color);
        scrollbar-width: thin;
        field-sizing: content; /*Coming soon: https://toot.cafe/@seaotta/111812940330557783*/
      }
      :host > div > wct-button {
        min-height: 100%;
      }
      :host > div > wct-button, :host > div > wct-icon-mdx {
        cursor: pointer;
        word-break: break-all;
        padding-right: 0.5em;
        
      }
      :host > div > wct-button:last-child, :host > div > wct-icon-mdx:last-child {
        padding-right: 0;
      }
      :host > div > wct-button:first-of-type {
        --button-primary-border-radius: 0 var(--border-radius) var(--border-radius) 0;
      }
      :host > div > wct-icon-mdx {
        align-self: center;
        display: flex;
      }
      :host > div > textarea ~ wct-icon-mdx {
        transition: var(--transition);
      }
      :host(:focus) > div > textarea:hover ~ wct-icon-mdx,
      :host(:focus) > div > textarea:has(~ wct-button:hover) ~ wct-icon-mdx,
      :host(:focus) > div > textarea:has(~ wct-button:focus) ~ wct-icon-mdx,
      :host(:focus) > div > #inline-buttons:hover ~ textarea ~ wct-icon-mdx {
        width: 0;
        padding: 0;
        opacity: 0;
        transition: var(--transition);
      }
      :host(:focus) > div > textarea:hover ~ wct-button,
      :host(:focus) > div > textarea ~ wct-button:hover,
      :host(:focus) > div > #inline-buttons:hover ~ textarea ~ wct-button {
        padding: 0;
      }
      :host > section {
        max-height: 15dvh;
        overflow-y: auto;
        scrollbar-color: var(--color) var(--background-color);
        scrollbar-width: thin;
        mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 1) 90%, rgba(0, 0, 0, 0) 100%);
      }
      :host > section chat-m-message {
        cursor: pointer;
      }
      :host > section chat-m-message::part(li) {
        width: 100%;
        margin: 0;
        border-radius: var(--border-radius) var(--border-radius) 0 0;
      }
      :host > section > #reply-controls {
        --h4-margin: 0;
        --menu-icon-close-background-color-hover: var(--color-secondary);
        --menu-icon-close-background-color: var(--color);
        display: flex;
        justify-content: space-between;
        align-items: center;
        position: sticky;
        top: 0;
        background-color: var(--background-color);
        mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 1) 80%, rgba(0, 0, 0, 0) 100%);
        z-index: 1;
      }
      /* width */
      ::-webkit-scrollbar {
        width: 5px;
      }
      /* Track */
      ::-webkit-scrollbar-track {
        background: #f1f1f1; 
      }
      /* Handle */
      ::-webkit-scrollbar-thumb {
        background: #888; 
      }
      /* Handle on hover */
      ::-webkit-scrollbar-thumb:hover {
        background: #555; 
      }
      @media only screen and (max-width: _max-width_) {
        :host > div > textarea {
          min-height: 3.8em;
        }
        :host(:where(:focus, .focus)) > div > textarea:where(:hover, .hover) ~ wct-icon-mdx {
          width: 0;
          padding: 0;
          opacity: 0;
          transition: var(--transition);
        }
        :host(:where(:focus, .focus)) > div > textarea:where(:hover, .hover) ~ wct-button {
          padding: 0;
        }
      }
    `
    return this.fetchTemplate()
  }

  /**
   * fetches the template
   */
  fetchTemplate () {
    /** @type {import("../../../../event-driven-web-components-prototypes/src/Shadow.js").fetchCSSParams[]} */
    const styles = [
      {
        path: `${this.importMetaUrl}../../../../web-components-toolbox/src/css/reset.css`, // no variables for this reason no namespace
        namespace: false
      },
      {
        path: `${this.importMetaUrl}../../../../web-components-toolbox/src/css/style.css`, // apply namespace and fallback to allow overwriting on deeper level
        namespaceFallback: true
      }
    ]
    return this.fetchCSS(styles)
  }

  /**
  * renders the html
  *
  * @return {Promise<void>}
  */
  renderHTML () {
    this.html = /* html */`
      <section id="reply-to"></section>
      <div>
        <div id="inline-buttons">
          <emoji-button></emoji-button>
          <chat-a-key-status checkbox></chat-a-key-status>
        </div>
        <textarea enterkeyhint="enter" placeholder="type your message..." rows="2"></textarea>
        <wct-button id=send title=send namespace="button-primary-" click-no-toggle-active>
          <wct-icon-mdx title=send icon-url="../../../../../../img/icons/send-2.svg" size="1.5em" no-hover></wct-icon-mdx>
        </wct-button>
        <wct-icon-mdx id=wormhole title="Upload your files..." icon-url="../../../../../../img/icons/file-upload.svg" size="3em"></wct-icon-mdx>
        <wct-icon-mdx id=jitsi title="Open voice call conversation" icon-url="../../../../../../img/icons/video.svg" size="3em"></wct-icon-mdx>
      </div>
      <chat-m-upload-dialog
        namespace="dialog-top-slide-in-"
        encryption-checked
        not-pause-checked
        ${// @ts-ignore
          Environment?.ipfsGateways[0] ? `ipfs-trackers="${escapeHTML(Environment.ipfsGateways[0].origin || '')}"` : ''}
        ${// @ts-ignore
          Environment?.trackers[0] ? `webtorrent-trackers="${escapeHTML(Environment.trackers[0] || '')}"` : ''}
      ></chat-m-upload-dialog>
    `
    return this.fetchModules([
      {
        // @ts-ignore
        path: `${this.importMetaUrl}../../../../web-components-toolbox/src/es/components/atoms/button/Button.js?${Environment?.version || ''}`,
        name: 'wct-button'
      },
      {
        // @ts-ignore
        path: `${this.importMetaUrl}./emojis/EmojiButton.js?${Environment?.version || ''}`,
        name: 'emoji-button'
      },
      {
        // @ts-ignore
        path: `${this.importMetaUrl}../../../../web-components-toolbox/src/es/components/atoms/iconMdx/IconMdx.js?${Environment?.version || ''}`,
        name: 'wct-icon-mdx'
      },
      {
        // @ts-ignore
        path: `${this.importMetaUrl}./keyStatus/KeyStatus.js?${Environment?.version || ''}`,
        name: 'chat-a-key-status'
      },
      {
        // @ts-ignore
        path: `${this.importMetaUrl}../molecules/dialogs/UploadDialog.js?${Environment?.version || ''}`,
        name: 'chat-m-upload-dialog'
      }
    ])
  }

  isTouchScreen () {
    // @ts-ignore
    return ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || (navigator.msMaxTouchPoints > 0)
  }

  clearReplyToSection () {
    this.replyToSection.innerHTML = ''
    if (this.beforeReplyDefaultKeyEpoch !== undefined) {
      this.dispatchEvent(new CustomEvent('yjs-set-active-room-default-key', {
        detail: {
          epoch: this.beforeReplyDefaultKeyEpoch
        },
        bubbles: true,
        cancelable: true,
        composed: true
      }))
    }
  }

  async uploadFiles (files, encrypt = true, pause = false, text = '', send = true, callback = (status, detail) => {}, webtorrentTrackers = [], ipfsTrackers = []) {
    if (!files?.length) return
    const uid = await this.uid
    const room = await (await this.roomPromise).room
    /** @type {(File|{error: boolean, message: string}|any)[]} */
    if (!Array.isArray(files)) files = Array.from(files)
    let keyEpoch = null
    let iv = null
    const seedingDoneFunctions = []
    const keyContainer = encrypt === true
      ? await new Promise(resolve => this.dispatchEvent(new CustomEvent('yjs-get-active-room-default-key', {
        detail: {
          resolve
        },
        bubbles: true,
        cancelable: true,
        composed: true
      })))
      : typeof encrypt === 'string'
        ? await new Promise(resolve => this.dispatchEvent(new CustomEvent('yjs-get-key', {
          detail: {
            resolve,
            epoch: encrypt
          },
          bubbles: true,
          cancelable: true,
          composed: true
        })))
        : null
    callback('accepted', {}) // eslint-disable-line
    if (keyContainer) {
      callback('encrypting', {}) // eslint-disable-line
      iv = self.crypto.getRandomValues(new Uint8Array(16))
      files = await Promise.all(Array.from(files).map(async file => {
        const { encrypted } = await new Promise(resolve => this.dispatchEvent(new CustomEvent('yjs-encrypt', {
          detail: {
            resolve,
            text: file.stream(),
            key: keyContainer,
            iv
          },
          bubbles: true,
          cancelable: true,
          composed: true
        })))
        if (encrypted.error) return { error: true, message: encrypted.error }
        keyEpoch = encrypted.key.epoch
        iv = encrypted.iv
        const { encrypted: encryptedFileName } = await new Promise(resolve => this.dispatchEvent(new CustomEvent('yjs-encrypt', {
          detail: {
            resolve,
            text: file.name,
            key: keyContainer,
            iv
          },
          bubbles: true,
          cancelable: true,
          composed: true
        })))
        // temporarily save the stream to OPFS to later feed the encryptedFile to webtorrent, since that does not accept ReadableStream from browser and OPFS lets us avoid using memory by blob in runtime
        let root, tempName, handle, writable
        try {
          root = await navigator.storage.getDirectory()
          tempName = `${self.crypto.randomUUID()}-${file.name}.enc'`
          handle = await root.getFileHandle(tempName, { create: true })
          writable = await handle.createWritable()
        } catch (error) {
          // no OPFS, e.g. Safari Private Browsing: webtorrent's store needs it too, so say it instead of hanging
          return { error: true, message: `file sharing needs browser storage (OPFS), not available here (private browsing?): ${error}` }
        }
        try {
          await encrypted.text.pipeTo(writable)
        } catch (error) {
          await writable.close()
          await root.removeEntry(tempName)
          return { error: true, message: error }
        }
        seedingDoneFunctions.push(() => root.removeEntry(tempName))
        return new File(
          [await handle.getFile()],
          encryptedFileName.error
            ? file.name
            // can not have a dash in the filename, since this would interrupt with IPFS path
            : `${Input.encodeFileName(encryptedFileName.text)}${file.name.match(/\.[^.]+$/)?.[0]}`,
          {
            type: file.type,
            lastModified: file.lastModified
          }
        )
      }))
    }
    let error
    if (files.some(file => {
      error = file.message
      return file.error
    })) {
      this.textarea.value += ` ${error}`
      this.textarea.focus()
      seedingDoneFunctions.forEach(func => func())
      callback('error-encryption', { error }) // eslint-disable-line
      return
    }
    callback('encryption-done', {}) // eslint-disable-line
    callback('webtorrent-seed', {}) // eslint-disable-line
    return new Promise(resolve => this.dispatchEvent(new CustomEvent('webtorrent-seed', {
      detail: {
        uid,
        room,
        input: files,
        webtorrentTrackers,
        resolve
      },
      bubbles: true,
      cancelable: true,
      composed: true
    }))).then(({ torrent }) => {
      callback('webtorrent-seed-done', { torrent }) // eslint-disable-line
      if (pause) this.dispatchEvent(new CustomEvent('webtorrent-pause', {
        detail: {
          pause,
          torrent
        },
        bubbles: true,
        cancelable: true,
        composed: true
      }))
      // webtorrent copies the input files into its store after the torrent is ready (client.seed: torrent.load) and emits 'seed' when finished
      // torrent.done is no help here: seed sets skipVerify, which marks all pieces as verified (done) before the store has the data
      const torrentLoaded = new Promise(resolve => ['seed', 'error', 'close'].forEach(name => torrent.once(name, resolve)))
      callback('ipfs-seed', {}) // eslint-disable-line
      let resolveIpfsGateway = result => result
      // resolve gets called once an ipfs gateway accepted the upload
      const ipfsGatewayPromise = new Promise(resolve => (resolveIpfsGateway = resolve))
      // remove the encrypted temp files only when both are done reading them: the ipfs add (after the early cid, resolveCid) and the webtorrent store load
      Promise.all([torrentLoaded, ipfsGatewayPromise]).then(() => seedingDoneFunctions.forEach(func => func()))
      ipfsGatewayPromise.then(({ cid, error }) => callback(error ? 'error' : pause ? 'torrent-paused' : 'ipfs-seed-done', { torrent, cid })) // eslint-disable-line
      return new Promise(resolve => this.dispatchEvent(new CustomEvent('ipfs-seed', {
        detail: {
          torrent,
          noUpload: pause,
          gateways: ipfsTrackers,
          input: files,
          resolveCid: resolve,
          dispatchCid: false,
          resolve: resolveIpfsGateway,
          dispatch: true
        },
        bubbles: true,
        cancelable: true,
        composed: true
      }))).then(({ cid }) => torrentLoaded.then(() => [torrent, cid])) // send the message (it renders the own view) only once the store has the data: the view reads the files at once and resets (destroys) the torrent on a read error
    }).then(([torrent, cid]) => {
      callback(pause ? 'torrent-paused' : 'ipfs-cid-done', { torrent, cid }) // eslint-disable-line
      if (text.includes(this.textarea.value)) this.textarea.value = ''
      const reduceToLink = (propName) => (acc, curr) => {
        try {
          new URL(curr)
          return `${acc}&${propName}=${encodeURIComponent(curr)}`
        } catch (error) {
          return acc
        }
      }
      this.textarea.value += `${torrent.magnetURI}${cid ? `&cid=${cid}` : ''}${ipfsTrackers.reduce(reduceToLink('tri'), '')}${keyEpoch ? `&key-epoch=${encodeURIComponent(keyEpoch)}` : ''}${iv ? `&iv=${encodeURIComponent(iv)}` : ''} ${text}`
      const result = this.textarea.value
      if (send) {
        this.sendEventListener(undefined, this.textarea)
      } else {
        this.textarea.focus()
      }
      return result
    })
  }

  // a modern implementation would be: return new TextEncoder().encode(name).toBase64({ alphabet: 'base64url', omitPadding: true })
  static encodeFileName(name) {
    try {
      let binary = ''
      for (const byte of new TextEncoder().encode(name)) binary += String.fromCharCode(byte);
      return btoa(binary)
        .replaceAll('+', '-')
        .replaceAll('/', '_')
        .replace(/=+$/, '')
    } catch (error) {
      return name
    }
  }

  get isMobile () {
    return self.matchMedia(`(max-width: ${this.mobileBreakpoint})`).matches
  }

  get textarea () {
    return this.root.querySelector('textarea')
  }

  get buttons () {
    return this.root.querySelectorAll(':host > div > wct-button, :host > div > wct-icon-mdx:not(#wormhole)')
  }

  get fileUpload () {
    return this.root.querySelector(':host > div > wct-icon-mdx#wormhole')
  }

  get uploadDialog () {
    return this.root.querySelector(':host > chat-m-upload-dialog')
  }

  resetUploadDialog (open = false) {
    if (this.uploadDialog) {
      const checked = this.uploadDialog.encryptionCheckbox.checked
      const notPauseChecked = this.uploadDialog.notPauseCheckbox.checked
      const webtorrentTrackers = encodeURIComponent(this.uploadDialog.webtorrentTrackers.inputField.value)
      const ipfsTrackers = encodeURIComponent(this.uploadDialog.ipfsTrackers.inputField.value)
      this.uploadDialog.remove()
      const div = document.createElement('div')
      div.innerHTML = /* html */`
        <chat-m-upload-dialog
          namespace="dialog-top-slide-in-"
          ${checked ? 'encryption-checked' : ''}
          ${notPauseChecked ? 'not-pause-checked' : ''}
          ${open ? 'open=show-modal' : ''}
          ${webtorrentTrackers ? `webtorrent-trackers="${escapeHTML(webtorrentTrackers)}"` : ''}
          ${ipfsTrackers ? `ipfs-trackers="${escapeHTML(ipfsTrackers)}"` : ''}
        ></chat-m-upload-dialog>
      `
      this.root.appendChild(div.children[0])
      return this.uploadDialog
    }
  }

  get jitsiButton () {
    return this.root.querySelector('#jitsi')
  }

  get replyToSection () {
    return this.root.querySelector('#reply-to')
  }

  get chatMessageEl () {
    return this.replyToSection.querySelector('chat-m-message')
  }

  get replyClose () {
    return this.root.querySelector('#reply-close')
  }

  get globalEventTarget () {
    // @ts-ignore
    return this._globalEventTarget || (this._globalEventTarget = self.Environment?.activeRoute || document.body)
  }
}
