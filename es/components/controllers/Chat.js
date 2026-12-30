// @ts-check
import { WebWorker } from '../../../../event-driven-web-components-prototypes/src/WebWorker.js'

/**
 * textObj aka. Message container
 * the chat controller and molecules delete/remove messages but when as replyTo message it can show as deleted
 @typedef {{
  isSelf?: boolean,
  nickname?: string,
  sendNotifications?: boolean,
  text?: string,
  includesMagnet?: boolean,
  timestamp: number,
  uid: string,
  updatedNickname?: string,
  replyTo?: {
    timestamp: number,
    uid: string
  },
  deleted?: boolean,
  encrypted?: false | import('../../../../event-driven-web-components-prototypes/src/controllers/Crypto.js').ENCRYPTED&{
    key: {
      public: {name: string}
    }
  },
  decrypted?: boolean,
  type?: string,
  src?: string, // is iframeSrc
  id?: string, // share provider
  answered?: true,
  requested?: true
 }} TextObj
*/

/**
 * outgoing event
 @typedef {{
  getAll: () => Promise<TextObj[]>,
  getAdded: () => Promise<TextObj[]>,
  added: number,
  getDeleted: () => Promise<TextObj[]>,
  deleted: number
 }} ChatEventDetail
*/

/* global CustomEvent */
/* global self */

/**
 * Chat is a helper to keep all chat object in a yjs map and forwarding the proper events helping having an overview of all participants
 * NOTE: textObj === Message.js data
 *
 * @export
 * @function Chat
 * @param {CustomElementConstructor} [ChosenHTMLElement = HTMLElement]
 * @return {CustomElementConstructor | *}
 */
export const Chat = (ChosenHTMLElement = WebWorker()) => class Chat extends ChosenHTMLElement {
  /**
   * Creates an instance of yjs chats. The constructor will be called for every custom element using this class when initially created.
   *
   * @param {*} args
   */
  constructor (...args) {
    super(...args)

    this.usersEventListener = event => {
      if (event.detail.selfUser?.uid) this.uidResolve(event.detail.selfUser.uid)
      this.usersDataResolve(event.detail.getData)
      /**
       * Update the user data on changes
       *
       * @type {Promise<() => {allUsers: import("../../../../event-driven-web-components-yjs/src/es/controllers/Users.js").UsersContainer, users: import("../../../../event-driven-web-components-yjs/src/es/controllers/Users.js").UsersContainer}>}
       */
      this.usersData = Promise.resolve(event.detail.getData)
    }

    this.chatAddEventListener = async event => {
      const mandatoryData = {
        uid: await this.uid,
        nickname: await this.nickname,
        timestamp: Date.now(),
        sendNotifications: true, // servers websocket utils.js has this check,
        text: '', // must always include the text property
        encrypted: false
      }
      /** @type {any} */
      let textObj
      switch (event.detail.type) {
        case 'jitsi-video-started':
        case 'jitsi-video-stopped':
          textObj = {
            ...mandatoryData,
            type: event.detail.type,
            src: event.detail.iframeSrc,
            text: event.detail.type
          }
          break
        case 'share-provider':
          textObj = {
            ...mandatoryData,
            type: event.detail.type,
            id: event.detail.id,
            text: event.detail.input.value
          }
          break
        case 'key-request':
          textObj = {
            ...mandatoryData,
            type: event.detail.type,
            text: 'Requesting key...',
            key: event.detail.key,
            replyTo: {
              timestamp: event.detail.replyToTextObj.timestamp,
              uid: event.detail.replyToTextObj.uid
            }
          }
          break
        case 'key-answer':
          textObj = {
            ...mandatoryData,
            type: event.detail.type,
            text: `Private/public key encrypted message to user "${event.detail.receiver.nickname}" with key "${event.detail.keyName}". Waiting for acceptance of key: `,
            sharedEncrypted: event.detail.sharedEncrypted,
            keyName: event.detail.keyName,
            keyEpoch: event.detail.keyEpoch,
            replyTo: {
              timestamp: event.detail.replyToTextObj.timestamp,
              uid: event.detail.replyToTextObj.uid
            }
          }
          break
        default:
          if (event.detail.input.value) {
            textObj = {
              ...mandatoryData,
              text: event.detail.input.value,
              includesMagnet: event.detail.input.value.includes('magnet:')
            }
            // @ts-ignore
            if (event.detail.replyToTextObj) {
              // @ts-ignore
              textObj.replyTo = {
                timestamp: event.detail.replyToTextObj.timestamp,
                uid: event.detail.replyToTextObj.uid
              }
            }
            if (event.detail.noDeleteAnimation) textObj.noDeleteAnimation = true
            if (event.detail.sendNotifications === false) textObj.sendNotifications = false
            if (event.detail.clear !== false) event.detail.input.value = ''
          }
      }
      if (textObj) {
        const keyContainer = event.detail.key?.epoch
          ? await new Promise(resolve => this.dispatchEvent(new CustomEvent('yjs-get-key', {
            detail: {
              resolve,
              epoch: event.detail.key.epoch
            },
            bubbles: true,
            cancelable: true,
            composed: true
          })))
          : event.detail.noDefaultEncryption
            ? null
            : typeof event.detail.encrypt === 'string'
              ? await new Promise(resolve => this.dispatchEvent(new CustomEvent('yjs-get-key', {
                detail: {
                  resolve,
                  epoch: event.detail.encrypt
                },
                bubbles: true,
                cancelable: true,
                composed: true
              })))
              : await new Promise(resolve => this.dispatchEvent(new CustomEvent('yjs-get-active-room-default-key', {
                detail: {
                  resolve
                },
                bubbles: true,
                cancelable: true,
                composed: true
              })))
        if (keyContainer) {
          /** @type {{keyContainers: import('../../../../event-driven-web-components-prototypes/src/controllers/Crypto.js').JSON_WEB_KEY_TO_CRYPTOKEY_ERROR | import('../../../../event-driven-web-components-yjs/src/es/controllers/Keys.js').KEY_CONTAINERS | null, encrypted: import('../../../../event-driven-web-components-prototypes/src/controllers/Crypto.js').ENCRYPTED | import('../../../../event-driven-web-components-prototypes/src/controllers/Crypto.js').ENCRYPTED_ERROR | import('../../../../event-driven-web-components-prototypes/src/controllers/Crypto.js').JSON_WEB_KEY_TO_CRYPTOKEY_ERROR}} */
          const { encrypted } = await new Promise(resolve => this.dispatchEvent(new CustomEvent('yjs-encrypt', {
            detail: {
              resolve,
              text: JSON.stringify({
                text: textObj.text,
                id: textObj.id,
                src: textObj.src,
                uid: textObj.uid,
                timestamp: textObj.timestamp
              }),
              key: keyContainer
            },
            bubbles: true,
            cancelable: true,
            composed: true
          })))
          // @ts-ignore
          if (!encrypted.error) {
            // @ts-ignore
            const peek = encrypted.text.substring(0, 10)
            textObj.text = `encrypted: ${peek}...`
            textObj.id = `encrypted: ${peek}...`
            textObj.src = `encrypted: ${peek}...`
            textObj.encrypted = encrypted
            textObj.encrypted.key.public = keyContainer.public
          }
        }
        (await this.array).push([textObj])
      }
    }

    this.chatFindEventListener = async event => {
      // propNames have to be supplied as expl.: 'key.epoch'
      try {
        // @ts-ignore
        event.detail.resolve(await this.webWorker(Chat.enrichTextObj, (await this.array).toArray().filter(message => {
          const value = event.detail.propNames.split('.').reduce((acc, propName) => {
            if (acc[propName]) return acc[propName]
            return acc
          }, message)
          return value === message
            ? null
            : value === event.detail.value
        }), await this.uid, (await (await this.usersData)()).allUsers))
      } catch (error) {
        // always answer, else the caller waits forever
        console.error('chatFindEventListener:', error)
        event.detail.resolve([])
      }
    }

    // wait for previous delete to finish before running next delete since the crdt array is async and else leads to this error: https://discuss.yjs.dev/t/deleting-multiple-array-elements-by-indexes/826
    this.queue = []
    this.chatDeleteEventListener = async event => {
      const queuePromiseAll = Promise.all(this.queue)
      let queueResolve
      const queuePromise = new Promise(resolve => (queueResolve = resolve))
      this.queue.push(queuePromise)
      await queuePromiseAll
      let index = -1
      try {
        // check that the uid of the message to delete is the same as this local users uid
        // only people in possession of key can see type=key-request messages and for that are also allowed to delete those
        if ((event.detail.forceDelete || event.detail.uid === await this.uid || event.detail.type === 'key-request') && (index = (await this.array).toArray().findIndex(message => message.timestamp === event.detail.timestamp && message.uid === event.detail.uid)) !== -1) (await this.array).delete(index, 1)
      } finally {
        // release the queue also when the delete throws, else every later chat-delete waits forever
        // @ts-ignore
        queueResolve()
        this.queue.splice(this.queue.indexOf(queuePromise), 1)
      }
    }

    this.chatObserveEventListener = async event => {
      let getAllResult = null
      const getAll = async () => {
        if (getAllResult) return getAllResult
        // @ts-ignore
        return this.storeTextObjs((getAllResult = await this.webWorker(Chat.enrichTextObj, event.detail.type.toArray(), await this.uid, (await (await this.usersData)()).allUsers)))
      }
      let getAddedResult = null
      const getAdded = async () => {
        if (getAddedResult) return getAddedResult
        // @ts-ignore
        // one yjs Item can hold several messages (consecutive inserts of one client get merged, e.g. after a resync): one textObj per arr entry
        const addedItems = Array.from(event.detail.yjsEvent?.changes?.added || []).flatMap(item => item.content?.arr || [])
        return this.storeTextObjs((getAddedResult = addedItems.length
          // @ts-ignore
          ? await this.webWorker(Chat.enrichTextObj, addedItems, await this.uid, (await (await this.usersData)()).allUsers)
          : Promise.resolve([]))
        )
      }
      let getDeletedResult = null
      const getDeleted = async () => {
        if (getDeletedResult) return getDeletedResult
        // @ts-ignore
        // one yjs Item can hold several messages (a run of one client deleted in one update, e.g. after a resync): Object.assign(...arr)
        // folded them into one textObj, only one message got removed, the others stayed as ghosts until reload
        const deletedItems = Array.from(event.detail.yjsEvent?.changes?.deleted || []).flatMap(item => item.content?.arr || [])
        return this.storeTextObjs((getDeletedResult = deletedItems.length
          // @ts-ignore
          ? await this.webWorker(Chat.enrichTextObj, deletedItems, await this.uid, (await (await this.usersData)()).allUsers)
          : Promise.resolve([])
        ), true)
      }
      /** @type {ChatEventDetail} */
      const detail = {
        // enrich the chat object with the info if it has been self
        getAll,
        getAdded,
        added: event.detail.yjsEvent?.changes?.added?.size,
        getDeleted,
        deleted: event.detail.yjsEvent?.changes?.deleted?.size
      }
      this.chatEventDetailResolve(detail)
      this.chatEventDetail = Promise.resolve(detail)
      this.dispatchEvent(new CustomEvent('yjs-chat-update', {
        detail,
        bubbles: true,
        cancelable: true,
        composed: true
      }))
    }

    this.getChatEventDetailEventListener = event => {
      if (event && event.detail && event.detail.resolve) return event.detail.resolve(this.chatEventDetail)
      this.dispatchEvent(new CustomEvent('yjs-chat-event-detail', {
        /** @type {Promise<ChatEventDetail>} */
        detail: this.chatEventDetail,
        bubbles: true,
        cancelable: true,
        composed: true
      }))
    }

    this.getTextObjEventListener = async event => {
      let textObj = this.allTextObjsInSync.get(Chat.getTextObjKey(event.detail.textObj))
      // @ts-ignore
      try {
        // @ts-ignore
        if (textObj) textObj = (await this.webWorker(Chat.enrichTextObj, [textObj], await this.uid, (await (await this.usersData)()).allUsers))[0]
      } catch (error) {
        // answer with the not enriched textObj, else the caller waits forever
        console.error('getTextObjEventListener:', error)
      }
      event.detail.resolve(textObj)
    }

    this.getTimestampsOfMessages = async event => event.detail.resolve(Array.from(this.allTextObjsInSync).map(([key, value]) => value.timestamp))

    /**
     * Keeps all chatObserveEventListener received textObj (aka. Message.js data) in the runtime with the most recent UNPACKED (function getAll, etc. executed) representation
     * Short: Represents all textObj by last unpacked state in sync
     *
     * @type {Map<string, TextObj>}
     */
    this.allTextObjsInSync = new Map()

    this.nicknameEventListener = event => (this.nickname = Promise.resolve(event.detail.nickname))

    /** @type {(ChatEventDetail)=>void} */
    this.chatEventDetailResolve = map => map
    /** @type {Promise<ChatEventDetail>} */
    this.chatEventDetail = new Promise(resolve => (this.chatEventDetailResolve = resolve))

    /** @type {(any)=>void} */
    this.uidResolve = map => map
    /** @type {Promise<string>} */
    this.uid = new Promise(resolve => (this.uidResolve = resolve))

    /** @type {(any)=>void} */
    this.nicknameResolve = map => map
    /** @type {Promise<string>} */
    this.nickname = new Promise(resolve => (this.nicknameResolve = resolve)).then(({ nickname }) => nickname)

    /** @type {(any)=>void} */
    this.usersDataResolve = map => map
    /** @type {Promise<() => {allUsers: import("../../../../event-driven-web-components-yjs/src/es/controllers/Users.js").UsersContainer, users: import("../../../../event-driven-web-components-yjs/src/es/controllers/Users.js").UsersContainer}>} */
    this.usersData = new Promise(resolve => (this.usersDataResolve = resolve))

    /** @type {(any)=>void} */
    this.arrayResolve = map => map
    /** @type {Promise<any>} */
    this.array = new Promise(resolve => (this.arrayResolve = resolve)).then(result => {
      this.chatObserveEventListener({ detail: { type: result.type } })
      return result.type
    })
  }

  connectedCallback () {
    this.addEventListener('chat-add', this.chatAddEventListener)
    this.addEventListener('chat-delete', this.chatDeleteEventListener)
    this.addEventListener('chat-find', this.chatFindEventListener)
    this.addEventListener('chat-get-text-obj', this.getTextObjEventListener)
    this.addEventListener('yjs-get-chat-event-detail', this.getChatEventDetailEventListener)
    this.globalEventTarget.addEventListener('yjs-get-timestamps-of-messages', this.getTimestampsOfMessages)
    this.globalEventTarget.addEventListener('yjs-users', this.usersEventListener)
    this.globalEventTarget.addEventListener('yjs-chat-observe', this.chatObserveEventListener)
    this.globalEventTarget.addEventListener('yjs-nickname', this.nicknameEventListener)
    if (this.isConnected) this.connectedCallbackOnce()
  }

  connectedCallbackOnce () {
    this.dispatchEvent(new CustomEvent('yjs-doc', {
      detail: {
        command: 'getArray',
        arguments: ['chat-test-1'], // this could be simply 'chat' but since it has been in use with the name 'chat-test-1', we can not change it without breaking all older chats. So keep it!
        observe: 'yjs-chat-observe',
        resolve: this.arrayResolve
      },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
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
    this.removeEventListener('chat-add', this.chatAddEventListener)
    this.removeEventListener('chat-delete', this.chatDeleteEventListener)
    this.removeEventListener('chat-find', this.chatFindEventListener)
    this.removeEventListener('chat-get-text-obj', this.getTextObjEventListener)
    this.removeEventListener('yjs-get-chat-event-detail', this.getChatEventDetailEventListener)
    this.globalEventTarget.removeEventListener('yjs-get-timestamps-of-messages', this.getTimestampsOfMessages)
    this.globalEventTarget.removeEventListener('yjs-users', this.usersEventListener)
    this.globalEventTarget.removeEventListener('yjs-chat-observe', this.chatObserveEventListener)
    this.globalEventTarget.removeEventListener('yjs-nickname', this.nicknameEventListener)
  }

  /**
   * @param {TextObj[]} textObjs
   * @param {boolean} [remove=false]
   * @return {TextObj[]}
   */
  storeTextObjs (textObjs, remove = false) {
    textObjs.forEach(textObj => {
      this.allTextObjsInSync[remove ? 'delete' : 'set'](Chat.getTextObjKey(textObj), textObj)
      if (remove) {
        this.dispatchEvent(new CustomEvent('chat-deleted', {
          detail: textObj,
          bubbles: true,
          cancelable: true,
          composed: true
        }))
      }
    })
    return textObjs
  }

  /**
   * @static
   * @param {TextObj} textObj
   * @return {string}
   */
  static getTextObjKey (textObj) {
    return `${textObj.timestamp}_${textObj.uid}`
  }

  /**
   *
   *
   * @static
   * @param {TextObj[]} type
   * @param {string} uid
   * @param {import("../../../../event-driven-web-components-yjs/src/es/controllers/Users.js").UsersContainer} allUsers
   * @return {TextObj[]}
   */
  static enrichTextObj (type, uid, allUsers) {
    return type.map(textObj => ({
      ...textObj,
      isSelf: textObj.uid === uid,
      // @ts-ignore
      updatedNickname: allUsers.get(textObj.uid)?.nickname || textObj.nickname
    }))
  }

  get globalEventTarget () {
    // @ts-ignore
    return this._globalEventTarget || (this._globalEventTarget = self.Environment?.activeRoute || document.body)
  }
}
