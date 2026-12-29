// The training-journey document merge, shared by the worker (push) and the
// client (pull) so both ends make the same decision.
//
// The document is still last-write-wins as a whole — plans, blocks and the
// pending activation move together — but the athlete profile inside it has
// its own clock. Before this, saving the profile bumped the whole-document
// clock, so a casual "level up" tap on an offline device could reject a newer
// block activation made elsewhere while the program store still adopted that
// block's program: plan and program diverged. Now the parts merge
// independently: the newer plans document wins, and the newer profile wins,
// whichever document it rides in on.
//
// Programs running beside the main one (`sidePrograms`) merge one by one, each
// by its own clock, and one that only exists on one side is always kept: a
// client too old to know about them pushes a document without the field, and
// that must not read as "delete them all".
//
// A block's `title` (what the athlete called it) has its own clock too, for the
// same reason as the profile: naming a program offline must not undo a block
// started elsewhere.
//
// Pure and dependency-free: it lives under worker/ only because the worker's
// project cannot reach into src/, while src/ can import from here.

export interface PlanDocLike {
  version: 1;
  plans: unknown[];
  pendingActivation?: unknown;
  profile?: { updatedAt: number };
  sidePrograms?: SideProgramLike[];
  updatedAt: number;
}

export interface SideProgramLike {
  id: string;
  createdAt: number;
  updatedAt: number;
}

export function isPlanDoc(value: unknown): value is PlanDocLike {
  if (value == null || typeof value !== 'object') return false;
  const d = value as Partial<PlanDocLike>;
  if (d.version !== 1 || !Array.isArray(d.plans) || typeof d.updatedAt !== 'number') return false;
  if (d.profile != null && (typeof d.profile !== 'object' || typeof d.profile.updatedAt !== 'number')) return false;
  return true;
}

function profileClock(doc: PlanDocLike | null): number {
  return doc?.profile?.updatedAt ?? -1;
}

/** The clock the whole document sorts by: the newest of its parts. */
export function planDocClock(doc: PlanDocLike): number {
  return Math.max(doc.updatedAt, doc.profile?.updatedAt ?? 0, ...sideProgramsIn(doc).map(p => p.updatedAt));
}

/** A malformed entry is skipped rather than failing the document (and the whole push) it rides in. */
function sideProgramsIn(doc: PlanDocLike): SideProgramLike[] {
  if (!Array.isArray(doc.sidePrograms)) return [];
  return doc.sidePrograms.filter(p => p != null && typeof p === 'object'
    && typeof p.id === 'string' && typeof p.createdAt === 'number' && typeof p.updatedAt === 'number');
}

/** Union by id, newer copy per program, oldest first. `changed` = differs from `current`. */
function mergeSidePrograms(
  current: SideProgramLike[], incoming: SideProgramLike[],
): { programs: SideProgramLike[]; changed: boolean } {
  const byId = new Map(current.map(p => [p.id, p]));
  let changed = false;
  for (const p of incoming) {
    const mine = byId.get(p.id);
    if (mine && mine.updatedAt >= p.updatedAt) continue;
    byId.set(p.id, p);
    changed = true;
  }
  if (!changed) return { programs: current, changed };
  const programs = [...byId.values()].sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
  return { programs, changed };
}

interface BlockLike { id: string; title?: string; titleAt?: number }

const blocksOf = (plan: unknown): BlockLike[] => {
  const blocks = (plan as { blocks?: unknown } | null)?.blocks;
  return Array.isArray(blocks) ? blocks.filter(b => b != null && typeof b === 'object') : [];
};

/** The plans with the newer title of each block, from whichever copy has it. The same array when nothing changes. */
function withNewerTitles(plans: unknown[], other: unknown[]): unknown[] {
  const theirs = new Map(other.flatMap(blocksOf).map(b => [b.id, b]));
  const newer = (b: BlockLike) => {
    const t = theirs.get(b.id);
    return t && typeof t.titleAt === 'number' && t.titleAt > (b.titleAt ?? 0) ? t : null;
  };
  if (!plans.some(p => blocksOf(p).some(newer))) return plans;
  return plans.map(p => (blocksOf(p).some(newer)
    ? { ...(p as object), blocks: blocksOf(p).map(b => { const t = newer(b); return t ? { ...b, title: t.title, titleAt: t.titleAt } : b; }) }
    : p));
}

/**
 * Merge an incoming document into the current one. `changed` is true when the
 * result differs from `current` (so the caller knows whether to write it).
 * Equal clocks keep the current copy.
 */
export function mergePlanDocs<T extends PlanDocLike>(
  current: T | null,
  incoming: T,
): { doc: T; changed: boolean } {
  if (current == null) return { doc: incoming, changed: true };

  const takePlans   = incoming.updatedAt > current.updatedAt;
  const takeProfile = profileClock(incoming) > profileClock(current);
  const side = mergeSidePrograms(sideProgramsIn(current), sideProgramsIn(incoming));
  const base    = takePlans ? incoming : current;
  const plans   = withNewerTitles(base.plans, takePlans ? current.plans : incoming.plans);
  if (!takePlans && !takeProfile && !side.changed && plans === current.plans) return { doc: current, changed: false };

  const profile = takeProfile ? incoming.profile : current.profile;
  const doc = { ...base, plans } as T;
  if (profile) doc.profile = profile;
  else delete doc.profile;
  if (side.programs.length > 0) doc.sidePrograms = side.programs;
  else delete doc.sidePrograms;
  return { doc, changed: true };
}
