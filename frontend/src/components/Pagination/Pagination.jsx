import { PAGE_SIZES } from '../../utils/constants.js'
import './Pagination.css'

/** pager = result of usePagination(). */
export default function Pagination({ pager, sizes = PAGE_SIZES }) {
  const { page, pageCount, total, offset, pageSize, setPage, setPageSize, pageItems } = pager
  if (!total) return null

  // 1 ... 4 5 [6] 7 8 ... 20
  const nums = []
  for (let n = 1; n <= pageCount; n++) {
    if (n === 1 || n === pageCount || Math.abs(n - page) <= 2) nums.push(n)
    else if (nums[nums.length - 1] !== '…') nums.push('…')
  }

  return (
    <div className="pager">
      <span className="pager__info">
        Showing {offset + 1}–{offset + pageItems.length} of {total}
      </span>
      <div className="pager__nav">
        <button className="pager__btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</button>
        {nums.map((n, i) => (n === '…'
          ? <span key={`d${i}`} className="pager__dots">{n}</span>
          : <button key={n} className={`pager__btn ${n === page ? 'pager__btn--active' : ''}`} onClick={() => setPage(n)}>{n}</button>))}
        <button className="pager__btn" disabled={page >= pageCount} onClick={() => setPage(page + 1)}>Next</button>
      </div>
      <label className="pager__size">
        Rows per page
        <select value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))}>
          {sizes.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </label>
    </div>
  )
}
