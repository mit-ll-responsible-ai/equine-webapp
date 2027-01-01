// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useEffect, useState } from 'react'
import Button from 'react-bootstrap/Button'
import Form from 'react-bootstrap/Form'


import { Table } from '@tanstack/react-table';

import styles from "./PaginationControls.module.scss"

type Props = {
  numRows: number,
  table: Table<any>,
}

export function PaginationControls({numRows,table}: Props) {
  const page = table.getState().pagination.pageIndex + 1
  const [pageText, setPageText] = useState<string>("1") //the text of the page number box, empty while the user replaces it
  useEffect(() => setPageText(page.toString()), [page])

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
          value={pageText}
          min={1}
          max={table.getPageCount()}
          onBlur={() => setPageText(page.toString())}
          onChange={(e) => {
            if(e.target.value === "") return setPageText("")
            const newPage = Math.max(1, Math.min(table.getPageCount(), parseInt(e.target.value)))
            setPageText(newPage.toString())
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
