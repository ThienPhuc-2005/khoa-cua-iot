// Tiện ích dùng chung cho test (không phải file test — npm test chỉ chạy tests/*.test.ts).
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { request, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

export type TraLoi = {
  status: number;
  headers: IncomingHttpHeaders;
  body: string;
  json: () => any; // eslint-disable-line @typescript-eslint/no-explicit-any
};

/** Gọi HTTP bằng node:http (đặt được Host / Origin tùy ý — fetch không cho đặt Host). */
export function goi(
  cong: number,
  {
    method = "GET",
    duong = "/",
    headers = {},
    body,
  }: {
    method?: string;
    duong?: string;
    headers?: Record<string, string>;
    body?: string;
  } = {},
): Promise<TraLoi> {
  return new Promise((ok, loi) => {
    const req = request(
      {
        host: "127.0.0.1",
        port: cong,
        method,
        path: duong,
        agent: false, // mỗi request một kết nối: không dính trạng thái kết nối của request trước
        headers: {
          host: `127.0.0.1:${cong}`,
          // DELETE trong node:http không tự đóng khung thân bằng chunked: phải có Content-Length
          ...(body !== undefined
            ? { "content-length": String(Buffer.byteLength(body)) }
            : {}),
          ...headers,
        },
      },
      (res) => {
        const manh: Buffer[] = [];
        res.on("data", (m: Buffer) => manh.push(m));
        res.on("end", () => {
          const s = Buffer.concat(manh).toString("utf8");
          ok({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: s,
            json: () => JSON.parse(s),
          });
        });
      },
    );
    req.on("error", loi);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

/** Header của một request ghi hợp lệ từ chính app (Origin đúng, X-Khoa-Cua, JSON). */
export const headerGhi = (cong: number, them: Record<string, string> = {}) => ({
  origin: `http://127.0.0.1:${cong}`,
  "x-khoa-cua": "1",
  "content-type": "application/json",
  ...them,
});

/** K_goc THỬ (không bao giờ dùng cho cửa thật). */
export const K_GOC_THU =
  "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f";

/** Thư mục tạm có du-lieu/ và bi-mat/ (chỉ có khoa-hmac.txt thử). Gọi `don()` khi xong. */
export function thuMucTam(tienTo = "khoacua-thu-") {
  const goc = mkdtempSync(join(tmpdir(), tienTo));
  const duLieu = join(goc, "du-lieu");
  const biMat = join(goc, "bi-mat");
  mkdirSync(duLieu, { recursive: true });
  mkdirSync(biMat, { recursive: true });
  writeFileSync(join(biMat, "khoa-hmac.txt"), K_GOC_THU + "\n");
  return {
    goc,
    duLieu,
    biMat,
    don: () => rmSync(goc, { recursive: true, force: true }),
  };
}

export const ngu = (ms: number) => new Promise((r) => setTimeout(r, ms));
