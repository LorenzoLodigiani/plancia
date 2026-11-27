"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import Link from "next/link";
import { Tooltip } from "@base-ui/react/tooltip";
import { cn } from "@/lib/utils";
import { CATEGORY_COLOR, type Category } from "@/lib/today";
import { useText } from "./lang";

/**
 * Squares with a card on hover. One tooltip per group, shared by every square (a Base UI handle):
 * it shows at once and stays light even with hundreds of squares.
 */

export interface SquareInfo {
  key: string;
  href: string;
  id: string | null;
  title: string;
  status: string | null;
  category: Category;
  /** The type's name as shown ("Product step"). */
  type: string;
  /** The group of the file it is in ("Sales map"). */
  section: string | null;
  /** The document's title ("Phase 2 · Territory"). */
  document: string;
  owner?: string;
  due?: string;
  /** How many sub-items it contains, if any. */
  subItems?: number;
}

type Handle = ReturnType<typeof Tooltip.createHandle<SquareInfo>>;
const Context = createContext<Handle | null>(null);

export function SquareGroup({ children }: { children: ReactNode }) {
  const [handle] = useState(() => Tooltip.createHandle<SquareInfo>());
  return (
    <Context.Provider value={handle}>
      {children}
      <Tooltip.Root handle={handle}>
        {({ payload }) => (
          <Tooltip.Portal>
            <Tooltip.Positioner side="top" sideOffset={8} collisionPadding={12} className="z-50">
              <Tooltip.Popup className="w-72 max-w-[calc(100vw-2rem)] rounded-md border bg-popover p-3 text-popover-foreground shadow-lg">
                {payload && <Card info={payload} />}
              </Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        )}
      </Tooltip.Root>
    </Context.Provider>
  );
}

function Card({ info }: { info: SquareInfo }) {
  const { t } = useText();
  const s = t.square;
  return (
    <div className="grid grid-cols-1 gap-2">
      <div className="flex items-center justify-between gap-2 font-mono text-[0.65rem] tracking-wider text-muted-foreground uppercase">
        <span className="truncate">{info.type}</span>
        {info.id && <span className="shrink-0 rounded-sm border px-1 normal-case">{info.id}</span>}
      </div>
      <p className="line-clamp-4 text-sm leading-snug font-medium">{info.title}</p>
      <dl className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-2 gap-y-1 text-xs">
        <dt className="text-muted-foreground">{s.status}</dt>
        <dd className="flex items-center gap-1.5">
          <span className={cn("size-2 rounded-[1px]", CATEGORY_COLOR[info.category])} aria-hidden />
          {info.status ?? s.noStatus}
        </dd>
        {info.section && (
          <>
            <dt className="text-muted-foreground">{s.group}</dt>
            <dd className="truncate">{info.section}</dd>
          </>
        )}
        <dt className="text-muted-foreground">{s.in}</dt>
        <dd className="truncate">{info.document}</dd>
        {info.owner && (
          <>
            <dt className="text-muted-foreground">{s.owner}</dt>
            <dd className="truncate">{info.owner}</dd>
          </>
        )}
        {info.due && (
          <>
            <dt className="text-muted-foreground">{s.due}</dt>
            <dd className="truncate">{info.due}</dd>
          </>
        )}
        {info.subItems ? (
          <>
            <dt className="text-muted-foreground">{s.contains}</dt>
            <dd>{s.subItems(info.subItems)}</dd>
          </>
        ) : null}
      </dl>
      <p className="border-t pt-1.5 font-mono text-[0.62rem] tracking-wider text-muted-foreground uppercase">{s.open}</p>
    </div>
  );
}

/** An item as a square coloured by status; inside a SquareGroup it shows its card. */
export function Square({ info, className }: { info: SquareInfo; className?: string }) {
  const handle = useContext(Context);
  const classes = cn(
    "block size-3 rounded-[2px] outline-offset-1 hover:outline-2 hover:outline-zinc-900 focus-visible:outline-2 focus-visible:outline-zinc-900",
    CATEGORY_COLOR[info.category],
    className,
  );
  if (!handle) return <Link href={info.href} className={classes} aria-label={info.title} />;
  return <Tooltip.Trigger handle={handle} payload={info} delay={0} closeDelay={0} render={<Link href={info.href} aria-label={info.title} />} className={classes} />;
}
