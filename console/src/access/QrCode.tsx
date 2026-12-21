import { encode } from 'uqr'

/** One path of squares: no markup from a string and no inline style, as the content policy asks. */
export function QrCode({ text, label }: { text: string; label: string }) {
  const { data, size } = encode(text, { border: 4 })
  const path = data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join('')
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className="size-52 rounded-md border border-line bg-white">
      <path d={path} fill="#000" />
    </svg>
  )
}
