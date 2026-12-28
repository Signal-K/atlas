import { useId } from 'react'

/** Plain-language orientation guide shared by Tonight and the component workbench. */
export function SkyNavigationGuide() {
  const id = useId()
  const titleId = `${id}-sky-nav-title`, descId = `${id}-sky-nav-desc`, captionId = `${id}-sky-nav-caption`
  return <details className="sky-navigation-guide" aria-label="Sky navigation guide" data-component="sky-navigation-guide">
    <summary>How to find a target in the sky</summary>
    <p>Face the compass direction shown, then look up by the altitude. The position changes through the night, so use the suggested time too.</p>
    <figure className="sky-navigation-diagram" aria-labelledby={captionId}>
      <svg viewBox="0 0 320 180" role="img" aria-labelledby={`${titleId} ${descId}`}>
        <title id={titleId}>Altitude and direction in the sky</title>
        <desc id={descId}>A curved sky rises from the horizon to the zenith. A marked target is partway up, with an altitude arc and compass directions along the horizon.</desc>
        <path d="M32 142 A128 128 0 0 1 288 142" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M32 142H288" stroke="currentColor" strokeOpacity=".5" />
        <path d="M160 142V14" stroke="currentColor" strokeDasharray="4 5" strokeOpacity=".35" />
        <path d="M160 142 A76 76 0 0 0 108 88" fill="none" stroke="#b8adf6" strokeWidth="2" />
        <circle cx="108" cy="88" r="6" fill="#b8adf6" />
        <text x="166" y="22">Zenith · 90°</text>
        <text x="60" y="80">Target</text>
        <text x="54" y="117">Altitude</text>
        <text x="160" y="136" textAnchor="middle">Horizon · 0°</text>
        <text x="32" y="162">E</text><text x="160" y="162" textAnchor="middle">S</text><text x="288" y="162" textAnchor="end">W</text>
      </svg>
      <figcaption id={captionId}>Altitude is how high above the horizon to look. Azimuth is the compass direction to face.</figcaption>
    </figure>
    <dl className="sky-navigation-terms">
      <div><dt>Horizon</dt><dd>The edge where the sky meets the ground, at 0° altitude.</dd></div>
      <div><dt>Zenith</dt><dd>The point directly overhead, at 90° altitude.</dd></div>
      <div><dt>Altitude</dt><dd>How high the target is above your horizon.</dd></div>
      <div><dt>Azimuth</dt><dd>Its direction around you, given as a compass bearing such as south-east.</dd></div>
    </dl>
  </details>
}
