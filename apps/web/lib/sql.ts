/** The one method of pg.Pool the stores need, so tests can pass a fake. */
export interface SqlClient {
  query<R extends object>(text: string, values?: unknown[]): Promise<{ rows: R[]; rowCount: number | null }>;
}
