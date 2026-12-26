/**
 * Helper phát hiện lỗi thiếu cột/bảng mới trước khi migration SQL (vd: 0005)
 * được áp dụng trên Supabase, giúp Route Handlers/Server Components degrade an toàn
 * thay vì trả 500.
 */

export interface PostgrestErrorLike {
  code?: string | null;
  message?: string | null;
  details?: string | null;
}

const MISSING_SCHEMA_CODES = new Set([
  "42703", // undefined_column
  "42P01", // undefined_table
  "PGRST204", // column not found in PostgREST schema cache
  "PGRST205", // table not found in PostgREST schema cache
]);

export function isMissingSchemaFeatureError(
  error: PostgrestErrorLike | null | undefined
): boolean {
  if (!error) return false;
  if (error.code && MISSING_SCHEMA_CODES.has(error.code)) {
    return true;
  }
  const combined = `${error.message ?? ""} ${error.details ?? ""}`.toLowerCase();
  return (
    combined.includes("does not exist") ||
    combined.includes("schema cache") ||
    combined.includes("could not find the")
  );
}
