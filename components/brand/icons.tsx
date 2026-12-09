// Yhtenäinen ikonisarja (Lucide). Käyttöliittymä käyttää näitä emojien sijaan;
// emojit jäävät vain hauskaan sisältöön (efektit, nopat, tapahtumavirta).
import {
  ArrowRight,
  Bird,
  CircleHelp,
  PartyPopper,
  VolumeX,
  ArrowUp,
  Award,
  ChevronRight,
  Check,
  Coffee,
  Cookie,
  Crown,
  Delete,
  Dices,
  Egg,
  Eye,
  EyeOff,
  Flag,
  Gift,
  Hammer,
  Heart,
  Hourglass,
  House,
  Keyboard,
  LetterText,
  Lightbulb,
  Lock,
  Mail,
  MessageCircle,
  MoonStar,
  Package,
  Puzzle,
  QrCode,
  Search,
  ShieldCheck,
  Shuffle,
  Snowflake,
  TreePalm,
  Sparkles,
  Store,
  Swords,
  Target,
  TreePine,
  Trophy,
  Tv,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const ICONS = {
  home: House,
  chat: MessageCircle,
  tonttu: QrCode,
  tori: Store,
  tulokset: Trophy,
  show: Tv,
  soolo: TreePine,
  pulmat: Puzzle,
  sanat: LetterText,
  tehtava: Target,
  haaste: Swords,
  noppa: Dices,
  peukut: Heart,
  aika: Hourglass,
  viestit: Mail,
  lukko: Lock,
  valmis: Check,
  nuoli: ArrowRight,
  avaa: ChevronRight,
  laheta: ArrowUp,
  koodi: Keyboard,
  nakyy: Eye,
  piilossa: EyeOff,
  etsi: Search,
  sekoita: Shuffle,
  vihje: Lightbulb,
  luovuta: Flag,
  poista: Delete,
  lahja: Gift,
  muna: Egg,
  revontulet: MoonStar,
  palkinto: Award,
  kruunu: Crown,
  tupla: Zap,
  poliisi: ShieldCheck,
  glogi: Coffee,
  kipina: Sparkles,
  paketti: Package,
  lumi: Snowflake,
  pipari: Cookie,
  vasara: Hammer,
  rauha: Bird,
  kysymys: CircleHelp,
  juhla: PartyPopper,
  hiljennys: VolumeX,
  saldovapaa: TreePalm,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

/** Ikoni brändin viivatyylillä: pyöristetyt päät, viivan paksuus 2 */
export function Icon({ name, className, strokeWidth = 2.2, label }: { name: IconName; className?: string; strokeWidth?: number; label?: string }) {
  const C = ICONS[name];
  return <C className={cn("h-5 w-5 shrink-0", className)} strokeWidth={strokeWidth} aria-hidden={label ? undefined : true} aria-label={label} />;
}

/** Ikoni pyöristetyssä neliössä (pelien ja listojen kuvakkeet) */
export function IconBadge({ name, className, iconClass }: { name: IconName; className?: string; iconClass?: string }) {
  return (
    <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/20", className)}>
      <Icon name={name} className={cn("h-6 w-6", iconClass)} />
    </span>
  );
}

/** Sivun otsikko ikonilla */
export function PageTitle({ icon, children, className }: { icon: IconName; children: React.ReactNode; className?: string }) {
  return (
    <h1 className={cn("mb-2 flex items-center gap-3 text-3xl font-black leading-tight sm:text-4xl", className)}>
      <IconBadge name={icon} className="h-12 w-12 bg-hilla" iconClass="h-7 w-7" />
      <span className="min-w-0">{children}</span>
    </h1>
  );
}

/** Iso kuvake tilanäkymiin (valmis, löytö, virhe) */
export function HeroIcon({ name, className }: { name: IconName; className?: string }) {
  return (
    <span className={cn("mx-auto flex h-24 w-24 items-center justify-center rounded-[2rem] bg-white/15", className)}>
      <Icon name={name} className="h-12 w-12" strokeWidth={2} />
    </span>
  );
}
