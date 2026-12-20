/**
 * Writes geoset visibility as standard glTF extensions:
 *
 *  - KHR_node_visibility: default `visible` flag on each geoset mesh node.
 *  - KHR_animation_pointer: STEP channels that animate
 *    `/nodes/{i}/extensions/KHR_node_visibility/visible` per sequence.
 *
 * Why not scale the mesh node to zero? glTF ignores the transform of a skinned
 * mesh node, and most Warcraft geosets are skinned, so visibility must be its
 * own property.
 *
 * Importer support: Redot/Godot resolves KHR_animation_pointer natively but
 * needs a small GLTFDocumentExtension to map the KHR_node_visibility pointer to
 * the node's `visible` property (see the music-craft project's wc3_import addon).
 * Viewers without support simply show every geoset (previous behaviour).
 */

import { Accessor, Animation, Extension, Node, ReaderContext, WriterContext } from '@gltf-transform/core';

const NODE_VISIBILITY = 'KHR_node_visibility';
const ANIMATION_POINTER = 'KHR_animation_pointer';

interface VisibilityChannel {
  animation: Animation;
  node: Node;
  input: Accessor;
  output: Accessor;
}

export class NodeVisibilityExtension extends Extension {
  public static readonly EXTENSION_NAME = NODE_VISIBILITY;
  public readonly extensionName = NODE_VISIBILITY;

  private readonly defaults = new Map<Node, boolean>();
  private readonly channels: VisibilityChannel[] = [];

  public setDefaultVisibility(node: Node, visible: boolean): void {
    this.defaults.set(node, visible);
  }

  /** input: SCALAR float seconds; output: SCALAR unsigned byte (0 hidden, 1 visible). */
  public addVisibilityChannel(animation: Animation, node: Node, input: Accessor, output: Accessor): void {
    this.channels.push({ animation, node, input, output });
  }

  public get channelCount(): number {
    return this.channels.length;
  }

  public read(_context: ReaderContext): this {
    return this;
  }

  public write(context: WriterContext): this {
    const json = context.jsonDoc.json as any;

    for (const [node, visible] of this.defaults) {
      const nodeIndex = context.nodeIndexMap.get(node);
      if (nodeIndex === undefined) continue;
      const nodeDef = json.nodes[nodeIndex];
      nodeDef.extensions = nodeDef.extensions || {};
      nodeDef.extensions[NODE_VISIBILITY] = { visible };
    }

    let written = 0;
    for (const channel of this.channels) {
      const animationIndex = context.animationIndexMap.get(channel.animation);
      const nodeIndex = context.nodeIndexMap.get(channel.node);
      const input = context.accessorIndexMap.get(channel.input);
      const output = context.accessorIndexMap.get(channel.output);
      if (animationIndex === undefined || nodeIndex === undefined || input === undefined || output === undefined) continue;

      const animationDef = json.animations[animationIndex];
      animationDef.samplers = animationDef.samplers || [];
      animationDef.channels = animationDef.channels || [];
      const sampler = animationDef.samplers.push({ input, output, interpolation: 'STEP' }) - 1;
      animationDef.channels.push({
        sampler,
        target: {
          path: 'pointer',
          extensions: {
            [ANIMATION_POINTER]: { pointer: `/nodes/${nodeIndex}/extensions/${NODE_VISIBILITY}/visible` },
          },
        },
      });
      written++;
    }

    if (written > 0) {
      json.extensionsUsed = json.extensionsUsed || [];
      if (!json.extensionsUsed.includes(ANIMATION_POINTER)) json.extensionsUsed.push(ANIMATION_POINTER);
    }
    return this;
  }
}
