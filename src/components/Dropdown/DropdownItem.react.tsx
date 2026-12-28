import SafeLink from "../../helpers/SafeLink.react";
import { useFloatingReferenceContext } from "../../helpers/Floating.react";
import * as React from "react";
import cn from "classnames";
import Icon from "../Icon";
import Badge from "../Badge";

export type DropdownItemProps = {
  readonly children?: React.ReactNode;
  readonly className?: string;
  /**
   * Display an Icon to the left of DropdownItem content
   */
  readonly icon?: string;
  /**
   * The content of the DropdownItem if children is not used
   */
  readonly value?: string;
  /**
   * Display a badge with this content to the right of DropdownItem content
   */
  readonly badge?: string;
  /**
   * The type/color of Badge to be displayed
   */
  readonly badgeType?: string;
  /**
   * Where the user should be taken on click.
   * By default this will be passed as the 'href' prop to the <SafeLink> tag,
   * but to the RootComponent it will be a 'to' prop instead
   */
  readonly to?: string;
  /**
   * A component to be used instead of an <SafeLink> tag
   */
  readonly RootComponent?: React.ElementType;
  /**
   * onClick handler
   */
  readonly onClick?: React.MouseEventHandler<HTMLElement>;
  /**
   * Whether or not to pass "exact" property to underlying NavLink component
   */
  readonly useExact?: boolean;
};

/**
 * An individual item that should be contained within a Dropdown.Menu
 */
function DropdownItem({
  className,
  icon,
  value,
  children,
  badge,
  badgeType,
  to,
  RootComponent,
  onClick,
  useExact,
}: DropdownItemProps): React.ReactNode {
  const context = useFloatingReferenceContext();
  const handleClick: React.MouseEventHandler<HTMLElement> | undefined = context?.onToggle
    ? event => {
        context.onDismiss?.();
        onClick?.(event);
      }
    : onClick;
  const classes = cn({ "dropdown-item": true }, className);
  const childrenForAll = (
    <React.Fragment>
      {badge && (
        <span className="float-right">
          <Badge color={badgeType}>{badge}</Badge>
        </span>
      )}
      {icon && (
        <React.Fragment>
          <Icon name={icon} className="dropdown-icon" />{" "}
        </React.Fragment>
      )}
      {value}
      {children}
    </React.Fragment>
  );
  if (!RootComponent && to === undefined && handleClick) {
    return <button type="button" className={cn("tabler-action", classes)} onClick={handleClick}>
      {childrenForAll}
    </button>;
  }
  return RootComponent ? (
    <SafeLink RootComponent={RootComponent} className={classes} to={to} onClick={handleClick} exact={useExact}>
      {childrenForAll}
    </SafeLink>
  ) : (
    <SafeLink className={classes} href={to} onClick={handleClick}>
      {childrenForAll}
    </SafeLink>
  );
}

DropdownItem.displayName = "Dropdown.Item";

/** @component */
export default DropdownItem;
