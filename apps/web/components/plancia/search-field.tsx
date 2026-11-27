import { Search } from "lucide-react";
import { getText } from "@/lib/lang";

/** The search field of the header: a GET form to the Search page, without JavaScript. */
export async function SearchField({ ws, value }: { ws: string; value?: string }) {
  const { t } = await getText();
  return (
    <form action={`/w/${ws}/search`} className="relative w-full max-w-md" role="search">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <input
        name="q"
        defaultValue={value}
        placeholder={t.app.searchPlaceholder}
        aria-label={t.app.searchLabel}
        className="h-9 w-full rounded-md border bg-card pr-3 pl-9 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20"
      />
    </form>
  );
}
