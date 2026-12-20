// @ts-check
import Dialog from '../../../../../../web-components-toolbox/src/es/components/molecules/dialog/Dialog.js'
import { escapeHTML } from '../../../../../../event-driven-web-components-prototypes/src/helpers/Helpers.js'

/* global Environment */

/**
* @export
* @class SetStringDialog
* https://developer.mozilla.org/en-US/docs/Web/HTML/Element/dialog
* @type {CustomElementConstructor}
*/
export default class SetStringDialog extends Dialog {
  connectedCallback () {
    if (this.shouldRenderCustomHTML()) this.renderCustomHTML()
    return super.connectedCallback()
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
      :host {
        --p-font-size: 0.75em;
        --p-font-style: italic;
        --button-primary-width: 100%;
        --button-primary-height: 100%;
        --wct-input-input-height: 100%;
        --wct-input-height: var(--wct-input-input-height);
        --wct-input-border-radius: var(--border-radius) 0 0 var(--border-radius);
        --button-primary-border-radius: 0 var(--border-radius) var(--border-radius) 0;
        --wct-input-placeholder-color: lightgray;
      }
      :host > dialog {
        scrollbar-color: var(--color) var(--background-color);
        scrollbar-width: thin;
      }
    `, undefined, false)
    return result
  }

  /**
   * Render HTML
   * this function must be called in sync
   * placeholder and value get escapeHTML
   * does not use escapeHTML on prependDialog, appendDialog, prependGridSection and appendGridSection
   *
   * @returns Promise<void>
   */
  renderCustomHTML (placeholder, value, prependDialog = '', appendDialog = '', prependGridSection = '', appendGridSection = '') {
    this.html = /* html */`
      <dialog>
        ${prependDialog}
        <wct-menu-icon id="close" no-aria class="open sticky" namespace="menu-icon-close-" no-click background style="--outline-style-focus-visible: none;"></wct-menu-icon>
        ${appendDialog}
      </dialog>
    `
    return Promise.all([
      this.dialogPromise,
      this.fetchModules([
        {
          // @ts-ignore
          path: `${this.importMetaUrl}../../../../../../web-components-toolbox/src/es/components/organisms/grid/Grid.js?${Environment?.version || ''}`,
          name: 'wct-grid'
        },
        {
          // @ts-ignore
          path: `${this.importMetaUrl}../../../../../../web-components-toolbox/src/es/components/atoms/button/Button.js?${Environment?.version || ''}`,
          name: 'wct-button'
        },
        {
          // @ts-ignore
          path: `${this.importMetaUrl}../../../../../../web-components-toolbox/src/es/components/atoms/input/Input.js?${Environment?.version || ''}`,
          name: 'wct-input'
        },
        {
          // @ts-ignore
          path: `${this.importMetaUrl}../../../../../../web-components-toolbox/src/es/components/atoms/menuIcon/MenuIcon.js?${Environment?.version || ''}`,
          name: 'wct-menu-icon'
        }
      ])
    ]).then(() => {
      const div = document.createElement('div')
      div.innerHTML = /* html */`
        <wct-grid auto-fill="20%">
          <section>
            ${prependGridSection}
            <wct-input id="input" maxlength="500" inputId="input" placeholder="${escapeHTML(placeholder)}" namespace="wct-input-" namespace-fallback grid-column="1/5" value="${escapeHTML(value)}" submit-search autofocus force></wct-input>
            <wct-button namespace="button-primary-" request-event-name="submit-input">set</wct-button>
            ${appendGridSection}
          </section>
        </wct-grid>
      `
      Array.from(div.childNodes).forEach(node => this.dialog.appendChild(node))
    })
  }

  get grid () {
    return this.root.querySelector('wct-grid')
  }

  get input () {
    return this.grid.root.querySelector('wct-input')
  }
}
