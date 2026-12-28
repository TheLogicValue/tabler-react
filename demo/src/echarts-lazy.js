import { lazy } from 'react'

// The library has one entry point. Delay the engine until a chart actually
// renders, using the existing Suspense boundary around the demo routes.
export default lazy(() => import('./echarts-engine.js'))
