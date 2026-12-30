import sys
out = sys.argv[1]
CX, CY = 512, 512
# (center x, width, height) — inner plates heavier than outer ones
plates = [(262, 78, 224), (372, 96, 344), (652, 96, 344), (762, 78, 224)]

def plate(cx, w, h):
    x, y = cx - w/2, CY - h/2
    r = 26
    return f'''
    <g>
      <rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="url(#plateBody)"/>
      <rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="url(#plateSide)"/>
      <rect x="{x+1.5}" y="{y+1.5}" width="{w-3}" height="{h-3}" rx="{r-1.5}" fill="none" stroke="url(#rim)" stroke-width="4"/>
      <rect x="{x+w*0.18}" y="{y+18}" width="{w*0.1}" height="{h*0.55}" rx="{w*0.05}" fill="url(#spec)"/>
    </g>'''

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <!-- background: the app bg with the body's violet bloom, plus a vignette -->
    <radialGradient id="bloom" cx="50%" cy="34%" r="70%">
      <stop offset="0" stop-color="#7C72E8" stop-opacity="0.42"/>
      <stop offset="0.45" stop-color="#4a4490" stop-opacity="0.16"/>
      <stop offset="1" stop-color="#0a0a0f" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="vignette" cx="50%" cy="50%" r="75%">
      <stop offset="0.6" stop-color="#000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000" stop-opacity="0.55"/>
    </radialGradient>
    <linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity="0.07"/>
      <stop offset="0.5" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
    <!-- light spill under the weight -->
    <radialGradient id="spill" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#8f86f5" stop-opacity="0.55"/>
      <stop offset="1" stop-color="#7C72E8" stop-opacity="0"/>
    </radialGradient>

    <!-- plates: the accent gradient lit from above -->
    <linearGradient id="plateBody" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#34324a"/>
      <stop offset="0.3" stop-color="#1c1c26"/>
      <stop offset="0.75" stop-color="#131219"/>
      <stop offset="1" stop-color="#0b0b10"/>
    </linearGradient>
    <linearGradient id="plateSide" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#fff" stop-opacity="0.10"/>
      <stop offset="0.45" stop-color="#fff" stop-opacity="0"/>
      <stop offset="1" stop-color="#000" stop-opacity="0.35"/>
    </linearGradient>
    <linearGradient id="rim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#d9d5ff" stop-opacity="0.95"/>
      <stop offset="0.1" stop-color="#9a91ff" stop-opacity="0.55"/>
      <stop offset="0.5" stop-color="#7C72E8" stop-opacity="0.25"/>
      <stop offset="1" stop-color="#9a91ff" stop-opacity="0.7"/>
    </linearGradient>
    <linearGradient id="spec" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity="0.10"/>
      <stop offset="0.6" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>

    <!-- handle: satin metal with a violet cast -->
    <linearGradient id="steel" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e4e0ff"/>
      <stop offset="0.35" stop-color="#9a91ff"/>
      <stop offset="0.75" stop-color="#6c62e2"/>
      <stop offset="1" stop-color="#3a3390"/>
    </linearGradient>
    <pattern id="knurl" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="10" height="10" fill="none"/>
      <path d="M0 0v10" stroke="#1a1733" stroke-opacity="0.22" stroke-width="3"/>
    </pattern>

    <filter id="blur40" x="-100%" y="-150%" width="300%" height="400%"><feGaussianBlur stdDeviation="40"/></filter>
    <filter id="blur18" x="-100%" y="-150%" width="300%" height="400%"><feGaussianBlur stdDeviation="18"/></filter>
    <filter id="blur70" x="-100%" y="-150%" width="300%" height="400%"><feGaussianBlur stdDeviation="70"/></filter>
  </defs>

  <rect width="1024" height="1024" fill="#0a0a0f"/>
  <rect width="1024" height="1024" fill="url(#bloom)"/>
  <rect width="1024" height="1024" fill="url(#vignette)"/>
  <rect width="1024" height="1024" fill="url(#sheen)"/>

  <!-- ambient glow behind the weight (the accent glow) -->
  <rect x="230" y="360" width="564" height="300" rx="150" fill="#7C72E8" opacity="0.55" filter="url(#blur70)"/>
  <!-- light pooled on the floor + contact shadow -->
  <ellipse cx="512" cy="760" rx="330" ry="46" fill="url(#spill)" filter="url(#blur18)"/>
  <ellipse cx="512" cy="736" rx="250" ry="16" fill="#000" opacity="0.6" filter="url(#blur18)"/>

  <!-- handle -->
  <rect x="176" y="493" width="672" height="38" rx="19" fill="url(#steel)"/>
  <rect x="430" y="493" width="164" height="38" fill="url(#knurl)"/>
  <rect x="180" y="496" width="664" height="6" rx="3" fill="#fff" opacity="0.45"/>

  <g fill="#7C72E8" filter="url(#blur18)" opacity="0.7">
    <rect x="223" y="400" width="78" height="224" rx="26"/>
    <rect x="324" y="340" width="96" height="344" rx="26"/>
    <rect x="604" y="340" width="96" height="344" rx="26"/>
    <rect x="723" y="400" width="78" height="224" rx="26"/>
  </g>
  <rect x="176" y="493" width="672" height="38" rx="19" fill="#9a91ff" filter="url(#blur18)" opacity="0.8"/>
  <!-- plates -->
  {''.join(plate(*p) for p in plates)}
</svg>'''
open(out, 'w').write(svg)
