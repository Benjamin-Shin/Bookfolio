import type { createSupabaseAdminClient } from "./server";

export type BookfolioSupabaseClient = ReturnType<typeof createSupabaseAdminClient>;
