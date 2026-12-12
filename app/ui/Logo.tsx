/** The Draftroom mark: an inked, cel-shaded D (source art in docs/brand/). */
const D = "M286 214 H528 C724 214 812 356 812 512 C812 680 712 810 528 810 H286 Z M430 352 H514 C624 352 668 430 668 512 C668 606 618 672 514 672 H430 Z";

export default function Logo({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="220 170 680 700" aria-hidden="true" focusable="false">
      <defs><clipPath id="dr-logo-clip"><path fillRule="evenodd" d={D} /></clipPath></defs>
      <g transform="translate(512 512) skewX(-9) translate(-512 -512)">
        <path fillRule="evenodd" d={D} fill="#0b0716" transform="translate(26 30)" />
        <path fillRule="evenodd" d={D} fill="#ff5c9d" />
        <g clipPath="url(#dr-logo-clip)">
          <path d="M240 742 L880 572 L880 880 L240 880 Z" fill="#d91e6c" />
          <path d="M318 258 L372 258 L372 560 L318 520 Z" fill="#fff" />
        </g>
        <path fillRule="evenodd" d={D} fill="none" stroke="#0b0716" strokeWidth={44} strokeLinejoin="round" />
      </g>
    </svg>
  );
}
