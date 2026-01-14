export function publicImageUrl(url: string | null | undefined): string {
  const value = String(url || "").trim();
  if (!value) return "";
  if (value.startsWith("/s3/")) return value;
  try {
    const u = new URL(value);
    if (u.hostname === "minio-api" && (u.port === "9000" || u.port === "")) {
      return `/s3${u.pathname}${u.search}`;
    }
  } catch {
    // not an absolute URL
  }
  if (value.startsWith("//minio-api:9000")) return value.replace("//minio-api:9000", "/s3");
  if (value.startsWith("minio-api:9000/")) {
    const tail = value.replace(/^minio-api:9000\/?/, "");
    return `/s3/${tail}`;
  }
  if (value.startsWith("http://minio-api:9000")) return value.replace("http://minio-api:9000", "/s3");
  if (value.startsWith("https://minio-api:9000")) return value.replace("https://minio-api:9000", "/s3");
  return value;
}

