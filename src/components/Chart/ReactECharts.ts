import EChartsComponent from "echarts-for-react";

// Node ESM loads the CommonJS entry as { default: Component }. Bundlers
// and the demo's modular engine expose the component directly.
type Component = typeof EChartsComponent;
function resolveComponent(value: Component | { default: Component }): Component {
  return "default" in value ? value.default : value;
}

export default resolveComponent(EChartsComponent);
