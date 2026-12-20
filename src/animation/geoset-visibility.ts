/**
 * Convert MDX geoset animation alpha (GEOA / KGAO) into per-sequence geoset
 * visibility channels.
 *
 * Warcraft uses geoset alpha to show/hide parts of a model per sequence:
 * worker carry props (gold sack, lumber), building construction stages
 * (Birth), rubble (Death/Decay), weapon swaps, and so on.
 *
 * Evaluation follows war3-model's renderer (ModelInterp/findKeyframes):
 *  - only keys inside the sequence interval [start, end] are used;
 *  - before the first in-range key the first key's value holds, after the
 *    last key the last key's value holds;
 *  - a sequence with no in-range keys uses the default alpha of 1 (visible).
 *
 * Visibility is binary in glTF, so alpha is thresholded at each key. Fades
 * (linear alpha ramps) switch at the key where alpha crosses the threshold.
 * Every animated geoset gets a channel in every sequence so switching clips
 * never leaves a geoset in the previous clip's state.
 */

import { Document, Node } from '@gltf-transform/core';
import type { MdxAnimationTrack } from '../types/animation';
import { NodeVisibilityExtension } from './node-visibility-extension';

/** A geoset counts as visible when its alpha is above this value. */
export const VISIBILITY_ALPHA_THRESHOLD = 0.01;

export interface GeosetVisibilityTrack {
  geosetIndex: number;
  node: Node;
  alpha: MdxAnimationTrack;
}

export interface GeosetVisibilityPlan {
  tracks: GeosetVisibilityTrack[];
  staticHidden: number;
  skippedGlobalSequence: number;
}

/** Registers default visibility and returns the geosets that need per-sequence channels. */
export function planGeosetVisibility(
  model: any,
  meshNodeByGeoset: ReadonlyMap<number, Node>,
  extension: NodeVisibilityExtension,
  warn: (message: string) => void
): GeosetVisibilityPlan {
  const plan: GeosetVisibilityPlan = { tracks: [], staticHidden: 0, skippedGlobalSequence: 0 };
  const handled = new Set<number>();

  for (const geosetAnim of model.GeosetAnims || []) {
    const geosetIndex = Number(geosetAnim?.GeosetId);
    const node = meshNodeByGeoset.get(geosetIndex);
    if (!node || handled.has(geosetIndex)) continue;
    handled.add(geosetIndex);

    const alpha = geosetAnim.Alpha;
    if (typeof alpha === 'number') {
      if (alpha <= VISIBILITY_ALPHA_THRESHOLD) {
        extension.setDefaultVisibility(node, false);
        plan.staticHidden++;
      }
      continue;
    }

    if (!alpha?.Keys?.length) continue;

    const globalSeqId = alpha.GlobalSeqId;
    if (typeof globalSeqId === 'number' && globalSeqId >= 0 && globalSeqId !== 0xFFFFFFFF) {
      warn(`geoset ${geosetIndex} visibility uses global sequence ${globalSeqId}; not exported (geoset stays visible)`);
      plan.skippedGlobalSequence++;
      continue;
    }

    extension.setDefaultVisibility(node, true);
    plan.tracks.push({ geosetIndex, node, alpha });
  }

  return plan;
}

/** Adds one visibility channel per planned geoset to a sequence's animation. Returns channels added. */
export function addGeosetVisibilityChannels(
  doc: Document,
  buffer: ReturnType<Document['createBuffer']>,
  animation: ReturnType<Document['createAnimation']>,
  plan: GeosetVisibilityPlan,
  extension: NodeVisibilityExtension,
  sequenceIndex: number,
  sequenceStart: number,
  sequenceEnd: number
): number {
  let added = 0;

  for (const track of plan.tracks) {
    const inRange = (track.alpha.Keys ?? [])
      .filter((key) => Number.isFinite(key.Frame) && key.Frame >= sequenceStart && key.Frame <= sequenceEnd)
      .sort((a, b) => a.Frame - b.Frame);

    const isVisible = (key: { Vector?: ArrayLike<number> }): boolean =>
      Number(key.Vector?.[0] ?? 1) > VISIBILITY_ALPHA_THRESHOLD;

    const first = inRange[0];
    const samples: Array<{ time: number; visible: boolean }> = [
      { time: 0, visible: first ? isVisible(first) : true },
    ];
    for (const key of inRange) {
      const time = (key.Frame - sequenceStart) / 1000;
      const visible = isVisible(key);
      const last = samples[samples.length - 1]!;
      if (visible === last.visible) continue; // STEP: only changes matter
      if (time <= last.time) {
        last.visible = visible;
      } else {
        samples.push({ time, visible });
      }
    }

    // Closing key at the sequence end: importers derive clip length from the
    // last key, so a visibility-only clip (e.g. a building's Stand) would
    // otherwise import with zero length.
    const duration = (sequenceEnd - sequenceStart) / 1000;
    const lastSample = samples[samples.length - 1]!;
    if (duration > lastSample.time) samples.push({ time: duration, visible: lastSample.visible });

    const prefix = `anim${sequenceIndex}_geoset${track.geosetIndex}_visible`;
    const input = doc.createAccessor(`${prefix}_time`)
      .setType('SCALAR')
      .setArray(new Float32Array(samples.map((s) => s.time)))
      .setBuffer(buffer);
    const output = doc.createAccessor(`${prefix}_values`)
      .setType('SCALAR')
      .setArray(new Uint8Array(samples.map((s) => (s.visible ? 1 : 0))))
      .setBuffer(buffer);

    extension.addVisibilityChannel(animation, track.node, input, output);
    added++;
  }

  return added;
}
