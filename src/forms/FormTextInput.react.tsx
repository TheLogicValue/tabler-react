import * as React from "react";
import Form from "../components/Form";
import type { Props as FormInputProps } from "../components/Form/FormInput.react";
export type FormTextInputProps = FormInputProps;
function FormTextInput(props: FormTextInputProps): React.ReactNode {
  const {
    label,
    ...propsForInput
  } = props;
  return <Form.Group label={label} inputProps={propsForInput} />;
}
export default FormTextInput;
