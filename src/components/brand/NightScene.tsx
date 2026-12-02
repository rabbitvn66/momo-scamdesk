"use client";

import { useId } from "react";

const roads = [
  "M-40 90L180 30 395 125 630 0M80 700L110 520 355 405 410 220 510 -20",
  "M-50 480L170 420 285 445 410 390 570 430 750 300 1060 250 1480 305",
  "M-20 250L180 190 300 220 410 180 590 210 710 160 1010 205 1450 105",
  "M230 -30L270 140 245 320 355 405 490 595 470 780",
  "M625 -20L600 170 700 320 650 515 810 770M870 -20L820 180 890 360 865 560 1020 760",
  "M1140 -20L1060 160 1110 340 1035 485 1195 775M1330 -20L1260 230 1370 400 1320 730",
  "M-20 635L230 595 420 630 570 560 800 615 1010 560 1450 650",
  "M-10 350L110 310 180 340 285 300 430 310 520 285 640 340 790 300 930 410 1100 390 1430 460",
  "M120 20L145 130 90 240 120 390 80 545 155 760M375 -10L350 155 440 265 510 350 490 500 600 710",
  "M970 0L960 130 1030 290 980 440 1100 610 1090 760M1230 0L1160 110 1220 320 1180 510 1270 700",
];
const lots = [
  [153,72,80,52],[295,57,66,62],[443,82,95,62],[544,240,68,47],
  [148,257,75,49],[290,244,71,39],[328,325,55,44],[176,475,92,66],
  [546,470,71,64],[736,395,90,59],[918,476,58,70],[1120,535,65,47],
  [1187,166,52,80],[1287,105,84,50],[1030,76,62,46],[743,73,55,47],
  [918,225,56,37],[1270,555,67,60],[357,545,63,43],[685,565,63,38],
] as const;
const nodes = [[180,190],[410,180],[355,405],[570,430],[700,320],[820,180],[890,360],[1035,485],[1180,510],[1260,230],[230,595],[470,630],[1110,340],[600,170],[145,130],[918,225]] as const;
const thread = "M180 190C250 185 310 360 355 405S470 480 570 430S640 321 700 320S821 271 890 360S970 432 1035 485";
const detail = "M570 430Q590 365 650 350T700 320M640 340L685 390 730 370 700 320M650 350L610 310M685 390L670 455";

/** Decorative original vector, with no embedded photographs or copied artwork. */
export function NightScene({ className = "" }: { className?: string }) {
  const id = useId();
  const gradient = `${id}-sky`, lamp = `${id}-lamp`, grid = `${id}-grid`, lens = `${id}-lens`;
  const pinLight = `${id}-pin-light`, threadLight = `${id}-thread-light`;
  return (
    <div className={`mori-night-scene ${className}`} aria-hidden="true">
      <svg viewBox="0 0 1440 760" preserveAspectRatio="xMidYMid slice" focusable="false" xmlns="http://www.w3.org/2000/svg" className="h-full w-full">
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1"><stop stopColor="var(--plum-900)"/><stop offset=".58" stopColor="var(--plum-900)"/><stop offset="1" stopColor="var(--brand-700)"/></linearGradient>
          <radialGradient id={lamp}><stop stopColor="var(--brand-100)" stopOpacity=".29"/><stop offset=".5" stopColor="var(--brand-500)" stopOpacity=".12"/><stop offset="1" stopColor="var(--brand-500)" stopOpacity="0"/></radialGradient>
          <radialGradient id={pinLight}><stop stopColor="var(--brand-100)" stopOpacity=".36"/><stop offset=".45" stopColor="var(--brand-500)" stopOpacity=".3"/><stop offset="1" stopColor="var(--brand-500)" stopOpacity="0"/></radialGradient>
          <linearGradient id={threadLight} x1="0" y1="0" x2="1" y2=".8"><stop stopColor="var(--brand-500)"/><stop offset=".55" stopColor="var(--brand-500)"/><stop offset=".79" stopColor="var(--brand-100)" stopOpacity=".9"/><stop offset="1" stopColor="var(--brand-500)"/></linearGradient>
          <pattern id={grid} width="44" height="44" patternUnits="userSpaceOnUse"><path d="M44 0H0V44" stroke="var(--brand-100)" strokeOpacity=".06" fill="none"/></pattern>
          <clipPath id={lens}><circle cx="1038" cy="467" r="128"/></clipPath>
        </defs>
        <rect width="1440" height="760" fill={`url(#${gradient})`}/>
        <ellipse cx="1020" cy="466" rx="600" ry="475" fill={`url(#${lamp})`}/>
        <g className="mori-scene-map">
          <rect width="1440" height="760" fill={`url(#${grid})`}/>
          <g fill="var(--brand-100)" fillOpacity=".045" stroke="var(--brand-100)" strokeOpacity=".09" strokeWidth="1">
            {lots.map(([x,y,w,h]) => <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx="4"/>)}
          </g>
          <g fill="none" stroke="var(--brand-100)" strokeOpacity=".17" strokeWidth="1.5" strokeLinejoin="round">
            {roads.map((d) => <path key={d} d={d}/>)}
          </g>
          <g fill="none" stroke="var(--brand-50)" strokeOpacity=".22">
            <path d="M100 530H165V565H100zM100 539H150M100 548H139M100 557H145M1135 90h95v48h-95zM1144 103h74M1144 115h52"/>
            <path d="M50 690H175M50 682V698M175 682V698M1280 66H1390M1280 58V74M1390 58V74"/>
            <circle cx="890" cy="360" r="40" strokeDasharray="3 7"/><circle cx="355" cy="405" r="26" strokeDasharray="3 7"/>
          </g>
        </g>
        <path d="M180 190L410 180M570 430L470 630M890 360L1110 340" fill="none" stroke="var(--brand-100)" strokeOpacity=".25" strokeDasharray="5 10"/>
        <path d={thread} pathLength="1" fill="none" stroke="var(--brand-500)" strokeOpacity=".22" strokeWidth="14" strokeLinecap="round" className="mori-thread-glow"/>
        <path d={thread} pathLength="1" fill="none" stroke={`url(#${threadLight})`} strokeWidth="4.1" strokeLinecap="round" className="mori-thread"/>
        {nodes.map(([x,y],i) => <g key={`${x}-${y}`} className="mori-pin" style={{animationDelay:`${i%5*0.7}s`}}>
          <circle cx={x} cy={y} r="24" fill={`url(#${pinLight})`}/>
          <circle cx={x} cy={y} r="12" fill="var(--brand-100)" opacity=".19"/>
          <circle cx={x} cy={y} r="5.5" fill="var(--brand-50)" opacity={i%4===1?.65:1}/>
          <circle cx={x} cy={y} r="2.2" fill="var(--brand-500)"/>
        </g>)}
        <g className="mori-lens" opacity=".94">
          <g clipPath={`url(#${lens})`}>
            <circle cx="1038" cy="467" r="128" fill="var(--plum-900)" opacity=".88"/>
            <g transform="translate(-150 -120) scale(1.65)">
              <path d={detail} fill="none" stroke="var(--brand-100)" strokeWidth="1.5" opacity=".45"/>
              <path d="M570 430Q590 365 650 350T700 320" fill="none" stroke="var(--brand-500)" strokeWidth="3"/>
              <circle cx="650" cy="350" r="6" fill="var(--brand-50)"/><circle cx="700" cy="320" r="6" fill="var(--brand-50)"/>
            </g>
          </g>
          <circle cx="1038" cy="467" r="139" fill="none" stroke="var(--brand-500)" strokeWidth="10" strokeOpacity=".18"/>
          <circle cx="1038" cy="467" r="128" fill="none" stroke="var(--brand-100)" strokeWidth="13" strokeOpacity=".4"/>
          <circle cx="1038" cy="467" r="116" fill="none" stroke="var(--brand-50)" strokeWidth="1.9" strokeOpacity=".8"/>
          <path d="M944 381A128 128 0 0 1 1024 340" fill="none" stroke="var(--brand-50)" strokeWidth="3" strokeLinecap="round" className="mori-lens-glint"/>
          <path d="M1133 560L1250 678" stroke="var(--brand-100)" strokeWidth="31" strokeLinecap="round" opacity=".23"/>
          <path d="M1133 560L1250 678" stroke="var(--brand-50)" strokeWidth="3" strokeLinecap="round" opacity=".45"/>
        </g>
      </svg>
    </div>
  );
}

