import React from "react";
import ReactSelect from "react-select";
import Dropdown from "../Dropdown";
import Icon from "../Icon";
import type { Props as SelectProps, ActionMeta, StylesConfig } from "react-select";
import type { FormSelectOption } from "./FormSelectReact.react";
export type SelectAllOption = {
  readonly value: "<SELECT_ALL>";
  readonly label: string;
};
export type FormSelectMultipleProps<Option extends FormSelectOption = FormSelectOption> = Omit<SelectProps<Option | SelectAllOption, true>, "value" | "options" | "onChange" | "name"> & {
  readonly value: readonly Option[];
  readonly options: readonly Option[];
  readonly getOptionValue?: SelectProps<Option | SelectAllOption, true>["getOptionValue"];
  readonly isOptionDisabled?: SelectProps<Option | SelectAllOption, true>["isOptionDisabled"];
  readonly onChange: (value: readonly Option[], action: ActionMeta<Option | SelectAllOption>) => void;
  readonly icon?: string;
  readonly placeholder?: string;
  readonly name?: string;
  readonly label?: string;
  readonly valid?: boolean;
  readonly isDisabled?: boolean;
};
function FormSelectMultiple<Option extends FormSelectOption = FormSelectOption>(props: FormSelectMultipleProps<Option>): React.ReactNode {
  const keyOf = props.getOptionValue ?? ((option: Option | SelectAllOption) => option.value);
  const optionKeys = new Set(props.options.map(keyOf));
  const currentValue = props.value.filter(item => optionKeys.has(keyOf(item)));
  const header = () => {
    if (props.icon != null) {
      return <Icon className="mr-2" name={props.icon} />;
    } else {
      switch (currentValue.length) {
        case 0:
          return props.placeholder;
        case 1:
          return currentValue[0].label;
        default:
          return currentValue.length + " " + props.name + " de " + props.options.length;
      }
    }
  };
  const selectAllOption: SelectAllOption = {
    value: "<SELECT_ALL>",
    label: "Seleccionar todos"
  };
  const customStyles: StylesConfig<Option | SelectAllOption, true> = {
    valueContainer: provided => ({
      ...provided,
      textOverflow: "ellipsis",
      maxWidth: "90%",
      whiteSpace: "nowrap",
      overflow: "hidden",
      display: "initial"
    }),
    option: (provided, state) => ({
      ...provided,
      color: state.isSelected ? "" : "",
      backgroundColor: state.isSelected ? "var(--quaternary)" : "",
      fontWeight: state.isSelected ? "bold" : undefined,
      cursor: "pointer"
    })
  };
  const disabled = (option: Option | SelectAllOption) => props.isOptionDisabled
    ? props.isOptionDisabled(option, currentValue)
    : "isDisabled" in option && !!option.isDisabled;
  const selected = new Set(currentValue.map(keyOf));
  const selectable = new Set(props.options.filter(option => !disabled(option)).map(keyOf));
  // After the options shrink, the first select-all must replace stale values with the current options.
  const allSelected = currentValue.length === props.value.length && selectable.size > 0 &&
    Array.from(selectable).every(key => selected.has(key));
  const isOptionSelected = (option: Option | SelectAllOption) => option.value === selectAllOption.value
    ? allSelected
    : selected.has(keyOf(option));
  const isOptionDisabled = (option: Option | SelectAllOption) => option.value === selectAllOption.value
    ? selectable.size === 0 || disabled(option)
    : !selectable.has(keyOf(option));
  const onChange: NonNullable<SelectProps<Option | SelectAllOption, true>["onChange"]> = (newValue, actionMeta) => {
    const {
      action,
      option,
      removedValue
    } = actionMeta;
    if (action === "select-option" && option?.value === selectAllOption.value) {
      props.onChange(props.options.filter(item => selectable.has(keyOf(item)) || selected.has(keyOf(item))), actionMeta);
    } else if ((action === "deselect-option" && option?.value === selectAllOption.value) ||
      (action === "remove-value" && removedValue.value === selectAllOption.value)) {
      props.onChange(currentValue.filter(item => !selectable.has(keyOf(item))), actionMeta);
    } else {
      props.onChange(newValue.filter((item): item is Option => item.value !== selectAllOption.value), actionMeta);
    }
  };
  return <Dropdown toggle triggerContent={header()} items={<ReactSelect<Option | SelectAllOption, true> {...props} isOptionSelected={isOptionSelected} isOptionDisabled={isOptionDisabled} options={[selectAllOption, ...props.options]} onChange={onChange} placeholder="" value={currentValue} menuIsOpen isDisabled={props.isDisabled} hideSelectedOptions={false} closeMenuOnSelect={false} isMulti components={{
    MultiValueContainer: () => null,
    DropdownIndicator: () => null,
    IndicatorSeparator: () => null
  }} styles={customStyles} className="basic-multi-select" classNamePrefix="select" isClearable={true} controlShouldRenderValue={true} tabSelectsValue={false} />} />;
}
;
FormSelectMultiple.displayName = "Form.SelectMultiple";

/** @component */
export default FormSelectMultiple;
