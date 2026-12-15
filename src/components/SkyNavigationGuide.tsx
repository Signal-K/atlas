/** Plain-language orientation guide shared by Tonight, Skills tree and the component workbench. */
export function SkyNavigationGuide() {
  return <details className="sky-navigation-guide" aria-label="Sky navigation guide" data-component="sky-navigation-guide">
    <summary>How to find a target in the sky</summary>
    <p>Face the compass direction shown, then look up by the altitude. The position changes through the night, so use the suggested time too.</p>
    <figure className="sky-navigation-diagram" aria-labelledby="sky-nav-caption">
      <svg viewBox="0 0 400 232" role="img" aria-labelledby="sky-nav-title sky-nav-desc">
        <title id="sky-nav-title">Altitude and direction in the sky</title>
        <desc id="sky-nav-desc">A side view of the sky dome above a flat horizon. The observer stands at the centre. A target sits on the dome partway up, with an arc from the horizon to the line of sight marking its altitude. The horizon is marked with east on the left, south in the centre and west on the right, showing a viewer facing south.</desc>
        {/* Horizon and compass marks */}
        <path d="M16 182H388" stroke="currentColor" strokeOpacity=".55" />
        <path d="M44 176V188M180 176V188M316 176V188" stroke="currentColor" strokeOpacity=".55" />
        <text x="44" y="204" textAnchor="middle">E</text>
        <text x="180" y="204" textAnchor="middle">S</text>
        <text x="316" y="204" textAnchor="middle">W</text>
        <text x="392" y="172" textAnchor="end">Horizon · 0°</text>
        {/* Sky dome */}
        <path d="M44 182 A136 136 0 0 1 316 182" fill="none" stroke="currentColor" strokeWidth="2" />
        {/* Zenith line and label above the dome */}
        <path d="M180 182V46" stroke="currentColor" strokeDasharray="4 5" strokeOpacity=".35" />
        <text x="180" y="28" textAnchor="middle">Zenith · 90°</text>
        {/* Line of sight to the target (shown at about 45° altitude towards the east) */}
        <path d="M180 182L84 86" stroke="#b8adf6" strokeOpacity=".55" strokeDasharray="4 4" />
        {/* Altitude arc from the horizon up to the line of sight */}
        <path d="M124 182 A56 56 0 0 1 139.6 142.4" fill="none" stroke="#b8adf6" strokeWidth="2" />
        <text x="54" y="164">Altitude 45°</text>
        {/* Target */}
        <circle cx="84" cy="86" r="6" fill="#b8adf6" />
        <text x="98" y="92">Target</text>
        <circle cx="180" cy="182" r="3" fill="currentColor" />
        <text x="180" y="222" textAnchor="middle">Observer</text>
      </svg>
      <figcaption id="sky-nav-caption">Altitude is how high above the horizon to look. Azimuth is the compass direction to face. This example shows a viewer facing south, looking up about 45° towards a target in the east.</figcaption>
    </figure>
    <dl className="sky-navigation-terms">
      <div><dt>Horizon</dt><dd>The edge where the sky meets the ground, at 0° altitude.</dd></div>
      <div><dt>Zenith</dt><dd>The point directly overhead, at 90° altitude.</dd></div>
      <div><dt>Altitude</dt><dd>How high the target is above your horizon. 0° is the horizon; 90° is straight overhead.</dd></div>
      <div><dt>Azimuth</dt><dd>Its direction around you, given as a compass bearing such as south-east.</dd></div>
    </dl>
  </details>
}
