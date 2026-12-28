import * as React from 'react'

interface BaseProps {
  label: string
}

interface Props extends BaseProps {
  disabled?: boolean
}

export default class Example extends React.Component<Props> {
  render() {
    return null
  }
}
