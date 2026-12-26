// What the app shows while something loads: Boo peeks out of the box. Drawn as SVG, so it is there before any 3D is.

/** `text` is for screen readers. Two small versions fit in a text, and the element around them tells screen readers about the change:
 * `line` is three hopping dots, and `pack` drops an arrow into a box, for something that is being downloaded. */
export function Loading({ text, line, pack }: { text: string; line?: boolean; pack?: boolean }) {
  if (pack) return <span className="loading-pack">
    <span className="hidden-text">{text}</span>
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <path className="back" d="M7 21h26v6H7z" />
      <path className="arrow" d="M20 4v14m-6-6l6 6 6-6" />
      <path className="front" d="M7 24h26l-2 13H9z" />
      <path className="tape" d="M17 24h6v5h-6z" />
    </svg>
  </span>;
  if (line) return <span className="loading-line">
    <span className="hidden-text">{text}</span>
    <i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" />
  </span>;
  return <div className="wait loading" role="status">
    <span className="hidden-text">{text}</span>
    <svg viewBox="0 0 120 112" aria-hidden="true">
      <defs><clipPath id="loading-box"><rect x="0" y="0" width="120" height="74" /></clipPath></defs>
      <ellipse className="shade" cx="60" cy="106" rx="42" ry="5" />
      <path className="back" d="M22 66h76v14H22z" />
      <g clipPath="url(#loading-box)">
        <g className="peek">
          <path className="fur" d="M32 28q1-8 8-3l12 9h16l12-9q7-5 8 3v42q0 22-28 22T32 70z" />
          <path className="ear" d="M37 32l9 7-8 5zM83 32l-9 7 8 5z" />
          <g className="eyes">
            <circle cx="48" cy="55" r="5.500" />
            <circle cx="72" cy="55" r="5.500" />
            <circle className="shine" cx="50" cy="53" r="1.800" />
            <circle className="shine" cx="74" cy="53" r="1.800" />
          </g>
          <path className="mouth" d="M56 63q2 3 4 0q2 3 4 0" />
        </g>
      </g>
      <path className="flap" d="M22 74L8 84l4 6 14-8z" />
      <path className="flap" d="M98 74l14 10-4 6-14-8z" />
      <path className="front" d="M22 74h76l-4 32H26z" />
      <path className="tape" d="M53 74h14v12H53z" />
    </svg>
  </div>;
}
