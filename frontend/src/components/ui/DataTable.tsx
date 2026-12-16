import type { ReactNode } from 'react';

export interface TableColumn<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  isRowHeader?: boolean;
}

interface DataTableProps<T> {
  caption: string;
  columns: readonly TableColumn<T>[];
  rows: readonly T[];
  getRowKey: (row: T) => string;
  emptyMessage?: string;
}

export function DataTable<T>({
  caption,
  columns,
  rows,
  getRowKey,
  emptyMessage = 'No records available.',
}: DataTableProps<T>) {
  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-line bg-canvas p-6 text-center text-sm text-muted">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div tabIndex={0} role="region" aria-label={caption} className="gb-table-wrapper">
      <table className="gb-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} scope="col">
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={getRowKey(row)}>
              {columns.map((col) =>
                col.isRowHeader ? (
                  <th key={col.key} scope="row">
                    {col.render(row)}
                  </th>
                ) : (
                  <td key={col.key} data-label={col.header}>
                    {col.render(row)}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
