import React, { useRef, useState, forwardRef, useImperativeHandle, useMemo, useEffect, useId } from 'react';
import Icon from "../Icon";
import { addDays, format, isValid, parse, startOfDay } from 'date-fns';
import { DayPicker, dateMatchModifiers } from 'react-day-picker';
import { usePositioning } from '../../helpers/Floating.react';
import { FocusTrap } from 'focus-trap-react';
import { es } from 'date-fns/locale/es';
import 'react-day-picker/style.css';
import './DatePicker.css';
import type { PropsBase, Matcher } from "react-day-picker";
export type DatePickerProps = Omit<PropsBase, "mode" | "today" | "disabled"> & {
  readonly date?: Date | string | number;
  readonly dateIni?: Date | string | number;
  readonly today?: boolean;
  readonly previousDay?: number | null;
  readonly isHistoric?: boolean;
  readonly lastDate?: Date;
  readonly fromMonth?: Date;
  readonly toMonth?: Date;
  readonly disabled?: Matcher | Matcher[];
};
export type DatePickerHandle = {
  readonly value: Date;
  reset: () => void;
};
const inputFormat = 'dd/MM/yyyy';
function parseInputDate(value: string, referenceDay: Date): Date {
  // date-fns accepts partial years even with yyyy, so check the full input first.
  return /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(value) ? parse(value, inputFormat, referenceDay) : new Date(NaN);
}

const DayPickerTLV = forwardRef<DatePickerHandle, DatePickerProps>((props: DatePickerProps, ref) => {
  const {
    date,
    dateIni,
    toMonth,
    fromMonth,
    lastDate,
    today,
    previousDay = null,
    isHistoric = true,
    disabled = false,
    ...calendarProps
  } = props;
  const [currentDay, setCurrentDay] = useState(() => startOfDay(new Date()));
  const inputRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const defaultFromMonth = new Date(currentDay.getFullYear() - 5, 0);
  const defaultToMonth = new Date(currentDay.getFullYear(), 11);

  // Advance at local midnight, including days affected by daylight saving.
  useEffect(() => {
    const timeout = setTimeout(() => setCurrentDay(startOfDay(new Date())), Math.max(1, addDays(currentDay, 1).getTime() - Date.now()));
    return () => clearTimeout(timeout);
  }, [currentDay]);
  const dateIniData = useMemo(() => {
    const valueDate = new Date(dateIni != undefined ? dateIni : currentDay);
    if (!today) {
      valueDate.setDate(valueDate.getDate() - (previousDay ?? 1));
    }
    return valueDate;
  }, [dateIni, today, previousDay, currentDay]);
  const dateData = date != undefined ? new Date(date) : dateIniData;
  const [inputValue, setInputValue] = useState(() => format(dateData, inputFormat));
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);

  // Preserve explicit disabled matchers and future mode; history defaults to today.
  const getDisabledDays = (referenceDay = currentDay): Matcher | Matcher[] => disabled || (isHistoric ? {
    after: lastDate ?? referenceDay
  } : lastDate ? {
    before: lastDate
  } : false);
  const isAllowedDate = (value: Date, referenceDay = currentDay): boolean => isValid(value) && !dateMatchModifiers(value, getDisabledDays(referenceDay));
  const parsedValue = parseInputDate(inputValue, currentDay);
  const selected = isAllowedDate(parsedValue) ? parsedValue : undefined;
  let inputError = '';
  if (inputValue && !isValid(parsedValue)) {
    inputError = 'Introduce una fecha válida con el formato dd/mm/aaaa.';
  } else if (inputValue && !isAllowedDate(parsedValue)) {
    inputError = disabled ? 'Esta fecha no está permitida.' : isHistoric ? 'La fecha no puede ser posterior al ' + format(lastDate ?? currentDay, inputFormat) + '.' : 'La fecha no puede ser anterior al ' + format(lastDate ?? currentDay, inputFormat) + '.';
  }
  useEffect(() => {
    inputRef.current?.setCustomValidity(inputError);
  }, [inputError]);
  const [referenceElement, setReferenceElement] = useState<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const floating = usePositioning({
    reference: referenceElement,
    open: isCalendarOpen,
    placement: 'bottom-start'
  });
  useImperativeHandle(ref, () => {
    return {
      get value() {
        const referenceDay = startOfDay(new Date());
        const value = parseInputDate(inputValue, referenceDay);
        return isAllowedDate(value, referenceDay) ? value : new Date(NaN);
      },
      reset: () => {
        setInputValue(format(dateData, inputFormat));
      }
    };
  });
  // StrictMode also deactivates the trap during remount. Only user actions close the calendar.
  const dismissCalendar = () => {
    setIsCalendarOpen(false);
    return true;
  };
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputValue(e.currentTarget.value);
  };
  const handleButtonClick = () => {
    setIsCalendarOpen(open => !open);
  };
  const handleDaySelect = (date: Date | undefined) => {
    if (date && !isAllowedDate(date)) return;
    if (date) {
      setInputValue(format(date, inputFormat));
      setIsCalendarOpen(false);
    } else {
      setInputValue('');
    }
  };
  return <div>
            <div ref={setReferenceElement} className={inputError ? "DayPicker DayPicker--invalid" : "DayPicker"}>
                <input ref={inputRef} type="text" aria-invalid={inputError ? true : undefined} aria-describedby={inputError ? errorId : undefined} placeholder={format(currentDay, inputFormat)} value={inputValue} onChange={handleInputChange} className="input-reset pa2 ma2 bg-white black ba" />
                <button ref={buttonRef} type="button" aria-label="Pick a date" aria-haspopup="dialog" aria-expanded={isCalendarOpen} onClick={handleButtonClick}>
                    <Icon prefix="fe" name="calendar" />
                </button>
            </div>
            {inputError && <div id={errorId} className="datepicker-error" role="alert">{inputError}</div>}
            {isCalendarOpen && <FocusTrap active focusTrapOptions={{
      delayInitialFocus: false,
      fallbackFocus: () => floating.refs.floating.current ?? buttonRef.current ?? document.body,
      setReturnFocus: () => buttonRef.current ?? false,
      escapeDeactivates: dismissCalendar,
      allowOutsideClick: true,
      clickOutsideDeactivates: event => !buttonRef.current?.contains(event.target as Node) && dismissCalendar()
    }}>
                    <div tabIndex={-1} style={floating.floatingStyles} className="dialog-sheet" data-placement={floating.placement} ref={floating.refs.setFloating} role="dialog">
                        <DayPicker {...calendarProps} className={["tabler-datepicker-calendar", calendarProps.className].filter(Boolean).join(" ")} autoFocus={isCalendarOpen} mode="single" defaultMonth={selected && isValid(selected) ? selected : dateIniData} selected={selected} onSelect={handleDaySelect} disabled={getDisabledDays()} today={currentDay} startMonth={fromMonth || calendarProps.startMonth || defaultFromMonth} endMonth={toMonth || calendarProps.endMonth || defaultToMonth} locale={es} captionLayout="label" />
                    </div>
                </FocusTrap>}
        </div>;
});
DayPickerTLV.displayName = "DatePicker";
export default DayPickerTLV;
