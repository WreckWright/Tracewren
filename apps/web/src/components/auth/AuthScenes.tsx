/**
 * Line-art scenes for the auth frame (PRODUCT.md exception, 2026-12-21): one ink, white-filled shapes and a single
 * teal accent on the blocks. Both are decorative; the frame hides them from assistive tech and below 1080px.
 * Each viewBox ends at y=259, the shared baseline.
 */

const INK = {
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const PAPER = "var(--surface-card)";
const BLOCK = "var(--auth-frame)";
const ACCENT = "var(--auth-accent)";
const HAIR = "currentColor";

/** A researcher sitting on the accent block with a laptop on their lap, a plant on the low block beside them. */
export function ResearcherScene({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="30 50 230 210"
      fill="none"
      role="presentation"
      focusable="false"
    >
      {/* blocks */}
      <rect x="40" y="196" width="86" height="63" fill={BLOCK} {...INK} />
      <rect x="126" y="150" width="78" height="109" fill={ACCENT} {...INK} />

      {/* plant */}
      <path
        d="M79 178C79 165 72 157 62 154C64 165 70 173 79 178Z"
        fill={PAPER}
        {...INK}
      />
      <path
        d="M80 178C81 162 89 153 100 150C98 163 91 172 80 178Z"
        fill={PAPER}
        {...INK}
      />
      <path d="M79.5 178V158" {...INK} />
      <path d="M68 178H92L88 196H72Z" fill={PAPER} {...INK} />

      {/* back leg and shoe */}
      <path
        d="M170 141L206 141C211 141 213 145 212 149L210 192L199 192L200 152L168 152Z"
        fill={HAIR}
        {...INK}
      />
      <path
        d="M197 192H211C217 192 221 195 221 199H197Z"
        fill={PAPER}
        {...INK}
      />

      {/* torso */}
      <path
        d="M150 151C146 134 147 117 152 107C156 101 162 99 168 99C176 99 181 103 182 110L185 144L152 151Z"
        fill={PAPER}
        {...INK}
      />
      <path d="M162 99.6C164 104 172 104 174 100" {...INK} />

      {/* front leg and shoe */}
      <path
        d="M158 139L214 140C220 140 222 145 221 150L219 196L207 196L208 153L150 151Z"
        fill={HAIR}
        {...INK}
      />
      <path
        d="M205 196H220C226 196 230 199 230 203H205Z"
        fill={PAPER}
        {...INK}
      />

      {/* head */}
      <path d="M164.5 100V96H171.5V100" fill={PAPER} {...INK} />
      <g transform="translate(0 4)">
        <circle cx="168" cy="81" r="12" fill={PAPER} {...INK} />
        <path
          d="M179.5 75C177.5 67 171 64 165 65C158 66 154 72 155 80C155 85 157 89 159 91C160 85 161 80 165 77C169 75 175 76 179.5 75Z"
          fill={HAIR}
          {...INK}
        />
        <path d="M180 82L182.5 85L180 86" {...INK} />
      </g>

      {/* laptop */}
      <path d="M215 136L221 104L226 105L220 136Z" fill={ACCENT} {...INK} />
      <rect
        x="174"
        y="134"
        width="47"
        height="5"
        rx="2"
        fill={PAPER}
        {...INK}
      />

      {/* arm */}
      <path
        d="M159 107C160 118 165 127 172 132L195 132C200 132 201 138 196 138L170 138C163 137 158 131 156 124C153 117 153 111 154 106Z"
        fill={PAPER}
        {...INK}
      />
      <circle cx="197" cy="135" r="3.8" fill={PAPER} {...INK} />

      {/* typing ticks */}
      <path d="M232 98L237 93M235 110H242M230 86L232 80" {...INK} />
    </svg>
  );
}

/** A defender standing with a checked-off clipboard, beside a screen showing a commit trail and a shield on the accent block. */
export function DefenderScene({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="45 70 240 190"
      fill="none"
      role="presentation"
      focusable="false"
    >
      {/* blocks */}
      <rect x="150" y="200" width="68" height="59" fill={BLOCK} {...INK} />
      <rect x="218" y="150" width="58" height="109" fill={ACCENT} {...INK} />

      {/* shield with a check */}
      <path
        d="M247 104L266 111V126C266 138 258 145 247 149C236 145 228 138 228 126V111Z"
        fill={PAPER}
        {...INK}
      />
      <path d="M239 127L245 133L256 121" {...INK} />

      {/* screen with a commit trail */}
      <rect
        x="158"
        y="164"
        width="52"
        height="32"
        rx="3"
        fill={PAPER}
        {...INK}
      />
      <path d="M184 196V200M176 200H192" {...INK} />
      <path d="M171 180H197" {...INK} />
      <circle cx="171" cy="180" r="3.5" fill={PAPER} {...INK} />
      <circle cx="184" cy="180" r="3.5" fill={PAPER} {...INK} />
      <circle cx="197" cy="180" r="4.2" fill={ACCENT} {...INK} />

      {/* legs and shoes */}
      <path
        d="M86 190L83 252H96L99 207L102 252H115L112 190Z"
        fill={HAIR}
        {...INK}
      />
      <path d="M96 252V259H75C75 255 79 252 85 252Z" fill={PAPER} {...INK} />
      <path d="M115 252V259H96C96 255 100 252 105 252Z" fill={PAPER} {...INK} />

      {/* far arm */}
      <path
        d="M115 128C120 144 121 160 119 177L113 177C114 162 113 148 110 136Z"
        fill={PAPER}
        {...INK}
      />
      <circle cx="116" cy="180" r="3.8" fill={PAPER} {...INK} />

      {/* jacket */}
      <path
        d="M82 192L81 140C81 127 89 119 100 119C111 119 118 127 118 140L117 192Z"
        fill={PAPER}
        {...INK}
      />
      <path d="M94 119.6L100 133L106 119.6" {...INK} />
      <path d="M100 133V190" {...INK} />

      {/* head */}
      <path d="M96.5 119V115H103.5V119" fill={PAPER} {...INK} />
      <g transform="translate(0 4)">
        <circle cx="100" cy="100" r="12" fill={PAPER} {...INK} />
        <path
          d="M88.5 94C90.5 86 97 83 103 84C110 85 114 91 113 99C113 104 111 108 109 110C108 104 107 99 103 96C99 94 93 95 88.5 94Z"
          fill={HAIR}
          {...INK}
        />
        <path d="M88 101L85.5 104L88 105" {...INK} />
      </g>

      {/* clipboard */}
      <rect
        x="56"
        y="140"
        width="34"
        height="46"
        rx="3"
        fill={PAPER}
        {...INK}
      />
      <rect
        x="66"
        y="136"
        width="14"
        height="7"
        rx="1.5"
        fill={BLOCK}
        {...INK}
      />
      <path
        d="M62 155L65 158L70 152M74 155H84M62 167L65 170L70 164M74 167H84M62 179H70M74 179H82"
        {...INK}
      />

      {/* near arm holding the clipboard */}
      <path
        d="M86 128C80 140 78 151 80 163L89 170C92 172 95 168 92 165L87 159C86 151 88 143 91 135Z"
        fill={PAPER}
        {...INK}
      />
      <circle cx="90" cy="168" r="3.8" fill={PAPER} {...INK} />
    </svg>
  );
}
