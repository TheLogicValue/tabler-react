const assert = require('node:assert/strict')
const { before, after, afterEach, test } = require('node:test')
const { createRequire } = require('node:module')
const path = require('node:path')

// The same interaction suite runs against the built package on React 19 and
// against the packed package installed in a separate React 18 consumer.
const consumerRequire = createRequire(path.join(process.env.TABLER_TEST_PACKAGE_DIR || path.join(__dirname, '..'), 'package.json'))
let window, React, createRoot, components, MemoryRouter, container, root
let errors = []
const originalError = console.error

before(async () => {
  const { Window } = await import('happy-dom')
  window = new Window({ url: 'http://localhost/' })
  for (const key of ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'SVGElement',
    'MutationObserver', 'ResizeObserver', 'IntersectionObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) {
    const value = key === 'window' ? window : window[key]
    Object.defineProperty(globalThis, key, { configurable: true, value: typeof value === 'function' && /^[a-z]/.test(key) ? value.bind(window) : value })
  }
  // Happy DOM has no layout engine. Give focus-trap visible rectangles; actual
  // edge collisions and scroll/resize geometry are checked in the browser demo.
  window.HTMLElement.prototype.getClientRects = function () { return [this.getBoundingClientRect()] }
  window.HTMLElement.prototype.getBoundingClientRect = () => new window.DOMRect(100, 100, 150, 40)
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  React = consumerRequire('react')
  createRoot = consumerRequire('react-dom/client').createRoot
  components = consumerRequire(process.env.TABLER_TEST_PACKAGE_DIR || './dist/index.js')
  MemoryRouter = consumerRequire('react-router-dom').MemoryRouter
  console.error = (...args) => { errors.push(args.map(String).join(' ')); originalError(...args) }
})

afterEach(async () => {
  if (root) await React.act(async () => root.unmount())
  container?.remove()
  root = null
  const currentErrors = errors
  errors = []
  assert.deepEqual(currentErrors, [], 'No debe haber errores ni avisos de React')
})
after(() => { console.error = originalError; window.happyDOM.abort() })

async function render(element) {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await React.act(async () => { root.render(element); await new Promise(resolve => setTimeout(resolve, 30)) })
}
async function click(element) {
  assert.ok(element, 'El control debe existir')
  await React.act(async () => { element.focus(); element.click(); await new Promise(resolve => setTimeout(resolve, 30)) })
}
async function key(element, value) {
  await React.act(async () => element.dispatchEvent(new window.KeyboardEvent('keydown', { key: value, bubbles: true })))
}

test('Icon mantiene los siete callbacks en su raíz y Text reenvía eventos nativos', async () => {
  const { Icon, Text } = components
  const events = []
  const record = name => event => events.push([name, event.currentTarget.tagName])
  for (const link of [false, true]) {
    const props = Object.fromEntries(['onClick', 'onMouseEnter', 'onMouseLeave', 'onPointerEnter', 'onPointerLeave', 'onFocus', 'onBlur'].map(name => [name, record(name)]))
    const example = React.createElement(Icon, { ...props, name: 'check', link })
    if (!root) await render(example)
    else await React.act(async () => root.render(example))
    const element = container.firstElementChild
    events.length = 0
    await React.act(async () => {
      element.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
      element.dispatchEvent(new window.MouseEvent('mouseover', { bubbles: true, relatedTarget: document.body }))
      element.dispatchEvent(new window.MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }))
      element.dispatchEvent(new window.PointerEvent('pointerover', { bubbles: true, relatedTarget: document.body }))
      element.dispatchEvent(new window.PointerEvent('pointerout', { bubbles: true, relatedTarget: document.body }))
      element.dispatchEvent(new window.FocusEvent('focusin', { bubbles: true }))
      element.dispatchEvent(new window.FocusEvent('focusout', { bubbles: true }))
    })
    assert.deepEqual(events, Object.keys(props).map(name => [name, link ? 'A' : 'I']))
  }
  await React.act(async () => root.render(React.createElement(Text, { RootComponent: 'button', type: 'button', onClick: record('textClick') }, 'Acción')))
  await click(container.querySelector('button'))
  assert.deepEqual(events.at(-1), ['textClick', 'BUTTON'])
})

test('Avatar y las raíces nativas de Button conservan callbacks y referencias', async () => {
  const { Avatar, Button } = components
  for (const variant of ['avatar', 'button', 'input', 'a']) {
    const calls = []
    const names = ['onClick', 'onMouseEnter', 'onMouseLeave', 'onPointerEnter', 'onPointerLeave', ...(variant === 'avatar' ? [] : ['onFocus', 'onBlur'])]
    const handlers = Object.fromEntries(names.map(name => [name, event => calls.push([name, event.currentTarget.tagName])]))
    const rootRef = React.createRef()
    const element = variant === 'avatar' ? React.createElement(Avatar, handlers, 'AB')
      : React.createElement(Button, { ...handlers, RootComponent: variant, type: variant === 'a' ? undefined : 'button', rootRef }, variant === 'input' ? undefined : 'Acción')
    if (!root) await render(element)
    else await React.act(async () => root.render(element))
    const target = container.firstElementChild
    if (variant !== 'avatar') assert.equal(rootRef.current, target)
    await React.act(async () => {
      target.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
      target.dispatchEvent(new window.MouseEvent('mouseover', { bubbles: true, relatedTarget: document.body }))
      target.dispatchEvent(new window.MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }))
      target.dispatchEvent(new window.PointerEvent('pointerover', { bubbles: true, relatedTarget: document.body }))
      target.dispatchEvent(new window.PointerEvent('pointerout', { bubbles: true, relatedTarget: document.body }))
      target.dispatchEvent(new window.FocusEvent('focusin', { bubbles: true }))
      target.dispatchEvent(new window.FocusEvent('focusout', { bubbles: true }))
    })
    assert.deepEqual(calls, names.map(name => [name, variant === 'avatar' ? 'SPAN' : variant.toUpperCase()]))
    await React.act(async () => root.unmount())
    root = null
    container.remove()
    assert.equal(rootRef.current, null)
  }
})

test('Dropdown conserva refs de disparadores forwardRef y memo y el callback original', async () => {
  const { Dropdown } = components
  const Forwarded = React.forwardRef(function Forwarded(props, ref) { return React.createElement('button', { ...props, ref, type: 'button' }, 'Disparador') })
  for (const Trigger of [Forwarded, React.memo(Forwarded)]) {
    const ref = React.createRef()
    let calls = 0
    await render(React.createElement(Dropdown, { trigger: React.createElement(Trigger, { ref, onClick: () => calls++ }), itemsObject: [{ value: 'Opción' }] }))
    assert.equal(ref.current, container.querySelector('button'))
    await click(ref.current)
    assert.equal(calls, 1)
    assert.ok(container.querySelector('.dropdown-menu'))
    await key(ref.current, 'Escape')
    assert.equal(container.querySelector('.dropdown-menu'), null)
    await React.act(async () => root.unmount())
    root = null
    container.remove()
    assert.equal(ref.current, null)
  }
})

test('Alert ejecuta sus callbacks, se cierra y no envía el formulario', async () => {
  const { Alert } = components
  let dismissed = 0, clicked = 0, submitted = 0
  await render(React.createElement('form', { onSubmit: event => { event.preventDefault(); submitted++ } },
    React.createElement(Alert, { type: 'warning', isDismissible: true, onDismissClick: () => dismissed++, onClick: () => clicked++ }, 'Aviso')))
  await click(container.querySelector('button[aria-label="Close alert"]'))
  assert.equal(container.querySelector('[role="alert"]'), null)
  assert.equal(dismissed, 1)
  assert.equal(clicked, 1)
  assert.equal(submitted, 0)
})

test('Notificaciones y cuenta conservan presets, callbacks y prioridad de children', async () => {
  const { Notification, AccountDropdown } = components
  let marked = 0, actions = 0
  await render(React.createElement('div', null,
    React.createElement(Notification.Tray, { unread: true, markAllAsRead: () => marked++, notificationsObjects: [{ message: 'Aviso del objeto', time: 'Ahora', unread: true }] }),
    React.createElement(AccountDropdown, { name: 'Ana', options: ['profile', 'divider', { value: 'Acción propia', onClick: () => actions++ }] })))
  await click(container.querySelectorAll('button.tabler-dropdown-trigger')[0])
  assert.ok(container.textContent.includes('Aviso del objeto'))
  await click([...container.querySelectorAll('button.dropdown-item')].find(element => element.textContent === 'Mark all as read'))
  assert.equal(marked, 1)
  await click(container.querySelectorAll('button.tabler-dropdown-trigger')[1])
  assert.equal(container.querySelector('a[href="/profile"]').textContent.trim(), 'Profile')
  assert.ok(container.querySelector('.dropdown-divider'))
  await click([...container.querySelectorAll('button.dropdown-item')].find(element => element.textContent === 'Acción propia'))
  assert.equal(actions, 1)
  await React.act(async () => root.render(React.createElement(Notification.Tray, { notificationsObjects: [{ message: 'Ignorado' }] }, React.createElement(Notification, { message: 'Hijo prioritario' }))))
  await click(container.querySelector('button'))
  assert.ok(container.textContent.includes('Hijo prioritario'))
  assert.equal(container.textContent.includes('Ignorado'), false)
})

test('Nav actualiza la ruta activa mediante RouterContextProvider tras navegar', async () => {
  const { Nav, RouterContextProvider } = components
  const { Link, useLocation } = consumerRequire('react-router-dom')
  // Keep Nav's legacy exact contract; React Router 7 adapters must consume it.
  const RouterLink = React.forwardRef(function RouterLink({ exact, ...props }, ref) {
    return React.createElement(Link, { ...props, ref })
  })
  function Context({ callback }) { return React.createElement(RouterContextProvider, { callback, location: useLocation() }) }
  await render(React.createElement(MemoryRouter, { initialEntries: ['/first'] },
    React.createElement(Nav, { routerContextComponentType: Context, itemsObjects: [{ value: 'Primero', to: '/first', LinkComponent: RouterLink }, { value: 'Segundo', to: '/second', LinkComponent: RouterLink }] })))
  assert.equal(container.querySelector('a.active').textContent, 'Primero')
  await click(container.querySelector('a[href="/second"]'))
  assert.equal(container.querySelector('a.active').textContent, 'Segundo')
})

test('Site.Wrapper alterna la navegación móvil y libera su listener de resize', async () => {
  const { Site } = components
  const width = window.innerWidth
  window.innerWidth = 800
  let added = 0, removed = 0, listener
  const add = window.addEventListener.bind(window), remove = window.removeEventListener.bind(window)
  window.addEventListener = (type, callback, options) => { if (type === 'resize') { added++; listener = callback } return add(type, callback, options) }
  window.removeEventListener = (type, callback, options) => { if (type === 'resize' && callback === listener) removed++; return remove(type, callback, options) }
  try {
    const props = { headerProps: { darkImageUrl: '/logo.svg' }, navProps: { itemsObjects: [{ value: 'Inicio', to: '/' }] }, footerProps: {}, vertical: true }
    await render(React.createElement(Site.Wrapper, props, 'Contenido'))
    const nav = () => container.querySelector('.header.p-0')
    assert.equal(nav().classList.contains('collapse'), true)
    await click(container.querySelector('button[aria-label="Toggle navigation"]'))
    assert.equal(nav().classList.contains('collapse'), false)
    await React.act(async () => { window.innerWidth = 1200; window.dispatchEvent(new window.Event('resize')) })
    assert.ok(container.querySelector('.wrapper .navbar-vertical'))
    await React.act(async () => { window.innerWidth = 800; window.dispatchEvent(new window.Event('resize')) })
    assert.ok(container.querySelector('button[aria-label="Toggle navigation"]'))
    assert.equal(added, 1)
    await React.act(async () => root.unmount())
    root = null
    assert.equal(removed, 1)
    await React.act(async () => window.dispatchEvent(new window.Event('resize')))
  } finally { window.innerWidth = width; window.addEventListener = add; window.removeEventListener = remove }
})

test('NavBarMenu admite hojas sin destino, sin icono e índices de ruta inexistentes', async () => {
  const { NavBarMenu } = components
  await render(React.createElement(MemoryRouter, null, React.createElement(NavBarMenu, { rootIndex: 99, items: [{ value: 'Etiqueta' }, { value: 'Ruta', to: '/details', LinkComponent: true }] })))
  assert.ok(container.textContent.includes('Etiqueta'))
  assert.equal(container.querySelector('a[href="/details"]').textContent, 'Ruta')
  assert.equal(container.querySelector('i.fe-undefined'), null)
})

test('Accordion mantiene su estado local y Breadcrumb comunica los paths sin enviar formularios', async () => {
  const selected = [], path = { pathname: '/datos' }
  let submissions = 0
  const example = collapseDefault => React.createElement('form', { onSubmit: event => { event.preventDefault(); submissions++ } },
    React.createElement(components.Accordion, { accordionButton: 'Detalles', collapseDefault }, 'Contenido'),
    React.createElement(components.Breadcrumb, { crumbs: [{ name: 'Inicio', path: '/' }, { name: 'Datos', path }], selected: value => selected.push(value) }))
  await render(example(true))
  assert.equal(container.querySelector('.accordion-collapse').classList.contains('show'), false)
  await click(container.querySelector('.accordion-button'))
  assert.equal(container.querySelector('.accordion-collapse').classList.contains('show'), true)
  await React.act(async () => root.render(example(true)))
  assert.equal(container.querySelector('.accordion-collapse').classList.contains('show'), true, 'La prop solo inicializa el estado')
  await click(container.querySelector('.accordion-button'))
  assert.equal(container.querySelector('.accordion-collapse').classList.contains('show'), false)
  const crumbs = container.querySelectorAll('.breadcrumb button')
  await click(crumbs[0])
  await click(crumbs[1])
  assert.deepEqual(selected, ['/', path])
  assert.equal(selected[1], path, 'El consumidor recibe la misma referencia de path')
  assert.ok(crumbs[1].classList.contains('disabled'))
  assert.equal(crumbs[1].disabled, false, 'La última miga conserva la apariencia deshabilitada heredada')
  assert.equal(submissions, 0)
})

test('SearchBar y su hook conservan eventos, normalización y control del filtro por el consumidor', async () => {
  let submissions = 0
  const clicked = [], keys = [], handlers = []
  function Example() {
    const search = components.useSearchBar()
    handlers.push(search.handleChangeFilter)
    return React.createElement('form', { onSubmit: event => { event.preventDefault(); submissions++ } },
      React.createElement(components.SearchBar, { onKeyUp: event => { keys.push([event.key, event.currentTarget.tagName]); search.handleChangeFilter(event) }, onClick: (...args) => clicked.push(args) }),
      React.createElement('output', null, search.filter ?? '(vacío)'),
      React.createElement('button', { type: 'button', onClick: () => search.setFilter(previous => previous ? previous + '!' : undefined) }, 'Actualizar'),
      React.createElement('button', { type: 'button', onClick: () => search.setFilter(undefined) }, 'Limpiar'),
      React.createElement('button', { type: 'button', onClick: () => search.handleChangeFilter({ target: { value: '  Manual  ' } }) }, 'Evento externo'),
      React.createElement('input', { 'aria-label': 'Cambio nativo', onChange: search.handleChangeFilter }))
  }
  await render(React.createElement(Example))
  const input = container.querySelector('.input-search-bar input')
  assert.equal(container.querySelector('output').textContent, '(vacío)')
  await changeControl(input, '  Atlas Global  ')
  await React.act(async () => input.dispatchEvent(new window.KeyboardEvent('keyup', { key: 'a', bubbles: true })))
  assert.equal(container.querySelector('output').textContent, 'Atlas Global')
  assert.equal(input.value, '  Atlas Global  ', 'El hook no controla ni reescribe el campo')
  assert.deepEqual(keys, [['a', 'INPUT']])
  await click(container.querySelector('.input-search-bar button'))
  assert.deepEqual(clicked, [[]], 'El botón comunica la acción sin argumentos')
  await click([...container.querySelectorAll('button')].find(button => button.textContent === 'Actualizar'))
  assert.equal(container.querySelector('output').textContent, 'Atlas Global!')
  await click([...container.querySelectorAll('button')].find(button => button.textContent === 'Limpiar'))
  assert.equal(container.querySelector('output').textContent, '(vacío)')
  assert.equal(input.value, '  Atlas Global  ')
  await changeControl(input, '   ')
  await React.act(async () => input.dispatchEvent(new window.KeyboardEvent('keyup', { key: 'Backspace', bubbles: true })))
  assert.equal(container.querySelector('output').textContent, '(vacío)')
  await click([...container.querySelectorAll('button')].find(button => button.textContent === 'Evento externo'))
  assert.equal(container.querySelector('output').textContent, 'Manual')
  await changeControl(container.querySelector('[aria-label="Cambio nativo"]'), '  Cambio  ')
  assert.equal(container.querySelector('output').textContent, 'Cambio')
  assert.ok(handlers.every(handler => handler === handlers[0]), 'El callback conserva su identidad entre renders')
  assert.equal(submissions, 0)
})

test('ProtectedRoute conserva destinos, children, Outlet y la opción replace del historial', async () => {
  const { Routes, Route, useLocation, useNavigate } = consumerRequire('react-router-dom')
  function Probe() {
    const location = useLocation(), navigate = useNavigate()
    return React.createElement(React.Fragment, null, React.createElement('output', null, location.pathname + location.search + location.hash),
      React.createElement('button', { type: 'button', onClick: () => navigate(-1) }, 'Atrás'))
  }
  function Example({ allowed, replace }) {
    return React.createElement(MemoryRouter, { initialEntries: ['/inicio', '/privado'], initialIndex: 1 }, React.createElement(Probe),
      React.createElement(Routes, null,
        React.createElement(Route, { path: '/inicio', element: React.createElement('p', null, 'Inicio') }),
        React.createElement(Route, { path: '/login', element: React.createElement('p', null, 'Acceso denegado') }),
        React.createElement(Route, { element: React.createElement(components.ProtectedRoute, { isAllowed: allowed, replace, redirectTo: { pathname: '/login', search: '?return=privado', hash: '#form' } }) },
          React.createElement(Route, { path: '/privado', element: React.createElement('p', null, 'Contenido privado') }))))
  }
  for (const replace of [undefined, false]) {
    const example = allowed => React.createElement(Example, { key: String(replace), allowed, replace })
    if (!root) await render(example(false))
    else await React.act(async () => root.render(example(false)))
    assert.equal(container.querySelector('output').textContent, '/login?return=privado#form')
    assert.ok(container.textContent.includes('Acceso denegado'))
    await React.act(async () => root.render(example(true)))
    await click(container.querySelector('button'))
    assert.equal(container.querySelector('output').textContent, replace === false ? '/privado' : '/inicio')
    if (replace === false) assert.ok(container.textContent.includes('Contenido privado'), 'Sin children se muestra el Outlet')
  }
  await React.act(async () => root.render(React.createElement(components.ProtectedRoute, { isAllowed: true }, React.createElement('strong', null, 'Children directo'))))
  assert.equal(container.innerHTML, '<strong>Children directo</strong>')
  await React.act(async () => root.render(React.createElement(MemoryRouter, { initialEntries: ['/privado'] },
    React.createElement(Routes, null, React.createElement(Route, { path: '/privado', element: React.createElement(components.ProtectedRoute, { isAllowed: false }) }),
      React.createElement(Route, { path: '/', element: React.createElement('p', null, 'Redirección predeterminada') })))))
  assert.equal(container.textContent, 'Redirección predeterminada')
})

test('Media.BodySocial conserva el foco de sus enlaces y los textos de ayuda heredados', async () => {
  await render(React.createElement(components.Media.BodySocial, { name: 'Ana', workTitle: 'Revisión', phone: '123', skype: 'equipo' }))
  const links = container.querySelectorAll('a')
  assert.equal(links.length, 2)
  assert.equal(links[0].getAttribute('href'), '/Profile')
  await React.act(async () => { links[0].focus(); await new Promise(resolve => setTimeout(resolve, 30)) })
  assert.equal(container.querySelector('[role=tooltip]').textContent, '+1 234-567-8901')
  await key(links[0], 'Escape')
  assert.equal(container.querySelector('[role=tooltip]'), null)
  await React.act(async () => { links[1].focus(); await new Promise(resolve => setTimeout(resolve, 30)) })
  assert.equal(container.querySelector('[role=tooltip]').textContent, '@skypename')
})

test('CommentsCard mantiene el input y el botón del formulario auxiliar', async () => {
  await render(React.createElement(components.CommentsCard, null, 'Contenido heredado ignorado'))
  const form = container.querySelector('form'), input = form.querySelector('input'), button = form.querySelector('button')
  const submitted = []
  form.addEventListener('submit', event => { event.preventDefault(); submitted.push(input.value) })
  assert.equal(input.placeholder, 'Message')
  assert.equal(button.type, 'submit', 'El auxiliar conserva el envío nativo de su formulario')
  await changeControl(input, 'Comentario local')
  await click(button)
  assert.deepEqual(submitted, ['Comentario local'])
  assert.equal(container.textContent.includes('Contenido heredado ignorado'), false)
})

test('withTouchedErrors conserva blur, cambios y envío a través de RegisterPage', async () => {
  const fieldErrors = Object.freeze({ email: 'Revisar email', name: 'Revisar nombre' })
  const changes = []
  let submissions = 0
  function Example() {
    const [touched, setTouched] = React.useState({})
    return React.createElement(components.RegisterPage, {
      imageURL: '/logo.svg', errors: fieldErrors, touched,
      onChange: event => changes.push([event.currentTarget.name, event.currentTarget.value]),
      onBlur: event => { const name = event.currentTarget.name; setTouched(previous => ({ ...previous, [name]: true })) },
      onSubmit: event => { event.preventDefault(); submissions++ },
    })
  }
  await render(React.createElement(Example))
  const email = container.querySelector('input[name=email]')
  assert.equal(container.querySelector('.invalid-feedback'), null)
  await changeControl(email, 'ana@example.com')
  assert.deepEqual(changes, [['email', 'ana@example.com']])
  await React.act(async () => email.dispatchEvent(new window.FocusEvent('focusout', { bubbles: true })))
  assert.equal(container.querySelector('.invalid-feedback').textContent, 'Revisar email')
  assert.equal(container.querySelector('input[name=name]').classList.contains('is-invalid'), false)
  await click(container.querySelector('form button'))
  assert.equal(submissions, 1)
  assert.deepEqual(fieldErrors, { email: 'Revisar email', name: 'Revisar nombre' })
})

test('LoginPage conserva inputs controlados, blur y envío sin filtrar errores por touched', async () => {
  const calls = []
  function Example() {
    const [values, setValues] = React.useState({ email: '', password: '' })
    return React.createElement(components.LoginPage, {
      values, errors: { email: 'Revisar correo' },
      onChange: event => {
        const { name, value } = event.currentTarget
        calls.push(['change', name, value])
        setValues(previous => ({ ...previous, [name]: value }))
      },
      onBlur: event => calls.push(['blur', event.currentTarget.name]),
      onSubmit: event => { event.preventDefault(); calls.push(['submit', event.currentTarget.tagName]) },
    }, React.createElement('p', null, 'Ayuda adicional'))
  }
  await render(React.createElement(Example))
  assert.equal(container.querySelector('.invalid-feedback').textContent, 'Revisar correo')
  const email = container.querySelector('input[name=email]')
  await changeControl(email, 'ana@example.com')
  await changeControl(container.querySelector('input[name=password]'), 'secret')
  await React.act(async () => email.dispatchEvent(new window.FocusEvent('focusout', { bubbles: true })))
  await click(container.querySelector('form button'))
  assert.deepEqual(calls, [['change', 'email', 'ana@example.com'], ['change', 'password', 'secret'], ['blur', 'email'], ['submit', 'FORM']])
  assert.equal(email.value, 'ana@example.com')
  assert.equal(container.querySelector('form').nextElementSibling.textContent, 'Ayuda adicional')
})

test('RegisterPage mantiene la selección nativa de condiciones y su evento checked', async () => {
  const states = []
  await render(React.createElement(components.RegisterPage, {
    values: { terms: 'accepted' },
    onChange: event => { if (event.currentTarget.name === 'terms') states.push([event.currentTarget.checked, event.currentTarget.value]) },
  }))
  const checkbox = container.querySelector('input[name=terms]')
  assert.equal(checkbox.checked, false)
  await click(checkbox)
  assert.equal(checkbox.checked, true)
  await click(checkbox)
  assert.deepEqual(states, [[true, 'accepted'], [false, 'accepted']])
})

test('Todas las plantillas de error vuelven al historial y previenen la acción nativa', async t => {
  let backs = 0
  t.mock.method(window.history, 'back', () => { backs++ })
  for (const name of ['DefaultErrorPage', 'Error400Page', 'Error401Page', 'Error403Page', 'Error404Page', 'Error500Page', 'Error503Page']) {
    const element = React.createElement(components[name], { action: 'Regresar' })
    if (!root) await render(element)
    else await React.act(async () => root.render(element))
    const button = container.querySelector('button')
    assert.equal(button.textContent, 'Regresar')
    const event = new window.MouseEvent('click', { bubbles: true, cancelable: true })
    await React.act(async () => button.dispatchEvent(event))
    assert.equal(event.defaultPrevented, true)
  }
  assert.equal(backs, 7)
})

test('TabbedCard mantiene el cambio de panel y solo usa initialTab al montar', async () => {
  const { TabbedCard, Tab } = components
  const ref = React.createRef()
  let submissions = 0
  const example = initialTab => React.createElement('form', { onSubmit: event => { event.preventDefault(); submissions++ } },
    React.createElement(TabbedCard, { ref, initialTab }, ['Uno', 'Dos'].map(title => React.createElement(Tab, { key: title, title }, 'Contenido ' + title))))
  await render(example('Uno'))
  assert.ok(container.textContent.includes('Contenido Uno'))
  assert.equal(container.textContent.includes('Contenido Dos'), false)
  await click([...container.querySelectorAll('.nav-link-item')].find(link => link.textContent === 'Dos'))
  assert.equal(ref.current.state.selectedTitle, 'Dos')
  assert.ok(container.textContent.includes('Contenido Dos'))
  assert.equal(container.textContent.includes('Contenido Uno'), false)
  await React.act(async () => root.render(example('Uno')))
  assert.equal(ref.current.state.selectedTitle, 'Dos')
  assert.equal(submissions, 0)
})

test('GalleryCard mantiene los enlaces del consumidor y la navegación con Link', async () => {
  const { Link, useLocation } = consumerRequire('react-router-dom')
  const { GalleryCard } = components
  function Location() { return React.createElement('output', null, useLocation().pathname) }
  await render(React.createElement(MemoryRouter, null,
    React.createElement(Location), React.createElement(GalleryCard, null,
      React.createElement(GalleryCard.Image, { src: '/image.svg', alt: 'Imagen', RootComponent: Link, to: '/imagen' }),
      React.createElement(GalleryCard.IconItem, { name: 'heart', label: 'Favoritos', RootComponent: Link, to: '/favoritos' }))))
  const imageLink = container.querySelector('a[href="/imagen"]')
  assert.ok(imageLink.classList.contains('mb-3'))
  assert.ok(imageLink.querySelector('img').classList.contains('rounded'))
  await click(container.querySelector('a[href="/favoritos"]'))
  assert.equal(container.querySelector('output').textContent, '/favoritos')
  await click(imageLink)
  assert.equal(container.querySelector('output').textContent, '/imagen')
})

test('PricingCard.Button conserva el callback sobre el elemento real y la raíz personalizada', async () => {
  const calls = []
  for (const RootComponent of [undefined, 'button']) {
    const example = React.createElement(components.PricingCard.Button, { RootComponent, active: true, href: RootComponent ? undefined : '/planes', onClick: event => { event.preventDefault(); calls.push(event.currentTarget.tagName) } }, 'Ver plan')
    if (!root) await render(example)
    else await React.act(async () => root.render(example))
    const control = container.querySelector('[role=button]')
    assert.ok(control.classList.contains('btn-green'))
    await click(control)
  }
  assert.deepEqual(calls, ['A', 'BUTTON'])
})

async function changeControl(element, value, type = 'input') {
  await React.act(async () => {
    const prototype = element.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : element.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, value)
    element.dispatchEvent(new window.Event(type, { bubbles: true }))
  })
}

test('Los campos Form entregan eventos nativos, controlan el rango y conectan la referencia de Switch', async () => {
  const { Form } = components
  const ref = React.createRef(), calls = []
  function Fields() {
    const [name, setName] = React.useState('Inicial')
    const [checked, setChecked] = React.useState(false)
    return React.createElement(Form, { onSubmit: event => event.preventDefault() },
      React.createElement(Form.Input, { name: 'name', value: name, onChange: event => { calls.push(event.currentTarget.tagName); setName(event.currentTarget.value) } }),
      React.createElement(Form.Textarea, { name: 'note', onChange: event => calls.push(event.currentTarget.tagName) }),
      React.createElement(Form.Select, { name: 'kind', onChange: event => calls.push(event.currentTarget.tagName) }, React.createElement('option', { value: 'a' }, 'A'), React.createElement('option', { value: 'b' }, 'B')),
      React.createElement(Form.Switch, { ref, checked, onChange: event => setChecked(event.currentTarget.checked) }),
      React.createElement(Form.Ratio, { defaultValue: 3, min: 0, max: 10 }))
  }
  await render(React.createElement(Fields))
  await changeControl(container.querySelector('[name=name]'), 'Nuevo')
  await changeControl(container.querySelector('textarea'), 'Nota')
  await changeControl(container.querySelector('select'), 'b', 'change')
  await click(ref.current)
  assert.equal(ref.current.checked, true)
  assert.equal(container.querySelector('[name=name]').value, 'Nuevo')
  assert.deepEqual(calls, ['INPUT', 'TEXTAREA', 'SELECT'])
  await changeControl(container.querySelector('[type=range]'), '7')
  assert.equal(container.querySelector('[type=number]').value, '7')
})

test('Form.Textarea conserva valores vacíos y cero en el formulario y asocia su etiqueta', async () => {
  const { Form } = components
  const field = (value, id) => React.createElement(Form, null,
    React.createElement(Form.Textarea, { id, label: 'Nota', name: 'note', value, onChange: () => {} }, 'Alternativo'))
  await render(field('Anterior'))
  const textarea = container.querySelector('textarea')
  const label = container.querySelector('label')
  const form = container.querySelector('form')
  assert.ok(textarea.id)
  assert.equal(label.htmlFor, textarea.id)
  for (const value of ['', 0]) {
    await React.act(async () => root.render(field(value)))
    assert.equal(textarea.value, String(value))
    assert.equal(new window.FormData(form).get('note'), String(value))
  }
  await React.act(async () => root.render(field(undefined, 'explicit-note')))
  assert.equal(textarea.value, 'Alternativo')
  assert.equal(textarea.id, 'explicit-note')
  assert.equal(label.htmlFor, textarea.id)
})

test('Form.FileInput informa la selección y admite el evento con una lista de archivos vacía', async () => {
  let changes = 0
  await render(React.createElement(components.Form.FileInput, { label: 'Elegir', onChange: () => changes++ }))
  const input = container.querySelector('input')
  const file = new window.File(['a,b'], 'datos.csv', { type: 'text/csv' })
  await React.act(async () => {
    Object.defineProperty(input, 'files', { configurable: true, value: [file] })
    input.dispatchEvent(new window.Event('change', { bubbles: true }))
  })
  assert.equal(container.querySelector('label').textContent, 'datos.csv')
  await React.act(async () => {
    Object.defineProperty(input, 'files', { configurable: true, value: [] })
    input.dispatchEvent(new window.Event('change', { bubbles: true }))
  })
  assert.equal(container.querySelector('label').textContent, 'Elegir')
  assert.equal(changes, 2)
})

test('Form.DatePicker actualiza día, mes y año sin mutar la fecha recibida', async () => {
  const initial = new Date(Date.UTC(2026, 9, 15, 12)), timestamp = initial.getTime(), dates = []
  await render(React.createElement(components.Form.DatePicker, { defaultDate: initial, minYear: 2025, maxYear: 2026, format: 'dd/mm/yyyy', onChange: date => dates.push(date) }))
  const selects = container.querySelectorAll('select')
  assert.deepEqual([...selects].map(select => select.value), ['15', '9', '2026'])
  await changeControl(selects[0], '12', 'change')
  await changeControl(selects[1], '8', 'change')
  await changeControl(selects[2], '2025', 'change')
  assert.equal(dates.length, 3)
  assert.equal(dates[2].getUTCFullYear(), 2025)
  assert.equal(dates[2].getUTCMonth(), 8)
  assert.equal(dates[2].getUTCDate(), 12)
  assert.equal(initial.getTime(), timestamp)
})

test('Form.DatePicker ajusta el fin de mes y los años bisiestos sin cambiar la hora UTC', async () => {
  const initial = new Date('2024-01-31T23:45:00.000Z')
  const dates = []
  await render(React.createElement(components.Form.DatePicker, {
    defaultDate: initial, minYear: 2024, maxYear: 2025, format: 'dd/mm/yyyy', onChange: date => dates.push(date.toISOString()),
  }))
  const selects = container.querySelectorAll('select')
  await changeControl(selects[1], '1', 'change')
  assert.deepEqual([...selects].map(select => select.value), ['29', '1', '2024'])
  await changeControl(selects[2], '2025', 'change')
  assert.deepEqual([...selects].map(select => select.value), ['28', '1', '2025'])
  assert.equal(selects[0].options.length, 28)
  await changeControl(selects[0], '1', 'change')
  assert.deepEqual(dates, ['2024-02-29T23:45:00.000Z', '2025-02-28T23:45:00.000Z', '2025-02-01T23:45:00.000Z'])
  assert.equal(initial.toISOString(), '2024-01-31T23:45:00.000Z')
})

test('Form.SelectReact hidrata el campo de servidor con la selección del consumidor', async () => {
  const { renderToString } = consumerRequire('react-dom/server')
  const { hydrateRoot } = consumerRequire('react-dom/client')
  const options = [{ label: 'Alpha', value: 'a' }]
  const ref = React.createRef()
  const element = React.createElement(components.Form.SelectReact, {
    inputId: 'selection', selectRef: ref, options, value: options[0], placeholder: 'Elegir',
  })
  container = document.createElement('div')
  document.body.append(container)
  container.innerHTML = renderToString(element)
  assert.equal(container.querySelector('#selection').disabled, true)
  const hydrationErrors = []
  await React.act(async () => {
    root = hydrateRoot(container, element, { onRecoverableError: error => hydrationErrors.push(error.message) })
  })
  assert.deepEqual(hydrationErrors, [])
  assert.equal(container.querySelector('#selection').disabled, false)
  assert.deepEqual(ref.current.getValue(), options)
})

test('Form.SelectReact devuelve opciones y metadatos y mantiene el placeholder deshabilitado', async () => {
  const { Form } = components
  const options = [{ value: 'a', label: 'Alpha', id: 1 }, { value: 'b', label: 'Beta', id: 2 }]
  const ref = React.createRef(), changes = []
  function Selection({ disabled = false }) {
    const [value, setValue] = React.useState(null)
    return React.createElement(Form.SelectReact, { inputId: 'country', options, value, selectRef: ref, isDisabled: disabled, disabledValue: 'No disponible', menuIsOpen: !disabled, onChange: (option, action) => { changes.push([option, action.action]); setValue(option) } })
  }
  await render(React.createElement(Selection))
  await click(container.querySelector('input'))
  const option = [...document.querySelectorAll('[role=option]')].find(option => option.textContent === 'Beta')
  assert.ok(option, 'El menú debe mostrar las opciones al enfocar el selector')
  await click(option)
  assert.deepEqual(changes, [[options[1], 'select-option']])
  assert.deepEqual(ref.current.getValue(), [options[1]])
  await React.act(async () => root.render(React.createElement(Selection, { disabled: true })))
  assert.deepEqual(ref.current.getValue(), [])
  assert.ok(container.textContent.includes('No disponible'))
})

test('Form.SelectMultiple selecciona y deselecciona todas las opciones sin devolver el marcador interno', async () => {
  const { Form } = components
  const options = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }], changes = []
  function Selection() {
    const [value, setValue] = React.useState([])
    return React.createElement(Form.SelectMultiple, { options, value, name: 'elementos', placeholder: 'Elegir', onChange: (selected, action) => { changes.push([selected, action.action]); setValue(selected) } })
  }
  await render(React.createElement(Selection))
  await click(container.querySelector('button'))
  const all = () => [...document.querySelectorAll('[role=option]')].find(option => option.textContent === 'Seleccionar todos')
  await click(all())
  assert.deepEqual(changes[0][0], options)
  if (!all()) await click(container.querySelector('button'))
  await click(all())
  assert.deepEqual(changes[1][0], [])
})

test('Form.SelectMultiple aplica Seleccionar todos solo a las opciones habilitadas', async () => {
  const available = { value: 1, label: 'Disponible' }
  const locked = { value: 2, label: 'Bloqueada', isDisabled: true }
  const excluded = { value: 3, label: 'Excluida', isDisabled: true }
  const changes = []
  function Selection() {
    const [value, setValue] = React.useState([{ ...locked }])
    return React.createElement(components.Form.SelectMultiple, {
      options: [available, locked, excluded], value, name: 'elementos', placeholder: 'Elegir',
      onChange: (selection, action) => { changes.push([selection, action.action]); setValue(selection) },
    })
  }
  await render(React.createElement(Selection))
  const option = text => [...container.querySelectorAll('[role=option]')].find(element => element.textContent === text)
  const open = async () => { if (!option('Seleccionar todos')) await click(container.querySelector('button')) }
  await open()
  assert.equal(option('Excluida').getAttribute('aria-disabled'), 'true')
  await click(option('Seleccionar todos'))
  assert.deepEqual(changes[0], [[available, locked], 'select-option'])
  await open()
  assert.equal(option('Seleccionar todos').getAttribute('aria-selected'), 'true')
  assert.equal(option('Excluida').getAttribute('aria-selected'), 'false')
  await click(option('Seleccionar todos'))
  assert.deepEqual(changes[1], [[locked], 'deselect-option'])
})

test('Form.SelectMultiple selecciona solo las opciones actuales tras reducir la lista', async () => {
  const funds = ['Alfa', 'Beta', 'Gamma'].map(label => ({ value: label, label }))
  const current = funds.slice(0, 2)
  const changes = []
  function Selection({ options }) {
    const [value, setValue] = React.useState(funds)
    return React.createElement(components.Form.SelectMultiple, {
      options, value, name: 'fondos',
      onChange: (selection, action) => { changes.push([selection, action.action]); setValue(selection) },
    })
  }
  await render(React.createElement(Selection, { options: funds }))
  await React.act(async () => root.render(React.createElement(Selection, { options: current })))
  assert.equal(container.querySelector('button').textContent, '2 fondos de 2')
  await click(container.querySelector('button'))
  const all = () => [...container.querySelectorAll('[role=option]')].find(option => option.textContent === 'Seleccionar todos')
  await click(all())
  assert.deepEqual(changes, [[current, 'select-option']])
  if (!all()) await click(container.querySelector('button'))
  await click(all())
  assert.deepEqual(changes[1], [[], 'deselect-option'])
})

test('Form.SelectMultiple descarta valores ausentes y conserva los bloqueados al cambiar una opción', async () => {
  const available = { value: 1, label: 'Disponible' }
  const locked = { value: 2, label: 'Bloqueada', isDisabled: true }
  const removed = { value: 3, label: 'Eliminada' }
  const changes = []
  await render(React.createElement(components.Form.SelectMultiple, {
    options: [available, locked], value: [{ ...locked }, removed], name: 'fondos',
    onChange: selection => changes.push(selection),
  }))
  assert.equal(container.querySelector('button').textContent, 'Bloqueada')
  await click(container.querySelector('button'))
  await click([...container.querySelectorAll('[role=option]')].find(option => option.textContent === 'Disponible'))
  assert.deepEqual(changes, [[locked, available]])
})

test('Form.SelectMultiple permite elegir tras sustituir todas las opciones sin placeholder', async () => {
  const removed = { value: 1, label: 'Anterior' }
  const replacement = { value: 2, label: 'Nueva' }
  const changes = []
  const field = options => React.createElement(components.Form.SelectMultiple, {
    options, value: [removed], isOptionDisabled: (_, selection) => selection.length >= 1,
    onChange: selection => changes.push(selection),
  })
  await render(field([removed]))
  await React.act(async () => root.render(field([replacement])))
  await click(container.querySelector('button'))
  const option = [...container.querySelectorAll('[role=option]')].find(item => item.textContent === 'Nueva')
  assert.equal(option.getAttribute('aria-disabled'), 'false')
  await click(option)
  assert.deepEqual(changes, [[replacement]])
})

test('Form.SelectMultiple respeta isOptionDisabled y compara las opciones por valor', async () => {
  const options = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]
  const changes = []
  const field = isOptionDisabled => React.createElement(components.Form.SelectMultiple, {
    options, value: [options[1], { value: 'c', label: 'C' }], name: 'elementos', isOptionDisabled,
    onChange: selection => changes.push(selection),
  })
  await render(field((option, selected) => option.value === 'b' && selected.length === 1))
  await click(container.querySelector('button'))
  const all = () => container.querySelector('[role=option]')
  assert.equal(all().getAttribute('aria-selected'), 'false')
  assert.equal(container.querySelector('[role=option]:last-child').getAttribute('aria-disabled'), 'true')
  await click(all())
  assert.deepEqual(changes, [options])
  await React.act(async () => root.render(field(option => option.value !== '<SELECT_ALL>')))
  if (!all()) await click(container.querySelector('button'))
  assert.equal(all().getAttribute('aria-disabled'), 'true')
})

test('Modal y useModal conservan apertura, estados y callbacks sin enviar el formulario', async () => {
  const { Modal, useModal } = components
  let submissions = 0, accepted = 0
  function Example() {
    const modal = useModal()
    return React.createElement('form', { onSubmit: event => { event.preventDefault(); submissions++ } },
      React.createElement('button', { type: 'button', onClick: () => { modal.changeModal('ready'); modal.openModal() } }, 'Abrir'),
      modal.showModal && React.createElement(Modal, { type: 2, body: modal.stateBody, onClose: modal.closeModal, onCancel: modal.closeModal, onAccept: () => { accepted++; modal.closeModal() } }, 'Contenido'))
  }
  await render(React.createElement(Example))
  await click(container.querySelector('button'))
  assert.ok(container.querySelector('.modal.show'))
  await click(container.querySelector('.modal-footer button'))
  assert.equal(accepted, 1)
  assert.equal(container.querySelector('.modal'), null)
  await click(container.querySelector('button'))
  await click(container.querySelector('.modal-header button'))
  assert.equal(container.querySelector('.modal'), null)
  assert.equal(submissions, 0)
})

test('Tabs, useTabs y ModalDoc conservan el cambio de panel, la referencia y los callbacks', async () => {
  const { Tabs, Tab, useTabs, ModalDoc } = components
  const ref = React.createRef()
  const panels = () => ['Uno', 'Dos'].map(title => React.createElement(Tab, { key: title, title }, 'Contenido ' + title))
  await render(React.createElement(Tabs, { ref, initialTab: 'Uno' }, panels()))
  assert.equal(ref.current.activeTab, 'Uno')
  await click([...container.querySelectorAll('.nav-link-item')].find(link => link.textContent === 'Dos'))
  assert.equal(ref.current.activeTab, 'Dos')
  assert.ok(container.textContent.includes('Contenido Dos'))
  assert.equal(container.textContent.includes('Contenido Uno'), false)
  function HookExample() { const { Tabs: HookTabs } = useTabs(); return React.createElement(HookTabs, { initialTab: 'Uno' }, panels()) }
  await React.act(async () => root.render(React.createElement(HookExample)))
  await click([...container.querySelectorAll('.nav-link-item')].find(link => link.textContent === 'Dos'))
  assert.ok(container.textContent.includes('Contenido Dos'))
  let accepted = 0
  await React.act(async () => root.render(React.createElement(ModalDoc, { pathname: '/', initialTab: 'Uno', items: [{ title: 'Uno', children: 'Documento uno' }, { title: 'Dos', children: 'Documento dos' }], onAccept: () => accepted++ })))
  await click([...container.querySelectorAll('.nav-link-item')].find(link => link.textContent === 'Dos'))
  assert.ok(container.textContent.includes('Documento dos'))
  await click(container.querySelector('.modal-footer button'))
  assert.equal(accepted, 1)
})

test('Card conserva plegado, pantalla completa, cierre y su referencia sin enviar formularios', async () => {
  const { Card } = components
  const ref = React.createRef()
  let submissions = 0
  const example = (key, props) => React.createElement('form', { onSubmit: event => { event.preventDefault(); submissions++ } },
    React.createElement(Card, { key, ref, title: 'Prueba', body: 'Contenido', isCollapsible: true, isClosable: true, isFullscreenable: true, ...props }))
  await render(example('initial', { isCollapsed: true }))
  const card = () => container.querySelector('.card')
  assert.equal(card().classList.contains('card-collapsed'), true)
  await click(container.querySelector('[aria-label="Collapse card"]'))
  assert.equal(card().classList.contains('card-collapsed'), false)
  await React.act(async () => root.render(example('initial', { isCollapsed: true, isClosed: true })))
  assert.ok(card(), 'isClosed solo inicializa el estado; no lo controla tras el montaje')
  assert.equal(card().classList.contains('card-collapsed'), false)
  await click(container.querySelector('[aria-label="Toggle fullscreen"]'))
  assert.equal(card().classList.contains('card-fullscreen'), true)
  await click(container.querySelector('[aria-label="Toggle fullscreen"]'))
  assert.equal(card().classList.contains('card-fullscreen'), false)
  await React.act(async () => ref.current.handleCollapseOnClick())
  assert.equal(card().classList.contains('card-collapsed'), true)
  await click(container.querySelector('[aria-label="Close card"]'))
  assert.equal(card(), null)
  await React.act(async () => ref.current.handleCloseOnClick())
  assert.ok(card(), 'Se conserva el método público de la instancia')
  await React.act(async () => ref.current.handleFullscreenOnClick())
  assert.equal(card().classList.contains('card-fullscreen'), true)
  await React.act(async () => root.render(example('closed', { isClosed: true })))
  assert.equal(card(), null, 'Una instancia nueva respeta isClosed inicial')
  assert.equal(submissions, 0)
})

test('Dropdown abre, ejecuta callbacks, cierra por Escape y clic fuera sin enviar formularios', async () => {
  const { Dropdown } = components
  let actions = 0, submissions = 0
  await render(React.createElement('form', { onSubmit: event => { event.preventDefault(); submissions++ } },
    React.createElement(Dropdown, { triggerContent: 'Abrir', itemsObject: [{ value: 'Acción', onClick: () => actions++ }] })))
  const trigger = container.querySelector('button')
  assert.equal(trigger.getAttribute('aria-expanded'), 'false')
  await click(trigger)
  assert.equal(trigger.getAttribute('aria-expanded'), 'true')
  assert.ok(container.querySelector('.dropdown-menu.show'))
  await click(container.querySelector('.dropdown-item'))
  assert.equal(actions, 1)
  assert.equal(container.querySelector('.dropdown-menu'), null)
  await click(trigger)
  await key(trigger, 'Escape')
  assert.equal(container.querySelector('.dropdown-menu'), null)
  await click(trigger)
  await React.act(async () => document.body.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true })))
  assert.equal(container.querySelector('.dropdown-menu'), null)
  assert.equal(submissions, 0)
})

test('Dropdown.Menu conserva rootRef, style, show y todas las posiciones públicas', async () => {
  const { Dropdown } = components
  const triggerRef = React.createRef(), menuRef = React.createRef()
  const positions = ['top', 'top-start', 'top-end', 'right', 'right-start', 'right-end', 'bottom', 'bottom-start', 'bottom-end', 'left', 'left-start', 'left-end', 'auto', 'auto-start', 'auto-end']
  function example(position, show) {
    return React.createElement(Dropdown, null,
      React.createElement(Dropdown.Trigger, { rootRef: triggerRef }, 'Referencia'),
      React.createElement(Dropdown.Menu, { position, show, arrow: true, arrowPosition: 'right', rootRef: menuRef, style: { zIndex: 1234 } }, 'Contenido'))
  }
  await render(example('bottom', true))
  assert.equal(triggerRef.current, container.querySelector('button'))
  for (const position of positions) {
    await React.act(async () => { root.render(example(position, true)); await new Promise(resolve => setTimeout(resolve, 10)) })
    assert.equal(menuRef.current, container.querySelector('.dropdown-menu'))
    assert.equal(menuRef.current.style.zIndex, '1234')
    assert.match(menuRef.current.dataset.placement, /^(top|right|bottom|left)(-start|-end)?$/)
    assert.equal(menuRef.current.style.position, 'absolute')
    assert.equal(menuRef.current.style.right, 'auto', 'La alineación CSS heredada no debe estirar el menú')
    assert.ok(menuRef.current.classList.contains('dropdown-menu-right'))
  }
  await React.act(async () => root.render(example('bottom', false)))
  assert.equal(menuRef.current, null)
})

test('Button.Dropdown mantiene callback y rootRef, no muta dropdownProps y cierra fuera', async () => {
  const { Button, Dropdown } = components
  const dropdownProps = Object.freeze({ position: 'bottom-end' })
  const rootRef = React.createRef()
  let calls = 0
  await render(React.createElement(Button.Dropdown, { value: 'Botón', rootRef, dropdownProps, onClick: () => calls++ },
    React.createElement(Dropdown.Item, null, 'Elemento')))
  await click(rootRef.current)
  assert.equal(calls, 1)
  assert.equal(rootRef.current.type, 'button')
  assert.ok(container.querySelector('.dropdown-menu'))
  await React.act(async () => document.body.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true })))
  assert.equal(container.querySelector('.dropdown-menu'), null)
})

test('Dos desplegables y un disparador personalizado mantienen referencias independientes', async () => {
  const { Button, Dropdown } = components
  let calls = 0
  await render(React.createElement('div', null,
    React.createElement(Dropdown, { trigger: React.createElement(Button, { onClick: () => calls++ }, 'Personalizado'), itemsObject: [{ value: 'Primero' }] }),
    React.createElement(Dropdown, { triggerContent: 'Segundo', itemsObject: [{ value: 'Segundo' }] })))
  const buttons = container.querySelectorAll('button')
  await click(buttons[0])
  await click(buttons[1])
  assert.equal(calls, 1)
  assert.equal(container.querySelectorAll('.dropdown-menu').length, 2)
})

test('Nav.Item abre un submenú inferido y mantiene el menú vertical sin posicionamiento flotante', async () => {
  const { Nav } = components
  await render(React.createElement(Nav, null,
    React.createElement(Nav.Item, { value: 'Horizontal', subItemsObjects: [{ value: 'Hijo', to: '#hijo' }] }),
    React.createElement(Nav.Item, { value: 'Vertical', vertical: true, subItemsObjects: [{ value: 'Hijo vertical', to: '#vertical' }] })))
  await click(container.querySelectorAll('.nav-link-item')[0])
  assert.ok(container.querySelector('.dropdown-menu[data-placement]'))
  await key(container.querySelector('.nav-link-item'), 'Escape')
  assert.equal(container.querySelector('.dropdown-menu'), null)
  await click(container.querySelectorAll('.nav-link-item')[1])
  const vertical = container.querySelector('.nav-item.dropdown > .show')
  assert.ok(vertical)
  assert.equal(vertical.style.position, '')
})

test('NavBarMenu posiciona sus submenús, navega, ejecuta callbacks y cierra por selección y Escape', async () => {
  const { NavBarMenu } = components
  let calls = 0
  await render(React.createElement(MemoryRouter, null, React.createElement(NavBarMenu, { items: [
    { value: 'Páginas', icon: 'layers', subItems: [
      { value: 'Formulario', to: '/formulario', LinkComponent: true, onClick: () => calls++ },
    ] },
  ] })))
  const trigger = container.querySelector('button')
  await click(trigger)
  assert.ok(container.querySelector('.dropdown-menu[data-placement]'))
  const link = container.querySelector('a')
  assert.equal(link.getAttribute('href'), '/formulario')
  await click(link)
  assert.equal(calls, 1)
  assert.equal(container.querySelector('.dropdown-menu'), null)
  await click(trigger)
  assert.ok(container.querySelector('a').classList.contains('active'))
  await key(trigger, 'Escape')
  assert.equal(container.querySelector('.dropdown-menu'), null)
})

test('Tooltip conserva ref y handlers, asocia la ayuda al foco y cierra con Escape y blur', async () => {
  const { Tooltip } = components
  const ref = React.createRef()
  let focusCalls = 0
  await render(React.createElement(Tooltip, { content: 'Ayuda', placement: 'auto-start' },
    React.createElement('button', { ref, onFocus: () => focusCalls++ }, 'Ayuda')))
  const trigger = container.querySelector('button')
  assert.equal(ref.current, trigger)
  await React.act(async () => { trigger.focus(); await new Promise(resolve => setTimeout(resolve, 30)) })
  const tooltip = container.querySelector('[role=tooltip]')
  assert.ok(tooltip)
  assert.equal(trigger.getAttribute('aria-describedby'), tooltip.id)
  assert.equal(focusCalls, 1)
  assert.ok(tooltip.classList.contains('bs-tooltip-' + tooltip.dataset.placement.split('-')[0]))
  await key(trigger, 'Escape')
  assert.equal(container.querySelector('[role=tooltip]'), null)
  await React.act(async () => trigger.blur())
  assert.equal(container.querySelector('[role=tooltip]'), null)
})

test('Tooltip admite Button y Tag de la biblioteca y conserva sus rootRef', async () => {
  const { Button, Tag, Tooltip } = components
  for (const Component of [Button, Tag]) {
    const rootRef = React.createRef()
    await render(React.createElement(Tooltip, { content: 'Ayuda del componente' },
      React.createElement(Component, { rootRef, tabIndex: 0 }, 'Referencia')))
    assert.ok(rootRef.current instanceof HTMLElement)
    await React.act(async () => {
      rootRef.current.dispatchEvent(new window.MouseEvent('mouseenter', { bubbles: false }))
      rootRef.current.dispatchEvent(new window.MouseEvent('mouseover', { bubbles: true }))
      await new Promise(resolve => setTimeout(resolve, 30))
    })
    assert.ok(container.querySelector('[role=tooltip]'))
    await React.act(async () => root.unmount())
    root = null
    container.remove()
  }
})

test('Tag mantiene eventos, referencias y retirada interna o delegada al consumidor', async () => {
  const { Tag } = components
  const ref = React.createRef()
  const events = []
  const names = ['onClick', 'onMouseEnter', 'onMouseLeave', 'onPointerEnter', 'onPointerLeave', 'onFocus', 'onBlur']
  const handlers = Object.fromEntries(names.map(name => [name, event => events.push([name, event.currentTarget.tagName])]))
  await render(React.createElement(Tag, { ...handlers, link: true, href: '#atlas', rootRef: ref }, 'Atlas'))
  const anchor = container.querySelector('a')
  assert.equal(ref.current, anchor)
  await React.act(async () => {
    for (const [kind, Constructor] of [['click', window.MouseEvent], ['mouseover', window.MouseEvent], ['mouseout', window.MouseEvent], ['pointerover', window.PointerEvent], ['pointerout', window.PointerEvent], ['focusin', window.FocusEvent], ['focusout', window.FocusEvent]]) anchor.dispatchEvent(new Constructor(kind, { bubbles: true, relatedTarget: document.body }))
  })
  assert.deepEqual(events, names.map(name => [name, 'A']))
  await React.act(async () => root.render(React.createElement(Tag, { key: 'internal', remove: true }, 'Interna')))
  assert.equal(ref.current, null)
  await click(container.querySelector('.tag-addon'))
  assert.equal(container.querySelector('.tag'), null)
  let removed = 0, added = 0
  await React.act(async () => root.render(React.createElement(Tag, { key: 'external', remove: true, addOn: 'Extra', onRemoveClick: event => { event.preventDefault(); removed++ }, onAddOnClick: () => added++ }, 'Externa')))
  await click(container.querySelector('span.tag-addon'))
  await click(container.querySelector('a.tag-addon'))
  assert.equal(removed, 1)
  assert.equal(added, 1)
  assert.ok(container.querySelector('.tag'), 'El callback externo conserva el control de la retirada')
})

test('Tag utiliza Link como raíz personalizada y conserva su referencia', async () => {
  const { Link } = consumerRequire('react-router-dom')
  const ref = React.createRef()
  let clicks = 0
  await render(React.createElement(MemoryRouter, null, React.createElement(components.Tag, { RootComponent: Link, to: '/atlas', rootRef: ref, onClick: () => clicks++ }, 'Atlas')))
  assert.equal(ref.current, container.querySelector('a'))
  assert.equal(ref.current.getAttribute('href'), '/atlas')
  assert.ok(ref.current.classList.contains('tag'))
  await click(ref.current)
  assert.equal(clicks, 1)
})

test('Tooltip conserva referencias de callback en disparadores memo y forwardRef', async () => {
  const refs = []
  const Trigger = React.memo(React.forwardRef(function Trigger(props, ref) { return React.createElement('button', { ...props, ref }) }))
  await render(React.createElement(components.Tooltip, { content: 'Ayuda memo', placement: 'left-end' }, React.createElement(Trigger, { ref: element => { refs.push(element) } }, 'Referencia')))
  const button = container.querySelector('button')
  assert.equal(refs.at(-1), button)
  await React.act(async () => { button.focus(); await new Promise(resolve => setTimeout(resolve, 30)) })
  assert.equal(container.querySelector('[role=tooltip]').textContent, 'Ayuda memo')
  await key(button, 'Escape')
  assert.equal(container.querySelector('[role=tooltip]'), null)
  await React.act(async () => root.render(React.createElement(components.Tooltip, { content: 'Sin disparador' })))
  assert.equal(refs.at(-1), null)
  assert.equal(container.innerHTML, '')
})

test('DatePicker abre, selecciona fecha, devuelve foco y cierra por Escape y clic fuera', async () => {
  const { DatePicker } = components
  const ref = React.createRef()
  await render(React.createElement(DatePicker, { ref, dateIni: new Date(2026, 9, 15) }))
  const trigger = container.querySelector('button')
  await click(trigger)
  assert.ok(container.querySelector('[role=dialog][data-placement]'))
  const day = container.querySelector('.rdp-day_button:not([disabled])')
  assert.ok(day)
  await click(day)
  assert.equal(container.querySelector('[role=dialog]'), null)
  assert.ok(document.activeElement === trigger, 'El foco debe volver al botón del calendario')
  assert.ok(ref.current.value instanceof Date)
  await click(trigger)
  await key(document.activeElement, 'Escape')
  assert.equal(container.querySelector('[role=dialog]'), null)
  assert.ok(document.activeElement === trigger, 'Escape debe devolver el foco al botón')
  await click(trigger)
  await React.act(async () => document.body.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true })))
  assert.equal(container.querySelector('[role=dialog]'), null)
})

test('DatePicker conserva el foco en la fecha seleccionada al abrirse en StrictMode', async () => {
  const date = new Date(2026, 9, 15)
  await render(React.createElement(React.StrictMode, null,
    React.createElement(components.DatePicker, { date, lastDate: date })))
  const trigger = container.querySelector('.DayPicker button')
  await click(trigger)
  assert.ok(container.querySelector('[role=dialog]'), 'El ciclo de montaje de StrictMode debe mantener abierto el calendario')
  assert.ok(document.activeElement === calendarDay('2026-10-15'), 'El día seleccionado debe recibir el foco')
  await key(document.activeElement, 'Escape')
  assert.ok(!container.querySelector('[role=dialog]'))
  assert.ok(document.activeElement === trigger)
  assert.equal(container.querySelector('.DayPicker input').value, '15/10/2026')
})

test('DatePicker mantiene el foco en el diálogo cuando no hay días ni navegación disponibles', async () => {
  const date = new Date(2026, 9, 15)
  await render(React.createElement(components.DatePicker, {
    date, dateIni: date, today: true, disabled: true, hideNavigation: true
  }))
  const trigger = container.querySelector('.DayPicker button')
  await click(trigger)
  const dialog = container.querySelector('[role=dialog]')
  assert.ok(dialog)
  assert.ok(dialog.contains(document.activeElement), 'El foco debe permanecer dentro del calendario')
  await key(document.activeElement, 'Escape')
  assert.ok(!container.querySelector('[role=dialog]'))
  assert.ok(document.activeElement === trigger)
})

function calendarDay(isoDate) {
  const button = container.querySelector('[data-day="' + isoDate + '"] button');
  assert.ok(button, 'Debe existir el día ' + isoDate);
  return button;
}
function disabledDay(button) {
  return button.disabled || button.getAttribute('aria-disabled') === 'true';
}
async function typeDate(value) {
  const input = container.querySelector('.DayPicker input');
  await React.act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
}

test('DatePicker conserva los límites inclusivos del histórico y fromMonth/toMonth', async () => {
  const { DatePicker } = components;
  await render(React.createElement(DatePicker, {
    date: new Date(2026, 9, 15), dateIni: new Date(2026, 9, 15), today: true,
    fromMonth: new Date(2026, 8, 1), toMonth: new Date(2026, 9, 1), lastDate: new Date(2026, 9, 20),
  }));
  await click(container.querySelector('.DayPicker button'));
  assert.ok(!disabledDay(calendarDay('2026-10-20')));
  assert.ok(disabledDay(calendarDay('2026-10-21')));
  assert.equal(container.querySelector('.rdp-button_next').getAttribute('aria-disabled'), 'true');
  await click(container.querySelector('.rdp-button_previous'));
  assert.match(container.querySelector('.rdp-caption_label').textContent, /septiembre 2026/i);
  assert.equal(container.querySelector('.rdp-button_previous').getAttribute('aria-disabled'), 'true');
});

test('DatePicker conserva el límite inferior del modo futuro', async () => {
  const { DatePicker } = components;
  await render(React.createElement(DatePicker, {
    date: new Date(2026, 9, 15), dateIni: new Date(2026, 9, 15), today: true,
    isHistoric: false, lastDate: new Date(2026, 9, 10),
  }));
  await click(container.querySelector('.DayPicker button'));
  assert.ok(disabledDay(calendarDay('2026-10-09')));
  assert.ok(!disabledDay(calendarDay('2026-10-10')));
  assert.ok(!disabledDay(calendarDay('2026-10-20')));
});

test('DatePicker respeta disabled personalizado y permite deshabilitar todos los días', async () => {
  const { DatePicker } = components;
  const props = { date: new Date(2026, 9, 15), dateIni: new Date(2026, 9, 15), today: true };
  await render(React.createElement(DatePicker, { ...props, disabled: { dayOfWeek: [0, 6] } }));
  await click(container.querySelector('.DayPicker button'));
  assert.ok(disabledDay(calendarDay('2026-10-24')));
  assert.ok(!disabledDay(calendarDay('2026-10-23')), 'El matcher explícito conserva su prioridad sobre el histórico');
  await React.act(async () => root.render(React.createElement(DatePicker, { ...props, disabled: true })));
  const days = [...container.querySelectorAll('.rdp-day_button')];
  assert.ok(days.length > 0);
  assert.ok(days.every(disabledDay));
});

test('DatePicker mantiene las fechas locales, el castellano y la referencia pública al seleccionar', async () => {
  const { DatePicker } = components;
  const ref = React.createRef();
  await render(React.createElement(DatePicker, {
    ref, dateIni: new Date(2026, 2, 30), previousDay: 1, lastDate: new Date(2026, 11, 31),
  }));
  assert.equal(container.querySelector('.DayPicker input').value, '29/03/2026');
  await click(container.querySelector('.DayPicker button'));
  assert.match(container.querySelector('.rdp-caption_label').textContent, /marzo 2026/i);
  assert.equal(calendarDay('2026-03-29').parentElement.getAttribute('aria-selected'), 'true');
  await click(calendarDay('2026-03-29'));
  assert.equal(container.querySelector('.DayPicker input').value, '', 'Pulsar la fecha seleccionada conserva la deselección');
  await click(calendarDay('2026-03-29'));
  assert.equal(container.querySelector('.DayPicker input').value, '29/03/2026');
  assert.equal(ref.current.value.getFullYear(), 2026);
  assert.equal(ref.current.value.getMonth(), 2);
  assert.equal(ref.current.value.getDate(), 29);
});

test('DatePicker procesa escritura válida e inválida y reset restaura campo y selección', async () => {
  const { DatePicker } = components;
  const ref = React.createRef();
  await render(React.createElement(DatePicker, {
    ref, date: new Date(2026, 9, 15), dateIni: new Date(2026, 9, 15), today: true,
    lastDate: new Date(2026, 11, 31),
  }));
  await typeDate('12/10/2026');
  assert.equal(ref.current.value.getDate(), 12);
  await click(container.querySelector('.DayPicker button'));
  assert.equal(calendarDay('2026-10-12').parentElement.getAttribute('aria-selected'), 'true');
  await click(calendarDay('2026-10-11'));
  await React.act(async () => ref.current.reset());
  assert.equal(container.querySelector('.DayPicker input').value, '15/10/2026');
  await click(container.querySelector('.DayPicker button'));
  assert.equal(calendarDay('2026-10-15').parentElement.getAttribute('aria-selected'), 'true');
  await key(document.activeElement, 'Escape');
  await typeDate('31/02/2026');
  assert.ok(Number.isNaN(ref.current.value.getTime()));
  await React.act(async () => ref.current.reset());
  assert.equal(ref.current.value.getDate(), 15);
});


test('DatePicker rechaza fechas imposibles y años incompletos en el campo y la referencia pública', async () => {
  const ref = React.createRef()
  await render(React.createElement(components.DatePicker, {
    ref, date: new Date(2026, 9, 15), lastDate: new Date(2026, 11, 31),
  }))
  const input = container.querySelector('.DayPicker input')
  for (const invalid of ['01/01/2', '01/01/20', '01/01/202', '4/2/26', '29/2/2026']) {
    await typeDate(invalid)
    assert.equal(input.value, invalid)
    assert.equal(input.checkValidity(), false)
    assert.equal(input.getAttribute('aria-invalid'), 'true')
    assert.match(container.querySelector('[role=alert]').textContent, /dd\/mm\/aaaa/)
    assert.ok(Number.isNaN(ref.current.value.getTime()))
  }
  await typeDate('01/01/2026')
  assert.equal(input.checkValidity(), true)
  assert.equal(container.querySelector('[role=alert]'), null)
  assert.equal(ref.current.value.getTime(), new Date(2026, 0, 1).getTime())
})

test('DatePicker admite día y mes con o sin cero inicial en el formulario y la referencia pública', async () => {
  const ref = React.createRef()
  const date = new Date(2026, 1, 4)
  await render(React.createElement('form', null, React.createElement(components.DatePicker, {
    ref, date: new Date(2026, 1, 1), lastDate: date,
  })))
  const input = container.querySelector('.DayPicker input')
  for (const value of ['4/2/2026', '04/2/2026', '4/02/2026', '04/02/2026']) {
    await typeDate(value)
    assert.equal(input.value, value)
    assert.equal(input.form.checkValidity(), true, value)
    assert.equal(input.getAttribute('aria-invalid'), null)
    assert.equal(ref.current.value.getTime(), date.getTime())
  }
  await typeDate('5/2/2026')
  assert.equal(input.form.checkValidity(), false)
  assert.ok(Number.isNaN(ref.current.value.getTime()))
})

test('DatePicker permite hoy y rechaza mañana tanto en calendario como al escribir', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 9, 23, 0, 5).getTime() });
  const ref = React.createRef();
  await render(React.createElement('form', null, React.createElement(components.DatePicker, {
    ref, dateIni: new Date(2026, 9, 15), previousDay: 3,
  })));
  assert.equal(container.querySelector('input').value, '12/10/2026');
  await typeDate('23/10/2026');
  assert.equal(ref.current.value.getDate(), 23);
  await click(container.querySelector('.DayPicker button'));
  assert.ok(!disabledDay(calendarDay('2026-10-23')), 'Hoy no depende de dateIni ni previousDay');
  assert.ok(disabledDay(calendarDay('2026-10-24')));
  await key(document.activeElement, 'Escape');
  await typeDate('24/10/2026');
  const input = container.querySelector('input');
  assert.ok(Number.isNaN(ref.current.value.getTime()));
  assert.equal(input.getAttribute('aria-invalid'), 'true');
  assert.match(container.querySelector('[role=alert]').textContent, /23\/10\/2026/);
  assert.equal(document.getElementById(input.getAttribute('aria-describedby')), container.querySelector('[role=alert]'));
  assert.equal(input.validity.customError, true);
  assert.equal(container.querySelector('form').checkValidity(), false);
  await click(container.querySelector('.DayPicker button'));
  assert.notEqual(calendarDay('2026-10-24').parentElement.getAttribute('aria-selected'), 'true');
  await key(document.activeElement, 'Escape');
  await typeDate('23/10/2026');
  assert.equal(input.getAttribute('aria-invalid'), null);
  assert.equal(input.checkValidity(), true);
  assert.equal(container.querySelector('[role=alert]'), null);
});

test('DatePicker conserva lastDate explícito y revalida al cambiar el límite', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 9, 23, 18).getTime() });
  const ref = React.createRef();
  const props = { ref, date: new Date(2026, 9, 15), dateIni: new Date(2026, 9, 15), today: true };
  await render(React.createElement(components.DatePicker, { ...props, lastDate: new Date(2026, 10, 10) }));
  await typeDate('24/10/2026');
  assert.equal(ref.current.value.getDate(), 24, 'Un límite explícito puede permitir fechas futuras');
  await React.act(async () => root.render(React.createElement(components.DatePicker, { ...props, lastDate: new Date(2026, 9, 20) })));
  assert.ok(Number.isNaN(ref.current.value.getTime()));
  assert.equal(container.querySelector('input').checkValidity(), false);
  await typeDate('20/10/2026');
  assert.equal(ref.current.value.getDate(), 20, 'El límite es inclusivo');
  await click(container.querySelector('.DayPicker button'));
  assert.ok(!disabledDay(calendarDay('2026-10-20')));
  assert.ok(disabledDay(calendarDay('2026-10-21')));
  await key(document.activeElement, 'Escape');
  await typeDate('21/10/2026');
  assert.ok(Number.isNaN(ref.current.value.getTime()));
  await React.act(async () => root.render(React.createElement(components.DatePicker, { ...props, lastDate: new Date(2026, 9, 21) })));
  assert.equal(ref.current.value.getDate(), 21);
  await click(container.querySelector('.DayPicker button'));
  assert.equal(calendarDay('2026-10-21').parentElement.getAttribute('aria-selected'), 'true');
  await key(document.activeElement, 'Escape');
  await React.act(async () => ref.current.reset());
  assert.equal(ref.current.value.getDate(), 15);
  assert.equal(container.querySelector('input').checkValidity(), true);
});

test('DatePicker aplica al texto los mismos matchers disabled y el límite del modo futuro', async () => {
  const ref = React.createRef();
  const props = { ref, date: new Date(2026, 9, 15), dateIni: new Date(2026, 9, 15), today: true };
  const examples = [
    { restrictions: { isHistoric: false, lastDate: new Date(2026, 9, 15) }, allowed: '15/10/2026', blocked: '14/10/2026', iso: '2026-10-14' },
    { restrictions: { disabled: { dayOfWeek: [0, 6] } }, allowed: '23/10/2026', blocked: '24/10/2026', iso: '2026-10-24' },
    { restrictions: { disabled: [new Date(2026, 9, 20)] }, allowed: '19/10/2026', blocked: '20/10/2026', iso: '2026-10-20' },
    { restrictions: { disabled: day => day.getDate() === 20 }, allowed: '19/10/2026', blocked: '20/10/2026', iso: '2026-10-20' },
    { restrictions: { disabled: true }, blocked: '20/10/2026', iso: '2026-10-20' },
  ];
  await render(React.createElement(components.DatePicker, props));
  for (const example of examples) {
    await React.act(async () => root.render(React.createElement(components.DatePicker, { ...props, ...example.restrictions })));
    if (example.allowed) {
      await typeDate(example.allowed);
      assert.ok(!Number.isNaN(ref.current.value.getTime()));
      assert.equal(container.querySelector('input').checkValidity(), true);
    }
    await typeDate(example.blocked);
    assert.ok(Number.isNaN(ref.current.value.getTime()));
    assert.equal(container.querySelector('input').checkValidity(), false);
    await click(container.querySelector('.DayPicker button'));
    assert.ok(disabledDay(calendarDay(example.iso)));
    await key(document.activeElement, 'Escape');
  }
});

test('DatePicker actualiza el límite al pasar la medianoche local con la página abierta', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date(2026, 9, 23, 23, 59, 59).getTime() });
  const ref = React.createRef();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await React.act(async () => root.render(React.createElement(components.DatePicker, { ref, today: true })));
  await typeDate('24/10/2026');
  assert.ok(Number.isNaN(ref.current.value.getTime()));
  await React.act(async () => t.mock.timers.tick(2000));
  assert.equal(ref.current.value.getDate(), 24);
  assert.equal(container.querySelector('input').getAttribute('aria-invalid'), null);
  assert.equal(container.querySelector('input').checkValidity(), true);
});
