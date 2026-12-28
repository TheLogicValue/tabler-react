import * as React from "react";
import cn from "classnames";
import FormLabel from "./FormLabel.react";
import FormInput from "./FormInput.react";
import FormSelect from "./FormSelect.react";
import FormTextarea from "./FormTextarea.react";
import GridRow from "../Grid/GridRow.react";
import type { FormInputProps as InputProps } from "./FormInput.react";
export type FormGroupProps = {
  readonly children?: React.ReactNode;
  readonly className?: string;
  readonly label?: React.ReactNode;
  readonly htmlFor?: string;
  readonly isRequired?: boolean;
  readonly inputProps?: InputProps;
  readonly labelLeft?: boolean;
};
export type Props = FormGroupProps;
function FormGroup({
  className,
  children,
  label,
  htmlFor,
  isRequired,
  inputProps,
  labelLeft
}: FormGroupProps): React.ReactNode {
  const classes = cn("form-group", className);
  const generatedId = React.useId();
  let control = inputProps ? <FormInput {...inputProps} /> : children;
  // Only infer a target for a single control known to forward its id.
  let target = htmlFor;
  if (typeof label === "string" && label && React.isValidElement<{ id?: string }>(control) &&
      (control.type === FormInput || control.type === FormSelect || control.type === FormTextarea ||
       control.type === "input" || control.type === "textarea" || control.type === "select")) {
    target = htmlFor ?? control.props.id ?? generatedId;
    if (control.props.id == null) control = React.cloneElement(control, { id: target });
  }
  const heading = !label ? null : typeof label === "string" ? (
    <FormLabel htmlFor={target}>
      {label}
      {isRequired && <span className="form-required">*</span>}
    </FormLabel>
  ) : label;
  if (labelLeft) {
    return <GridRow className="mb-5">
          <div className="col-lg-3 col-md-3 col-sm-12 align-self-center">
            {heading}
          </div>
          <div className="col-lg-9 col-md-9 col-sm-12">
            {control}
          </div>
          </GridRow>;
  }
  return <div className={classes}>{heading}{control}</div>;
}
FormGroup.displayName = "Form.Group";
export default FormGroup;
