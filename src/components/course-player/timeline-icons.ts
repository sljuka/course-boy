import {
  Castle,
  ChessKing,
  ChessQueen,
  Church,
  Compass,
  Cross,
  Crown,
  Flag,
  HandFist,
  Handshake,
  Landmark,
  type LucideIcon,
  ScrollText,
  ShieldUser,
  Split,
  Swords,
  User,
} from "lucide-react";

import type { TimelineIcon } from "@/lib/lesson-timeline";

// The icons a timeline point can have (SLJ-35, SLJ-250), shown on the
// lesson's bar (in the point's circle, or as a badge on its picture) and in
// the editor's choice.
export const TIMELINE_ICON_COMPONENTS: Record<TimelineIcon, LucideIcon> = {
  battle: Swords,
  church: Church,
  // The crown means a crowning; rulers have their chess pieces and shield.
  coronation: Crown,
  // The † of family trees.
  death: Cross,
  discovery: Compass,
  document: ScrollText,
  emperor: ChessKing,
  fortress: Castle,
  founding: Landmark,
  king: ChessQueen,
  migration: Split,
  person: User,
  // A knez, a župan, a despot.
  prince: ShieldUser,
  state: Flag,
  treaty: Handshake,
  uprising: HandFist,
};
