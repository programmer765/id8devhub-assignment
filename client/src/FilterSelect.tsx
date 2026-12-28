import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, type LucideIcon } from "lucide-react";

interface Props {
  label: string;
  icon: LucideIcon;
  value: string;
  display?: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}

export function FilterSelect({
  label,
  icon: Icon,
  value,
  display,
  options,
  onChange,
}: Props) {
  return (
    <Select.Root value={value} onValueChange={onChange}>
      <Select.Trigger className="filter-trigger" aria-label={label}>
        <Icon aria-hidden />
        <Select.Value>{display}</Select.Value>
        <Select.Icon asChild>
          <ChevronDown />
        </Select.Icon>
      </Select.Trigger>
      <Select.Content
        className="filter-menu"
        position="popper"
        align="start"
        sideOffset={6}
        collisionPadding={8}
      >
        <Select.Viewport>
          {options.map((option) => (
            <Select.Item
              key={option.value}
              value={option.value}
              className="filter-option"
            >
              <Select.ItemText>{option.label}</Select.ItemText>
              <Select.ItemIndicator>
                <Check size={16} />
              </Select.ItemIndicator>
            </Select.Item>
          ))}
        </Select.Viewport>
      </Select.Content>
    </Select.Root>
  );
}
