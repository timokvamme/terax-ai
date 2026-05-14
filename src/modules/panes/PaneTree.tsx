import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { Fragment, type ReactNode } from "react";
import { isLeaf, type LayoutLeaf, type LayoutNode } from "./lib/layoutTree";

type Props = {
  node: LayoutNode;
  renderLeaf: (leaf: LayoutLeaf) => ReactNode;
};

/**
 * Recursive workspace pane tree renderer. Splits map to `ResizablePanelGroup`
 * (already used for the sidebar/workspace shell). Stable React keys on the
 * child id satisfy the no-remount invariant — inserting a split node does
 * not change sibling identity, so existing leaves keep their React subtree.
 */
export function PaneTree({ node, renderLeaf }: Props) {
  if (isLeaf(node)) {
    return <div className="h-full w-full">{renderLeaf(node)}</div>;
  }
  return (
    <ResizablePanelGroup
      orientation={node.dir === "row" ? "horizontal" : "vertical"}
      // Distinct panel-group id keeps react-resizable-panels' storage per split.
      id={`split-${node.id}`}
    >
      {node.children.map((child, i) => (
        <Fragment key={child.id}>
          {i > 0 && <ResizableHandle />}
          <ResizablePanel id={`pane-${child.id}`} minSize="10%">
            <PaneTree node={child} renderLeaf={renderLeaf} />
          </ResizablePanel>
        </Fragment>
      ))}
    </ResizablePanelGroup>
  );
}
