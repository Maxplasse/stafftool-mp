
import * as React from "react";
import { Command as CommandPrimitive } from "cmdk";
import { X, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem } from "@/components/ui/command";

type Option = {
  label: string;
  value: string;
};

interface MultiSelectProps {
  options: Option[];
  selected: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  emptyMessage?: string;
  isLoading?: boolean;
}

export function MultiSelect({
  options = [],
  selected = [],
  onChange,
  placeholder = "Sélectionner...",
  emptyMessage = "Aucun résultat trouvé.",
  isLoading = false,
}: MultiSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [inputValue, setInputValue] = React.useState("");

  // Ensure we always have arrays, even if undefined is passed
  const safeOptions = Array.isArray(options) ? options : [];
  const safeSelected = Array.isArray(selected) ? selected : [];

  const handleUnselect = (value: string) => {
    onChange(safeSelected.filter((s) => s !== value));
  };

  const handleSelect = (value: string) => {
    setInputValue("");
    if (safeSelected.includes(value)) {
      onChange(safeSelected.filter((s) => s !== value));
    } else {
      onChange([...safeSelected, value]);
    }
  };

  const selectedOptions = safeOptions.filter((option) => safeSelected.includes(option.value));
  
  // Filter options based on search input
  const filteredOptions = safeOptions.filter((option) => 
    option.label.toLowerCase().includes(inputValue.toLowerCase())
  );

  return (
    <Command className="overflow-visible bg-transparent">
      <div className="group rounded-md border border-input px-3 py-2 text-sm ring-offset-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
        <div className="flex gap-1 flex-wrap">
          {selectedOptions.map((option) => (
            <Badge key={option.value} variant="secondary" className="rounded-sm px-1 font-normal">
              {option.label}
              <button
                className="ml-1 rounded-sm outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    handleUnselect(option.value);
                  }
                }}
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onClick={() => handleUnselect(option.value)}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
          <CommandInput
            placeholder={placeholder}
            value={inputValue}
            onValueChange={setInputValue}
            onBlur={() => setOpen(false)}
            onFocus={() => setOpen(true)}
            className="ml-2 bg-transparent outline-none placeholder:text-muted-foreground flex-1"
          />
        </div>
      </div>
      <div className="relative mt-2">
        {open && (
          <div className="absolute top-0 z-10 w-full rounded-md border bg-popover text-popover-foreground shadow-md outline-none animate-in">
            <CommandGroup className="h-full overflow-auto">
              {isLoading ? (
                <div className="flex items-center justify-center p-4 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Chargement...
                </div>
              ) : (
                <>
                  {filteredOptions.map((option) => {
                    const isSelected = safeSelected.includes(option.value);
                    return (
                      <CommandItem
                        key={option.value}
                        onSelect={() => handleSelect(option.value)}
                        className={`flex items-center gap-2 ${isSelected ? "bg-accent" : ""}`}
                      >
                        <span>{option.label}</span>
                      </CommandItem>
                    );
                  })}
                  {filteredOptions.length === 0 && (
                    <CommandEmpty className="py-2 px-4 text-sm">{emptyMessage}</CommandEmpty>
                  )}
                </>
              )}
            </CommandGroup>
          </div>
        )}
      </div>
    </Command>
  );
}
