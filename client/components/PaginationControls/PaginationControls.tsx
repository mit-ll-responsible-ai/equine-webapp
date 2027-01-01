// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useState } from 'react'
import Button from 'react-bootstrap/Button'
import Form from 'react-bootstrap/Form'


import { Table } from '@tanstack/react-table';

import styles from "./PaginationControls.module.scss"

type Props<T> = {
  numRows: number,
  table: Table<T>,
}

export function PaginationControls<T>({numRows,table}: Props<T>) {
  const page = table.getState().pagination.pageIndex + 1
  const [isEmpty, setIsEmpty] = useState<boolean>(false) //whether the page number box is empty, while the user replaces the number

  return (
    <div id={styles["pagination-container"]}>
      <div id={styles["pagination-buttons"]}>
        <Button
          onClick={() => table.setPageIndex(0)}
          disabled={!table.getCanPreviousPage()}
          size="sm"
        >
          First
        </Button>
        <Button
          onClick={() => table.previousPage()}
          disabled={!table.getCanPreviousPage()}
          size="sm"
        >
          Prev
        </Button>
        <Button
          onClick={() => table.nextPage()}
          disabled={!table.getCanNextPage()}
          size="sm"
        >
          Next
        </Button>
        <Button
          onClick={() => table.setPageIndex(table.getPageCount() - 1)}
          disabled={!table.getCanNextPage()}
          size="sm"
        >
          Last
        </Button>
      </div>
      
      <span>
        Page{' '}
        <strong>
          {page} of {table.getPageCount()}
        </strong>
      </span>
      
      <span>
        Go to page
        <Form.Control
          aria-label="Page number"
          type="number"
          value={isEmpty ? "" : page}
          min={1}
          max={table.getPageCount()}
          onBlur={() => setIsEmpty(false)}
          onChange={(e) => {
            setIsEmpty(e.target.value === "")
            if(e.target.value === "") return
            const newPage = Math.max(1, Math.min(table.getPageCount(), parseInt(e.target.value)))
            table.setPageIndex(newPage - 1)
          }}
        />
      </span>
      
      <Form.Select
        aria-label="Samples per page"
        value={table.getState().pagination.pageSize}
        onChange={(e) => table.setPageSize(Number(e.target.value))}
      >
        {[5, 10, 20, 50].map((pageSize) => (
          <option key={pageSize} value={pageSize}>
            Show {pageSize}
          </option>
        ))}
      </Form.Select>
      
      <span style={{ marginLeft: '10px' }}>
        Total Records: {numRows}
      </span>
    </div>
  )
}
