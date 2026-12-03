import { $isLinkNode } from '@lexical/link';
import {
  $getRoot,
  $isElementNode,
  $isTextNode,
  type ElementNode,
  type LexicalNode,
  type PointType,
  type RangeSelection,
  type TextNode,
} from 'lexical';
import type { LinkSpan } from '../../core';

/**
 * The web editor's document as the shared link rules read it: plain text, a
 * `\n` between blocks (paragraphs and list items), the links in it, and a way
 * back from an offset to a place in the editor. Call inside a read or update.
 */
export interface FlatText {
  text: string;
  links: LinkSpan[];
  /** Offset of a selection point. */
  offsetOf: (point: PointType) => number;
  /** The text node and offset at a flat offset, for building a selection. */
  pointAt: (offset: number, bias: 'start' | 'end') => { key: string; offset: number; type: 'text' | 'element' };
}

interface Run {
  node: TextNode;
  start: number;
}
interface Block {
  node: ElementNode;
  start: number;
}

export function $flatText(): FlatText {
  let text = '';
  const runs: Run[] = [];
  const blocks: Block[] = [];
  const links: LinkSpan[] = [];

  const isBlock = (n: LexicalNode) => $isElementNode(n) && !n.isInline();
  const walk = (node: LexicalNode) => {
    if ($isTextNode(node)) {
      runs.push({ node, start: text.length });
      text += node.getTextContent();
      return;
    }
    if (!$isElementNode(node)) {
      text += node.getTextContent();
      return;
    }
    const children = node.getChildren();
    const leaf = isBlock(node) && !children.some(isBlock);
    if (leaf) {
      if (blocks.length > 0) text += '\n';
      blocks.push({ node, start: text.length });
    }
    const start = text.length;
    children.forEach(walk);
    if ($isLinkNode(node) && text.length > start) links.push({ start, end: text.length, href: node.getURL() });
  };
  $getRoot().getChildren().forEach(walk);

  const offsetOf = (point: PointType): number => {
    const node = point.getNode();
    if ($isTextNode(node)) {
      const run = runs.find((r) => r.node.is(node));
      return run ? run.start + point.offset : 0;
    }
    // An element point: the start of its child at `offset`, or its end.
    const children = $isElementNode(node) ? node.getChildren() : [];
    const child = children[point.offset];
    const firstRun = (n: LexicalNode): Run | undefined =>
      runs.find((r) => r.node.is(n) || r.node.getParents().some((p) => p.is(n)));
    if (child) {
      const run = firstRun(child);
      if (run) return run.start;
    }
    const block = blocks.find((b) => b.node.is(node));
    if (block) {
      const inBlock = runs.filter((r) => r.node.getParents().some((p) => p.is(node)));
      const last = inBlock[inBlock.length - 1];
      return last ? last.start + last.node.getTextContentSize() : block.start;
    }
    return text.length;
  };

  const pointAt = (offset: number, bias: 'start' | 'end'): { key: string; offset: number; type: 'text' | 'element' } => {
    const size = (r: Run) => r.node.getTextContentSize();
    // A range's start sits at the beginning of the run it opens; its end at
    // the end of the run it closes. So a link's edges land inside the link.
    const run =
      bias === 'start'
        ? runs.find((r) => offset >= r.start && offset < r.start + size(r)) ??
          runs.find((r) => offset === r.start + size(r))
        : runs.find((r) => offset > r.start && offset <= r.start + size(r)) ??
          runs.find((r) => offset === r.start);
    if (run) return { key: run.node.getKey(), offset: offset - run.start, type: 'text' };
    // An empty block, or no text at all.
    const block = [...blocks].reverse().find((b) => b.start <= offset) ?? blocks[0];
    return block ? { key: block.node.getKey(), offset: 0, type: 'element' } : { key: $getRoot().getKey(), offset: 0, type: 'element' };
  };

  return { text, links, offsetOf, pointAt };
}

/** Point a range selection at flat offsets `start`..`end`. */
export function $selectFlat(sel: RangeSelection, flat: FlatText, start: number, end: number): void {
  const a = flat.pointAt(start, 'start');
  const f = flat.pointAt(end, start === end ? 'start' : 'end');
  sel.anchor.set(a.key, a.offset, a.type);
  sel.focus.set(f.key, f.offset, f.type);
}
