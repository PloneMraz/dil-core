/**
 * The mind hearing silence (protocol §6.4, "An expectation waits, and silence
 * collides"; loop/layers/silence.ts for how one reaches it).
 *
 * A return that differs comes to the mind as an arrival. A silence comes as
 * nothing, so the mind is told of it apart, the cycle after it was found and
 * before anything that arrives. The model is told of every one (`silent`), and
 * thinks on them (`thinkOnSilence`) within an allowance of their own, equal to
 * the one returns have: neither kind takes the other's.
 *
 * WHICH ARE THOUGHT ON. The silence of what the mind's own act was to bring
 * back is thought on every time: each act is a new asking. Any other — an entity
 * once seen that no longer comes, a region that returns nothing at all — is
 * found silent again every cycle it stays so, and is thought on once, until it
 * returns. The model is still told of it each time. Each silence told and not
 * thought on is named in the cycle's record, with why (`passedOver`).
 *
 * A model that has neither method is not told, and the log then shows no
 * reading of a silence.
 */

import type { InfoUnit } from "../loop/types.js";
import type { Silence, SilenceRule } from "../loop/layers/silence.js";
import type { ExpectFn, TestFn, WriteFn } from "../loop/layers/t5.js";
import { OWN_CHANNEL } from "../loop/decisions.js";
import { ALERTNESS, axis, rising, shiftedCount } from "../loop/field.js";
import { MIND_THOUGHTS_PER_CYCLE } from "./decisions.js";
import type { Context, Model, Proposal, Silent, Write } from "./model.js";

/** What the hearing shares with the rest of the mind. */
export interface Shared {
  readonly writeAll: (write: WriteFn, list: readonly Write[] | undefined, kind: string) => void;
  readonly command: (proposal: Proposal, cycle: number, test: TestFn, expect: ExpectFn | undefined) => void;
  readonly valueOf: (unit: InfoUnit) => unknown;
  readonly thought: () => void;
  readonly asked: () => void;
  /** What memory answered since the last thought, given once. */
  readonly takeRecalled: () => Context["recalled"];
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
          record: `event:${s.scar}`,
        },
      };
    });
    for (const { silent } of told) {
      shared.writeAll(means.write, model.silent?.(silent), "learned");
      tell();
    }
    if (model.thinkOnSilence === undefined) return;
    const allowed = shiftedCount(MIND_THOUGHTS_PER_CYCLE, rising(axis(means.field, ALERTNESS)));
    // Its own act first: that is what it asked and was not answered.
    const open = [...told.filter((x) => ownAct(x.s)), ...told.filter((x) => !ownAct(x.s) && !settled.has(x.s.entity_id))];
    for (const { s } of told) {
      const at = open.findIndex((x) => x.s === s);
      if (at < 0) means.passOver({ entity_id: s.entity_id, scar: s.scar, why: "thought-on-before" });
      else if (at >= allowed) means.passOver({ entity_id: s.entity_id, scar: s.scar, why: "allowance" });
    }
    for (const { s, silent } of open.slice(0, allowed)) {
      if (!ownAct(s)) settled.add(s.entity_id);
      shared.thought();
      const thinking = model.thinkOnSilence({ ...silent, recalled: shared.takeRecalled() });
      tell();
      if (thinking === null) continue;
      shared.writeAll(means.write, thinking.writes, "thought");
      for (const cue of thinking.asks ?? []) {
        means.ask(cue);
        shared.asked();
      }
      if (thinking.command !== undefined) shared.command(thinking.command, silent.cycle, means.test, means.expect);
    }
  };

  return {
    ...(model.silent !== undefined || model.thinkOnSilence !== undefined ? { rule } : {}),
    returned: (entityId, channel) => {
      settled.delete(entityId);
      settled.delete(channel === OWN_CHANNEL ? "way:keeper" : "way:outside");
    },
  };
}
