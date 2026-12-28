const assert = require('node:assert/strict')
const { before, after, beforeEach, afterEach, test } = require('node:test')
const { createRequire } = require('node:module')
const path = require('node:path')

const consumerRequire = createRequire(path.join(process.env.TABLER_TEST_PACKAGE_DIR || path.join(__dirname, '..'), 'package.json'))
let window, React, h, createRoot, components, container, root

before(async () => {
  const { Window } = await import('happy-dom')
  window = new Window({ url: 'http://localhost/' })
  for (const key of ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'SVGElement',
    'MutationObserver', 'ResizeObserver', 'IntersectionObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) {
    const value = key === 'window' ? window : window[key]
    Object.defineProperty(globalThis, key, { configurable: true, value: typeof value === 'function' && /^[a-z]/.test(key) ? value.bind(window) : value })
  }
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  React = consumerRequire('react')
  h = React.createElement
  createRoot = consumerRequire('react-dom/client').createRoot
  components = consumerRequire(process.env.TABLER_TEST_PACKAGE_DIR || './dist/index.js')
})
beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await React.act(async () => root.unmount())
  container.remove()
})
after(() => window.happyDOM.abort())

const render = element => React.act(async () => root.render(element))
// Happy DOM does not synthesize the native click from Enter or Space.
async function activate(button) {
  assert.ok(button instanceof window.HTMLButtonElement)
  assert.equal(button.type, 'button')
  assert.equal(button.tabIndex, 0)
  await React.act(async () => {
    button.focus()
    assert.equal(document.activeElement, button)
    button.click()
  })
}

test('useModal permite cerrar la carga tras un await con los callbacks del mismo render', async () => {
  const { Modal, useModal } = components
  let finish
  const operation = new Promise(resolve => { finish = resolve })
  function Example() {
    const { showModal, openModal, closeModal, stateBody } = useModal()
    async function save() {
      openModal()
      await operation
      closeModal()
    }
    return h('div', null, h('button', { type: 'button', onClick: save }, 'Guardar'),
      showModal && h(Modal, { body: stateBody }))
  }
  await render(h(Example))
  await activate(container.querySelector('button'))
  assert.ok(container.querySelector('.modal-load'))
  await React.act(async () => finish())
  assert.equal(container.querySelector('.modal'), null)
})

test('Dropdown.Trigger y Dropdown.Menu comparten apertura, selección y Escape sin perder referencias', async () => {
  const { Dropdown } = components
  const trigger = React.createRef(), menu = React.createRef()
  let toggles = 0, selections = 0
  await render(h(Dropdown, null,
    h(Dropdown.Trigger, { rootRef: trigger, onClick: () => toggles++ }, 'Menú'),
    h(Dropdown.Menu, { rootRef: menu },
      h(Dropdown.Item, { onClick: () => selections++ }, 'Acción'),
      h(Dropdown.Item, { to: '/profile' }, 'Perfil'))))
  assert.equal(menu.current, null)
  await activate(trigger.current)
  assert.equal(trigger.current.getAttribute('aria-expanded'), 'true')
  assert.equal(menu.current.querySelector('a').getAttribute('href'), '/profile')
  await activate(menu.current.querySelector('.dropdown-item'))
  assert.equal(selections, 1)
  assert.equal(menu.current, null)
  await activate(trigger.current)
  await React.act(async () => trigger.current.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
  assert.equal(toggles, 2)
  assert.equal(trigger.current.getAttribute('aria-expanded'), 'false')
  assert.equal(menu.current, null)
})

test('Dropdown con triggerContent abre el menú hijo y respeta show explícito', async () => {
  const { Dropdown } = components
  const example = show => h(Dropdown, { triggerContent: 'Menú' },
    h(Dropdown.Menu, { show }, h(Dropdown.Item, null, 'Perfil')))
  await render(example())
  await activate(container.querySelector('button'))
  assert.ok(container.querySelector('.dropdown-menu'))
  await render(example(false))
  assert.equal(container.querySelector('.dropdown-menu'), null)
  await render(example(true))
  assert.ok(container.querySelector('.dropdown-menu'))
})

test('Tabs, Nav y Dropdown presentan acciones enfocables que no envían formularios', async () => {
  const { Tabs, Tab, Nav, Dropdown } = components
  let submissions = 0, actions = 0
  await render(h('form', { onSubmit: event => { event.preventDefault(); submissions++ } },
    h(Tabs, { initialTab: 'A' }, h(Tab, { title: 'A' }, 'Uno'), h(Tab, { title: 'B' }, 'Dos')),
    h(Nav, { itemsObjects: [{ value: 'Grupo', subItems: [{ value: 'Acción', onClick: () => actions++ }] }] }),
    h(Dropdown, { triggerContent: 'Menú', itemsObject: [{ value: 'Acción', onClick: () => actions++ }] })))
  const tab = container.querySelectorAll('.Tab_header_tabs .nav-link-item')[1]
  await activate(tab)
  assert.equal(tab.getAttribute('aria-pressed'), 'true')
  assert.equal(container.querySelector('.card-body').textContent, 'Dos')
  const trigger = container.querySelector('.nav-link-item[aria-expanded]')
  await activate(trigger)
  assert.equal(trigger.getAttribute('aria-expanded'), 'true')
  await activate(container.querySelector('.nav-item .dropdown-item'))
  assert.equal(trigger.getAttribute('aria-expanded'), 'false')
  await activate(container.querySelector('.tabler-dropdown-trigger'))
  await activate(container.querySelector('.dropdown-item'))
  assert.equal(actions, 2)
  assert.equal(submissions, 0)
})
