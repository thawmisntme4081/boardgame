// The drawing behind the Headquarters: a cutaway factory (sky, red roofs and chimneys, grass,
// dark soil) and the picture at the back of each of its three rooms. Decorative only.
import type { Floor } from '@factories/rules';

const PUFF = 'motion-safe:animate-ff-puff';

/** The building, 560 x 290. */
export function FactoryScene() {
  return (
    <svg viewBox="0 0 560 290" className="absolute inset-0 size-full" aria-hidden="true">
      <path d="M0 0h560v206H0z" fill="#b5daf0" />
      <g fill="#fff">
        <circle className={PUFF} cx="86" cy="4" r="8" />
        <circle className={PUFF} cx="102" cy="-1" r="11" />
        <circle className={PUFF} cx="123" cy="2" r="9" />
        <path d="M286 24a8 8 0 0 1 14-6 11 11 0 0 1 20 3 7 7 0 0 1 0 10h-30a6 6 0 0 1-4-7z" />
      </g>
      <path d="M62 14h18v32H62z M90 22h14v24H90z" fill="#a5443a" />
      <path d="M62 19h18v5H62z M90 27h14v4H90z" fill="#fff" />
      <path d="M124 46V28l38-16v16l38-16v16l38-16v34z" fill="#a5443a" />
      <path
        d="M130 31l27-11v9l-27 11z M168 31l27-11v9l-27 11z M206 31l27-11v9l-27 11z"
        fill="#f2e3a0"
      />
      <path d="M352 38h4v8h-4z M508 38h4v8h-4z" fill="#17212e" />
      <rect x="334" y="7" width="196" height="32" rx="5" fill="#17212e" />
      <path d="M12 42h536v166H12z" fill="#36424f" />
      <path d="M0 200h560v10H0z" fill="#4c7f45" />
      <path d="M0 208h560v82H0z" fill="#33211a" />
      <g fill="#5b3d2f">
        <circle cx="8" cy="232" r="4" />
        <circle cx="550" cy="252" r="5" />
        <circle cx="7" cy="268" r="3" />
        <circle cx="553" cy="225" r="3" />
      </g>
    </svg>
  );
}

const GRID = [
  ...Array.from({ length: 28 }, (_, i) => `M${i * 19} 0v76`),
  ...[19, 38, 57].map((y) => `M0 ${y}h524`),
].join(' ');

const BLADE = 'M0-6C8-10 9-20 3-25C-3-22-5-12 0-6z';

/** Research: a blueprint wall with a drawing. */
function ResearchArt() {
  return (
    <>
      <path d={GRID} stroke="#fff" opacity=".13" />
      <g fill="none" stroke="#fff" strokeWidth="2" opacity=".85">
        <circle cx="378" cy="32" r="17" />
        <circle cx="378" cy="32" r="6" />
        <path d="M378 8v7 M378 49v7 M354 32h7 M395 32h7 M361 15l5 5 M390 44l5 5 M395 15l-5 5 M366 44l-5 5" />
        <path d="M354 66h50 M354 62v8 M404 62v8" />
      </g>
    </>
  );
}

/** Generate: a turbine, turning while the room holds a die. */
function GenerateArt({ running }: { running: boolean }) {
  return (
    <>
      <path d="M340 76V58h76v18z" fill="#17212e" opacity=".55" />
      <circle cx="378" cy="37" r="31" fill="#17212e" />
      <circle cx="378" cy="37" r="27" fill="#e9eef3" />
      <g transform="translate(378 37)">
        <g className={running ? 'motion-safe:animate-ff-spin' : ''} fill="#566273">
          {[0, 60, 120, 180, 240, 300].map((angle) => (
            <path key={angle} d={BLADE} transform={`rotate(${angle})`} />
          ))}
          <circle r="6" fill="#17212e" />
        </g>
      </g>
      <path d="M524 14H412 M524 22H416" stroke="#17212e" strokeWidth="3" opacity=".5" />
    </>
  );
}

/** Mine: rock and a cart full of ore. */
function MineArt() {
  return (
    <>
      <path
        d="M0 0h524v8l-40 9-52-8-60 10-58-9-70 8-66-9-62 9-58-8-58 7z"
        fill="#000"
        opacity=".28"
      />
      <path d="M0 76v-9l70-5 60 7 90-6 80 6 110-7 114 6v8z" fill="#000" opacity=".28" />
      <path d="M347 70h64" stroke="#17212e" strokeWidth="3" />
      <path d="M350 44h56l-7 20h-42z" fill="#8a96a3" />
      <path d="M356 44l7-13 9 5 8-12 10 10 7-3 6 13z" fill="#dfe7ee" />
      <path d="M372 36l8-12 4 20h-9z" fill="#aebbc8" />
      <circle cx="364" cy="67" r="5" fill="#17212e" />
      <circle cx="392" cy="67" r="5" fill="#17212e" />
      <path d="M113 62l5-11 6 11z M124 63l4-7 5 7z M331 18l5 10 5-10z" fill="#dfe7ee" />
    </>
  );
}

/** A room's back wall, 524 x 76, with its lamp; lit, the lamp is on and casts a cone. */
export function RoomArt({ floor, lit, busy }: { floor: Floor; lit: boolean; busy: boolean }) {
  return (
    <svg viewBox="0 0 524 76" className="absolute inset-0 size-full" aria-hidden="true">
      {floor === 'research' && <ResearchArt />}
      {floor === 'generate' && <GenerateArt running={busy} />}
      {floor === 'mine' && <MineArt />}
      {lit && <path d="M206 9h60l92 67H114z" fill="#fff" opacity=".22" />}
      <path d="M235 0h2v5h-2z M222 9a14 8 0 0 1 28 0z" fill={lit ? '#fff' : '#17212e'} />
    </svg>
  );
}
