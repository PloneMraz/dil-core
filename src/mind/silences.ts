/**
 * The mind hearing silence (protocol §6.4, "An expectation waits, and silence is
 * an answer too"; loop/layers/silence.ts for how one reaches it).
 *
 * A return that differs comes to the mind as an arrival. A silence comes as
 * nothing, so the mind is told of it apart, the cycle after it was found and
 * before anything that arrives, and its model may propose what to do on it
 * (`proposeOnSilence`), within an allowance of their own, equal to the one
 * returns have: neither kind takes the other's. This file is of that alone; that the mind
 * learns from a silence, whatever its model, is in coming.ts and learning.ts.
 *
 * WHICH ARE THOUGHT ON. The silence of what the mind's own act was to bring
 * back is thought on every time: each act is a new asking. Any other — an entity
 * once seen that no longer comes, a region that returns nothing at all — is
 * found silent again every cycle it stays so, and is thought on once, until it
 * returns. Each silence the model was not asked of is named in the cycle's record,
 * with why (`passedOver`), under the thing's name; one not learned from yet, under
 * `coming:<the thing>`.
 *
 * A model that proposes nothing on a silence is not told of one. The mind is. And of one the
 * mind foresaw the model is not asked: it matched. Of one of which nothing was expected it
 * is, as it is of any arrival, and is told so.
 */

import type { InfoUnit } from "../loop/types.js";
import type { Silence, SilenceRule } from "../loop/layers/silence.js";
import type { ExpectFn, TestFn } from "../loop/layers/t5.js";
import { BODY_CHANNEL } from "../loop/acts.js";
import { OWN_CHANNEL } from "../loop/decisions.js";
import { ALERTNESS, axis, rising, shiftedCount } from "../loop/field.js";
import { MIND_THOUGHTS_PER_CYCLE } from "./decisions.js";
import type { Model, Proposal, Silent } from "./model.js";

/** What the hearing shares with the rest of the mind. */
export interface Shared {
  readonly command: (proposal: Proposal, cycle: number, test: TestFn, expect: ExpectFn | undefined) => void;
  readonly valueOf: (unit: InfoUnit) => unknown;
  readonly thought: () => void;
}

export interface SilenceHearing {
  /** Absent where the model hears no silence. */
  readonly rule?: SilenceRule;
  /** Something returned: its silence, when it next falls silent, is a new one. */
  readonly returned: (entityId: string, channel: unknown) => void;
}

const WAY = "way:";

export function silenceHearing(model: Model, shared: Shared): SilenceHearing {
  /** What stays silent and has been thought on. */
  const settled = new Set<string>();
  const ownAct = (s: Silence): boolean => s.cast !== undefined && !s.entity_id.startsWith(WAY);

  const rule: SilenceRule = (silences, means) => {
    const tell = (): void => {
      for (const e of model.exchanged?.() ?? []) means.said(e);
    };
    const told = silences.map((s): { readonly s: Silence; readonly silent: Silent } => {
      const window = means.window(s.entity_id);
      return {
        s,
        silent: {
          entityId: s.entity_id,
          window: window.map(shared.valueOf),
          windowUnits: window,
          cycle: means.field.t,
          field: means.field,
          ...(means.read !== undefined ? { memory: means.read } : {}),
          ...(means.record !== undefined ? { history: means.record } : {}),
          expected: s.predicted === undefined ? undefined : shared.valueOf(s.predicted),
          cast: ownAct(s),
          ...(s.unforeseen === true ? { unforeseen: true as const } : {}),
          record: `event:${s.scar}`,
        },
      };
    });
    const allowed = shiftedCount(MIND_THOUGHTS_PER_CYCLE, rising(axis(means.field, ALERTNESS)));
    // Its own act first: that is what it asked and was not answered. Then what failed, as of what returned, and last what nothing was expected of.
    const others = told.filter((x) => !ownAct(x.s) && !settled.has(x.s.entity_id));
    const open = [...told.filter((x) => ownAct(x.s)), ...others.filter((x) => x.s.unforeseen !== true), ...others.filter((x) => x.s.unforeseen === true)];
    for (const { s } of told) {
      const at = open.findIndex((x) => x.s === s);
      if (at < 0) means.passOver({ entity_id: s.entity_id, scar: s.scar, why: "thought-on-before" });
      else if (at >= allowed) means.passOver({ entity_id: s.entity_id, scar: s.scar, why: "allowance" });
    }
    for (const { s, silent } of open.slice(0, allowed)) {
      if (!ownAct(s)) settled.add(s.entity_id);
      shared.thought();
      const proposal = model.proposeOnSilence!(silent);
      tell();
      if (proposal !== null) shared.command(proposal, silent.cycle, means.test, means.expect);
    }
  };

  return {
    ...(model.proposeOnSilence !== undefined ? { rule } : {}),
    returned: (entityId, channel) => {
      settled.delete(entityId);
      if (channel !== BODY_CHANNEL) settled.delete(channel === OWN_CHANNEL ? "way:keeper" : "way:outside");
    },
  };
}
