import Link from "next/link";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { type AccessRole } from "@/lib/auth/access";
import { getPageTrail } from "@/lib/ui/page-trail";

const focusClass = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

export function PageTrail({ pathname, role }: { pathname: string; role: AccessRole }) {
  const trail = getPageTrail(pathname, role);
  if (!trail) return null;
  const { home, parent, current } = trail;
  return (
    <nav aria-label="Đường dẫn trang" className="sticky top-0 z-20 border-b border-line bg-surface">
      <div className="mx-auto flex min-h-14 max-w-7xl flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-1 text-sm leading-5 md:px-6">
        {parent ? (
          <Link href={parent.href} className={`inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg px-2 font-semibold text-primary transition-colors hover:bg-primary-50 hover:text-primary-700 ${focusClass}`}>
            <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
            <span>{parent.href === "/" ? "Về trang chủ" : "Về " + parent.label.charAt(0).toLowerCase() + parent.label.slice(1)}</span>
          </Link>
        ) : (
          <span className="inline-flex min-h-11 items-center px-2 font-semibold text-plum-900">Không gian của bạn</span>
        )}
        <ol className="flex min-w-0 max-w-full flex-wrap items-center gap-1 px-2 text-ink-600 sm:gap-2">
          {parent && (
            <>
              {parent.href !== home.href && (
                <li className="hidden items-center gap-1 sm:flex">
                  <Link href={home.href} className={`inline-flex min-h-11 items-center rounded-md hover:text-primary hover:underline ${focusClass}`}>{home.label}</Link>
                  <ChevronRight aria-hidden="true" className="size-3 shrink-0"/>
                </li>
              )}
              <li className="flex items-center gap-1">{parent.label}<ChevronRight aria-hidden="true" className="size-3 shrink-0"/></li>
            </>
          )}
          <li aria-current="page" className="break-words font-semibold text-plum-900">{current}</li>
        </ol>
      </div>
    </nav>
  );
}
