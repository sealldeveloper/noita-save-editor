// Original pixel art drawn on whole-unit grids to keep the edges crisp.
export function Flask() {
  return (
    <svg className="flask" viewBox="0 0 20 22" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#d9b270" d="M7 0h6v4H7z" />
      <path fill="#d8cff9" d="M6 3h8v2h-1v4h2v2h2v2h1v6h-2v2H4v-2H2v-6h1v-2h2V9h2V5H6z" />
      <path fill="#372d56" d="M8 5h4v5h2v2h2v6h-2v1H6v-1H4v-6h2v-2h2z" />
      <path fill="#9878eb" d="M4 13h4v-1h4v1h4v5h-2v1H6v-1H4z" />
      <path fill="#c5a7ff" d="M5 13h3v-1h4v1h2v1H5zM7 16h2v2H7zM11 15h1v1h-1z" />
      <path fill="#fff" d="M5 12h2v3H5zM8 6h1v4H8z" />
    </svg>
  );
}

export function SaveBook() {
  return (
    <svg className="book" viewBox="0 0 54 38" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#12121b" d="M12 33h30v2H12z" />
      <path fill="#6d519e" d="M16 4h22v28H14V6h2z" />
      <path fill="#b79af1" d="M16 3h22v22H16v1h-2V5h2z" />
      <path fill="#735aaa" d="M16 5h20v19H16z" />
      <path fill="#997bd0" d="M20 5h16v18H20z" />
      <path fill="#574284" d="M16 24h22v2H16v4h22v2H16v-1h-2v-6h2zM18 4h2v20h-2z" />
      <path fill="#c7aac6" d="M16 26h21v4H16z" />
      <path fill="#ffedcf" d="M17 26h20v1H18v1h17v1H17z" />
      <path
        fill="#ffe1a2"
        d="M27 7h2v3h2v2h2v2h-2v2h-2v3h-2v-3h-2v-2h-2v-2h2v-2h2zM15 7h5v2h-5zM15 19h5v2h-5z"
      />
      <path fill="#684a95" d="M27 11h2v4h-2z" />
      <path fill="#d69461" d="M30 28h4v7h-1v-1h-2v1h-1z" />
      <path
        fill="#f5d293"
        d="M7 11h1v3h2v1H8v3H7v-3H5v-1h2zM45 4h1v2h2v1h-2v2h-1V7h-2V6h2zM48 23h1v1h-1z"
      />
      <path fill="#c2a4fa" d="M10 26h1v1h-1zM41 17h2v2h-2zM9 5h1v1H9z" />
    </svg>
  );
}

function Ridge({ flipped = false }: { flipped?: boolean }) {
  return (
    <g transform={flipped ? 'translate(276 6) scale(-1 1)' : undefined}>
      <path
        fill="#332f47"
        d="M0 10h4v3h4v4h6v3h4v-4h3v-4h4V9h4V6h3V4h4v4h4v5h3v2h3v4h5v3h5v3h7v-2h7v3h4v3h5v3h8v3h9v3h6v3h10v3h10v5H0z"
      />
      <path fill="#50486b" d="M21 12h4V9h4V6h3V4h4v4h4v5h3v2h-5v-3h-3v-2h-3v3h-4v-2h-2v3h-5z" />
      <path fill="#272538" d="M0 16h10v3h6v4h5v2h10v3h8v3h10v2h11v2h10v3h12v3h16v4h20v4H0z" />
      {(flipped
        ? [3, 10, 17, 26, 34, 43, 49, 55, 62, 69, 78, 87]
        : [0, 8, 15, 23, 29, 39, 46, 52, 59, 66, 73, 81]
      ).map((x, i) => (
        <path
          key={x}
          transform={`translate(${x} ${9 + i * 2.7 + (i % 3) * 4})`}
          fill="#15161e"
          d="M0 0h1v3h1v2h1v2H2v2h2v2H2v1h2v2h1v2H2v2h3v2h1v2H1v15H0V22h-5v-2h1v-2h3v-2h-3v-2h1v-2h2v-1h-2V9h2V7h-1V5h1V3h1z"
        />
      ))}
      <path fill="#15161e" d="M0 22h9v3h6v2h9v3h11v4h12v2h10v2h10v3h14v3h10v2h14v3H0z" />
    </g>
  );
}

export function Landscape() {
  return (
    <svg
      className="landscape"
      viewBox="0 0 276 48"
      preserveAspectRatio="none"
      aria-hidden="true"
      shapeRendering="crispEdges"
    >
      <Ridge />
      <Ridge flipped />
      <path fill="#15161e" d="M0 42h88v2h12v1h16v1h45v-1h20v-2h10v-1h85v6H0z" />
    </svg>
  );
}
