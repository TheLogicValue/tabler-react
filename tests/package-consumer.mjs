import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as esm from 'tabler-react'

const commonjs = createRequire(import.meta.url)('tabler-react')
const axis = { yAxisFormatter: String, yAxisMinMax: (range, edge) => range[edge] }
const charts = {
  BarChart: { ...axis, series: [[10]], seriesName: ['A'] },
  LineChart: { ...axis, lines: [{ name: 'A', data: [10] }] },
  PieChart: { series: [10] },
  DoughnutChart: { series: [10] },
  RadarChart: { series: [[10, 20]], indicator: [{ name: 'X', max: 30 }, { name: 'Y', max: 30 }] },
}
for (const [mode, library] of Object.entries({ esm, commonjs })) {
  for (const [name, props] of Object.entries(charts)) {
    const element = createElement(library[name], {
      colors: ['#3676c8'], seriesDataName: ['A'], tooltipFormatter: String, ...props,
    })
    assert.match(renderToStaticMarkup(element), /class="echarts-for-react\b/, mode + ' ' + name)
  }
}
