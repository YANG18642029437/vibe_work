import { useEffect, useRef, useState } from "react"
import { Check, ChevronDown, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { ModelOptionView } from "./model-options"

interface ModelSelectorButtonProps {
  value: string
  label: string
  options: ModelOptionView[]
  disabled?: boolean
  loading?: boolean
  onChange: (value: string) => void
}

export function ModelSelectorButton({
  value,
  label,
  options,
  disabled,
  loading,
  onChange,
}: ModelSelectorButtonProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) {
      return
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Node && rootRef.current?.contains(target)) {
        return
      }
      setOpen(false)
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false)
      }
    }

    document.addEventListener("pointerdown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [open])

  return (
    <div ref={rootRef} className="relative">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-9 max-w-[12rem] gap-1.5 overflow-hidden px-3"
        aria-label={`模型：${label}`}
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="truncate">{label}</span>
        {loading ? <Loader2 className="size-3.5 shrink-0 animate-spin" /> : <ChevronDown className="size-3.5 shrink-0" />}
      </Button>
      {open ? (
        <div
          className="absolute bottom-full left-0 z-40 mb-2 max-h-72 w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-lg border bg-popover p-1.5 text-popover-foreground shadow-lg"
          role="menu"
        >
          {options.map((option) => {
            const selected = option.id === value
            return (
              <button
                key={option.id}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                aria-label={option.detail ? `${option.label} ${option.detail}` : option.label}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm outline-none hover:bg-accent hover:text-accent-foreground focus:bg-accent",
                  selected ? "bg-accent text-accent-foreground" : "text-popover-foreground",
                )}
                onClick={() => {
                  setOpen(false)
                  onChange(option.id)
                }}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{option.label}</span>
                  {option.detail ? <span className="block truncate text-xs text-muted-foreground">{option.detail}</span> : null}
                </span>
                {selected ? <Check className="size-4 shrink-0" /> : null}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
