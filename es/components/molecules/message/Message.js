// @ts-check
import { WebWorker } from '../../../../../event-driven-web-components-prototypes/src/WebWorker.js'
import { escapeHTML } from '../../../../../event-driven-web-components-prototypes/src/helpers/Helpers.js'
import { Intersection } from '../../../../../event-driven-web-components-prototypes/src/Intersection.js'

/* global Environment */
/* global location */
/* global self */

/**
 * textObj aka. Message container deleted
 @typedef {{
  isSelf?: boolean,
  nickname?: string,
  sendNotifications?: boolean,
  text?: string,
  includesMagnet?: boolean,
  timestamp?: number,
  uid?: string,
  updatedNickname?: string,
  replyTo?: {
    timestamp: number,
    uid: string
  },
  deleted: boolean,
  encrypted?: false | import('../../../../..//event-driven-web-components-prototypes/src/controllers/Crypto.js').ENCRYPTED & {
    key: {
      public: {name: string}
    }
  },
  decrypted?: boolean,
  type?: string,
  src?: string, // is iframeSrc
  id?: string, // share provider
  answered?: true,
  requested?: true,
  noDeleteAnimation?: false
 }} TextObjDeleted
*/

/**
 * Message is the visual representation from chat[textObj]
 * Data is fed through 1) templateTag 2) dynamically through getUpdatedTextObj
 *
 * @export
 * @class Message
 * @type {CustomElementConstructor}
 */
export default class Message extends WebWorker(Intersection()) {
  /** @type {Promise<import("../../controllers/Chat.js").TextObj | TextObjDeleted>} */
  #textObj
  /** @type {string} */
  #decryptedObjText

  constructor (options = {}, ...args) {
    super({ importMetaUrl: import.meta.url, tabindex: 'no-tabindex', intersectionObserverInit: {}, ...options }, ...args)

    this.clickEventListener = event => {
      if (this.dialog) {
        this.dialog.show('show-modal')
      } else {
        this.fetchModules([{
          // @ts-ignore
          path: `${this.importMetaUrl}../../molecules/dialogs/MessageDialog.js?${Environment?.version || ''}`,
          name: 'chat-m-message-dialog'
        }]).then(async () => {
          const textObj = await this.textObj
          this.html = /* html */`
            <chat-m-message-dialog
              namespace="dialog-top-slide-in-"
              open="show-modal"
              timestamp="${this.getAttribute('timestamp') || ''}"
              ${this.hasAttribute('self') ? 'self' : ''}
              type="${textObj.type
                ? escapeHTML(textObj.type)
                : textObj.encrypted
                  ? 'encrypted'
                  : 'default'
              }"
            ><template>${escapeHTML(JSON.stringify({...textObj, text: this.#decryptedObjText || textObj.text}))}</template></chat-m-message-dialog>
          `
          // @ts-ignore
          this.dialog.dialogPromise.then(async dialog => dialog.querySelector('h4').insertAdjacentHTML('afterend', /* html */`<chat-m-message update-on-intersection timestamp="${this.getAttribute('timestamp') || ''}" uid='${this.getAttribute('uid') || ''}'${this.hasAttribute('self') ? ' self' : ''}${this.textObj.hasError ? ' no-update' : ''} no-dialog show-reply-to next-show-reply-to="true" reply-to-max-height="30dvh">
            <template>${escapeHTML(JSON.stringify(textObj))}</template>
          </chat-m-message>`))
        })
      }
    }

    this.dblclickEventListener = event => this.clickEventListener(event)

    this.webtorrentLoadEventListener = async event => {
      // loading lazy by scrolling
      if (this.getAttribute('from-load-template-tag') === 'lazy') {
        // got enhanced with better overflow-anchor at molecules/Chat.js and scrollEventListener
        /* this.dispatchEvent(new CustomEvent('chat-scroll', {
          detail: {
            mainScroll: true,
            onLoad: true
          },
          bubbles: true,
          cancelable: true,
          composed: true
        })) */
      } else if (this.hasAttribute('scroll-target')) {
        this.dispatchEvent(new CustomEvent('chat-scroll-once', {
          detail: {
            scrollEl: (await this.textObj).timestamp
          },
          bubbles: true,
          cancelable: true,
          composed: true
        }))
      }
    }

    this.clickReplyToEventListener = async event => this.dispatchEvent(new CustomEvent('chat-scroll', {
      detail: {
        scrollEl: (await this.textObj).replyTo?.timestamp
      },
      bubbles: true,
      cancelable: true,
      composed: true
    }))

    this.chatRemoveEventListener = async event => {
      if (event.detail.textObj.timestamp === (await this.textObj).timestamp && event.detail.textObj.uid === (await this.textObj).uid) this.update()
    }

    this.keysEventListener = async event => {
      if (event.detail.error) return
      const textObjSync = await this.textObj
      if (!textObjSync.encrypted) return
      let keyContainersAreIdentical
      // yjs-new-key
      if (event.detail.newKey) {
        if (event.detail.newKey.key.epoch !== textObjSync.encrypted.key.epoch) return
        keyContainersAreIdentical = false
        this._keyContainer = Promise.resolve(event.detail.newKey)
      }
      // yjs-key-deleted
      if (Array.isArray(event.detail.deleted)) {
        // @ts-ignore
        if (event.detail.deleted.every(deletedKeyContainer => deletedKeyContainer.key.epoch !== textObjSync.encrypted.key.epoch)) return
        keyContainersAreIdentical = false
        this._keyContainer = Promise.resolve(undefined)
      }
      // yjs-received-key
      if (event.detail.decrypted) {
        if (event.detail.decrypted.key.epoch !== textObjSync.encrypted.key.epoch) return
        const oldKeyContainer = await this.keyContainer
        const newKeyContainer = event.detail.decrypted
        keyContainersAreIdentical = oldKeyContainer?.disabled === newKeyContainer?.disabled && oldKeyContainer?.public?.name === newKeyContainer?.public?.name && oldKeyContainer?.private?.name === newKeyContainer?.private?.name
        this._keyContainer = Promise.resolve(newKeyContainer)
      }
      this.keysEventNames?.forEach(name => this.globalEventTarget.removeEventListener(name, this.keysEventListener))
      this.keysEventNames = []
      this.update(keyContainersAreIdentical)
    }

    /** @type {(any)=>void} */
    this.roomResolve = map => map
    /** @type {Promise<{ locationHref: string, room: Promise<string> & {done: boolean} }>} */
    this.roomPromise = new Promise(resolve => (this.roomResolve = resolve))
  }

  connectedCallback () {
    super.connectedCallback()
    if (this.isConnected) this.connectedCallbackOnce()
    if (this.shouldRenderHTML() && this.shouldRenderCSS()) this.hidden = true
    if (this.shouldRenderCSS()) {
      this.renderCSS().then(() => {
        if (this.getAttribute('type') === 'default') this.hidden = false
      })
    }
    const updateReadyFunc = () => {
      this.hidden = false
      this.dispatchEvent(new CustomEvent('message-rendered', {
        detail: {
          message: this
        },
        bubbles: true,
        cancelable: true,
        composed: true
      }))
    }
    const htmlReadyFunc = () => {
      // request most recent synced state
      if (this.hasAttribute('update-on-connected-callback') && !this.hasAttribute('static')) {
        this.doOnIntersection = () => {
          this.update().then(updateReadyFunc)
          this.doOnIntersection = null
        }
        if (this.hasAttribute('intersecting')) this.doOnIntersection()
      } else {
        updateReadyFunc()
      }
    }
    if (this.shouldRenderHTML()) {
      this.renderHTML().then(() => {
        this.addEventListeners()
        updateReadyFunc()
      })
    } else {
      this.addEventListeners()
      htmlReadyFunc()
    }
  }

  connectedCallbackOnce () {
    try {
      const textObj = this.template ? JSON.parse(this.template.content.textContent) : null
      this.textObj = Promise.resolve(textObj)
      this.setAttribute('type', textObj.type
        ? textObj.type
        : textObj.encrypted
          ? 'encrypted'
          : 'default'
      )
      if (textObj.encrypted) this.setAttribute('encrypted', '')
    } catch (error) {
      // NOTE: this Error can be triggered by corrupt html. Expl.: <img src="" \"> which as object can be JSON stringified and parsed but at molecules/Chat.js breaks it after inserting the corrupt html string into the <template> tag
      // @ts-ignore
      this.textObj = Promise.resolve({
        isSelf: this.hasAttribute('self'),
        updatedNickname: 'Error',
        text: `Could not parse this message. ${this.hasAttribute('self') ? 'Please, delete the message and reenter it newly!' : 'The owner shall delete the message and reenter it newly!'}`,
        // @ts-ignore
        timestamp: Number(this.getAttribute('timestamp').replace(self.Environment?.timestampNamespace || 't_', '')),
        uid: this.getAttribute('uid')
      })
      // @ts-ignore
      this.textObj.hasError = true
      console.error('Could not parse message:', { message: this, error })
      this.setAttribute('type', 'error')
    }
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

  async addEventListeners () {
    if (this.openDialogIcon) {
      this.openDialogIcon.addEventListener('click', this.clickEventListener)
      if (this.li) this.li.addEventListener('dblclick', this.dblclickEventListener)
    }
    this.addEventListener('webtorrent-load', this.webtorrentLoadEventListener)
    if (this.replyToLi) this.replyToLi.addEventListener('click', this.clickReplyToEventListener)
    this.keysEventNames?.forEach(name => this.globalEventTarget.addEventListener(name, this.keysEventListener))
    this.chatRemoveEventName = `chat-remove-${(await this.textObj).timestamp || ''}`
    this.globalEventTarget.addEventListener(this.chatRemoveEventName, this.chatRemoveEventListener)
  }

  disconnectedCallback () {
    super.disconnectedCallback()
    this.removeEventListeners()
  }

  async removeEventListeners () {
    if (this.openDialogIcon) {
      this.openDialogIcon.removeEventListener('click', this.clickEventListener)
      if (this.li) this.li.removeEventListener('dblclick', this.dblclickEventListener)
    }
    this.removeEventListener('webtorrent-load', this.webtorrentLoadEventListener)
    if (this.replyToLi) this.replyToLi.removeEventListener('click', this.clickReplyToEventListener)
    this.keysEventNames?.forEach(name => this.globalEventTarget.removeEventListener(name, this.keysEventListener))
    if (this.chatRemoveEventName) this.globalEventTarget.removeEventListener(this.chatRemoveEventName, this.chatRemoveEventListener)
  }

  // inform molecules/chat that message is intersecting and can be used as scroll hook plus being saved to storage room
  intersectionCallback (entries, observer) {
    if (entries && entries[0]) { // all entries not only intersecting entries
      if (this.hasAttribute('intersection-event-name')) {
        this.dispatchEvent(new CustomEvent(this.getAttribute('intersection-event-name') || 'message-intersection', {
          detail: {
            scrollEl: `${this.getAttribute('timestamp')}`,
            entry: entries[0], // just grab the first in queue
            target: this
          },
          bubbles: true,
          cancelable: true,
          composed: true
        }))
      }
      if (this.areEntriesIntersecting(entries)) {
        this.setAttribute('intersecting', '')
        if (this.hidden) this.hidden = false
        if (this.doOnIntersection) this.doOnIntersection()
        if (this.hasAttribute('update-on-intersection')) this.update()
        return
      }
    }
    this.removeAttribute('intersecting')
  }

  /**
   * evaluates if a render is necessary
   *
   * @return {boolean}
   */
  shouldRenderCSS () {
    return !this.root.querySelector(`${this.cssSelector} > style[_css]`)
  }

  /**
   * evaluates if a render is necessary
   *
   * @return {boolean}
   */
  shouldRenderHTML () {
    return !this.li
  }

  /**
   * renders the css
   */
  renderCSS () {
    this.css = /* css */`
      :host li {
        display: flex;
        flex-direction: column;
        background-color: var(--message-li-background-color, var(--color-gray));
        color: var(--message-li-color, var(--color));
        box-shadow: ${this.getAttribute('box-shadow') || 'none'};
        border-radius: var(--border-radius);
        float: left;
        list-style: none;
        padding: var(--spacing);
        margin: 0.25em 0.1em 0.25em 0;
        width: ${this.getAttribute('width') || '80%'};
      }
      :host li:not([deleted]) {
        min-height: var(--chat-m-message-min-height, 5em); /* wct-load-template-tag requirement */
      }
      :host([deleted]) li, :host([copied]) li {
        text-decoration: line-through;
      }
      :host([self]) li {
        background-color: var(--message-li-self-background-color, var(--message-li-background-color, var(--color-green)));
        color: var(--message-li-self-color, var(--message-li-color, var(--color)));
        float: right;
      }
      :host li > div {
        display: flex;
        justify-content: space-between;
        gap: 0.25em;
      }
      :host li > div > div {
        max-width: 100%;
        max-width: calc(100% - 1.5em);
      }
      :host li > div > div:has(> chat-a-key-status) {
        flex: 1;
        display: flex;
        min-height: 3em;
        align-items: flex-end;
      }
      :host li > div > div > chat-a-nick-name {
        align-self: flex-start;
        max-width: calc(100% - 1.5em);
      }
      :host li > div > div > chat-a-key-status {
        --max-width: 30dvw;
        padding-bottom: var(--spacing);
        transform: translateX(-3px);
      }
      :host li > .user, :host li > .timestamp {
        flex-grow: 1;
        display: flex;
        align-items: end;
        color: var(--message-li-timestamp-color, gray);
        font-size: 0.8em;
      }
      :host li > span {
        word-break: break-word;
      }
      :host li > span.text {
        white-space: pre-line;
      }
      :host li > span.text > wct-button, :host li > span.text > wct-icon-mdx, :host li > span.text > chat-a-provider-name, :host li > span.text > chat-a-key-request-button {
        display: block;
      }
      :host(:not([self])):has(li > span.text > chat-a-key-request-message[unknown]) {
        display: none;
      }
      :host li > span.text > wct-button{
        --button-primary-background-color: var(--color-jitsi);
        --button-primary-border-color: var(--color-jitsi);
      }
      :host li > span.text > wct-icon-mdx, :host li > span.text > chat-a-provider-name {
        text-align: center;
        margin: 2em auto;
        cursor: auto;
      }
      :host li > span.text > chat-a-provider-name {
        margin: 1em auto;
        width: fit-content;
      }
      :host li > span.text > span.loading {
        font-style: italic;
      }
      :host li > .timestamp {
        font-size: 0.6em;
      }
      :host([part=reply-to-li]) li > span.text {
        display: block;
        max-height: ${this.getAttribute('reply-to-max-height') || '6em'};
        overflow-y: auto;
        scroll-behavior: smooth;
        scrollbar-color: var(--color) var(--background-color);
        scrollbar-width: thin;
      }
      :host *[part=reply-to-li] {
        display: block;
        cursor: pointer;
        float: none;
        margin-bottom: 1em;
        width: 100%;
      }
      :host *[part=reply-to-li] + * {
        clear: both;
      }
      :host *[part=reply-to-li][deleted] {
        cursor: auto;
      }
      :host li > span.text > #key-answer {
        align-items: end;
        display: flex;
        white-space: normal;
      }
      @media only screen and (max-width: _max-width_) {
        :host li > span.text > #key-answer {
          flex-direction: column;
        }
      }
    `
    return this.fetchTemplate()
  }

  /**
   * fetches the template
   */
  fetchTemplate () {
    /** @type {import("../../../../../event-driven-web-components-prototypes/src/Shadow.js").fetchCSSParams[]} */
    const styles = [
      {
        path: `${this.importMetaUrl}../../../../../web-components-toolbox/src/css/reset.css`, // no variables for this reason no namespace
        namespace: false
      },
      {
        path: `${this.importMetaUrl}../../../../../web-components-toolbox/src/css/style.css`, // apply namespace and fallback to allow overwriting on deeper level
        namespaceFallback: true
      }
    ]
    switch (this.getAttribute('namespace')) {
      case 'message-default-':
        return this.fetchCSS([{
          path: `${this.importMetaUrl}./default-/default-.css`, // apply namespace since it is specific and no fallback
          namespace: false
        }, ...styles], false)
      default:
        return this.fetchCSS(styles, false)
    }
  }

  /**
   * A copied message: uid / timestamp inside the encryption (Chat.js) differ from the outer ones.
   * Messages from before the change carry none inside and pass.
   *
   * @param {string} text the decrypted JSON
   * @param {import("../../controllers/Chat.js").TextObj} textObj
   * @return {boolean}
   */
  static isCopied (text, textObj) {
    try {
      const { uid, timestamp } = JSON.parse(text)
      return uid !== undefined && (uid !== textObj.uid || timestamp !== textObj.timestamp)
    } catch (error) {
      return false
    }
  }

  /**
   * Render HTML
   *
   * @param {Promise<import("../../controllers/Chat.js").TextObj | TextObjDeleted>} [textObj=this.textObj]
   * @return {Promise<[any, any, any]>}
   */
  async renderHTML (textObj = this.textObj) {
    const textObjSync = structuredClone(await textObj)
    // @ts-ignore
    this.html = Message.renderList(textObjSync, this.hasAttribute('no-dialog'), undefined, textObjSync.encrypted, this.hasAttribute('self'))
    // do the whole decryption here
    if (textObjSync.encrypted) {
      this.setAttribute('encrypted', '')
      textObjSync.decrypted = false
      const keyContainer = await this.keyContainer
      if (keyContainer) {
        const { decrypted } = await new Promise(resolve => this.dispatchEvent(new CustomEvent('yjs-decrypt', {
          detail: {
            resolve,
            encrypted: textObjSync.encrypted,
            key: keyContainer,
            uid: textObjSync.uid
          },
          bubbles: true,
          cancelable: true,
          composed: true
        })))
        if (!decrypted.error) {
          this.setAttribute('decrypted', '')
          // @ts-ignore
          this.toggleAttribute('copied', Message.isCopied(decrypted.text, textObjSync))
          textObjSync.decrypted = true
          try {
            const decryptedObj = JSON.parse(decrypted.text)
            textObjSync.text = decryptedObj.text
            textObjSync.id = decryptedObj.id
            textObjSync.src = decryptedObj.src
            // DON'T feed back the translated state, this.textObj is before decryption
            //this.textObj = Promise.resolve(textObjSync)
            this.#decryptedObjText = decryptedObj.text
          } catch (error) {
            textObjSync.text = decrypted.text
          }
        }
        this.keysEventNames?.forEach(name => this.globalEventTarget.removeEventListener(name, this.keysEventListener))
        this.keysEventNames = ['yjs-key-deleted']
      } else {
        this.keysEventNames?.forEach(name => this.globalEventTarget.removeEventListener(name, this.keysEventListener))
        this.keysEventNames = ['yjs-new-key', 'yjs-received-key']
      }
      this.keysEventNames.forEach(name => this.globalEventTarget.addEventListener(name, this.keysEventListener))
    }
    textObjSync.text = escapeHTML(textObjSync.text, true)
    return Promise.all([
      textObjSync.deleted
        ? null
        : this.webWorker(`${Message.processText.toLocaleString()}//import { escapeHTML } from '${this.importMetaUrl}../../../../../event-driven-web-components-prototypes/src/helpers/Helpers.js'`, textObjSync, escapeHTML(await (await this.roomPromise).room), JSON.parse(JSON.stringify(location)), this.hasAttribute('no-dialog')).then(textObj => (this.textSpan.innerHTML = Message.htmlPurify(textObj.text))),
      textObjSync.replyTo && this.hasAttribute('show-reply-to')
        ? this.renderReplyTo(textObjSync)
        : null,
      this.fetchModules([
        {
        // @ts-ignore
          path: `${this.importMetaUrl}../../atoms/nickName/NickName.js?${Environment?.version || ''}`,
          name: 'chat-a-nick-name'
        },
        {
          // @ts-ignore
          path: `${this.importMetaUrl}../../atoms/providerName/ProviderName.js?${Environment?.version || ''}`,
          name: 'chat-a-provider-name'
        },
        {
          // @ts-ignore
          path: `${this.importMetaUrl}../../atoms/keyStatus/KeyStatus.js?${Environment?.version || ''}`,
          name: 'chat-a-key-status'
        },
        {
          // @ts-ignore
          path: `${this.importMetaUrl}../../../../../components/atoms/iconStates/IconStates.js?${Environment?.version || ''}`,
          name: 'a-icon-states'
        },
        {
          // @ts-ignore
          path: `${this.importMetaUrl}../../atoms/keyRequestButton/KeyRequestButton.js?${Environment?.version || ''}`,
          name: 'chat-a-key-request-button'
        },
        {
          // @ts-ignore
          path: `${this.importMetaUrl}../../atoms/keyRequestMessage/KeyRequestMessage.js?${Environment?.version || ''}`,
          name: 'chat-a-key-request-message'
        },
        {
          // @ts-ignore
          path: `${this.importMetaUrl}../../atoms/keyName/KeyName.js?${Environment?.version || ''}`,
          name: 'chat-a-key-name'
        },
        {
        // @ts-ignore
          path: `${this.importMetaUrl}../../../../../web-components-toolbox/src/es/components/atoms/iconMdx/IconMdx.js?${Environment?.version || ''}`,
          name: 'wct-icon-mdx'
        },
        {
        // @ts-ignore
          path: `${this.importMetaUrl}../../../../../web-components-toolbox/src/es/components/atoms/button/Button.js?${Environment?.version || ''}`,
          name: 'wct-button'
        },
        {
        // @ts-ignore
          path: `${this.importMetaUrl}../../../../../event-driven-web-components-webtorrent/src/views/Webtorrent.js?${Environment?.version || ''}`,
          name: 'v-webtorrent'
        }
      ])])
  }

  renderReplyTo (textObj) {
    return this.getUpdatedTextObj(Promise.resolve(textObj.replyTo)).then(updatedTextObj => {
      // reply to encrypted message with key-request
      if (textObj.type === 'key-request' && updatedTextObj.encrypted) updatedTextObj.requested = true
      // reply to key-request with the answer
      if (textObj.type === 'key-answer' && updatedTextObj.type === 'key-request') updatedTextObj.answered = true
      if (this.replyToLi) this.replyToLi.remove()
      this.li.insertAdjacentHTML('afterbegin', /* html */`
        <chat-m-message part="reply-to-li" timestamp="${
            // @ts-ignore
            self.Environment?.timestampNamespace || 't_'
          }${Number(textObj.replyTo?.timestamp) || ''}"${updatedTextObj?.isSelf ? ' self' : ''} no-dialog width="calc(100% - 0.2em)" box-shadow="2px 2px 5px var(--message-li-box-shadow, var(--color-black))"${this.getAttribute('next-show-reply-to') === 'true' ? ' show-reply-to next-show-reply-to="true"' : ''}>
          <template>${escapeHTML(JSON.stringify(updatedTextObj))}</template>
        </chat-m-message>
      `)
    })
  }

  update (keyContainersAreIdentical = true) {
    // @ts-ignore
    return this.textObj.hasError || this.hasAttribute('no-update')
      ? Promise.resolve()
      : Promise.all([
        this.textObj,
        this.getUpdatedTextObj()
      ]).then(async ([textObj, updatedTextObj]) => {
        const textObjsAreIdentical = await this.webWorker(Message.compareTextObj, textObj, updatedTextObj)
        if (textObjsAreIdentical && !textObj.encrypted) return
        if (textObjsAreIdentical && keyContainersAreIdentical) return
        this.textObj = Promise.resolve(updatedTextObj)
        this.removeEventListeners()
        this.html = ''
        return this.renderHTML().then(() => this.addEventListeners())
      })
  }

  static compareTextObj (textObjA, textObjB) {
    return JSON.stringify(textObjA) === JSON.stringify(textObjB)
  }

  /**
   * @static
   * @param {import("../../controllers/Chat.js").TextObj | TextObjDeleted} textObj
   * @param {boolean} hasAttributeNoDialog
   * @param {string} [part='li']
   * @returns
   * @memberof Message
   */
  static renderList (textObj, hasAttributeNoDialog, part = 'li', isEncrypted = false, isSelf = false) {
    // ATTENTION: Attribute static does not need any user nor dialog interaction!
    return /* html */`
      <li part="${part}"${textObj.deleted ? ' deleted' : ''}>
        <div>
          <div>
            ${// @ts-ignore
              textObj.encrypted ? /* html */`<chat-a-key-status epoch='${escapeHTML(textObj.encrypted.key.epoch)}' public-name="${escapeHTML(textObj.encrypted.key.public?.name || textObj.encrypted.public?.name)}" is-message-child ${isSelf ? 'self' : ''}></chat-a-key-status>` : ''}
            ${textObj.deleted ? '' : /* html */`<chat-a-nick-name class="user" uid='${escapeHTML(textObj.uid)}' nickname="${escapeHTML(textObj.updatedNickname)}"${textObj.isSelf ? ' self user-dialog-show-event-only-on-avatar' : ' user-dialog-show-event'}></chat-a-nick-name>`}
          </div>
          ${hasAttributeNoDialog
            ? ''
            : '<wct-icon-mdx title="view message" id="show-modal" rotate="-180deg" icon-url="../../../../../../img/icons/dots-circle-horizontal.svg" size="1.5em"></wct-icon-mdx>'
          }
        </div>
        <span class="text${textObj.deleted ? ' italic' : ''}">${textObj.deleted ? 'Message got deleted!' : `<span class="loading">${isEncrypted ? 'Decrypting' : 'Loading'}...</span>`}</span>${textObj.deleted ? '' : /* html */`<time class="timestamp">${textObj.timestamp ? (new Date(textObj.timestamp)).toLocaleString(navigator.language) : ''}</time>`}
      </li>
    `
  }

  // make aTags with href when first link is detected https://stackoverflow.com/questions/1500260/detect-urls-in-text-with-javascript
  // location.host is not available within web workers
  static processText (textObj, roomName, location, isInsideDialog = false) {
    ;['src', 'id', 'keyName', 'keyEpoch'].forEach(prop => {
      if (typeof textObj[prop] === 'string') textObj[prop] = escapeHTML(textObj[prop])
    })
    if (textObj.encrypted && !textObj.decrypted) {
      textObj.text = /* html */`<chat-a-key-request-button>
        <template>${escapeHTML(JSON.stringify(textObj))}</template>
      </chat-a-key-request-button>`
      return textObj
    }
    switch (textObj.type) {
      case 'jitsi-video-started':
        textObj.text = /* html */`<span>just entered the video conference room: ${textObj.src}</span><wct-button id=send src="${textObj.src}" namespace="button-primary-" request-event-name="jitsi-dialog-show-event" click-no-toggle-active>
            <wct-icon-mdx title="Join voice call" icon-url="../../../../../../img/icons/video-plus.svg" size="3em" no-hover></wct-icon-mdx>
          </wct-button>`
        break
      case 'jitsi-video-stopped':
        textObj.text = /* html */`<span>just left the video conference room: ${textObj.src}</span><wct-icon-mdx title="Left voice call" icon-url="../../../../../../img/icons/video-off.svg" size="3em"></wct-icon-mdx>`
        break
      case 'share-provider':
        textObj.text = /* html */`<span>shared the following provider: </span><chat-a-provider-name id="${textObj.id}" provider-dialog-show-event><span name>${textObj.text}</span></chat-a-provider-name>`
        break
      case 'key-request':
        textObj.text = /* html */`<chat-a-key-request-message unknown ${textObj.answered ? ' answered' : ''}>
          <template>${escapeHTML(JSON.stringify(textObj))}</template>
        </chat-a-key-request-message>`
        break
      case 'key-answer':
        textObj.text = /* html */`<span id=key-answer>
          ${textObj.text}&nbsp;<chat-a-key-name public name="${textObj.keyName}" epoch='${textObj.keyEpoch}'></chat-a-key-name>
        </span>`
        break
      default:
        if (!textObj.text.includes('<')) {
          textObj.text = textObj.text?.replace(/(https?:\/\/[^\s"']+)/g, url => {
          // route room on ipfs hosts within the same origin
            let linkUrl = url
            if ((url.includes('/ipfs/') || url.includes('.ipfs.')) && url.includes('room=')) {
              try {
                const urlObj = new URL(url)
                linkUrl = urlObj.href.replace(urlObj.origin, location.origin).replace(urlObj.pathname, location.pathname)
              } catch (error) {
              // fail silently
              }
            }
            return /* html */`<a href="${linkUrl}"${linkUrl.includes(location.host) && linkUrl.includes('room=') ? ' route' : ''} target="${linkUrl.includes(location.host) ? '_self' : '_blank'}">${url}</a>`
          })
        }
        if (textObj.text.includes('magnet:') && !isInsideDialog) {
          textObj.text = textObj.text?.replace(/(^|\s)(magnet:[^\s"']+)/g, (match, space, url) => /* html */`${space}<v-webtorrent torrent-id="${url}" manual-interaction uid='${escapeHTML(textObj.uid)}' room="${roomName}" timestamp="${Number(textObj.timestamp) || ''}"${textObj.isSelf ? ' self' : ''}>
            <video hidden slot=video controls></video>
            <audio hidden slot=audio controls></audio>
            <img hidden slot=img>
            <a-icon-states id=pin slot=pin>
              <template>
                <wct-icon-mdx state="default" title="pin file" icon-url="../../../../../../img/icons/pin.svg" size="2em"></wct-icon-mdx>
                <wct-icon-mdx state="pinned" title="unpin file" icon-url="../../../../../../img/icons/pin-filled.svg" size="2em" rotate="-45deg" no-hover-transform></wct-icon-mdx>
              </template>
            </a-icon-states>
            <wct-icon-mdx id=download slot=download title="download" icon-url="../../../../../../img/icons/download.svg" size="2em"></wct-icon-mdx>
            <wct-icon-mdx id=reset slot=reset title="reset" icon-url="../../../../../../img/icons/reload.svg" size="2em"></wct-icon-mdx>
            <wct-icon-mdx id=trash slot=trash title="delete" icon-url="../../../../../../img/icons/trash.svg" size="2em"></wct-icon-mdx>
            <chat-a-key-status id=key slot=key is-message-child ${textObj.isSelf ? 'self' : ''}></chat-a-key-status>
            <div id=error slot=error>
              <wct-icon-mdx title="error" icon-url="../../../../../../img/icons/alert-triangle.svg" size="4em"></wct-icon-mdx> Error: File can not be processed!</span>
            </div>
            <div id=deleted slot=deleted>
              <wct-icon-mdx title="download" icon-url="../../../../../../img/icons/download.svg" size="4em"></wct-icon-mdx></span>
            </div>
            <div id=request-key slot=request-key>
              <chat-a-key-request-button type=file></chat-a-key-request-button>
            </div>
          </v-webtorrent>`)
        }
        break
    }
    return textObj
  }

  /**
   *
   *
   * @param {Promise<import("../../controllers/Chat.js").TextObj | TextObjDeleted>} [textObj=this.textObj]
   * @return {Promise<import("../../controllers/Chat.js").TextObj | TextObjDeleted>}
   */
  async getUpdatedTextObj (textObj = this.textObj) {
    if (!(await textObj)) {
      // @ts-ignore
      if (!this.hasAttribute('timestamp') || !this.hasAttribute('uid')) return console.error('Chat message is missing textObj and/or timestamp/ui attribute!', this) || textObj
      textObj = Promise.resolve({
        // @ts-ignore
        timestamp: Number(this.getAttribute('timestamp').replace(self.Environment?.timestampNamespace || 't_', '')),
        uid: this.getAttribute('uid')
      })
    }
    return new Promise(async resolve => this.dispatchEvent(new CustomEvent('chat-get-text-obj', { // eslint-disable-line
      detail: {
        textObj: await textObj,
        resolve
      },
      bubbles: true,
      cancelable: true,
      composed: true
    }))).then(updatedTextObj => {
      // updatedTextObj could be theoretically undefined
      if (!updatedTextObj) return { deleted: true }
      return updatedTextObj
    })
  }

  /**
   * @param {Promise<import("../../controllers/Chat.js").TextObj | TextObjDeleted>} value
   */
  set textObj (value) {
    this.#textObj = value.then(newTextObj => {
      if (!newTextObj) return this.getUpdatedTextObj()
      return newTextObj
    })
  }

  /**
   *
   *
   * @readonly
   * @return {Promise<import("../../controllers/Chat.js").TextObj | TextObjDeleted>}
   */
  get textObj () {
    return this.#textObj
  }

  get li () {
    return this.root.querySelector('li')
  }

  get textSpan () {
    return this.li.querySelector('span.text')
  }

  get replyToLi () {
    return this.root.querySelector('*[part=reply-to-li]')
  }

  get openDialogIcon () {
    return this.root.querySelector('wct-icon-mdx#show-modal')
  }

  get dialog () {
    return this.root.querySelector('chat-m-message-dialog')
  }

  /**
   * @returns {Promise<import('../../../../../event-driven-web-components-yjs/src/es/controllers/Keys.js').KEY_CONTAINER | undefined>}
   */
  get keyContainer () {
    return this.getKeyContainer()
  }

  /**
   * @param {boolean} [force=false]
   * @returns {Promise<import('../../../../../event-driven-web-components-yjs/src/es/controllers/Keys.js').KEY_CONTAINER | undefined>}
   */
  getKeyContainer (force = false) {
    return force || !this._keyContainer
      ? (this._keyContainer = this.textObj.then(textObjSync => {
          if (!textObjSync.encrypted) return undefined
          return new Promise(resolve => this.dispatchEvent(new CustomEvent('yjs-get-key', {
            detail: {
              resolve,
              // @ts-ignore
              epoch: textObjSync.encrypted.key.epoch
            },
            bubbles: true,
            cancelable: true,
            composed: true
          })))
        }))
      : this._keyContainer
  }

  get template () {
    return this.root.querySelector('template:first-of-type')
  }

  get globalEventTarget () {
    // @ts-ignore
    return this._globalEventTarget || (this._globalEventTarget = self.Environment?.activeRoute || document.body)
  }
}
