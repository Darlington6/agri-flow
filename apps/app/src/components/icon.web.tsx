import type { IconName } from './icon-names'

// The web's icons, drawn inline: no icon font to download, so they show
// offline and need nothing added to the CSP. The shapes are Lucide's (ISC
// licence), as the web demo uses.
type Shape =
  | { path: string }
  | { circle: [cx: number, cy: number, r: number] }
  | { line: [x1: number, y1: number, x2: number, y2: number] }
  | { rect: [x: number, y: number, width: number, height: number] }
  | { polyline: string }

const SHAPES: Record<IconName, Shape[]> = {
  home: [{ rect: [3, 3, 7, 9] }, { rect: [14, 3, 7, 5] }, { rect: [14, 12, 7, 9] }, { rect: [3, 16, 7, 5] }],
  marketplace: [
    { path: 'M15 21v-5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5' },
    {
      path: 'M17.774 10.31a1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.451 0 1.12 1.12 0 0 0-1.548 0 2.5 2.5 0 0 1-3.452 0 1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.77-3.248l2.889-4.184A2 2 0 0 1 7 2h10a2 2 0 0 1 1.653.873l2.895 4.192a2.5 2.5 0 0 1-3.774 3.244',
    },
    { path: 'M4 10.95V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8.05' },
  ],
  contracts: [
    {
      path: 'M14.364 13.634a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506l4.013-4.009a1 1 0 0 0-3.004-3.004z',
    },
    { path: 'M14.487 7.858A1 1 0 0 1 14 7V2' },
    {
      path: 'M20 19.645V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l2.516 2.516',
    },
    { path: 'M8 18h1' },
  ],
  orders: [
    { path: 'm15 11-1 9' },
    { path: 'm19 11-4-7' },
    { path: 'M2 11h20' },
    { path: 'm3.5 11 1.6 7.4a2 2 0 0 0 2 1.6h9.8a2 2 0 0 0 2-1.6l1.7-7.4' },
    { path: 'M4.5 15.5h15' },
    { path: 'm5 11 4-7' },
    { path: 'm9 11 1 9' },
  ],
  // Three people (Lucide's `users`, with a second one mirrored on the left), as iOS's person.3 and Android's groups.
  members: [
    { circle: [12, 7, 3.5] },
    { path: 'M6 21v-1.5a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4V21' },
    { path: 'M17 3.5a3.5 3.5 0 0 1 0 7' },
    { path: 'M21 21v-1.5a4 4 0 0 0-2.5-3.7' },
    { path: 'M7 3.5a3.5 3.5 0 0 0 0 7' },
    { path: 'M3 21v-1.5a4 4 0 0 1 2.5-3.7' },
  ],
  farmers: [
    { path: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' },
    { circle: [9, 7, 4] },
    { line: [19, 8, 19, 14] },
    { line: [22, 11, 16, 11] },
  ],
  jobs: [
    { path: 'M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2' },
    { path: 'M15 18H9' },
    { path: 'M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14' },
    { circle: [17, 18, 2] },
    { circle: [7, 18, 2] },
  ],
  account: [
    { circle: [12, 12, 10] },
    { circle: [12, 10, 3] },
    { path: 'M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662' },
  ],
  menu: [{ line: [4, 6, 20, 6] }, { line: [4, 12, 20, 12] }, { line: [4, 18, 20, 18] }],
  more: [{ circle: [5, 12, 1] }, { circle: [12, 12, 1] }, { circle: [19, 12, 1] }],
  bell: [
    { path: 'M10.268 21a2 2 0 0 0 3.464 0' },
    {
      path: 'M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326',
    },
  ],
  close: [{ path: 'M18 6 6 18' }, { path: 'm6 6 12 12' }],
  demand: [
    { rect: [8, 2, 8, 4] },
    { path: 'M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2' },
    { path: 'M12 11h4' },
    { path: 'M12 16h4' },
    { path: 'M8 11h.01' },
    { path: 'M8 16h.01' },
  ],
  production: [
    {
      path: 'M14 9.536V7a4 4 0 0 1 4-4h1.5a.5.5 0 0 1 .5.5V5a4 4 0 0 1-4 4 4 4 0 0 0-4 4c0 2 1 3 1 5a5 5 0 0 1-1 3',
    },
    { path: 'M4 9a5 5 0 0 1 8 4 5 5 0 0 1-8-4' },
    { path: 'M5 21h14' },
  ],
  harvest: [
    { path: 'M18 21V10a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1v11' },
    {
      path: 'M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 1.132-1.803l7.95-3.974a2 2 0 0 1 1.837 0l7.948 3.974A2 2 0 0 1 22 8z',
    },
    { path: 'M6 13h12' },
    { path: 'M6 17h12' },
  ],
  climate: [
    { path: 'M12 2v2' },
    { path: 'm4.93 4.93 1.41 1.41' },
    { path: 'M20 12h2' },
    { path: 'm19.07 4.93-1.41 1.41' },
    { path: 'M15.947 12.65a4 4 0 0 0-5.925-4.128' },
    { path: 'M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6' },
  ],
  finance: [
    {
      path: 'M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1',
    },
    { path: 'M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4' },
  ],
  executive: [
    {
      path: 'M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z',
    },
    { path: 'M5 21h14' },
  ],
  copilot: [
    {
      path: 'M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z',
    },
    { path: 'M20 2v4' },
    { path: 'M22 4h-4' },
    { circle: [4, 20, 2] },
  ],
  settings: [
    {
      path: 'M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915',
    },
    { circle: [12, 12, 3] },
  ],
  help: [{ circle: [12, 12, 10] }, { path: 'M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5' }, { path: 'M12 17h.01' }],
  produce: [
    { path: 'M2 22 16 8' },
    { path: 'M3.47 12.53 5 11l1.53 1.53a3.5 3.5 0 0 1 0 4.94L5 19l-1.53-1.53a3.5 3.5 0 0 1 0-4.94' },
    { path: 'M7.47 8.53 9 7l1.53 1.53a3.5 3.5 0 0 1 0 4.94L9 15l-1.53-1.53a3.5 3.5 0 0 1 0-4.94' },
    { path: 'M11.47 4.53 13 3l1.53 1.53a3.5 3.5 0 0 1 0 4.94L13 11l-1.53-1.53a3.5 3.5 0 0 1 0-4.94' },
    { path: 'M20 2h2v2a4 4 0 0 1-4 4h-2V6a4 4 0 0 1 4-4' },
    { path: 'M11.47 17.47 13 19l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L5 19l1.53-1.53a3.5 3.5 0 0 1 4.94 0' },
    { path: 'M15.47 13.47 17 15l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L9 15l1.53-1.53a3.5 3.5 0 0 1 4.94 0' },
    { path: 'M19.47 9.47 21 11l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L13 11l1.53-1.53a3.5 3.5 0 0 1 4.94 0' },
  ],
  tractor: [
    { path: 'm10 11 11 .9a1 1 0 0 1 .8 1.1l-.665 4.158a1 1 0 0 1-.988.842H20' },
    { path: 'M16 18h-5' },
    { path: 'M18 5a1 1 0 0 0-1 1v5.573' },
    { path: 'M3 4h8.129a1 1 0 0 1 .99.863L13 11.246' },
    { path: 'M4 11V4' },
    { path: 'M7 15h.01' },
    { path: 'M8 10.1V4' },
    { circle: [18, 18, 2] },
    { circle: [7, 15, 5] },
  ],
  recycle: [
    { path: 'M7 19H4.815a1.83 1.83 0 0 1-1.57-.881 1.79 1.79 0 0 1-.004-1.784L7.196 9.5' },
    { path: 'M11 19h8.203a1.83 1.83 0 0 0 1.556-.89 1.78 1.78 0 0 0 0-1.775l-1.226-2.12' },
    { path: 'm14 16-3 3 3 3' },
    { path: 'M8.293 13.596 7.196 9.5 3.1 10.598' },
    { path: 'm9.344 5.811 1.093-1.892A1.83 1.83 0 0 1 11.985 3a1.78 1.78 0 0 1 1.546.888l3.943 6.843' },
    { path: 'm13.378 9.633 4.096 1.098 1.097-4.096' },
  ],
  package: [
    {
      path: 'M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z',
    },
    { path: 'M12 22V12' },
    { polyline: '3.29 7 12 12 20.71 7' },
    { path: 'm7.5 4.27 9 5.15' },
  ],
  camera: [
    {
      path: 'M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z',
    },
    { circle: [12, 13, 3] },
  ],
  play: [
    { path: 'M9 9.003a1 1 0 0 1 1.517-.859l4.997 2.997a1 1 0 0 1 0 1.718l-4.997 2.997A1 1 0 0 1 9 14.996z' },
    { circle: [12, 12, 10] },
  ],
  pin: [
    { path: 'M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0' },
    { circle: [12, 10, 3] },
  ],
  search: [{ path: 'm21 21-4.34-4.34' }, { circle: [11, 11, 8] }],
  sliders: [
    { path: 'M10 5H3' },
    { path: 'M12 19H3' },
    { path: 'M14 3v4' },
    { path: 'M16 17v4' },
    { path: 'M21 12h-9' },
    { path: 'M21 19h-5' },
    { path: 'M21 5h-7' },
    { path: 'M8 10v4' },
    { path: 'M8 12H3' },
  ],
  plus: [{ path: 'M5 12h14' }, { path: 'M12 5v14' }],
  back: [{ path: 'm12 19-7-7 7-7' }, { path: 'M19 12H5' }],
  grid: [{ rect: [3, 3, 7, 7] }, { rect: [14, 3, 7, 7] }, { rect: [14, 14, 7, 7] }, { rect: [3, 14, 7, 7] }],
}

/** An icon in the colour given. Decorative: whatever it sits in carries the name. */
export function Icon({ name, color, size = 24 }: { name: IconName; color: string; size?: number }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {SHAPES[name].map((shape, i) =>
        'path' in shape ? (
          <path key={i} d={shape.path} />
        ) : 'circle' in shape ? (
          <circle key={i} cx={shape.circle[0]} cy={shape.circle[1]} r={shape.circle[2]} />
        ) : 'polyline' in shape ? (
          <polyline key={i} points={shape.polyline} />
        ) : 'rect' in shape ? (
          <rect key={i} x={shape.rect[0]} y={shape.rect[1]} width={shape.rect[2]} height={shape.rect[3]} rx={1} />
        ) : (
          <line key={i} x1={shape.line[0]} y1={shape.line[1]} x2={shape.line[2]} y2={shape.line[3]} />
        ),
      )}
    </svg>
  )
}
