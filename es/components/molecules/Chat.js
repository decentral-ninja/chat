// @ts-check
import { Resize } from '../../../../event-driven-web-components-prototypes/src/Resize.js'
import { scrollElIntoView } from '../../../../event-driven-web-components-prototypes/src/helpers/Helpers.js'
import { escapeHTML } from '../../../../event-driven-web-components-prototypes/src/helpers/Helpers.js'

/* global Environment */
/* global self */
/* global location */
/* global history */

/**
 * The chat view
 *
 * @export
 * @class Chat
 */
export default class Chat extends Resize() {
  constructor (options = {}, ...args) {
    super({ importMetaUrl: import.meta.url, tabindex: 'no-tabindex', ...options }, ...args)

    this.removeEmptySectionTimeout = 300
    let removeEmptySectionTimeoutId = null
    let firstRender = true
    let scrollLastTimeout = null
    // chat update
    this.chatUpdateEventListener = async event => {
      // https://docs.yjs.dev/api/y.event
      // NOTE: Previous version would distinguish between getAdded and getAll but getAdded was not reliable, for that reason we always getAll
      if (firstRender || this.ul.innerHTML === '') {
        this.ul.innerHTML = ''
        firstRender = false
      }
      // render out new messages
      Promise.all([
        this.fetchModules([
          {
            // @ts-ignore
            path: `${this.importMetaUrl}../../components/molecules/message/Message.js?${Environment?.version || ''}`,
            name: 'chat-m-message'
          },
          {
            // @ts-ignore
            path: `${this.importMetaUrl}../../../../web-components-toolbox/src/es/components/molecules/loadTemplateTag/LoadTemplateTag.js?${Environment?.version || ''}`,
            name: 'wct-load-template-tag'
          }
        ]),
        event.detail.getAll()
      ]).then(([[{ constructorClass }], textObjs]) => {
        const isUlEmpty = !this.ul.children.length
        let wasLastMessage = false
        // no messages and show ninja
        if (this.sectionEmpty) {
          if (textObjs.length) {
            this.sectionEmpty.classList.add('hidden')
            clearTimeout(removeEmptySectionTimeoutId)
            removeEmptySectionTimeoutId = setTimeout(() => this.sectionEmpty.remove(), this.removeEmptySectionTimeout)
          } else {
            this.sectionEmpty.classList.remove('hidden')
          }
        }
        // use mainScrollElement as intersection options root at message self-root-name
        // @ts-ignore
        this.getMainScrollElDetail().then(mainScrollElDetail => (self.mainScrollElement = mainScrollElDetail.el))
        // Attention: NO async here when appending to the dom!
        const rendered = new Set(Array.from(this.ul.children, child => `${child.getAttribute('timestamp')}|${child.getAttribute('uid')}`))
        textObjs.filter(Chat.isValidTextObj).sort((a, b) => a.timestamp - b.timestamp).forEach((textObj, i, textObjs) => {
          // @ts-ignore
          const timestamp = `${self.Environment?.timestampNamespace || 't_'}${textObj.timestamp}`
          wasLastMessage = textObjs.length === i + 1
          // if timestamp does not exist... assuming that messages timestamp with user uid are unique and we want to avoid double messages.
          if (!rendered.has(`${timestamp}|${textObj.uid}`)) {
            // a received key, which got shared by another user, does not need visual representation but we digest it here
            if (textObj.type === 'key-answer' && textObj.sharedEncrypted && !textObj.isSelf) {
              if (event.detail.added) this.digestKeyAnswer(textObj)
            } else {
              const div = document.createElement('div')
              div.innerHTML = this.getMessageHTML(textObj, timestamp, wasLastMessage, isUlEmpty)
              rendered.add(`${timestamp}|${textObj.uid}`)
              if (isUlEmpty) {
                this.ul.appendChild(div.children[0])
              } else {
                let prevSibling
                // @ts-ignore
                if (Array.from(this.ul.children).reverse().some(child => Number((prevSibling = child).getAttribute('timestamp')?.replace(self.Environment?.timestampNamespace || 't_', '')) < textObj.timestamp)) {
                  // @ts-ignore
                  prevSibling.after(div.children[0])
                } else {
                  this.ul.prepend(div.children[0])
                }
              }
              // update awareness timestamp when message is written
              if (!isUlEmpty && wasLastMessage) {
                this.dispatchEvent(new CustomEvent('yjs-update-awareness-epoch', {
                  bubbles: true,
                  cancelable: true,
                  composed: true
                }))
              }
            }
          }
          // scroll behavior
          if (wasLastMessage) {
            // firstRender
            if (isUlEmpty) {
              // scroll to the last memorized scroll pos
              this.scrollLastMemorizedIntoView()
              if (!textObj.isSelf) {
                this.dispatchEvent(new CustomEvent('scroll-icon-show-event', {
                  bubbles: true,
                  cancelable: true,
                  composed: true
                }))
              }
              // don't save message locations after render some time, since all messages intersect and we may receive some message not on top
              setTimeout(() => this.addEventListener('message-intersection', this.messageIntersectionEventListener), 1000)
            } else if (!event.detail.deleted) {
              // wait for intersection to happen before we can decide to scroll or not
              clearTimeout(scrollLastTimeout)
              scrollLastTimeout = setTimeout(() => {
                // own message gets scrolled to, so it must show, even when its IntersectionObserver never reports (stuck wct-load-template-tag)
                if (textObj.isSelf && this.ul.lastElementChild?.matches('wct-load-template-tag')) this.ul.lastElementChild.intersecting?.()
                if (textObj.isSelf || this.ul.lastElementChild.matches('chat-m-message[intersecting]')) {
                  this.scrollElIntoView(() => this.ul.lastElementChild, ':not([intersecting])')
                } else {
                  this.dispatchEvent(new CustomEvent('scroll-icon-show-event', {
                    bubbles: true,
                    cancelable: true,
                    composed: true
                  }))
                }
              }, 200)
            }
          }
        })
      })
      // delete messages
      if (event.detail.deleted > 0) {
        (await event.detail.getDeleted()).filter(Chat.isValidTextObj).forEach(textObj => {
          let message
          if ((message = this.ulGetMessageFunc(textObj))) {
            setTimeout(() => this.ulGetMessageFunc(textObj)?.remove(), message.hasAttribute('no-delete-animation') ? 0 : 3000)
            message.addEventListener('animationend', event => this.ulGetMessageFunc(textObj)?.remove(), { once: true })
            message.classList.add('deleted')
            message.setAttribute('deleted', '') // message is the chat-m-message itself (line-through)
            this.dispatchEvent(new CustomEvent(`chat-remove-${textObj.timestamp || ''}`, {
              detail: {
                textObj
              },
              bubbles: true,
              cancelable: true,
              composed: true
            }))
            // remove our accept key request from whitelist
            if (textObj.type === 'key-request' && textObj.isSelf && textObj.key?.epoch) this.dispatchEvent(new CustomEvent('yjs-accept-key-from', {
              detail: {
                command: 'remove',
                keyEpochs: [[textObj.key.epoch]]
              },
              bubbles: true,
              cancelable: true,
              composed: true
            }))
          } else {
            console.warn('could not find corresponding node marked for deletion:', textObj)
          }
        })
      }
    }

    let timeout = null
    this.messageIntersectionEventListener = event => {
      // messages intersecting with the upper half resp. top of the screen
      if (event.detail.entry.boundingClientRect.top < self.innerHeight / 2) {
        clearTimeout(timeout)
        timeout = setTimeout(async () => {
          const mainScrollElDetail = await this.getMainScrollElDetail()
          const topBorder = mainScrollElDetail.el.getBoundingClientRect().top
          let ulChildrenArr = []
          // avoid saving scrollEl on first time intersection of message after connect, since the initial event does not grab the most top message
          if ((ulChildrenArr = Array.from(this.ul.children)) && (ulChildrenArr = ulChildrenArr.splice(ulChildrenArr.indexOf(event.detail.target)))) {
            const scrollEl = this.ul.lastElementChild.hasAttribute('intersecting')
              ? this.ul.lastElementChild.getAttribute('timestamp')
              : (await new Promise(async resolve => { // eslint-disable-line
                  // if scrolled to bottom send last message as ref to storage
                  setTimeout(() => resolve(mainScrollElDetail.isScrolledBottom()), mainScrollElDetail.scrollTimer)
                }))
                  ? this.ul.lastElementChild.getAttribute('timestamp')
                // topBorder + 50 is for making sure that not only the bottom of the message is seen but 50px parts of it
                  : ulChildrenArr.find(child => child.getBoundingClientRect().bottom > topBorder + 50)?.getAttribute('timestamp') || event.detail.scrollEl
            this.dispatchEvent(new CustomEvent('yjs-merge-active-room', {
              detail: { scrollEl },
              bubbles: true,
              cancelable: true,
              composed: true
            }))
          }
        }, 1000)
        if (this.isScrollingDown && !this.isNearBottom && !this.isFullscreen) {
          this.scrollAnchor = event.detail.target
          this.previousTop = event.detail.entry.boundingClientRect.top
        }
      } else {
        if (!this.isScrollingDown && !this.isFullscreen) {
          this.scrollAnchor = event.detail.target
          this.previousTop = event.detail.entry.boundingClientRect.top
        }
      }
    }

    this.chatScrollEventListener = event => {
      if (event?.detail?.mainScroll) {
        this.dispatchEvent(new CustomEvent('main-scroll', {
          detail: event.detail.onLoad
            ? {
                onLoad: true
              }
            : event.detail,
          bubbles: true,
          cancelable: true,
          composed: true
        }))
      } else if (event?.detail?.scrollEl && this.ulGetScrollElFunc(event.detail.scrollEl)()) {
        this.scrollElIntoView(this.ulGetScrollElFunc(event.detail.scrollEl), ':not([intersecting])')
      } else {
        this.scrollLastMemorizedIntoView()
      }
    }

    let resizeTimeout = null
    this.resizeListener = event => {
      clearTimeout(resizeTimeout)
      this.removeEventListener('message-intersection', this.messageIntersectionEventListener)
      resizeTimeout = setTimeout(() => {
        if (!this.isFullscreen) this.scrollLastMemorizedIntoView()
        this.addEventListener('message-intersection', this.messageIntersectionEventListener)
      }, 200)
    }

    let lastMainScrollFromBottom = 0
    this.scrollEventListener = event => !this.isFullscreen && this.getMainScrollElDetail().then(mainScrollElDetail => {
      const mainScrollFromBottom = mainScrollElDetail.el.scrollHeight - mainScrollElDetail.el.scrollTop
      if (mainScrollFromBottom !== lastMainScrollFromBottom) this.isScrollingDown = lastMainScrollFromBottom > mainScrollFromBottom
      lastMainScrollFromBottom = mainScrollFromBottom
      this.previousTop = this.scrollAnchor?.getBoundingClientRect().top
      // our own stick to the bottom (resizeCallback) is no user scroll: content that grew meanwhile must not end the sticking
      this.isNearBottom = mainScrollElDetail.isScrolledBottom() || (this.isNearBottom && mainScrollElDetail.el.scrollTop === this.stuckScrollTop)
    })
  }

  connectedCallback () {
    // use mainScrollElement as intersection options root at message self-root-name
    this.getMainScrollElDetail().then(mainScrollElDetail => {
      // @ts-ignore
      self.mainScrollElement = mainScrollElDetail.el
      mainScrollElDetail.el.addEventListener('scroll', this.scrollEventListener, {passive: true})
    })
    if (this.shouldRenderCSS()) this.renderCSS()
    if (this.shouldRenderHTML()) {
      this.renderHTML()
    } else {
      // on new render the event listener is going to scroll, the below is executed on room change
      new Promise(resolve => this.dispatchEvent(new CustomEvent('yjs-get-active-room', {
        detail: {
          resolve
        },
        bubbles: true,
        cancelable: true,
        composed: true
      }))).then(room => {
        if (room?.scrollEl && this.ulGetScrollElFunc(room.scrollEl)()) {
          self.requestAnimationFrame(timeStamp => this.scrollElIntoView(this.ulGetScrollElFunc(room.scrollEl), ':not([intersecting])', undefined, { behavior: 'instant' }))
        }
      })
      this.addEventListener('message-intersection', this.messageIntersectionEventListener) // add this listener after render, to avoid intersection events before all messages are loaded
    }
    this.resizeObserveStart(this.ul)
    this.globalEventTarget.addEventListener('chat-scroll', this.chatScrollEventListener)
    this.globalEventTarget.addEventListener('chat-scroll-once', this.chatScrollEventListener, {once: true})
    this.globalEventTarget.addEventListener('yjs-chat-update', this.chatUpdateEventListener)
    self.addEventListener('resize', this.resizeListener)
  }

  disconnectedCallback () {
    super.disconnectedCallback()
    // use mainScrollElement as intersection options root
    this.getMainScrollElDetail().then(mainScrollElDetail => mainScrollElDetail.el.removeEventListener('scroll', this.scrollEventListener))
    this.globalEventTarget.removeEventListener('chat-scroll', this.chatScrollEventListener)
    this.globalEventTarget.removeEventListener('chat-scroll-once', this.chatScrollEventListener)
    this.globalEventTarget.removeEventListener('yjs-chat-update', this.chatUpdateEventListener)
    this.removeEventListener('message-intersection', this.messageIntersectionEventListener)
    self.removeEventListener('resize', this.resizeListener)
  }

  resizeCallback (entries) {
    if (this.isFullscreen || this.ul.querySelector(':scope > .deleted')) return
    this.getMainScrollElDetail().then(mainScrollElDetail => {
      // a removed anchor (e.g. the deleted message) has no position: getBoundingClientRect().top would be 0 and jump by -previousTop
      if (this.scrollAnchor && !this.scrollAnchor.isConnected) this.scrollAnchor = null
      const newTop = this.scrollAnchor?.getBoundingClientRect().top
      if (this.isNearBottom) {
        mainScrollElDetail.el.scrollTop = mainScrollElDetail.el.scrollHeight
        return (this.stuckScrollTop = mainScrollElDetail.el.scrollTop)
      }
      if (newTop !== undefined && this.previousTop !== undefined) mainScrollElDetail.el.scrollTop += newTop - this.previousTop
    })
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
    return !this.ul
  }

  /**
   * Renders the CSS
   *
   * @return {void}
   */
  renderCSS () {
    this.css = /* css */`
      :host {
        --chat-m-message-min-height: 5em;
        --webtorrent-view-min-height: 9em;
      }
      :host > ul {
        display: flex;
        flex-direction: column;
        margin: 0;
        padding: 0;          
      }
      :host > ul > wct-load-template-tag {
        min-height: var(--chat-m-message-min-height);
      }
      :host([has-anchor]) > ul > * {
        overflow-anchor: none;
      }
      :host > ul > .deleted {
        overflow: hidden;
        min-height: 0;
      }
      :host > ul > .deleted:not([type=key-request]):not([no-delete-animation]) {
        animation: delete 3s ease-out;
      }
      :host > ul > .deleted[type=key-request] {
        animation: delete 0.1s ease-out;
      }
      :host > ul + section#empty {
        display: grid;
        grid-template-columns: 1fr;
        grid-template-rows: 1fr;
        position: fixed;
        left: 0;
        top: 2%;
        width: min(50dvw, 100%);
        z-index: 1;
        pointer-events: none;
        transition: transform ${this.removeEmptySectionTimeout}ms ease-out 1s;
      }
      :host > ul + section#empty > * {
        grid-column: 1;
        grid-row: 1;
      }
      :host > ul:not(:empty) + section#empty, :host > ul + section#empty.hidden {
        transform: translateX(-100dvw);
      }
      :host > ul + section#empty > img {
        transform: rotate(45deg) translate(-33%, 23%);
        width: inherit;
        max-width: max-content;
        max-height: 90dvh;
        filter: url("#svg-grain");
        animation: filter-animation .2s steps(1) infinite;
      }
      :host > ul + section#empty > chat-m-message {
        transform: translate(min(365px, 54%), min(228px, 27%));
      }
      @media only screen and (max-width: _max-width_) {
        :host > ul + section#empty {
          top: 5%;
        }
        :host > ul + section#empty > chat-m-message {
          transform: translate(min(171px, 55%), min(55px, 13%));
        }
      }
      @keyframes delete {
        0% {
          height: 6em;
        }
        100% {
          height: 0;
          opacity: 0;
        }
      }
      @keyframes filter-animation {
        0% {
          filter: url("#svg-grain-one");
        }
        20% {
          filter: none;
        }
        40% {
          filter: url("#svg-grain-three");
        }
        60% {
          filter: none;
        }
        80% {
          filter: url("#svg-grain-two");
        }
      }
    `
  }

  /**
  * renders the html
  *
  * @return {void}
  */
  renderHTML () {
    this.html = /* html */`
      <ul>
        <li>loading...</li>
      </ul>
      <section id=empty class=hidden>
        <img src="./src/img/ninjaBob.png" />
        <svg id="svg-filter">
          <filter id="svg-grain-one">
            <feTurbulence baseFrequency="0.60,0.90" result="colorNoise" />
            <feColorMatrix in="colorNoise" type="matrix" values=".33 .33 .33 0 0 .33 .33 .33 0 0 .33 .33 .33 0 0 0 0 0 1 0"/>
            <feComposite operator="in" in2="SourceGraphic" result="monoNoise"/>
            <feBlend in="SourceGraphic" in2="monoNoise" mode="multiply" />
          </filter>
          <filter id="svg-grain-two">
            <feTurbulence baseFrequency="0.60,0.90" result="colorNoise" />
            <feColorMatrix in="colorNoise" type="matrix" values=".66 .66 .66 0 0 .66 .66 .66 0 0 .66 .66 .66 0 0 0 0 0 1 0"/>
            <feComposite operator="in" in2="SourceGraphic" result="monoNoise"/>
            <feBlend in="SourceGraphic" in2="monoNoise" mode="multiply" />
          </filter>
          <filter id="svg-grain-three">
            <feTurbulence baseFrequency="0.60,0.90" result="colorNoise" />
            <feColorMatrix in="colorNoise" type="matrix" values=".99 .99 .99 0 0 .99 .99 .99 0 0 .99 .99 .99 0 0 0 0 0 1 0"/>
            <feComposite operator="in" in2="SourceGraphic" result="monoNoise"/>
            <feBlend in="SourceGraphic" in2="monoNoise" mode="multiply" />
          </filter>
        </svg>
        <chat-m-message update-on-connected-callback timestamp="${Date.now()}" static no-dialog no-update>
          <template>{"updatedNickname":"Ninja Bob","timestamp":${Date.now()},"text":"Start a conversation by entering your message below!"}</template>
        </chat-m-message>
      </section>
    `
  }

  getMessageHTML (textObj, timestamp, wasLastMessage, isUlEmpty) {
    const includesMagnet = textObj.includesMagnet
      ? ' includes-magnet '
      : ''
    // this molecules/chat updates by, modified and delete, the elements in the ul and needs timestamp and uid to pinpoint the target. This is done due to lazy loading support.
    // was not looking very nice, but tried some parallax stuff: <wct-intersection-scroll-effect css-property=filter effect="sepia" max-value="100%" scroll-el-query="main" offset="-50">...message...</wct-intersection-scroll-effect>
    return /* html */`
      <wct-load-template-tag timestamp="${timestamp}" uid='${textObj.uid}'${includesMagnet}no-css copy-attributes intersectionObserverInit="{'rootMargin': '${self.innerHeight}px 0px ${self.innerHeight}px 0px'}" self-root-name="mainScrollElement">
        <template>
          <chat-m-message update-on-connected-callback intersection-event-name timestamp="${timestamp}" uid='${textObj.uid}'${textObj.isSelf ? ' self' : ''}${includesMagnet}${wasLastMessage ? ' was-last-message' : ''}${isUlEmpty ? ' first-render' : ''}${textObj.noDeleteAnimation ? ' no-delete-animation' : ''} show-reply-to>
            <template>${escapeHTML(JSON.stringify(textObj))}</template>
          </chat-m-message>
        </template>
      </wct-load-template-tag>
    `
  }

  /**
   * Query Select for attribute timestamp on ul
   * This element has to be requested by scrollIntoView at timeout in realtime, since the wct-load-template-tag unpacks the template and replaces all with it's content
   *
   * @param {string} timestamp
   * @return {()=>null | HTMLElement | HTMLCollection | any}
   */
  ulGetScrollElFunc (timestamp, funcName = 'querySelector') {
    // @ts-ignore
    return () => this.ul[funcName](`[timestamp="${String(timestamp).includes(self.Environment?.timestampNamespace || 't_') ? '' : self.Environment?.timestampNamespace || 't_'}${timestamp}"]`)
  }

  static isValidTextObj (textObj) {
    return Number.isFinite(textObj?.timestamp) && typeof textObj?.uid === 'string' && /^[\w{}":,-]+$/.test(textObj.uid)
  }

  ulGetMessageFunc (textObj) {
    let messages, message
    if ((messages = Array.from(this.ulGetScrollElFunc(textObj.timestamp, 'querySelectorAll')())) && (message = messages.find(message => message.getAttribute('uid') === textObj.uid))) return message
    return null
  }

  scrollLastMemorizedIntoView () {
    let promise = null
    // @ts-ignore
    if (location.hash.includes(self.Environment?.timestampNamespace || 't_')) {
      const locationHash = location.hash.replace(/#/g, '')
      promise = Promise.resolve({
        scrollEl: locationHash
      })
      this.dispatchEvent(new CustomEvent('yjs-merge-active-room', {
        detail: {
          scrollEl: locationHash
        },
        bubbles: true,
        cancelable: true,
        composed: true
      }))
      // remove the hash after scrolling
      self.history.replaceState(history.state, document.title, location.href.replace(location.hash, ''))
    } else {
      promise = new Promise(resolve => this.dispatchEvent(new CustomEvent('yjs-get-active-room', {
        detail: {
          resolve
        },
        bubbles: true,
        cancelable: true,
        composed: true
      })))
    }
    promise.then(room => {
      let scrollEl
      if (room?.scrollEl && (scrollEl = this.ulGetScrollElFunc(room.scrollEl)())) {
        scrollEl.setAttribute('scroll-target', '')
        this.scrollElIntoView(this.ulGetScrollElFunc(room.scrollEl), ':not([intersecting])', undefined, { behavior: 'instant' })
      } else if (this.ul?.lastElementChild) {
        // TODO: scroll to last read message once feature gets implemented
        this.scrollElIntoView(this.ulGetScrollElFunc(this.ul.lastElementChild.getAttribute('timestamp')), ':not([intersecting])', undefined, { behavior: 'instant' })
      }
    })
  }

  scrollElIntoView (...args) {
    // we make it stale until message-intersection covers
    this.scrollAnchor = null
    // @ts-ignore
    return scrollElIntoView(...args)
  }

  async getMainScrollElDetail () {
    return this._getMainScrollElDetail || (this._getMainScrollElDetail = new Promise(resolve => this.dispatchEvent(new CustomEvent('get-main-scroll-el', {
      detail: { resolve },
      bubbles: true,
      cancelable: true,
      composed: true
    }))))
  }

  async digestKeyAnswer (textObj) {
    const user = (await new Promise(resolve => this.dispatchEvent(new CustomEvent('yjs-get-user', {
      detail: {
        resolve,
        uid: textObj.uid
      },
      bubbles: true,
      cancelable: true,
      composed: true
    })))).user
    // NOTE: Make an automatic search through Object.keys(user) matching publicKey... === textObj.sharedEncrypted.key?.derived?.privateKeyEpoch 
    let publicKey
    try {
      if (user.publicKey) publicKey = JSON.parse(user.publicKey)
    } catch (error) {}
    let publicKey384
    try {
      if (user.publicKey384) publicKey384 = JSON.parse(user.publicKey384)
    } catch (error) {}
    if (!publicKey && !publicKey384) return console.warn('Users publicKey is broken!', user)
    // check if there is already a default key
    const defaultKeyContainer = await new Promise(resolve => this.dispatchEvent(new CustomEvent('yjs-get-active-room-default-key', {
      detail: {
        resolve
      },
      bubbles: true,
      cancelable: true,
      composed: true
    })))
    // decrypt the key message
    const received = await new Promise(resolve => this.dispatchEvent(new CustomEvent('yjs-receive-key', {
      detail: {
        resolve,
        encrypted: textObj.sharedEncrypted,
        // the sender of the key encrypts it with private and public key, we the receiver decrypt with their public (key.derived.privateKeyEpoch) and our private key
        publicKey: textObj.sharedEncrypted.key?.derived?.privateKeyEpoch === publicKey384?.epoch
          ? publicKey384
          : textObj.sharedEncrypted.key?.derived?.privateKeyEpoch === publicKey?.epoch
            ? publicKey
            : publicKey384 || publicKey,
        dispatch: true,
        setActiveRoomDefaultKey: !defaultKeyContainer
      },
      bubbles: true,
      cancelable: true,
      composed: true
    })))
    if (received.error && received.decryptionError) return
    // delete this answer key message
    this.dispatchEvent(new CustomEvent('chat-delete', {
      detail: {
        ...textObj,
        forceDelete: true
      },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
    if (received.error) return
    this.dispatchEvent(new CustomEvent('yjs-accept-key-from', {
      detail: {
        command: 'remove',
        keyEpochs: [[received.decrypted.key.epoch]]
      },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
    // delete unneeded request key messages
    const keyRequestTextObjs = await new Promise(resolve => this.dispatchEvent(new CustomEvent('chat-find', {
      detail: {
        resolve,
        propNames: 'key.epoch',
        value: received.decrypted.key.epoch
      },
      bubbles: true,
      cancelable: true,
      composed: true
    })))
    keyRequestTextObjs.filter(message => message.isSelf).forEach(keyRequestTextObj => this.dispatchEvent(new CustomEvent('chat-delete', {
      detail: keyRequestTextObj,
      bubbles: true,
      cancelable: true,
      composed: true
    })))
    // delete unneeded answer key messages
    let keyAnswerTextObjs = await new Promise(resolve => this.dispatchEvent(new CustomEvent('chat-find', {
      detail: {
        resolve,
        propNames: 'key.epoch',
        value: textObj.keyEpoch
      },
      bubbles: true,
      cancelable: true,
      composed: true
    })))
    // my publicKeyEpoch; because the key was shared with a derived key from my publicKeyEpoch and the sharers privateKey
    const receiverPublicKeyEpoch = textObj.sharedEncrypted?.key?.derived?.publicKeyEpoch
    // only delete the other answer messages sent to my publicKey
    if (receiverPublicKeyEpoch) keyAnswerTextObjs = keyAnswerTextObjs.filter(keyAnswerTextObj => receiverPublicKeyEpoch === keyAnswerTextObj.sharedEncrypted?.key?.derived?.publicKeyEpoch)
    keyAnswerTextObjs.forEach(keyAnswerTextObj => this.dispatchEvent(new CustomEvent('chat-delete', {
      detail: {
        ...keyAnswerTextObj,
        forceDelete: true
      },
      bubbles: true,
      cancelable: true,
      composed: true
    })))
  }

  get ul () {
    return this.root.querySelector('ul')
  }

  get globalEventTarget () {
    // @ts-ignore
    return this._globalEventTarget || (this._globalEventTarget = self.Environment?.activeRoute || document.body)
  }

  get sectionEmpty () {
    return this.root.querySelector('section#empty')
  }

  set scrollAnchor (value) {
    this.toggleAttribute('has-anchor', !!value?.isConnected)
    this._scrollAnchor = value
  }

  get scrollAnchor () {
    if (this._scrollAnchor?.isConnected) {
      if (!this.hasAttribute('has-anchor')) this.setAttribute('has-anchor', '')
      return this._scrollAnchor
    }
    if (this.hasAttribute('has-anchor')) this.removeAttribute('has-anchor')
    return undefined
  }

  get isFullscreen () {
    return !!document.fullscreenElement
  }
}
