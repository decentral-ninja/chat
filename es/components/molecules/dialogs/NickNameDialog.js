// @ts-check
import SetStringDialog from './prototypes/SetStringDialog.js'

/* global self */
/* global localStorage */

/**
* @export
* @class Dialog
* https://developer.mozilla.org/en-US/docs/Web/HTML/Element/dialog
* @type {CustomElementConstructor}
*/
export default class NickNameDialog extends SetStringDialog {
  constructor (options = {}, ...args) {
    super({ ...options }, ...args)

    // @ts-ignore
    this.roomNamePrefix = self.Environment?.roomNamePrefix || 'chat-'

    this.nicknameEventListener = event => {
      this.nickname = Promise.resolve(event.detail.nickname)
      this.updateNickName(event.detail.nickname)
    }

    this.setInputEventListener = event => {
      event.stopPropagation()
      this.close()
      const inputField = event.composedPath()[0].inputField || event.composedPath()[0].previousElementSibling?.inputField
      this.dispatchEvent(new CustomEvent('yjs-set-nickname', {
        /** @type {import("../../../../../event-driven-web-components-yjs/src/es/controllers/Users.js").SetNicknameDetail} */
        detail: {
          nickname: inputField?.value
        },
        bubbles: true,
        cancelable: true,
        composed: true
      }))
      if (this.getSetDefaultNickname.checked) localStorage.setItem(`${this.roomNamePrefix}default-nickname`, inputField?.value)
    }

    /** @type {(any)=>void} */
    this.nicknameResolve = map => map
    /** @type { Promise<string> } */
    this.nickname = new Promise(resolve => (this.nicknameResolve = resolve)).then(({ nickname, isRandom }) => {
      if (isRandom) return nickname
      this.updateNickName(nickname)
      return nickname
    })
  }

  connectedCallback () {
    const result = super.connectedCallback()
    this.addEventListener('submit-input', this.setInputEventListener)
    this.addEventListener('submit-search', this.setInputEventListener)
    if (this.isConnected) this.connectedCallbackOnce()
    this.globalEventTarget.addEventListener('yjs-nickname', this.nicknameEventListener)
    return result
  }

  connectedCallbackOnce () {
    this.dispatchEvent(new CustomEvent('yjs-get-nickname', {
      detail: {
        resolve: this.nicknameResolve
      },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
    this.connectedCallbackOnce = () => {}
  }

  disconnectedCallback () {
    super.disconnectedCallback()
    this.removeEventListener('submit-input', this.setInputEventListener)
    this.removeEventListener('submit-search', this.setInputEventListener)
    this.globalEventTarget.removeEventListener('yjs-nickname', this.nicknameEventListener)
    this.close()
  }

  /**
   * Render HTML
   * @returns Promise<void>
   */
  renderCustomHTML () {
    // placeholder and value gets escapeHTML at super.renderCustomHTML
    const nickname = this.hasAttribute('nickname-is-random') ? localStorage.getItem(`${this.roomNamePrefix}default-nickname`) || this.getAttribute('nickname') || '' : this.getAttribute('nickname') || localStorage.getItem(`${this.roomNamePrefix}default-nickname`) || ''
    return super.renderCustomHTML(nickname, nickname, '', /* html */`
        <h4>Change your nickname:</h4>
      `, '', /* html */`
        <style protected>
          #set-default-nickname-wrapper {
            display: flex;
            gap: var(--grid-gap, 0.5em);
            padding: 0.5em 0 0;
            justify-content: end;
          }
        </style>
        <div id=set-default-nickname-wrapper grid-column="1/6">
          <input id=set-default-nickname type=checkbox ${this.hasAttribute('nickname-is-random') ? 'checked ' : ''}/><label for="set-default-nickname" class=italic>Set as default proposed nickname?</label>
        </div>
      `)
  }

  async updateNickName (nickname) {
    await this.dialogPromise
    if (this.getNicknameInput?.inputField) {
      this.getNicknameInput.inputField.setAttribute('placeholder', nickname)
      if (this.getNicknameInput.inputField.matches(':focus')) {
        this.getNicknameInput.inputField.addEventListener('blur', event => (this.getNicknameInput.inputField.value = nickname), { once: true })
      } else {
        this.getNicknameInput.inputField.value = nickname
      }
    }
  }

  get grid () {
    return this.dialog?.querySelector('wct-grid')
  }

  get getNicknameInput () {
    return this.grid?.root.querySelector('#input')
  }

  get getSetDefaultNickname () {
    return this.grid?.root.querySelector('#set-default-nickname')
  }

  get globalEventTarget () {
    // @ts-ignore
    return this._globalEventTarget || (this._globalEventTarget = self.Environment?.activeRoute || document.body)
  }
}
