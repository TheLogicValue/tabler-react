import assert from 'node:assert/strict'
import { chromium } from 'playwright'

// Start the demo separately with npm --prefix demo run dev.
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}) })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  const errors = []
  const chunks = new Set()
  page.on('request', request => {
    const chunk = new URL(request.url()).pathname.match(/\/assets\/(index|chart-engine|chart-renderer|vendor-ag-grid)-[^/]+\.js$/)
    if (chunk) chunks.add(chunk[1])
  })
  page.on('response', response => { if (response.status() >= 400) errors.push(`HTTP ${response.status()}: ${response.url()}`) })
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.goto(process.env.DEMO_URL || 'http://127.0.0.1:5174/')
  await page.getByRole('heading', { name: 'Prueba los flujos que ya utilizas.' }).waitFor()
  // The dev server serves individual modules. Only the build has named chunks.
  const built = chunks.has('index')
  for (const name of ['chart-engine', 'chart-renderer', 'vendor-ag-grid']) {
    assert.ok(!chunks.has(name), `La portada no debe cargar ${name}`)
  }
  async function componentsPage(name) {
    await page.getByRole('navigation', { name: 'Ejemplos de componentes' }).getByText('Componentes', { exact: true }).click()
    await page.getByRole('navigation', { name: 'Ejemplos de componentes' }).getByText(name, { exact: true }).click()
    await page.getByRole('heading', { name, exact: true }).waitFor()
    await page.locator('.route-loading').waitFor({ state: 'detached' })
  }
  await componentsPage('Interacciones')
  await page.getByRole('button', { name: /Abrir confirmación/ }).click()
  await page.getByRole('button', { name: 'Confirmar actualización', exact: true }).click()
  await page.getByText('Actualización ficticia confirmada correctamente.', { exact: true }).waitFor()
  await page.getByRole('button', { name: /Acciones de prueba/ }).click()
  await page.keyboard.press('Tab')
  const action = page.getByRole('button', { name: 'Marcar como revisado' })
  assert.equal(await action.evaluate(node => node === document.activeElement), true)
  await page.keyboard.press('Enter')
  await page.getByText('Fondo marcado como revisado.', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Datos generales', exact: true }).focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Space')
  await page.getByText('Puntuación ESG: 7,8 · Cobertura: 94%.', { exact: true }).waitFor()
  console.log('Demo: navigation, modal confirmation and dropdown callback passed')
  await componentsPage('Formularios y fechas')
  const dateInput = page.locator('.DayPicker input').first()
  const calendarButton = page.getByRole('button', { name: 'Pick a date' }).first()
  const calendar = page.getByRole('dialog')
  const nameInput = page.getByRole('textbox', { name: 'Nombre de la cartera', exact: true })
  await dateInput.fill('15/01/2025')
  await calendarButton.press('Enter')
  await calendar.locator('[data-day="2025-01-15"] button:focus').waitFor()
  for (const key of ['Tab', 'Tab', 'Shift+Tab', 'Shift+Tab']) {
    await page.keyboard.press(key)
    assert.ok(await calendar.evaluate(node => node.contains(document.activeElement)), key + ' debe mantener el foco dentro del calendario')
  }
  await page.keyboard.press('Escape')
  await calendar.waitFor({ state: 'detached' })
  assert.ok(await calendarButton.evaluate(node => node === document.activeElement))
  assert.equal(await dateInput.inputValue(), '15/01/2025')
  await calendarButton.click()
  await calendar.locator('[data-day="2025-01-15"] button:focus').waitFor()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await calendar.waitFor({ state: 'detached' })
  assert.equal(await dateInput.inputValue(), '16/01/2025')
  assert.ok(await calendarButton.evaluate(node => node === document.activeElement))
  await calendarButton.click()
  await calendar.waitFor()
  await calendarButton.click()
  await calendar.waitFor({ state: 'detached' })
  await calendarButton.click()
  await calendar.waitFor()
  await nameInput.click()
  await calendar.waitFor({ state: 'detached' })
  assert.ok(await nameInput.evaluate(node => node === document.activeElement))
  console.log('Demo: calendar focus, keyboard selection, Escape, toggle and outside click passed')
  await nameInput.fill('Revisión de seguridad')
  await page.getByRole('button', { name: /Guardar configuración/ }).click()
  await page.getByText('Configuración guardada localmente', { exact: true }).waitFor()
  await page.getByText('Revisión de seguridad', { exact: true }).waitFor()
  for (const date of ['4/2/2026', '04/02/2026']) {
    await dateInput.fill(date)
    assert.ok(await dateInput.evaluate(input => input.checkValidity()))
    await page.getByRole('button', { name: /Guardar configuración/ }).click()
    await page.locator('.result-values').getByText('4/2/2026', { exact: true }).waitFor()
  }
  console.log('Demo: form editing, short dates and submission passed')
  const funds = page.locator('.scenario').filter({ hasText: 'Fondos por categoría' })
  const selection = funds.getByRole('status')
  assert.equal(await selection.textContent(), 'Atlas Global, Brisa Sostenible, Cedro Europa')
  await funds.getByText('Solo fondos del artículo 8').click()
  await funds.getByRole('button', { name: '2 fondos de 2' }).click()
  const selectAll = funds.getByRole('option', { name: 'Seleccionar todos' })
  await selectAll.click()
  assert.equal(await selection.textContent(), 'Atlas Global, Cedro Europa')
  await selectAll.click()
  assert.equal(await selection.textContent(), 'Ningún fondo')
  await page.keyboard.press('Escape')
  console.log('Demo: select all after filtering funds passed')
  await componentsPage('Tablas y datos')
  await page.locator('.grid-demo .ag-cell').filter({ hasText: 'Atlas Global' }).first().click()
  await page.getByRole('status').filter({ hasText: 'Fila seleccionada: Atlas Global' }).waitFor()
  if (built) assert.ok(chunks.has('vendor-ag-grid'))
  console.log('Demo: AG Grid row selection passed')
  for (const name of ['Gráficos y estados', 'Documentación', 'Cobertura de componentes']) {
    await page.getByRole('navigation', { name: 'Ejemplos de componentes' }).getByText(name, { exact: true }).click()
    await page.getByRole('heading', { name, exact: true }).waitFor()
    await page.locator('.route-loading').waitFor({ state: 'detached' })
    const content = {
      'Gráficos y estados': 'Evolución de la cobertura',
      'Documentación': 'Guías de integración',
      'Cobertura de componentes': 'Guion de comprobación',
    }
    await page.getByRole('heading', { name: content[name], exact: true }).waitFor()
    if (name === 'Gráficos y estados') {
      await page.locator('.echarts-for-react canvas').first().waitFor()
      if (built) assert.ok(chunks.has('chart-engine') && chunks.has('chart-renderer'))
      await page.getByRole('combobox', { name: 'Periodo' }).selectOption('2025')
      await page.getByText('Cobertura al cierre de 2025', { exact: true }).waitFor()
    }
    if (name === 'Documentación') {
      await page.locator('.docs-index-entry').getByText('Button', { exact: true }).click()
      await page.getByRole('heading', { name: 'Prueba las propiedades' }).waitFor()
      await page.reload()
      await page.getByRole('heading', { name: 'Prueba las propiedades' }).waitFor()
    }
    console.log('Demo: route ' + name + ' passed')
  }
  assert.deepEqual(errors, [], 'Demo browser errors')
  if (process.env.DEMO_SCREENSHOT) await page.screenshot({ path: process.env.DEMO_SCREENSHOT, fullPage: true })
} finally {
  await browser.close()
}
