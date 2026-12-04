import type {
  EscapeRoomPresentationTopic,
  TsaMindMapData,
  TsaPictureCardData,
  TsaPictureSceneKey,
  TsaStoryPanel,
  TsaStorySceneKey,
} from '../types/escapeRoom';

export function buildVisualStimulusSummary(topic: EscapeRoomPresentationTopic): string {
  if (topic.tsaFormat === 'picture-card' && topic.pictureCard) {
    return `Show-and-Tell Picture Card "${topic.pictureCard.title}": ${topic.pictureCard.visualDescription} Caption: ${topic.pictureCard.caption}`;
  }
  if (topic.tsaFormat === 'mind-map' && topic.mindMap) {
    const center = topic.mindMap.centerTitle.replace(/\n+/g, ' ');
    const branchList = topic.mindMap.branches
      .map((b) => `${b.label} (${b.keywords.join(', ')})`)
      .join('; ');
    return `Mind-Map Central Topic: "${center}". Branches: ${branchList}.`;
  }
  if (topic.tsaFormat === 'story-sequence' && topic.storyPanels?.length) {
    const hasQuestionEnding = topic.storyPanels.some((p) => p.isQuestionEnd);
    const panelList = topic.storyPanels
      .map((p) =>
        p.isQuestionEnd
          ? `Panel ${p.panelNumber} [? Ending — student must invent the ending]: ${p.caption}`
          : `Panel ${p.panelNumber}: ${p.caption}`,
      )
      .join(' | ');
    return hasQuestionEnding
      ? `4-Panel Story Sequence with "?" Ending: ${panelList}`
      : `4-Panel Picture Story: ${panelList}`;
  }
  return '';
}

function PictureCardSvg({ sceneKey }: { sceneKey: TsaPictureSceneKey }) {
  switch (sceneKey) {
    case 'p1-teddy-room':
      return (
        <svg viewBox="0 0 360 220" className="w-full h-auto" aria-hidden="true">
          <rect width="360" height="220" rx="12" fill="#F8FAFC" />
          {/* Bedroom wall & warm window */}
          <rect x="0" y="168" width="360" height="52" fill="#FEF3C7" />
          <line x1="0" y1="168" x2="360" y2="168" stroke="#E2E8F0" strokeWidth="2" />
          <rect x="24" y="20" width="84" height="62" rx="6" fill="#E0F2FE" stroke="#64748B" strokeWidth="2" />
          <circle cx="50" cy="44" r="11" fill="#FBBF24" />
          <line x1="66" y1="20" x2="66" y2="82" stroke="#64748B" strokeWidth="1.8" />
          <line x1="24" y1="51" x2="108" y2="51" stroke="#64748B" strokeWidth="1.8" />

          {/* Blue bed */}
          <rect x="26" y="114" width="132" height="46" rx="8" fill="#0284C7" stroke="#0C4A6E" strokeWidth="2" />
          <rect x="26" y="96" width="18" height="72" rx="4" fill="#78350F" />
          <rect x="144" y="114" width="14" height="54" rx="4" fill="#78350F" />
          <rect x="48" y="106" width="34" height="16" rx="6" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="1.5" />
          <rect x="78" y="120" width="70" height="32" rx="5" fill="#38BDF8" />

          {/* Red chair */}
          <rect x="176" y="88" width="10" height="80" rx="3" fill="#DC2626" stroke="#7F1D1D" strokeWidth="1.5" />
          <rect x="176" y="126" width="44" height="12" rx="3" fill="#EF4444" stroke="#7F1D1D" strokeWidth="1.5" />
          <rect x="210" y="138" width="8" height="30" rx="2" fill="#B91C1C" />

          {/* Toy train on floor */}
          <rect x="148" y="176" width="36" height="20" rx="4" fill="#10B981" stroke="#065F46" strokeWidth="1.5" />
          <rect x="170" y="164" width="14" height="12" rx="2" fill="#34D399" stroke="#065F46" strokeWidth="1.5" />
          <circle cx="157" cy="198" r="5" fill="#1E293B" />
          <circle cx="176" cy="198" r="5" fill="#1E293B" />

          {/* Yellow toy box + Brown Teddy Bear peeking out */}
          <circle cx="290" cy="102" r="20" fill="#B45309" stroke="#78350F" strokeWidth="2" />
          <circle cx="274" cy="84" r="8" fill="#B45309" stroke="#78350F" strokeWidth="2" />
          <circle cx="306" cy="84" r="8" fill="#B45309" stroke="#78350F" strokeWidth="2" />
          <circle cx="274" cy="84" r="4" fill="#FDE68A" />
          <circle cx="306" cy="84" r="4" fill="#FDE68A" />
          <ellipse cx="290" cy="107" rx="9" ry="7" fill="#FDE68A" />
          <circle cx="290" cy="105" r="2.5" fill="#1E293B" />
          <circle cx="283" cy="97" r="2.2" fill="#0F172A" />
          <circle cx="297" cy="97" r="2.2" fill="#0F172A" />

          <rect x="242" y="114" width="96" height="56" rx="8" fill="#FBBF24" stroke="#B45309" strokeWidth="2" />
          <rect x="256" y="128" width="68" height="24" rx="5" fill="#FEF3C7" />
          <text x="290" y="144" textAnchor="middle" fontSize="11" fontWeight="800" fill="#92400E">TOY BOX</text>
        </svg>
      );

    case 'p1-family-picnic':
      return (
        <svg viewBox="0 0 360 220" className="w-full h-auto" aria-hidden="true">
          <rect width="360" height="220" rx="12" fill="#E0F2FE" />
          <circle cx="308" cy="38" r="22" fill="#FBBF24" />
          <path d="M0 130 Q180 105 360 130 L360 220 L0 220 Z" fill="#86EFAC" />
          {/* Park tree */}
          <rect x="26" y="78" width="14" height="58" fill="#92400E" />
          <circle cx="33" cy="64" r="28" fill="#22C55E" />

          {/* Big red picnic mat */}
          <polygon points="64,152 298,152 320,202 42,202" fill="#FCA5A5" stroke="#DC2626" strokeWidth="2" />
          <line x1="120" y1="152" x2="108" y2="202" stroke="#EF4444" strokeWidth="1.5" opacity="0.5" />
          <line x1="180" y1="152" x2="180" y2="202" stroke="#EF4444" strokeWidth="1.5" opacity="0.5" />
          <line x1="240" y1="152" x2="252" y2="202" stroke="#EF4444" strokeWidth="1.5" opacity="0.5" />

          {/* Mum, Dad, Boy, Girl */}
          <circle cx="104" cy="116" r="14" fill="#FDE68A" stroke="#334155" strokeWidth="1.8" />
          <path d="M88 158 C88 132, 120 132, 120 158 Z" fill="#EC4899" stroke="#334155" strokeWidth="1.8" />
          <circle cx="146" cy="110" r="15" fill="#FDE68A" stroke="#334155" strokeWidth="1.8" />
          <path d="M128 158 C128 128, 164 128, 164 158 Z" fill="#0284C7" stroke="#334155" strokeWidth="1.8" />
          <circle cx="236" cy="126" r="12" fill="#FDE68A" stroke="#334155" strokeWidth="1.8" />
          <path d="M222 158 C222 138, 250 138, 250 158 Z" fill="#10B981" stroke="#334155" strokeWidth="1.8" />
          <circle cx="272" cy="128" r="11" fill="#FDE68A" stroke="#334155" strokeWidth="1.8" />
          <path d="M259 158 C259 140, 285 140, 285 158 Z" fill="#F59E0B" stroke="#334155" strokeWidth="1.8" />

          {/* Picnic basket, cake & apples */}
          <rect x="172" y="156" width="38" height="24" rx="4" fill="#D97706" stroke="#78350F" strokeWidth="1.8" />
          <path d="M178 156 Q191 138 204 156" fill="none" stroke="#78350F" strokeWidth="2.5" />
          <circle cx="132" cy="176" r="8" fill="#22C55E" stroke="#15803D" strokeWidth="1.5" />
          <circle cx="148" cy="182" r="8" fill="#EF4444" stroke="#991B1B" strokeWidth="1.5" />
          <rect x="224" y="168" width="28" height="18" rx="4" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.5" />
          <rect x="224" y="164" width="28" height="7" rx="3" fill="#F472B6" />
        </svg>
      );

    case 'p1-classroom-pets':
    default:
      return (
        <svg viewBox="0 0 360 220" className="w-full h-auto" aria-hidden="true">
          <rect width="360" height="220" rx="12" fill="#F8FAFC" />
          {/* Classroom board */}
          <rect x="28" y="18" width="164" height="78" rx="6" fill="#065F46" stroke="#92400E" strokeWidth="4" />
          <text x="110" y="52" textAnchor="middle" fontSize="15" fontWeight="800" fill="#FFFFFF">CLASSROOM 1A</text>
          <text x="110" y="74" textAnchor="middle" fontSize="11" fontWeight="600" fill="#A7F3D0">Welcome Friends!</text>

          {/* Animal poster */}
          <rect x="218" y="20" width="112" height="74" rx="6" fill="#FEF3C7" stroke="#D97706" strokeWidth="2" />
          <circle cx="252" cy="56" r="14" fill="#4ADE80" stroke="#15803D" strokeWidth="1.5" />
          <circle cx="246" cy="44" r="5" fill="#4ADE80" stroke="#15803D" strokeWidth="1.5" />
          <circle cx="258" cy="44" r="5" fill="#4ADE80" stroke="#15803D" strokeWidth="1.5" />
          <circle cx="246" cy="44" r="2" fill="#0F172A" />
          <circle cx="258" cy="44" r="2" fill="#0F172A" />
          <text x="298" y="55" textAnchor="middle" fontSize="10" fontWeight="700" fill="#92400E">6 FROGS</text>
          <text x="298" y="70" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#B45309">HOP!</text>

          {/* Desk */}
          <rect x="34" y="146" width="292" height="14" rx="4" fill="#D97706" stroke="#78350F" strokeWidth="2" />
          <rect x="50" y="160" width="14" height="44" fill="#92400E" />
          <rect x="296" y="160" width="14" height="44" fill="#92400E" />

          {/* Goldfish bowl */}
          <circle cx="104" cy="118" r="28" fill="#E0F2FE" stroke="#0284C7" strokeWidth="2.2" />
          <path d="M80 120 Q104 114 128 120 A24 24 0 0 1 80 120 Z" fill="#7DD3FC" />
          <ellipse cx="104" cy="124" rx="10" ry="6" fill="#F97316" />
          <polygon points="113,124 121,118 121,130" fill="#EA580C" />
          <circle cx="99" cy="122" r="1.6" fill="#0F172A" />

          {/* Green frog book & pencils */}
          <rect x="166" y="122" width="56" height="24" rx="3" fill="#22C55E" stroke="#166534" strokeWidth="1.8" />
          <text x="194" y="138" textAnchor="middle" fontSize="9" fontWeight="700" fill="#FFFFFF">FROGS</text>
          <rect x="252" y="114" width="24" height="32" rx="4" fill="#0EA5E9" stroke="#0C4A6E" strokeWidth="1.6" />
          <rect x="258" y="96" width="5" height="18" fill="#FBBF24" />
          <rect x="266" y="99" width="5" height="15" fill="#EC4899" />
        </svg>
      );
  }
}

function StorySceneSvg({ sceneKey }: { sceneKey: TsaStorySceneKey }) {
  switch (sceneKey) {
    case 'p2-park-1':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#E0F2FE" />
          <circle cx="132" cy="24" r="12" fill="#FBBF24" />
          <path d="M0 78 Q80 64 160 78 L160 110 L0 110 Z" fill="#86EFAC" />
          <rect x="24" y="52" width="8" height="26" fill="#92400E" />
          <circle cx="28" cy="42" r="15" fill="#22C55E" />
          <circle cx="72" cy="60" r="7" fill="#FDE68A" stroke="#334155" strokeWidth="1.3" />
          <path d="M64 84 C64 68, 80 68, 80 84 Z" fill="#0284C7" />
          <circle cx="100" cy="62" r="7" fill="#FDE68A" stroke="#334155" strokeWidth="1.3" />
          <path d="M92 84 C92 70, 108 70, 108 84 Z" fill="#EC4899" />
        </svg>
      );

    case 'p2-park-2':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#F0F9FF" />
          <rect x="0" y="76" width="160" height="34" fill="#CBD5E1" />
          <circle cx="52" cy="80" r="14" fill="none" stroke="#0284C7" strokeWidth="3" />
          <circle cx="106" cy="80" r="14" fill="none" stroke="#0284C7" strokeWidth="3" />
          <polyline points="52,80 76,62 106,80" fill="none" stroke="#0369A1" strokeWidth="3" />
          <line x1="76" y1="62" x2="72" y2="52" stroke="#0369A1" strokeWidth="3" />
          <circle cx="74" cy="36" r="8" fill="#FDE68A" stroke="#334155" strokeWidth="1.3" />
          <path d="M66 56 C66 44, 82 44, 82 56 Z" fill="#0EA5E9" />
        </svg>
      );

    case 'p2-park-3':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#E0F2FE" />
          <rect x="0" y="82" width="160" height="28" fill="#86EFAC" />
          <polygon points="108,16 130,30 108,46 88,30" fill="#FACC15" stroke="#CA8A04" strokeWidth="1.5" />
          <path d="M108 46 Q92 60 66 64" fill="none" stroke="#475569" strokeWidth="1.5" />
          <circle cx="58" cy="56" r="7" fill="#FDE68A" stroke="#334155" strokeWidth="1.3" />
          <path d="M50 84 C50 66, 66 66, 66 84 Z" fill="#EC4899" />
          <path d="M22 30 Q40 24 54 30" fill="none" stroke="#38BDF8" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'p2-park-4':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#F0FDF4" />
          <rect x="0" y="82" width="160" height="28" fill="#86EFAC" />
          <rect x="34" y="68" width="92" height="10" rx="2" fill="#B45309" />
          <circle cx="62" cy="48" r="7" fill="#FDE68A" stroke="#334155" strokeWidth="1.3" />
          <path d="M54 68 C54 54, 70 54, 70 68 Z" fill="#0284C7" />
          <circle cx="98" cy="48" r="7" fill="#FDE68A" stroke="#334155" strokeWidth="1.3" />
          <path d="M90 68 C90 54, 106 54, 106 68 Z" fill="#EC4899" />
          <circle cx="75" cy="54" r="4" fill="#F472B6" />
          <circle cx="85" cy="54" r="4" fill="#FBBF24" />
        </svg>
      );

    case 'p2-chef-1':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#FFFBEB" />
          <rect x="0" y="84" width="160" height="26" fill="#FDE68A" />
          <circle cx="80" cy="34" r="11" fill="#FDE68A" stroke="#334155" strokeWidth="1.4" />
          <path d="M62 84 C62 48, 98 48, 98 84 Z" fill="#F472B6" stroke="#BE185D" strokeWidth="1.5" />
          <rect x="70" y="58" width="20" height="14" rx="3" fill="#FFFFFF" />
          <text x="128" y="28" textAnchor="middle" fontSize="9" fontWeight="700" fill="#BE185D">BIRTHDAY!</text>
        </svg>
      );

    case 'p2-chef-2':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#F8FAFC" />
          <rect x="28" y="56" width="104" height="36" rx="4" fill="#E2E8F0" stroke="#64748B" strokeWidth="1.5" />
          <ellipse cx="80" cy="64" rx="28" ry="10" fill="#BAE6FD" stroke="#0284C7" strokeWidth="1.5" />
          <circle cx="70" cy="64" r="6" fill="#EF4444" />
          <circle cx="82" cy="66" r="6" fill="#EF4444" />
          <circle cx="92" cy="63" r="6" fill="#EF4444" />
          <path d="M80 26 V46" stroke="#0284C7" strokeWidth="2.5" strokeDasharray="3 3" />
        </svg>
      );

    case 'p2-chef-3':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#FFF7ED" />
          <rect x="24" y="64" width="112" height="16" rx="6" fill="#D97706" stroke="#78350F" strokeWidth="1.5" />
          <rect x="40" y="42" width="32" height="24" rx="4" fill="#FDE68A" stroke="#B45309" strokeWidth="1.5" />
          <rect x="46" y="48" width="20" height="12" rx="3" fill="#EF4444" />
          <rect x="92" y="36" width="16" height="28" rx="3" fill="#FB923C" stroke="#9A3412" strokeWidth="1.4" />
          <rect x="114" y="36" width="16" height="28" rx="3" fill="#FB923C" stroke="#9A3412" strokeWidth="1.4" />
        </svg>
      );

    case 'p2-chef-4':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#FDF2F8" />
          <circle cx="64" cy="40" r="10" fill="#FDE68A" stroke="#334155" strokeWidth="1.4" />
          <path d="M52 84 C52 52, 76 52, 76 84 Z" fill="#EC4899" />
          <circle cx="96" cy="48" r="8" fill="#FDE68A" stroke="#334155" strokeWidth="1.4" />
          <path d="M86 84 C86 58, 106 58, 106 84 Z" fill="#F472B6" />
          <path d="M80 22 C76 16, 68 20, 80 30 C92 20, 84 16, 80 22 Z" fill="#EF4444" />
        </svg>
      );

    case 'p2-toyshop-1':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#F0F9FF" />
          <rect x="28" y="24" width="104" height="68" rx="6" fill="#FFFFFF" stroke="#0284C7" strokeWidth="2" />
          <rect x="28" y="24" width="104" height="18" fill="#0284C7" />
          <text x="80" y="36" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#FFFFFF">TOY SHOP</text>
          <circle cx="122" cy="70" r="14" fill="#FBBF24" stroke="#B45309" strokeWidth="1.6" />
          <text x="122" y="74" textAnchor="middle" fontSize="10" fontWeight="800" fill="#78350F">$20</text>
          <circle cx="60" cy="60" r="8" fill="#FDE68A" stroke="#334155" strokeWidth="1.3" />
          <path d="M50 90 C50 70, 70 70, 70 90 Z" fill="#10B981" />
        </svg>
      );

    case 'p2-toyshop-2':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#F8FAFC" />
          <rect x="18" y="42" width="124" height="6" fill="#B45309" />
          <rect x="18" y="78" width="124" height="6" fill="#B45309" />
          <rect x="28" y="24" width="22" height="18" rx="3" fill="#EF4444" />
          <rect x="56" y="24" width="22" height="18" rx="3" fill="#F59E0B" />
          <rect x="84" y="24" width="22" height="18" rx="3" fill="#0EA5E9" />
          <circle cx="42" cy="64" r="10" fill="#22C55E" />
          <circle cx="74" cy="64" r="10" fill="#16A34A" />
          <circle cx="106" cy="64" r="10" fill="#15803D" />
        </svg>
      );

    case 'p2-toyshop-3':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#EFF6FF" />
          <rect x="56" y="34" width="48" height="44" rx="6" fill="#0284C7" stroke="#0C4A6E" strokeWidth="2" />
          <rect x="64" y="18" width="32" height="18" rx="4" fill="#38BDF8" stroke="#0C4A6E" strokeWidth="1.8" />
          <circle cx="74" cy="27" r="2.5" fill="#FFFFFF" />
          <circle cx="86" cy="27" r="2.5" fill="#FFFFFF" />
          <rect x="64" y="78" width="10" height="16" fill="#0369A1" />
          <rect x="86" y="78" width="10" height="16" fill="#0369A1" />
          <path d="M80 10 L82 14 L86 15 L82 16 L80 20 L78 16 L74 15 L78 14 Z" fill="#FBBF24" />
        </svg>
      );

    case 'p2-toyshop-4':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#ECFDF5" />
          <rect x="20" y="64" width="120" height="30" rx="3" fill="#FDE68A" stroke="#B45309" strokeWidth="1.6" />
          <circle cx="54" cy="44" r="8" fill="#FDE68A" stroke="#334155" strokeWidth="1.4" />
          <path d="M44 64 C44 52, 64 52, 64 64 Z" fill="#10B981" />
          <circle cx="106" cy="42" r="9" fill="#FDE68A" stroke="#334155" strokeWidth="1.4" />
          <path d="M94 64 C94 50, 118 50, 118 64 Z" fill="#0284C7" />
          <rect x="70" y="50" width="20" height="14" rx="2" fill="#38BDF8" />
        </svg>
      );

    case 'p6-service-1':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#F8FAFC" />
          <rect x="24" y="66" width="112" height="10" rx="2" fill="#B45309" />
          <rect x="40" y="38" width="32" height="28" rx="4" fill="#FDE68A" stroke="#D97706" strokeWidth="1.6" />
          <circle cx="50" cy="36" r="5" fill="#F97316" />
          <circle cx="60" cy="36" r="5" fill="#EF4444" />
          <rect x="88" y="40" width="34" height="26" rx="4" fill="#E0F2FE" stroke="#0284C7" strokeWidth="1.6" />
          <rect x="94" y="46" width="22" height="10" rx="2" fill="#EC4899" />
        </svg>
      );

    case 'p6-service-2':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#FFFBEB" />
          <polygon points="14,98 54,98 54,78 96,78 96,58 144,58 144,98" fill="#CBD5E1" stroke="#475569" strokeWidth="1.6" />
          <circle cx="72" cy="48" r="7" fill="#FDE68A" stroke="#334155" strokeWidth="1.3" />
          <path d="M64 78 C64 56, 80 56, 80 78 Z" fill="#0284C7" />
          <rect x="52" y="62" width="12" height="14" rx="2" fill="#F59E0B" />
          <circle cx="112" cy="32" r="7" fill="#FDE68A" stroke="#334155" strokeWidth="1.3" />
          <path d="M104 58 C104 40, 120 40, 120 58 Z" fill="#10B981" />
        </svg>
      );

    case 'p6-service-3':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#F0FDF4" />
          <rect x="26" y="20" width="38" height="76" fill="#B45309" stroke="#78350F" strokeWidth="1.8" />
          <circle cx="94" cy="44" r="9" fill="#E2E8F0" stroke="#334155" strokeWidth="1.5" />
          <path d="M82 90 C82 58, 106 58, 106 90 Z" fill="#EC4899" />
          <circle cx="126" cy="48" r="8" fill="#FDE68A" stroke="#334155" strokeWidth="1.4" />
          <path d="M116 90 C116 62, 136 62, 136 90 Z" fill="#0284C7" />
        </svg>
      );

    case 'p6-service-4':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#FEF3C7" />
          <rect x="34" y="64" width="92" height="10" rx="2" fill="#92400E" />
          <rect x="66" y="48" width="14" height="16" rx="3" fill="#10B981" />
          <rect x="84" y="52" width="10" height="12" rx="2" fill="#FFFFFF" stroke="#475569" strokeWidth="1.2" />
          <circle cx="46" cy="44" r="8" fill="#E2E8F0" stroke="#334155" strokeWidth="1.3" />
          <path d="M36 64 C36 52, 56 52, 56 64 Z" fill="#EC4899" />
          <circle cx="114" cy="44" r="8" fill="#FDE68A" stroke="#334155" strokeWidth="1.3" />
          <path d="M104 64 C104 52, 124 52, 124 64 Z" fill="#0284C7" />
        </svg>
      );

    case 'bag-desk':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#F8FAFC" />
          {/* Window & morning sun */}
          <rect x="14" y="10" width="44" height="34" rx="3" fill="#E0F2FE" stroke="#64748B" strokeWidth="1.5" />
          <circle cx="28" cy="24" r="6" fill="#FBBF24" />
          <line x1="36" y1="10" x2="36" y2="44" stroke="#64748B" strokeWidth="1.2" />
          {/* Clock 8:00 */}
          <circle cx="136" cy="24" r="11" fill="#FFFFFF" stroke="#475569" strokeWidth="1.5" />
          <polyline points="136,17 136,24 141,24" fill="none" stroke="#0F172A" strokeWidth="1.5" strokeLinecap="round" />
          {/* Wooden desk */}
          <rect x="44" y="60" width="66" height="8" rx="2" fill="#D97706" stroke="#78350F" strokeWidth="1.5" />
          <line x1="52" y1="68" x2="52" y2="98" stroke="#78350F" strokeWidth="2.5" />
          <line x1="102" y1="68" x2="102" y2="98" stroke="#78350F" strokeWidth="2.5" />
          {/* Blue school bag beside desk */}
          <rect x="114" y="66" width="26" height="30" rx="5" fill="#0284C7" stroke="#0C4A6E" strokeWidth="1.6" />
          <path d="M120 66 Q127 56 134 66" fill="none" stroke="#0C4A6E" strokeWidth="2" />
          <rect x="119" y="77" width="16" height="10" rx="2" fill="#38BDF8" stroke="#0C4A6E" strokeWidth="1.2" />
          {/* Floor line */}
          <line x1="6" y1="98" x2="154" y2="98" stroke="#CBD5E1" strokeWidth="1.5" />
        </svg>
      );

    case 'bag-missing':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#F8FAFC" />
          {/* Desk */}
          <rect x="34" y="62" width="64" height="8" rx="2" fill="#D97706" stroke="#78350F" strokeWidth="1.5" />
          <line x1="42" y1="70" x2="42" y2="98" stroke="#78350F" strokeWidth="2.5" />
          <line x1="90" y1="70" x2="90" y2="98" stroke="#78350F" strokeWidth="2.5" />
          {/* Dashed empty bag outline */}
          <rect x="108" y="66" width="26" height="30" rx="5" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.6" strokeDasharray="3 3" />
          <text x="121" y="86" textAnchor="middle" fontSize="14" fontWeight="700" fill="#B45309">?</text>
          {/* Surprised boy */}
          <circle cx="30" cy="36" r="10" fill="#FDE68A" stroke="#334155" strokeWidth="1.5" />
          <circle cx="27" cy="35" r="1.3" fill="#0F172A" />
          <circle cx="33" cy="35" r="1.3" fill="#0F172A" />
          <circle cx="30" cy="40" r="2" fill="#0F172A" />
          <path d="M20 68 C20 50, 40 50, 40 68 Z" fill="#0EA5E9" stroke="#334155" strokeWidth="1.5" />
          {/* Exclamation */}
          <circle cx="52" cy="20" r="9" fill="#FEE2E2" stroke="#DC2626" strokeWidth="1.4" />
          <text x="52" y="24" textAnchor="middle" fontSize="12" fontWeight="800" fill="#DC2626">!</text>
          <line x1="6" y1="98" x2="154" y2="98" stroke="#CBD5E1" strokeWidth="1.5" />
        </svg>
      );

    case 'bag-search':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#F8FAFC" />
          {/* Bookshelf */}
          <rect x="96" y="18" width="48" height="80" rx="2" fill="#FEF3C7" stroke="#78350F" strokeWidth="1.5" />
          <line x1="96" y1="44" x2="144" y2="44" stroke="#78350F" strokeWidth="1.5" />
          <line x1="96" y1="70" x2="144" y2="70" stroke="#78350F" strokeWidth="1.5" />
          <rect x="102" y="24" width="7" height="19" fill="#0EA5E9" />
          <rect x="111" y="26" width="7" height="17" fill="#10B981" />
          <rect x="120" y="22" width="7" height="21" fill="#F59E0B" />
          <rect x="104" y="51" width="8" height="18" fill="#EF4444" />
          <rect x="115" y="53" width="8" height="16" fill="#6366F1" />
          {/* Two classmates looking */}
          <circle cx="34" cy="40" r="9" fill="#FDE68A" stroke="#334155" strokeWidth="1.5" />
          <path d="M25 72 C25 54, 43 54, 43 72 Z" fill="#EC4899" stroke="#334155" strokeWidth="1.5" />
          <circle cx="64" cy="42" r="9" fill="#FDE68A" stroke="#334155" strokeWidth="1.5" />
          <path d="M55 74 C55 56, 73 56, 73 74 Z" fill="#0EA5E9" stroke="#334155" strokeWidth="1.5" />
          {/* Magnifier */}
          <circle cx="80" cy="54" r="8" fill="#E0F2FE" stroke="#0369A1" strokeWidth="1.8" />
          <line x1="86" y1="60" x2="93" y2="67" stroke="#0369A1" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="6" y1="98" x2="154" y2="98" stroke="#CBD5E1" strokeWidth="1.5" />
        </svg>
      );

    case 'bag-cupboard':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#F8FAFC" />
          {/* Green cupboard */}
          <rect x="86" y="16" width="54" height="82" rx="3" fill="#10B981" stroke="#065F46" strokeWidth="1.6" />
          <line x1="113" y1="16" x2="113" y2="98" stroke="#065F46" strokeWidth="1.5" />
          <circle cx="107" cy="57" r="2.5" fill="#FEF08A" />
          <circle cx="119" cy="57" r="2.5" fill="#FEF08A" />
          {/* Teacher's table + shiny key */}
          <rect x="16" y="64" width="56" height="8" rx="2" fill="#B45309" stroke="#78350F" strokeWidth="1.5" />
          <line x1="22" y1="72" x2="22" y2="98" stroke="#78350F" strokeWidth="2.5" />
          <line x1="66" y1="72" x2="66" y2="98" stroke="#78350F" strokeWidth="2.5" />
          {/* Key */}
          <circle cx="38" cy="54" r="5" fill="#FBBF24" stroke="#92400E" strokeWidth="1.4" />
          <line x1="43" y1="54" x2="58" y2="54" stroke="#92400E" strokeWidth="2.2" />
          <line x1="54" y1="54" x2="54" y2="59" stroke="#92400E" strokeWidth="2" />
          <line x1="58" y1="54" x2="58" y2="59" stroke="#92400E" strokeWidth="2" />
          {/* Sparkle */}
          <path d="M44 38 L46 43 L51 45 L46 47 L44 52 L42 47 L37 45 L42 43 Z" fill="#F59E0B" />
          <line x1="6" y1="98" x2="154" y2="98" stroke="#CBD5E1" strokeWidth="1.5" />
        </svg>
      );

    case 'park-sunny':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#E0F2FE" />
          <circle cx="132" cy="24" r="13" fill="#FBBF24" />
          <path d="M0 78 Q80 62 160 78 L160 110 L0 110 Z" fill="#86EFAC" />
          {/* Tree */}
          <rect x="24" y="54" width="8" height="24" fill="#92400E" />
          <circle cx="28" cy="44" r="16" fill="#22C55E" />
          {/* Picnic blanket & basket */}
          <polygon points="62,88 122,88 112,102 52,102" fill="#FCA5A5" stroke="#DC2626" strokeWidth="1.2" />
          <rect x="78" y="75" width="22" height="14" rx="2" fill="#D97706" stroke="#78350F" strokeWidth="1.3" />
          <path d="M82 75 Q89 65 96 75" fill="none" stroke="#78350F" strokeWidth="1.6" />
        </svg>
      );

    case 'park-clouds':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#CBD5E1" />
          <path d="M0 80 Q80 68 160 80 L160 110 L0 110 Z" fill="#4ADE80" />
          {/* Dark storm clouds */}
          <g fill="#475569">
            <circle cx="48" cy="30" r="14" />
            <circle cx="66" cy="26" r="17" />
            <circle cx="84" cy="32" r="13" />
            <rect x="46" y="30" width="40" height="14" />
          </g>
          <g fill="#64748B">
            <circle cx="110" cy="36" r="11" />
            <circle cx="126" cy="33" r="13" />
            <rect x="108" y="35" width="24" height="11" />
          </g>
          {/* Wind lines */}
          <path d="M18 54 Q46 48 64 56" fill="none" stroke="#334155" strokeWidth="2" strokeLinecap="round" />
          <path d="M90 60 Q118 54 140 60" fill="none" stroke="#334155" strokeWidth="2" strokeLinecap="round" />
          {/* Swaying tree */}
          <rect x="128" y="60" width="7" height="22" fill="#78350F" />
          <circle cx="126" cy="52" r="14" fill="#16A34A" />
        </svg>
      );

    case 'park-rain':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#DBEAFE" />
          <rect x="0" y="82" width="160" height="28" fill="#94A3B8" />
          {/* Raindrops */}
          <g stroke="#0284C7" strokeWidth="1.6" strokeLinecap="round">
            <line x1="20" y1="14" x2="14" y2="28" />
            <line x1="48" y1="10" x2="42" y2="24" />
            <line x1="88" y1="14" x2="82" y2="28" />
            <line x1="126" y1="12" x2="120" y2="26" />
            <line x1="144" y1="24" x2="138" y2="38" />
          </g>
          {/* Yellow umbrella */}
          <path d="M36 52 Q64 24 92 52 Z" fill="#FACC15" stroke="#A16207" strokeWidth="1.6" />
          <line x1="64" y1="52" x2="64" y2="74" stroke="#78350F" strokeWidth="2" />
          <circle cx="56" cy="64" r="6" fill="#FDE68A" stroke="#334155" strokeWidth="1.3" />
          <path d="M49 84 C49 70, 63 70, 63 84 Z" fill="#0EA5E9" stroke="#334155" strokeWidth="1.3" />
          {/* Shiny puddle + girl hopping */}
          <ellipse cx="118" cy="94" rx="22" ry="6" fill="#38BDF8" stroke="#0284C7" strokeWidth="1.2" />
          <circle cx="116" cy="56" r="6" fill="#FDE68A" stroke="#334155" strokeWidth="1.3" />
          <path d="M109 78 C109 64, 123 64, 123 78 Z" fill="#EC4899" stroke="#334155" strokeWidth="1.3" />
        </svg>
      );

    case 'park-pavilion':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#E0F2FE" />
          <rect x="0" y="88" width="160" height="22" fill="#86EFAC" />
          {/* Pavilion roof */}
          <polygon points="24,42 80,16 136,42" fill="#15803D" stroke="#064E3B" strokeWidth="1.6" />
          <rect x="34" y="42" width="92" height="6" fill="#166534" />
          {/* Pillars */}
          <rect x="40" y="48" width="7" height="40" fill="#B91C1C" />
          <rect x="113" y="48" width="7" height="40" fill="#B91C1C" />
          {/* Bench & children dry inside */}
          <rect x="54" y="76" width="52" height="6" rx="1" fill="#D97706" />
          <circle cx="68" cy="58" r="6" fill="#FDE68A" stroke="#334155" strokeWidth="1.2" />
          <path d="M62 76 C62 64, 74 64, 74 76 Z" fill="#0EA5E9" />
          <circle cx="92" cy="58" r="6" fill="#FDE68A" stroke="#334155" strokeWidth="1.2" />
          <path d="M86 76 C86 64, 98 64, 98 76 Z" fill="#EC4899" />
        </svg>
      );

    case 'zoo-gate':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#E0F2FE" />
          <rect x="0" y="84" width="160" height="26" fill="#BBF7D0" />
          {/* Arch gate */}
          <path d="M28 84 L28 36 Q80 12 132 36 L132 84" fill="none" stroke="#0284C7" strokeWidth="6" />
          <rect x="44" y="20" width="72" height="18" rx="4" fill="#FFFFFF" stroke="#0284C7" strokeWidth="1.5" />
          <text x="80" y="32" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#0369A1">ANIMAL PARK</text>
          {/* Students arriving */}
          <circle cx="64" cy="60" r="6" fill="#FDE68A" stroke="#334155" strokeWidth="1.2" />
          <path d="M58 84 C58 68, 70 68, 70 84 Z" fill="#10B981" />
          <circle cx="96" cy="60" r="6" fill="#FDE68A" stroke="#334155" strokeWidth="1.2" />
          <path d="M90 84 C90 68, 102 68, 102 84 Z" fill="#F59E0B" />
        </svg>
      );

    case 'zoo-pandas':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#ECFDF5" />
          <rect x="0" y="82" width="160" height="28" fill="#86EFAC" />
          {/* Bamboo stalks */}
          <line x1="20" y1="12" x2="20" y2="88" stroke="#16A34A" strokeWidth="4" />
          <line x1="34" y1="18" x2="34" y2="88" stroke="#22C55E" strokeWidth="3.5" />
          <line x1="138" y1="14" x2="138" y2="88" stroke="#16A34A" strokeWidth="4" />
          {/* Panda */}
          <ellipse cx="82" cy="70" rx="22" ry="16" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.6" />
          <circle cx="64" cy="48" r="13" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.6" />
          <circle cx="54" cy="38" r="5" fill="#0F172A" />
          <circle cx="74" cy="38" r="5" fill="#0F172A" />
          <circle cx="60" cy="48" r="3" fill="#0F172A" />
          <circle cx="69" cy="48" r="3" fill="#0F172A" />
          <ellipse cx="90" cy="76" rx="8" ry="6" fill="#0F172A" />
          {/* Green bamboo snack */}
          <line x1="54" y1="60" x2="78" y2="54" stroke="#15803D" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );

    case 'zoo-otters':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#F0F9FF" />
          {/* Rocky pool */}
          <ellipse cx="80" cy="74" rx="64" ry="26" fill="#38BDF8" stroke="#0284C7" strokeWidth="2" />
          <ellipse cx="26" cy="60" rx="14" ry="9" fill="#94A3B8" stroke="#475569" strokeWidth="1.4" />
          <ellipse cx="134" cy="62" rx="14" ry="9" fill="#94A3B8" stroke="#475569" strokeWidth="1.4" />
          {/* Playful otter */}
          <ellipse cx="78" cy="72" rx="16" ry="9" fill="#92400E" stroke="#451A03" strokeWidth="1.4" />
          <circle cx="62" cy="64" r="8" fill="#B45309" stroke="#451A03" strokeWidth="1.4" />
          <circle cx="60" cy="62" r="1.4" fill="#0F172A" />
          {/* Water splashes */}
          <path d="M98 62 Q104 50 110 60" fill="none" stroke="#0284C7" strokeWidth="2" strokeLinecap="round" />
          <circle cx="104" cy="48" r="2.2" fill="#0284C7" />
          <circle cx="114" cy="54" r="2" fill="#0284C7" />
        </svg>
      );

    case 'zoo-closing':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#FEF3C7" />
          {/* Closed metal gate */}
          <rect x="50" y="28" width="60" height="68" fill="#E2E8F0" stroke="#475569" strokeWidth="2" />
          <line x1="65" y1="28" x2="65" y2="96" stroke="#64748B" strokeWidth="2" />
          <line x1="80" y1="28" x2="80" y2="96" stroke="#64748B" strokeWidth="2" />
          <line x1="95" y1="28" x2="95" y2="96" stroke="#64748B" strokeWidth="2" />
          {/* Padlock */}
          <rect x="72" y="58" width="16" height="14" rx="2" fill="#F59E0B" stroke="#78350F" strokeWidth="1.5" />
          <path d="M75 58 L75 52 Q80 46 85 52 L85 58" fill="none" stroke="#78350F" strokeWidth="2" />
          {/* Clock 4:00 */}
          <circle cx="24" cy="24" r="13" fill="#FFFFFF" stroke="#DC2626" strokeWidth="1.8" />
          <polyline points="24,15 24,24 31,27" fill="none" stroke="#0F172A" strokeWidth="1.8" strokeLinecap="round" />
          <text x="134" y="28" textAnchor="middle" fontSize="9" fontWeight="700" fill="#B91C1C">CLOSED</text>
        </svg>
      );

    case 'camp-trail':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#E0F2FE" />
          {/* Sea & Island hills */}
          <rect x="0" y="64" width="160" height="46" fill="#38BDF8" />
          <path d="M0 72 Q54 44 108 78 L160 88 L160 110 L0 110 Z" fill="#86EFAC" />
          {/* Hikers with backpacks */}
          <circle cx="48" cy="54" r="6" fill="#FDE68A" stroke="#334155" strokeWidth="1.2" />
          <path d="M40 50 L56 50 L48 45 Z" fill="#F59E0B" />
          <rect x="37" y="61" width="7" height="12" rx="2" fill="#DC2626" />
          <path d="M42 78 C42 62, 54 62, 54 78 Z" fill="#0284C7" />
          <circle cx="80" cy="58" r="6" fill="#FDE68A" stroke="#334155" strokeWidth="1.2" />
          <rect x="69" y="65" width="7" height="12" rx="2" fill="#10B981" />
          <path d="M74 82 C74 66, 86 66, 86 82 Z" fill="#F59E0B" />
        </svg>
      );

    case 'camp-climb':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#F0F9FF" />
          {/* Rocky steps */}
          <polygon points="10,98 52,98 52,78 94,78 94,58 148,58 148,98" fill="#CBD5E1" stroke="#475569" strokeWidth="1.6" />
          {/* One teammate helping another */}
          <circle cx="108" cy="36" r="6" fill="#FDE68A" stroke="#334155" strokeWidth="1.2" />
          <path d="M102 58 C102 44, 114 44, 114 58 Z" fill="#0EA5E9" />
          <circle cx="74" cy="56" r="6" fill="#FDE68A" stroke="#334155" strokeWidth="1.2" />
          <path d="M68 78 C68 64, 80 64, 80 78 Z" fill="#10B981" />
          <line x1="102" y1="48" x2="82" y2="62" stroke="#334155" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'camp-tent':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#ECFDF5" />
          <rect x="0" y="84" width="160" height="26" fill="#86EFAC" />
          {/* Blue tent */}
          <polygon points="20,84 58,34 96,84" fill="#0284C7" stroke="#0C4A6E" strokeWidth="1.6" />
          <polygon points="50,84 58,54 66,84" fill="#0F172A" />
          {/* Compass & map */}
          <rect x="106" y="54" width="38" height="26" rx="2" fill="#FEF3C7" stroke="#B45309" strokeWidth="1.4" />
          <circle cx="125" cy="32" r="12" fill="#FFFFFF" stroke="#334155" strokeWidth="1.5" />
          <polygon points="125,22 128,32 125,36 122,32" fill="#DC2626" />
        </svg>
      );

    case 'camp-team':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#FEF3C7" />
          <rect x="0" y="84" width="160" height="26" fill="#FDE68A" />
          {/* Knotted rope chest */}
          <rect x="44" y="52" width="54" height="32" rx="4" fill="#B45309" stroke="#78350F" strokeWidth="1.8" />
          <line x1="44" y1="64" x2="98" y2="64" stroke="#78350F" strokeWidth="2" />
          <rect x="66" y="59" width="10" height="12" rx="2" fill="#FBBF24" stroke="#78350F" strokeWidth="1.3" />
          {/* Clock 4:45 */}
          <circle cx="132" cy="28" r="14" fill="#FFFFFF" stroke="#B45309" strokeWidth="1.8" />
          <polyline points="132,19 132,28 122,28" fill="none" stroke="#DC2626" strokeWidth="1.8" strokeLinecap="round" />
          <text x="132" y="50" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#92400E">4:45 p.m.</text>
        </svg>
      );

    case 'question-ending':
    default:
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" aria-hidden="true">
          <rect width="160" height="110" fill="#F0F9FF" />
          <rect x="10" y="10" width="140" height="90" rx="8" fill="#FFFFFF" stroke="#0284C7" strokeWidth="2" strokeDasharray="5 4" />
          <circle cx="80" cy="55" r="28" fill="#E0F2FE" />
          <text
            x="80"
            y="69"
            textAnchor="middle"
            fontSize="44"
            fontWeight="800"
            fill="#0369A1"
          >
            ?
          </text>
        </svg>
      );
  }
}

function MindMapSvg({
  mindMap,
  accentTone,
}: {
  mindMap: TsaMindMapData;
  accentTone: 'sky' | 'amber' | 'emerald';
}) {
  const palette =
    accentTone === 'amber'
      ? {
          centerFill: '#FEF3C7',
          centerStroke: '#D97706',
          centerText: '#78350F',
          headerFill: '#F59E0B',
          lineStroke: '#D97706',
        }
      : accentTone === 'emerald'
        ? {
            centerFill: '#D1FAE5',
            centerStroke: '#059669',
            centerText: '#064E3B',
            headerFill: '#10B981',
            lineStroke: '#059669',
          }
        : {
            centerFill: '#E0F2FE',
            centerStroke: '#0284C7',
            centerText: '#0C4A6E',
            headerFill: '#0284C7',
            lineStroke: '#0284C7',
          };

  const centerLines = mindMap.centerTitle.split('\n').slice(0, 3);

  // 4 outer quadrants positioned around central bubble (260, 173)
  const positions = [
    { x: 10, y: 14, cx: 190, cy: 106, mx: 212, my: 146 },
    { x: 322, y: 14, cx: 330, cy: 106, mx: 308, my: 146 },
    { x: 10, y: 234, cx: 190, cy: 244, mx: 212, my: 204 },
    { x: 322, y: 234, cx: 330, cy: 244, mx: 308, my: 204 },
  ];

  const boxW = 188;
  const boxH = 98;

  return (
    <svg
      viewBox="0 0 520 346"
      className="w-full h-auto"
      role="img"
      aria-label={`Mind map for ${mindMap.centerTitle.replace(/\n+/g, ' ')}`}
    >
      <rect width="520" height="346" rx="12" fill="#F8FAFC" stroke="#E2E8F0" strokeWidth="1.5" />

      {/* Connecting curved spokes */}
      {mindMap.branches.slice(0, 4).map((branch, idx) => {
        const pos = positions[idx];
        return (
          <path
            key={branch.label}
            d={`M 260 173 Q ${pos.mx} ${pos.my} ${pos.cx} ${pos.cy}`}
            fill="none"
            stroke={palette.lineStroke}
            strokeWidth="2.2"
            strokeDasharray="4 3"
          />
        );
      })}

      {/* 4 Branching Sub-Bubbles */}
      {mindMap.branches.slice(0, 4).map((branch, idx) => {
        const pos = positions[idx];
        return (
          <g key={branch.label}>
            <rect
              x={pos.x}
              y={pos.y}
              width={boxW}
              height={boxH}
              rx="10"
              fill="#FFFFFF"
              stroke="#CBD5E1"
              strokeWidth="1.5"
            />
            <path
              d={`M ${pos.x} ${pos.y + 10} Q ${pos.x} ${pos.y} ${pos.x + 10} ${pos.y} L ${pos.x + boxW - 10} ${pos.y} Q ${pos.x + boxW} ${pos.y} ${pos.x + boxW} ${pos.y + 10} L ${pos.x + boxW} ${pos.y + 27} L ${pos.x} ${pos.y + 27} Z`}
              fill={palette.headerFill}
            />
            <text
              x={pos.x + boxW / 2}
              y={pos.y + 18}
              textAnchor="middle"
              fontSize="12"
              fontWeight="700"
              fill="#FFFFFF"
            >
              {branch.label}
            </text>
            {branch.keywords.slice(0, 3).map((kw, kIdx) => (
              <text
                key={kw}
                x={pos.x + 12}
                y={pos.y + 46 + kIdx * 19}
                fontSize="11.2"
                fontWeight="500"
                fill="#1E293B"
              >
                • {kw}
              </text>
            ))}
          </g>
        );
      })}

      {/* Central Topic Bubble */}
      <rect
        x="186"
        y="135"
        width="148"
        height="76"
        rx="38"
        fill={palette.centerFill}
        stroke={palette.centerStroke}
        strokeWidth="2.5"
      />
      {centerLines.map((line, idx) => {
        const totalHeight = (centerLines.length - 1) * 18;
        const startY = 177 - totalHeight / 2 + idx * 18;
        return (
          <text
            key={line + idx}
            x="260"
            y={startY}
            textAnchor="middle"
            fontSize="14"
            fontWeight="800"
            fill={palette.centerText}
          >
            {line}
          </text>
        );
      })}
    </svg>
  );
}

function StorySequenceGrid({ panels }: { panels: TsaStoryPanel[] }) {
  const isFourPanel = panels.length === 4;
  return (
    <div
      className={`grid gap-2.5 ${isFourPanel ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'}`}
      role="img"
      aria-label={
        isFourPanel
          ? '4-panel picture story'
          : '4-panel story sequence with a question-mark ending panel'
      }
    >
      {panels.map((panel) => {
        const isMystery = Boolean(panel.isQuestionEnd);
        return (
          <div
            key={panel.panelNumber}
            className={`rounded-xl border overflow-hidden flex flex-col ${
              isMystery
                ? 'border-sky-300 bg-sky-50/70'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div className="relative aspect-[16/11] w-full bg-slate-50 border-b border-slate-200">
              <span
                className={`absolute top-1.5 left-1.5 z-10 inline-flex h-5 w-5 items-center justify-center rounded-md text-[11px] font-bold tabular-nums ${
                  isMystery
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-800/85 text-white'
                }`}
              >
                {panel.panelNumber}
              </span>
              <StorySceneSvg sceneKey={panel.sceneKey} />
            </div>
            <div className="px-2.5 py-2 text-center">
              <p
                className={`text-xs font-semibold leading-snug ${
                  isMystery ? 'text-sky-900' : 'text-slate-700'
                }`}
              >
                {panel.caption}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function PictureCardView({ pictureCard }: { pictureCard: TsaPictureCardData }) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
        <span className="font-semibold text-slate-700">Show-and-Tell Picture</span>
        <span>Look closely and describe what you see</span>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-2 bg-slate-50 border-b border-slate-100">
          <PictureCardSvg sceneKey={pictureCard.sceneKey} />
        </div>
        <div className="px-4 py-2.5 text-center">
          <p className="text-xs sm:text-sm font-semibold text-slate-700">
            {pictureCard.caption}
          </p>
        </div>
      </div>
    </div>
  );
}

export function TsaVisualStimulus({
  topic,
  accentTone = 'sky',
}: {
  topic: EscapeRoomPresentationTopic;
  accentTone?: 'sky' | 'amber' | 'emerald';
}) {
  if (topic.tsaFormat === 'picture-card' && topic.pictureCard) {
    return <PictureCardView pictureCard={topic.pictureCard} />;
  }

  if (topic.tsaFormat === 'mind-map' && topic.mindMap) {
    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <span className="font-semibold text-slate-700">Visual Aid · Mind Map</span>
          <span>Use these ideas or your own</span>
        </div>
        <MindMapSvg mindMap={topic.mindMap} accentTone={accentTone} />
      </div>
    );
  }

  if (topic.tsaFormat === 'story-sequence' && topic.storyPanels?.length) {
    const hasQuestionEnd = topic.storyPanels.some((p) => p.isQuestionEnd);
    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <span className="font-semibold text-slate-700">
            {hasQuestionEnd ? 'Visual Aid · Story Pictures (1–5)' : 'Visual Aid · 4-Panel Story (1–4)'}
          </span>
          <span>
            {hasQuestionEnd ? 'Make up your own ending for Box 5' : 'Tell the story from Picture 1 to 4'}
          </span>
        </div>
        <StorySequenceGrid panels={topic.storyPanels} />
      </div>
    );
  }

  return null;
}
