// Xem tài liệu markdown khi mở trực tiếp #tai-lieu/<id> (không hiển thị trong menu chính).
import {
  Children,
  isValidElement,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { Bang } from "../components/ui";
import { useApp, useGoiApi } from "../lib/ngu-canh";

type MucTaiLieu = {
  id: string;
  nhom: string;
  ten: string;
  duong: string;
  co: boolean;
};
type TaiLieuDu = MucTaiLieu & { noiDung: string; suaLuc: number };

function chuCua(n: ReactNode): string {
  if (n === null || n === undefined || typeof n === "boolean") return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(chuCua).join("");
  if (isValidElement(n))
    return chuCua((n.props as { children?: ReactNode }).children);
  return Children.toArray(n).map(chuCua).join("");
}

export function slug(chu: string): string {
  return chu
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, "")
    .replace(/ /g, "-");
}

function ghepDuong(duongTaiLieu: string, href: string): string {
  const phan = duongTaiLieu.split("/").slice(0, -1);
  for (const p of href.split("/")) {
    if (p === "" || p === ".") continue;
    if (p === "..") phan.pop();
    else phan.push(p);
  }
  return phan.join("/");
}

export default function TaiLieu({ id }: { id: string }) {
  const { di } = useApp();
  const goi = useGoiApi();
  const [ds, datDs] = useState<MucTaiLieu[] | null>(null);
  const [tl, datTl] = useState<TaiLieuDu | null>(null);
  const [loi, datLoi] = useState<string | null>(null);
  const dauRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    goi<{ taiLieu: MucTaiLieu[] }>("/api/tai-lieu")
      .then((r) => datDs(r.taiLieu))
      .catch(() => {});
  }, [goi]);

  const idDangXem = id || ds?.[0]?.id || "";
  useEffect(() => {
    if (!idDangXem) return;
    let bo = false;
    datTl(null);
    datLoi(null);
    goi<TaiLieuDu>(`/api/tai-lieu/${encodeURIComponent(idDangXem)}`)
      .then((r) => {
        if (bo) return;
        datTl(r);
        dauRef.current?.scrollIntoView({ block: "start" });
      })
      .catch((e: Error) => !bo && datLoi(e.message));
    return () => {
      bo = true;
    };
  }, [goi, idDangXem]);

  const theoNhom = useMemo(() => {
    const m = new Map<string, MucTaiLieu[]>();
    for (const t of ds ?? []) m.set(t.nhom, [...(m.get(t.nhom) ?? []), t]);
    return [...m];
  }, [ds]);

  const thanhPhan: Components = useMemo(() => {
    const tieuDe =
      (Tag: "h1" | "h2" | "h3" | "h4") =>
      ({ children }: { children?: ReactNode }) => (
        <Tag id={`tl-${slug(chuCua(children))}`}>{children}</Tag>
      );
    return {
      h1: tieuDe("h1"),
      h2: tieuDe("h2"),
      h3: tieuDe("h3"),
      h4: tieuDe("h4"),
      table: ({ children }) => (
        <div className="bang-cuon">
          <table>{children}</table>
        </div>
      ),
      a: ({ href, children }) => {
        const h = href ?? "";
        if (/^(https?:|mailto:)/i.test(h))
          return (
            <a href={h} target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          );
        if (!tl || !h) return <span>{children}</span>;
        if (h.startsWith("#")) {
          const mucId = `tl-${slug(decodeURIComponent(h.slice(1)))}`;
          return (
            <a
              href={h}
              onClick={(e) => {
                e.preventDefault();
                document
                  .getElementById(mucId)
                  ?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            >
              {children}
            </a>
          );
        }
        const dich = ghepDuong(tl.duong, h.split("#")[0]);
        const khop = ds?.find((t) => t.duong === dich);
        if (khop)
          return (
            <a
              href={`#tai-lieu/${khop.id}`}
              onClick={(e) => {
                e.preventDefault();
                di("tai-lieu", khop.id);
              }}
            >
              {children}
            </a>
          );
        return <span>{children}</span>;
      },
    };
  }, [tl, ds, di]);

  return (
    <div className="grid min-h-full md:grid-cols-[220px_minmax(0,1fr)] md:divide-x md:divide-[var(--border)]">
      <nav className="border-b border-[var(--border)] bg-[var(--surface)] p-3 md:border-b-0">
        {theoNhom.map(([nhom, nhomDs]) => (
          <div key={nhom} className="mb-3 last:mb-0">
            <div className="mb-1 px-2 font-mono text-[10.5px] uppercase text-[var(--ink-3)]">
              {nhom}
            </div>
            <ul>
              {nhomDs.map((t) => (
                <li key={t.id}>
                  <a
                    href={`#tai-lieu/${t.id}`}
                    className={`block rounded-[8px] px-2.5 py-1.5 text-[13px] transition-colors ${
                      t.id === idDangXem
                        ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent)]"
                        : "text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {t.ten}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <article className="min-w-0 p-6">
        <div ref={dauRef} />
        {loi && <Bang mau="do">{loi}</Bang>}
        {tl && (
          <div className="tai-lieu">
            <Markdown remarkPlugins={[remarkGfm]} components={thanhPhan}>
              {tl.noiDung}
            </Markdown>
          </div>
        )}
      </article>
    </div>
  );
}
